import { db } from "./db";

export async function notify(userId: string | null | undefined, title: string, body = "", link = "") {
  if (!userId) return;
  await db.notification.create({ data: { userId, title, body, link } });
}
export async function notifyAdmins(title: string, body = "", link = "") {
  const admins = await db.user.findMany({ where: { active: true, role: { in: ["ADMIN", "SUPER_ADMIN"] } }, select: { id: true } });
  await db.notification.createMany({ data: admins.map((a) => ({ userId: a.id, title, body, link })) });
}
export async function audit(actor: { id: string; name: string } | null, action: string, entity: string, entityId = "", details = "") {
  await db.auditLog.create({ data: { actorId: actor?.id, actorName: actor?.name ?? "system", action, entity, entityId, details: details.slice(0, 1000) } });
}
/** Notify whoever approves this employee's requests: the reporting manager while their account is active, else HR
 *  admins (an exited or deactivated manager can't act on requests, and HR can approve any request). */
export async function notifyApprover(user: { managerId: string | null }, title: string, body = "", link = "/home/approvals") {
  const mgr = user.managerId ? await db.user.findFirst({ where: { id: user.managerId, active: true }, select: { id: true, email: true } }) : null;
  if (mgr) await notify(mgr.id, title, body, link);
  else await notifyAdmins(title, body, link);
  // Also by email (when email is set up and HR keeps email reminders on), so a request isn't missed.
  const to = mgr ? [mgr.email] : (await db.user.findMany({ where: { active: true, role: { in: ["ADMIN", "SUPER_ADMIN"] } }, select: { email: true } })).map((a) => a.email);
  const { queueEmail } = await import("./mail");
  await queueEmail(to, "REQUEST", title, [body, "Approve or reject it in Bolt People."].filter(Boolean), link, "Review request").catch(() => 0);
}
/** In-app notification plus an email (when email is on) for the person a request belongs to. */
export async function notifyWithEmail(userId: string, title: string, body = "", link = "") {
  await notify(userId, title, body, link);
  const u = await db.user.findUnique({ where: { id: userId }, select: { email: true, active: true } });
  if (!u?.active) return;
  const { queueEmail } = await import("./mail");
  await queueEmail([u.email], "DECISION", title, [body].filter(Boolean), link || "/home").catch(() => 0);
}
