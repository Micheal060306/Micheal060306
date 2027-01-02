"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { mailConfig, mailHint, processOutbox, queueEmail } from "@/lib/mail";
import { audit } from "@/lib/notify";

import type { Result } from "./types";

/** HR sends themselves a test email to check the SMTP settings. */
export async function sendTestEmail(_: Result, _fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  if (!mailConfig().ready) return { error: "Email isn't set up yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM in your hosting environment variables, then restart the app." };
  const n = await queueEmail([me.email], "TEST", "Test email from Bolt People", [`Hi ${me.name.split(" ")[0]}, email reminders are working.`], "/settings/attendance", "Open settings");
  if (!n) return { error: "Your account has no valid email address." };
  const find = () => db.emailOutbox.findFirst({ where: { to: me.email.toLowerCase(), kind: "TEST" }, orderBy: { createdAt: "desc" } });
  let last = await find();
  // A batch that started before this email was queued doesn't include it: run again until it has been tried.
  for (let i = 0; i < 3 && last && last.attempts === 0; i++) { await processOutbox(5); last = await find(); }
  await audit(me, "test", "Email", last?.id ?? "");
  revalidatePath("/settings/attendance");
  if (last?.status === "SENT") return { ok: true, message: `Test email sent to ${me.email}.` };
  const err = last?.error || "the mail server didn't answer";
  return { error: `Couldn't send: ${err}. ${mailHint(err) || "Check the SMTP settings."}` };
}

/** Puts failed emails back in the queue. */
export async function retryFailedEmails(_: Result, _fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const r = await db.emailOutbox.updateMany({ where: { status: "FAILED" }, data: { status: "PENDING", attempts: 0, nextAt: new Date() } });
  await audit(me, "retry", "Email", "", `${r.count} email(s)`);
  void processOutbox();
  revalidatePath("/settings/attendance");
  return { ok: true, message: r.count ? `${r.count} email(s) queued again.` : "Nothing to retry." };
}
