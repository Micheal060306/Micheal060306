import { lookup } from "dns/promises";
import https from "node:https";
import type { LookupFunction } from "node:net";
import { db } from "./db";
import { notify, notifyAdmins } from "./notify";

export const TRIGGERS = {
  EMPLOYEE_CREATED: "Employee is added",
  TASK_CREATED: "Task is created",
  LEAVE_DECIDED: "Leave is approved or rejected",
  EXIT_APPROVED: "Resignation is approved",
  CANDIDATE_SUBMITTED: "Candidate submits the onboarding form",
} as const;
export const ACTIONS = {
  NOTIFY_HR: "Notify HR admins",
  NOTIFY_SUBJECT: "Notify the employee",
  NOTIFY_MANAGER: "Notify the reporting manager",
  CREATE_TASK: "Create a task for the employee",
  WEBHOOK: "Call a webhook (POST JSON)",
} as const;
export type Trigger = keyof typeof TRIGGERS;

type Ctx = { subjectId?: string | null; subjectName: string; managerId?: string | null; actorId?: string; text?: string };

/** Only public https URLs; no localhost or private network ranges. */
export function safeWebhook(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const h = u.hostname;
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return false;
    if (/^(\d+\.){3}\d+$/.test(h) || h.includes(":")) return false; // raw IPs
    return true;
  } catch { return false; }
}

/** The host must also resolve only to public addresses (blocks DNS names that point inside the network). */
const priv = (a: string) => /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|198\.1[89]\.|22[4-9]\.|2[3-5]\d\.)/.test(a) || /^(::1?$|f[cd]|fe80|::ffff:|64:ff9b:)/i.test(a);
async function resolvesPublic(host: string) {
  const addrs = await lookup(host, { all: true });
  return addrs.length > 0 && addrs.every((x) => !priv(x.address));
}

/** DNS lookup for the webhook connection itself: the address actually connected to is the one checked, so a name that
 *  switches to a private address after the first check (DNS rebinding) is refused (ZP-41). */
export const publicLookup: LookupFunction = (host, opts, cb) => {
  lookup(host, { all: true }).then((addrs) => {
    if (!addrs.length || addrs.some((x) => priv(x.address))) return cb(new Error("Webhook host resolves to a private address."), "", 4);
    if (opts.all) (cb as unknown as (e: null, a: typeof addrs) => void)(null, addrs);
    else cb(null, addrs[0].address, addrs[0].family);
  }, (e) => cb(e, "", 4));
};

/** POST JSON over https through publicLookup; no redirects followed; 5-second limit. Resolves with the status code. */
function postPublic(url: string, body: string) {
  return new Promise<number>((resolve, reject) => {
    const req = https.request(url, { method: "POST", lookup: publicLookup, timeout: 5000,
      headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) } }, (res) => { res.resume(); resolve(res.statusCode ?? 0); });
    req.on("timeout", () => req.destroy(new Error("Webhook timed out")));
    req.on("error", reject);
    req.end(body);
  });
}

const fill = (tpl: string, c: Ctx) => tpl.replaceAll("{name}", c.subjectName).replaceAll("{details}", c.text ?? "");

/** Run every active workflow for a trigger. Never throws: failures are logged as runs. */
export async function runWorkflows(trigger: Trigger, c: Ctx) {
  const flows = await db.workflow.findMany({ where: { trigger, active: true } });
  for (const w of flows) {
    const msg = fill(w.message || `${TRIGGERS[trigger]}: {name}`, c);
    try {
      switch (w.action) {
        case "NOTIFY_HR": await notifyAdmins(w.name, msg); break;
        case "NOTIFY_SUBJECT": await notify(c.subjectId, w.name, msg); break;
        case "NOTIFY_MANAGER": if (c.managerId && (await db.user.findFirst({ where: { id: c.managerId, active: true }, select: { id: true } }))) await notify(c.managerId, w.name, msg); break;
        case "CREATE_TASK":
          if (c.subjectId) await db.task.create({ data: { title: fill(w.target || w.name, c).slice(0, 200), description: msg, assigneeId: c.subjectId, createdById: c.actorId || c.subjectId } });
          break;
        case "WEBHOOK": {
          if (!safeWebhook(w.target) || !(await resolvesPublic(new URL(w.target).hostname))) throw new Error("Webhook URL must be a public https address.");
          const status = await postPublic(w.target, JSON.stringify({ trigger, name: c.subjectName, details: c.text ?? "", message: msg }));
          if (status < 200 || status > 299) throw new Error(`Webhook answered ${status}`); // a redirect counts as a failure, as before
          break;
        }
      }
      await db.workflowRun.create({ data: { workflowId: w.id, status: "OK", detail: msg.slice(0, 300) } });
    } catch (e) {
      await db.workflowRun.create({ data: { workflowId: w.id, status: "FAILED", detail: String((e as Error).message).slice(0, 300) } });
    }
  }
}
