"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { audit, notify, notifyAdmins } from "@/lib/notify";
import { isAdmin } from "@/lib/roles";
import { saveDataUrl } from "@/lib/storage";
import { dateKey, isDate } from "@/lib/time";
import type { Result } from "./types";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

// ───── HR letters ─────
export async function requestLetter(_: Result, fd: FormData): Promise<Result> {
  const user = await requireUser();
  const type = str(fd, "type");
  if (!["ADDRESS_PROOF", "BONAFIDE", "EXPERIENCE"].includes(type)) return { error: "Choose a letter type." };
  const reason = str(fd, "reason");
  if (!reason) return { error: "Choose a reason for the request." };
  if (reason === "Others" && !str(fd, "otherReason")) return { error: "Describe the other reason." };
  const data = { addressChanged: str(fd, "addressChanged") || "No", reason, otherReason: str(fd, "otherReason"), purpose: str(fd, "purpose"), address: str(fd, "address") };
  const r = await db.letterRequest.create({ data: { userId: user.id, type, data: JSON.stringify(data) } });
  await notifyAdmins(`${user.name} requested a letter`, type.replace("_", " ").toLowerCase(), "/home/approvals");
  await audit(user, "create", "LetterRequest", r.id, type);
  revalidatePath("/letters");
  return { ok: true, message: "Request sent to HR." };
}

// ───── Tasks ─────
export async function saveTask(_: Result, fd: FormData): Promise<Result> {
  const me = await requireUser();
  const title = str(fd, "title");
  if (!title) return { error: "Task title is required." };
  const assigneeId = str(fd, "assigneeId") || me.id;
  const id = str(fd, "id");
  // Clear messages instead of an error screen for an unknown assignee, an impossible date or an unknown priority.
  const dueDate = str(fd, "dueDate") || null, priority = str(fd, "priority") || "MEDIUM";
  if (dueDate && !isDate(dueDate)) return { error: "Choose a valid due date." };
  if (!["LOW", "MEDIUM", "HIGH"].includes(priority)) return { error: "Choose a priority: low, medium or high." };
  if (assigneeId !== me.id && !(await db.user.findFirst({ where: { id: assigneeId, active: true }, select: { id: true } }))) return { error: "Choose an active employee to assign the task to." };
  const data = { title: title.slice(0, 200), description: str(fd, "description").slice(0, 2000), assigneeId, dueDate, priority };
  if (id) {
    const t = await db.task.findUnique({ where: { id } });
    if (!t || (t.createdById !== me.id && !isAdmin(me))) return { error: "You can only edit tasks you created." };
    await db.task.update({ where: { id }, data });
  } else {
    await db.task.create({ data: { ...data, createdById: me.id } });
    if (assigneeId !== me.id) await notify(assigneeId, `${me.name} assigned you a task`, title, "/tasks");
    const who = await db.user.findUnique({ where: { id: assigneeId } });
    const { runWorkflows } = await import("@/lib/workflows");
    if (who) await runWorkflows("TASK_CREATED", { subjectId: who.id, subjectName: who.name, managerId: who.managerId, actorId: me.id, text: title });
  }
  revalidatePath("/tasks", "layout");
  return { ok: true, message: "Task saved." };
}
export async function setTaskStatus(id: string, status: string) {
  const me = await requireUser();
  if (!["OPEN", "IN_PROGRESS", "COMPLETED"].includes(status)) return { error: "Bad status" };
  const t = await db.task.findUnique({ where: { id } });
  if (!t || (t.assigneeId !== me.id && t.createdById !== me.id && !isAdmin(me))) return { error: "Not your task." };
  await db.task.update({ where: { id }, data: { status } });
  if (status === "COMPLETED" && t.createdById !== me.id) await notify(t.createdById, `${me.name} completed a task`, t.title, "/tasks/assigned");
  revalidatePath("/tasks", "layout");
  return { ok: true };
}
export async function deleteTask(id: string) {
  const me = await requireUser();
  await db.task.deleteMany({ where: { id, ...(isAdmin(me) ? {} : { createdById: me.id }) } });
  revalidatePath("/tasks", "layout");
}

// ───── Offboarding ─────
export async function submitResignation(_: Result, fd: FormData): Promise<Result> {
  const user = await requireUser();
  const reason = str(fd, "reason"), requestedLwd = str(fd, "requestedLwd");
  if (!reason) return { error: "Choose a reason." };
  if (!isDate(requestedLwd) || requestedLwd < dateKey()) return { error: "Choose your proposed last working day." }; // real calendar dates only (no 31 Feb)
  if (await db.exitRequest.findFirst({ where: { userId: user.id, status: { in: ["PENDING", "APPROVED"] } } })) return { error: "You already have an active resignation request." };
  const r = await db.exitRequest.create({ data: { userId: user.id, reason, requestedLwd, comments: str(fd, "comments").slice(0, 2000) } });
  await notifyAdmins(`${user.name} submitted a resignation`, `Proposed last day ${requestedLwd}`, "/home/approvals");
  // The manager's link opens the employee's profile (Offboarding is HR-only; HR decides resignations).
  await notify(user.managerId, `${user.name} submitted a resignation`, `Proposed last day ${requestedLwd}`, `/profile?id=${user.id}`);
  await audit(user, "create", "ExitRequest", r.id);
  revalidatePath("/offboarding");
  return { ok: true, message: "Resignation submitted to HR." };
}

// ───── Files & policies ─────
export async function acknowledgeFile(fileId: string) {
  const me = await requireUser();
  await db.fileAck.upsert({ where: { fileId_userId: { fileId, userId: me.id } }, create: { fileId, userId: me.id }, update: {} });
  revalidatePath("/", "layout");
}
export async function acknowledgeAnnouncement(announcementId: string) {
  const me = await requireUser();
  await db.announcementAck.upsert({ where: { announcementId_userId: { announcementId, userId: me.id } }, create: { announcementId, userId: me.id }, update: {} });
  revalidatePath("/", "layout");
}

// ───── Wall ─────
export async function createPost(_: Result, fd: FormData): Promise<Result> {
  const me = await requireUser();
  const body = str(fd, "body");
  if (!body) return { error: "Write something first." };
  const departmentId = str(fd, "departmentId") || null;
  if (departmentId && departmentId !== me.departmentId && !isAdmin(me)) return { error: "You can only post on your department wall." };
  const post = await db.post.create({ data: { authorId: me.id, departmentId, body: body.slice(0, 3000) } });
  // @mentions: "@First Last" or "@BOLT-003"
  const users = await db.user.findMany({ where: { active: true }, select: { id: true, name: true, empCode: true } });
  for (const u of users) {
    if (u.id !== me.id && (body.includes(`@${u.name}`) || body.includes(`@${u.empCode}`))) await notify(u.id, `${me.name} mentioned you`, body.slice(0, 120), "/home/team");
  }
  void post;
  revalidatePath("/home", "layout");
  return { ok: true };
}
export async function toggleLike(postId: string) {
  const me = await requireUser();
  const existing = await db.like.findUnique({ where: { postId_userId: { postId, userId: me.id } } });
  if (existing) await db.like.delete({ where: { id: existing.id } });
  else await db.like.create({ data: { postId, userId: me.id } }).catch(() => null); // double tap: already liked
  revalidatePath("/home", "layout");
}
export async function addComment(postId: string, body: string) {
  const me = await requireUser();
  if (!body.trim()) return;
  const post = await db.post.findUnique({ where: { id: postId } });
  if (!post) return;
  await db.comment.create({ data: { postId, authorId: me.id, body: body.trim().slice(0, 1000) } });
  if (post.authorId !== me.id) await notify(post.authorId, `${me.name} commented on your post`, body.slice(0, 120), "/home/team");
  revalidatePath("/home", "layout");
}
export async function deletePost(id: string) {
  const me = await requireUser();
  await db.post.deleteMany({ where: { id, ...(isAdmin(me) ? {} : { authorId: me.id }) } });
  revalidatePath("/home", "layout");
}

// ───── Notifications ─────
export async function markNotificationsRead() {
  const me = await requireUser();
  await db.notification.updateMany({ where: { userId: me.id, read: false }, data: { read: true } });
  revalidatePath("/", "layout");
}

// ───── Profile ─────
export async function updateMyProfile(_: Result, fd: FormData): Promise<Result> {
  const me = await requireUser();
  await db.user.update({
    where: { id: me.id },
    data: {
      phone: str(fd, "phone").slice(0, 30), address: str(fd, "address").slice(0, 500), emergencyName: str(fd, "emergencyName").slice(0, 100),
      emergencyPhone: str(fd, "emergencyPhone").slice(0, 30), education: str(fd, "education").slice(0, 1000), experience: str(fd, "experience").slice(0, 1000),
    },
  });
  await audit(me, "update", "Profile", me.id);
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile updated." };
}
export async function updateMyPhoto(dataUrl: string) {
  const me = await requireUser();
  const key = await saveDataUrl(dataUrl, "photos", me.id);
  await db.user.update({ where: { id: me.id }, data: { photo: key } });
  revalidatePath("/", "layout");
  return { ok: true };
}
