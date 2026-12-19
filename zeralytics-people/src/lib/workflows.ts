import { lookup } from "dns/promises";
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
async function resolvesPublic(host: string) {
  const addrs = await lookup(host, { all: true });
  const priv = (a: string) => /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(a) || /^(::1?$|f[cd]|fe80|::ffff:)/i.test(a);
  return addrs.length > 0 && addrs.every((x) => !priv(x.address));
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
        case "NOTIFY_MANAGER": await notify(c.managerId, w.name, msg); break;
        case "CREATE_TASK":
          if (c.subjectId) await db.task.create({ data: { title: fill(w.target || w.name, c).slice(0, 200), description: msg, assigneeId: c.subjectId, createdById: c.actorId || c.subjectId } });
          break;
        case "WEBHOOK": {
          if (!safeWebhook(w.target) || !(await resolvesPublic(new URL(w.target).hostname))) throw new Error("Webhook URL must be a public https address.");
          const res = await fetch(w.target, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ trigger, name: c.subjectName, details: c.text ?? "", message: msg }), signal: AbortSignal.timeout(5000), redirect: "error" });
          if (!res.ok) throw new Error(`Webhook answered ${res.status}`);
          break;
        }
      }
      await db.workflowRun.create({ data: { workflowId: w.id, status: "OK", detail: msg.slice(0, 300) } });
    } catch (e) {
      await db.workflowRun.create({ data: { workflowId: w.id, status: "FAILED", detail: String((e as Error).message).slice(0, 300) } });
    }
  }
}
