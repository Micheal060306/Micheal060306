import nodemailer, { type Transporter } from "nodemailer";
import { db } from "./db";
import { getSettings } from "./settings";

/**
 * Email over SMTP (e.g. a Zoho Mail or Hostinger mailbox). Configured only through environment variables, never stored in the database:
 *   SMTP_HOST=smtp.zoho.in  SMTP_PORT=465  SMTP_USER=hr@yourdomain  SMTP_PASS=…  MAIL_FROM="Bolt People <hr@yourdomain>"
 * Without them nothing is sent and the app keeps working with in-app notifications.
 */
export function mailConfig() {
  const host = process.env.SMTP_HOST || "", user = process.env.SMTP_USER || "", pass = process.env.SMTP_PASS || "";
  const port = Number(process.env.SMTP_PORT || 465);
  const from = process.env.MAIL_FROM || (user ? `Bolt People <${user}>` : "");
  return { ready: !!(host && user && pass && from), host, port, user, from };
}

/** The address in MAIL_FROM, if it isn't the mailbox that signs in. Zoho Mail (and most providers) only send as the
 *  signed-in mailbox or one of its aliases, so this is worth a warning. */
export function fromMismatch() {
  const c = mailConfig();
  const addr = (c.from.match(/<([^>]+)>/)?.[1] ?? c.from).trim().toLowerCase();
  return c.ready && addr && addr !== c.user.trim().toLowerCase() ? addr : "";
}

/** Plain-language explanation of a mail server error, for HR. "" when there is nothing specific to say. */
export function mailHint(error: string) {
  const e = error.toLowerCase();
  if (/\b535\b|auth|invalid login|username and password/.test(e))
    return "The mail server refused the sign-in. Check SMTP_USER (the full email address) and SMTP_PASS. With Zoho Mail two-factor sign-in on, SMTP_PASS must be an application-specific password (Zoho: My Account → Security → App passwords).";
  if (/\b553\b|relay|sender is not allowed|not allowed to send|sender address rejected/.test(e))
    return "The mail server won't send as the MAIL_FROM address. Use the same address as SMTP_USER, or an alias of that mailbox.";
  if (/unusual|limit|quota|too many|\b5\.4\.6\b|\b554\b/.test(e))
    return "The mailbox hit its sending limit. Emails are retried automatically; if it keeps happening, use a mailbox on a paid plan.";
  if (/enotfound|getaddrinfo/.test(e)) return "The SMTP_HOST name wasn't found. For Zoho Mail in India it is smtp.zoho.in (smtp.zoho.com for accounts on zoho.com).";
  if (/econnrefused|etimedout|timeout|econnreset|greeting/.test(e))
    return "Couldn't reach the mail server. Check SMTP_HOST and SMTP_PORT (465, or 587); if both ports fail, ask your hosting provider whether outgoing mail ports are open.";
  if (/certificate|self.signed|wrong version number|ssl/.test(e)) return "Encryption didn't match the port: use port 465, or port 587.";
  return "";
}

let transport: Transporter | null = null;
function transporter() {
  const c = mailConfig();
  if (!c.ready) return null;
  transport ??= nodemailer.createTransport({
    host: c.host, port: c.port, secure: c.port === 465, auth: { user: c.user, pass: process.env.SMTP_PASS },
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
    // Refuse to send over an unencrypted connection, except to a mail server on this machine.
    requireTLS: c.port !== 465 && !["localhost", "127.0.0.1"].includes(c.host),
    tls: { rejectUnauthorized: !["localhost", "127.0.0.1"].includes(c.host) },
  });
  return transport;
}

const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Branded HTML + plain-text email. `link` is a path in the app, e.g. "/leave". */
async function render(title: string, lines: string[], link: string, button: string) {
  const s = await getSettings();
  const base = (s.appUrl || "").replace(/\/+$/, "");
  const url = /^https?:\/\//.test(link) ? link : base ? `${base}${link}` : "";
  const text = [title, "", ...lines, ...(url ? ["", `${button}: ${url}`] : []), "", `— ${s.orgName} · Bolt People`].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f7f6f4;font-family:'Plus Jakarta Sans',Segoe UI,Arial,sans-serif;color:#1a1a1a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td style="background:#FF7F00;padding:18px 24px;color:#0a0a0a;font-weight:800;font-size:16px">Bolt People · ${esc(s.orgName)}</td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 12px;font-size:20px">${esc(title)}</h1>
${lines.map((l) => `<p style="margin:0 0 10px;font-size:15px;line-height:1.5">${esc(l)}</p>`).join("")}
${url ? `<p style="margin:20px 0 4px"><a href="${esc(url)}" style="display:inline-block;background:#FF7F00;color:#0a0a0a;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:12px">${esc(button)}</a></p>` : ""}
</td></tr>
<tr><td style="padding:14px 24px;background:#faf9f7;color:#66625c;font-size:12px">You get this because you work at ${esc(s.orgName)}. Reminders are set by HR in Bolt People.</td></tr>
</table></td></tr></table></body></html>`;
  return { text, html };
}

/** Queue one email per recipient. Only when email is set up and HR turned email reminders on. Returns how many were queued. */
export async function queueEmail(to: (string | null | undefined)[], kind: string, title: string, lines: string[], link = "/home", button = "Open Bolt People") {
  const s = await getSettings();
  // Invitations are not reminders: they go out whenever email is set up.
  if (!mailConfig().ready || (kind !== "TEST" && kind !== "INVITE" && s.emailReminders !== "1")) return 0;
  const list = [...new Set(to.filter((x): x is string => !!x && EMAIL.test(x)).map((x) => x.toLowerCase()))];
  if (!list.length) return 0;
  const { text, html } = await render(title, lines, link, button);
  await db.emailOutbox.createMany({ data: list.map((addr) => ({ to: addr, subject: title.slice(0, 250), text, html, kind })) });
  void processOutbox();
  return list.length;
}

let running: Promise<void> | null = null;
const MAX_ATTEMPTS = 4;
/** Sends queued email in the background, a few at a time, retrying failures with a growing wait. Never throws.
 *  A caller that arrives while a batch is sending waits for that batch (it already includes anything queued before it). */
export function processOutbox(limit = 25): Promise<void> {
  if (running) return running;
  const t = transporter();
  if (!t) return Promise.resolve();
  running = sendBatch(t, limit).finally(() => { running = null; });
  return running;
}
async function sendBatch(t: Transporter, limit: number) {
  try {
    // Mail left "sending" by a crash or restart goes back in the queue.
    await db.emailOutbox.updateMany({ where: { status: "SENDING", nextAt: { lt: new Date(Date.now() - 15 * 60_000) } }, data: { status: "PENDING" } });
    const due = await db.emailOutbox.findMany({ where: { status: "PENDING", nextAt: { lte: new Date() } }, orderBy: { createdAt: "asc" }, take: limit });
    for (const m of due) {
      const claimed = await db.emailOutbox.updateMany({ where: { id: m.id, status: "PENDING" }, data: { status: "SENDING", attempts: { increment: 1 }, nextAt: new Date() } });
      if (!claimed.count) continue;
      try {
        await t.sendMail({ from: mailConfig().from, to: m.to, subject: m.subject, text: m.text, html: m.html });
        await db.emailOutbox.update({ where: { id: m.id }, data: { status: "SENT", sentAt: new Date(), error: "" } });
      } catch (e) {
        const error = (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 480);
        // Retry after 2, 8 and 18 minutes, then give up (HR sees it in the email log and can retry).
        const n = m.attempts + 1;
        await db.emailOutbox.update({ where: { id: m.id }, data: { status: n >= MAX_ATTEMPTS ? "FAILED" : "PENDING", error, nextAt: new Date(Date.now() + n * n * 2 * 60_000) } });
      }
    }
  } catch (e) {
    console.error("email outbox failed", e);
  }
}
