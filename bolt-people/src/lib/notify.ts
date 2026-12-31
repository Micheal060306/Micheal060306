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
  if (user.managerId && (await db.user.findFirst({ where: { id: user.managerId, active: true }, select: { id: true } }))) return notify(user.managerId, title, body, link);
  return notifyAdmins(title, body, link);
}
