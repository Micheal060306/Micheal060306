"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { creditQuarter } from "@/lib/leave";
import { audit, notify } from "@/lib/notify";
import { saveSettings, DEFAULT_SETTINGS } from "@/lib/settings";
import { saveUpload } from "@/lib/storage";
import type { Result } from "./types";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => Number(fd.get(k));
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const uniqueErr = (e: unknown, msg: string) => (String(e).includes("Unique constraint") ? { error: msg } : null);

async function assignChecklistTo(checklistId: string, userId: string, createdById: string) {
  const c = await db.checklist.findUniqueOrThrow({ where: { id: checklistId } });
  const items = c.items.split("\n").map((s) => s.trim()).filter(Boolean);
  await db.task.createMany({ data: items.map((title) => ({ title, assigneeId: userId, createdById, checklistId })) });
  await notify(userId, `New checklist: ${c.name}`, `${items.length} task(s) assigned to you`, "/tasks");
}

export async function upsertEmployee(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id");
  const data = {
    empCode: str(fd, "empCode"), name: str(fd, "name"), email: str(fd, "email").toLowerCase(),
    role: str(fd, "role") || "EMPLOYEE", designation: str(fd, "designation"), phone: str(fd, "phone"),
    joinDate: new Date(str(fd, "joinDate") + "T00:00:00Z"), employeeType: str(fd, "employeeType") || "PERMANENT",
    dob: str(fd, "dob") || null, gender: str(fd, "gender"),
    departmentId: str(fd, "departmentId") || null, locationId: str(fd, "locationId") || null, shiftId: str(fd, "shiftId") || null,
    managerId: str(fd, "managerId") || null, active: id ? fd.get("active") === "on" : true,
  };
  if (!data.empCode || !data.name || !data.email) return { error: "Employee ID, name and email are required." };
  if (isNaN(data.joinDate.getTime())) return { error: "Date of joining is required." };
  if (!["SUPER_ADMIN", "ADMIN", "MANAGER", "EMPLOYEE"].includes(data.role)) return { error: "Invalid role." };
  if (data.role === "SUPER_ADMIN" && me.role !== "SUPER_ADMIN") return { error: "Only a super admin can grant super admin." };
  if (id && data.managerId === id) return { error: "An employee can't report to themselves." };
  const password = str(fd, "password");
  if (!id && password.length < 8) return { error: "Set an initial password of at least 8 characters." };
  try {
    if (id) {
      await db.user.update({ where: { id }, data: { ...data, ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) } });
      await audit(me, "update", "Employee", id, data.empCode);
    } else {
      const u = await db.user.create({ data: { ...data, passwordHash: await bcrypt.hash(password, 10) } });
      for (const c of await db.checklist.findMany({ where: { assignOnJoin: true } })) await assignChecklistTo(c.id, u.id, me.id);
      await audit(me, "create", "Employee", u.id, data.empCode);
    }
  } catch (e) {
    const u = uniqueErr(e, "Employee ID or email already exists."); if (u) return u; throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Employee updated." : "Employee added. Onboarding checklists were assigned." };
}

export async function upsertShift(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id");
  const data = {
    name: str(fd, "name"), start: str(fd, "start"), end: str(fd, "end"), graceMinutes: Math.max(0, Math.round(num(fd, "graceMinutes"))),
    halfDayMinutes: Math.max(0, Math.round(num(fd, "halfDayMinutes"))), saturday: str(fd, "saturday"), sundayOff: fd.get("sundayOff") === "on",
  };
  if (!data.name || !HM.test(data.start) || !HM.test(data.end) || data.end <= data.start) return { error: "Enter a name and a valid start and end time." };
  if (!["FULL", "HALF", "OFF", "ALT"].includes(data.saturday)) return { error: "Choose a Saturday rule." };
  try {
    if (id) await db.shift.update({ where: { id }, data }); else await db.shift.create({ data });
  } catch (e) { const u = uniqueErr(e, "A shift with that name exists."); if (u) return u; throw e; }
  await audit(me, id ? "update" : "create", "Shift", id, data.name);
  revalidatePath("/", "layout");
  return { ok: true, message: "Shift saved." };
}

export async function upsertLocation(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const id = str(fd, "id");
  const lat = str(fd, "lat") ? num(fd, "lat") : null, lng = str(fd, "lng") ? num(fd, "lng") : null;
  const data = { name: str(fd, "name"), state: str(fd, "state"), address: str(fd, "address"), lat, lng };
  if (!data.name) return { error: "Location name is required." };
  if ((lat != null && !(Math.abs(lat) <= 90)) || (lng != null && !(Math.abs(lng) <= 180))) return { error: "Enter valid coordinates or leave them empty." };
  if (id) await db.location.update({ where: { id }, data }); else await db.location.create({ data });
  revalidatePath("/", "layout");
  return { ok: true, message: "Location saved." };
}

export async function saveOrgSettings(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const vals: Record<string, string> = {};
  for (const k of Object.keys(DEFAULT_SETTINGS)) if (fd.has(k)) vals[k] = str(fd, k);
  await saveSettings(vals);
  await audit(me, "update", "Settings", "", Object.keys(vals).join(","));
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved." };
}

export async function upsertLeaveType(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id");
  const data = {
    name: str(fd, "name"), code: str(fd, "code").toUpperCase(), color: str(fd, "color") || "#8B3DFF",
    quarterlyCredit: num(fd, "quarterlyCredit") || 0, maxBalance: num(fd, "maxBalance") || 0,
    carryForward: fd.get("carryForward") === "on", paid: fd.get("paid") === "on", isCompOff: fd.get("isCompOff") === "on",
    active: id ? fd.get("active") === "on" : true,
  };
  if (!data.name || !data.code) return { error: "Name and code are required." };
  if (data.quarterlyCredit < 0 || data.maxBalance < 0) return { error: "Values can't be negative." };
  try { if (id) await db.leaveType.update({ where: { id }, data }); else await db.leaveType.create({ data }); }
  catch (e) { const u = uniqueErr(e, "That code is already used."); if (u) return u; throw e; }
  await audit(me, id ? "update" : "create", "LeaveType", id, data.code);
  revalidatePath("/", "layout");
  return { ok: true, message: "Leave type saved." };
}

export async function runQuarterCredit(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const year = num(fd, "year"), quarter = num(fd, "quarter");
  if (!(quarter >= 1 && quarter <= 4) || !(year > 2000)) return { error: "Choose a valid quarter." };
  const n = await creditQuarter(year, quarter);
  await audit(me, "run", "QuarterCredit", "", `Q${quarter} ${year}: ${n}`);
  revalidatePath("/", "layout");
  return { ok: true, message: n ? `Credited ${n} balance(s) for Q${quarter} ${year}.` : `Q${quarter} ${year} was already credited for everyone.` };
}

export async function addHoliday(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const date = str(fd, "date"), name = str(fd, "name");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !name) return { error: "Date and name are required." };
  const data = { date, name, classification: str(fd, "classification") === "RESTRICTED" ? "RESTRICTED" : "HOLIDAY", locationId: str(fd, "locationId") || null };
  await db.holiday.upsert({ where: { date_name: { date, name } }, create: data, update: data });
  revalidatePath("/", "layout");
  return { ok: true, message: "Holiday saved." };
}
export async function deleteHoliday(id: string) {
  await requireAdmin();
  await db.holiday.delete({ where: { id } });
  revalidatePath("/", "layout");
}

export async function postAnnouncement(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const title = str(fd, "title"), body = str(fd, "body");
  if (!title || !body) return { error: "Title and message are required." };
  await db.announcement.create({ data: { title, body, ackRequired: fd.get("ackRequired") === "on" } });
  const users = await db.user.findMany({ where: { active: true }, select: { id: true } });
  await db.notification.createMany({ data: users.filter((u) => u.id !== me.id).map((u) => ({ userId: u.id, title: `Announcement: ${title}`, body: body.slice(0, 120), link: "/home/org/announcements" })) });
  revalidatePath("/", "layout");
  return { ok: true, message: "Announcement posted." };
}
export async function deleteAnnouncement(id: string) {
  await requireAdmin();
  await db.announcement.delete({ where: { id } });
  revalidatePath("/", "layout");
}

export async function upsertProject(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const id = str(fd, "id");
  const data = { name: str(fd, "name"), client: str(fd, "client"), color: str(fd, "color") || "#8B3DFF", billable: fd.get("billable") === "on", status: str(fd, "status") || "ACTIVE" };
  if (!data.name) return { error: "Project name is required." };
  try { if (id) await db.project.update({ where: { id }, data }); else await db.project.create({ data }); }
  catch (e) { const u = uniqueErr(e, "A project with that name exists."); if (u) return u; throw e; }
  revalidatePath("/", "layout");
  return { ok: true, message: "Project saved." };
}

export async function upsertJob(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const id = str(fd, "id");
  const data = {
    name: str(fd, "name"), projectId: str(fd, "projectId"), assigneeIds: fd.getAll("assigneeIds").map(String).join(","),
    hours: num(fd, "hours") || 0, ratePerHour: num(fd, "ratePerHour") || 0, status: str(fd, "status") || "IN_PROGRESS",
    startDate: str(fd, "startDate") || null, endDate: str(fd, "endDate") || null,
  };
  if (!data.name || !data.projectId) return { error: "Job name and project are required." };
  if (id) await db.job.update({ where: { id }, data }); else await db.job.create({ data });
  revalidatePath("/", "layout");
  return { ok: true, message: "Job saved." };
}

export async function addDepartment(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const id = str(fd, "id");
  const data = { name: str(fd, "name"), email: str(fd, "email"), headId: str(fd, "headId") || null, parentId: str(fd, "parentId") || null };
  if (!data.name) return { error: "Department name is required." };
  if (id && data.parentId === id) return { error: "A department can't be its own parent." };
  try { if (id) await db.department.update({ where: { id }, data }); else await db.department.create({ data }); }
  catch (e) { const u = uniqueErr(e, "A department with that name exists."); if (u) return u; throw e; }
  revalidatePath("/", "layout");
  return { ok: true, message: "Department saved." };
}

export async function uploadFile(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." };
  const scope = str(fd, "scope") === "DEPARTMENT" ? "DEPARTMENT" : "ORG";
  const departmentId = scope === "DEPARTMENT" ? str(fd, "departmentId") || null : null;
  if (scope === "DEPARTMENT" && !departmentId) return { error: "Choose the department." };
  let key: string;
  try { key = await saveUpload(file, "docs"); } catch (e) { return { error: (e as Error).message }; }
  const isPolicy = fd.get("isPolicy") === "on";
  const f = await db.fileDoc.create({
    data: {
      title: str(fd, "title") || file.name, description: str(fd, "description"), folder: isPolicy ? "Policies" : str(fd, "folder") || "General",
      key, fileName: file.name, mime: file.type || "application/octet-stream", size: file.size, scope, departmentId, isPolicy,
      ackRequired: fd.get("ackRequired") === "on", uploadedById: me.id,
    },
  });
  if (f.ackRequired) {
    const users = await db.user.findMany({ where: { active: true, ...(departmentId ? { departmentId } : {}) }, select: { id: true } });
    await db.notification.createMany({ data: users.map((u) => ({ userId: u.id, title: `Please read and acknowledge: ${f.title}`, link: isPolicy ? "/home/org/policies" : "/files" })) });
  }
  await audit(me, "upload", "File", f.id, f.title);
  revalidatePath("/", "layout");
  return { ok: true, message: "File uploaded." };
}
export async function deleteFile(id: string) {
  const me = await requireAdmin();
  await db.fileDoc.delete({ where: { id } });
  await audit(me, "delete", "File", id);
  revalidatePath("/", "layout");
}

export async function saveLetterTemplate(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const type = str(fd, "type");
  const data = { title: str(fd, "title"), body: String(fd.get("body") ?? ""), signatory: str(fd, "signatory") };
  if (!data.title || !data.body.trim()) return { error: "Title and body are required." };
  await db.letterTemplate.upsert({ where: { type }, create: { type, ...data }, update: data });
  revalidatePath("/", "layout");
  return { ok: true, message: "Template saved." };
}

export async function saveChecklist(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const id = str(fd, "id");
  const data = { name: str(fd, "name"), items: String(fd.get("items") ?? "").trim(), assignOnJoin: fd.get("assignOnJoin") === "on" };
  if (!data.name || !data.items) return { error: "Name and at least one item are required." };
  try { if (id) await db.checklist.update({ where: { id }, data }); else await db.checklist.create({ data }); }
  catch (e) { const u = uniqueErr(e, "A checklist with that name exists."); if (u) return u; throw e; }
  revalidatePath("/tasks", "layout");
  return { ok: true, message: "Checklist saved." };
}
export async function assignChecklist(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const checklistId = str(fd, "checklistId"), userId = str(fd, "userId");
  if (!checklistId || !userId) return { error: "Choose a checklist and an employee." };
  await assignChecklistTo(checklistId, userId, me.id);
  revalidatePath("/tasks", "layout");
  return { ok: true, message: "Checklist assigned." };
}

export async function toggleExitItem(id: string, index: number) {
  const me = await requireAdmin();
  const ex = await db.exitRequest.findUniqueOrThrow({ where: { id } });
  const list = JSON.parse(ex.checklist) as { item: string; done: boolean }[];
  if (list[index]) list[index].done = !list[index].done;
  await db.exitRequest.update({ where: { id }, data: { checklist: JSON.stringify(list) } });
  await audit(me, "update", "ExitChecklist", id, list[index]?.item);
  revalidatePath("/admin/offboarding");
}
export async function completeExit(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id");
  const ex = await db.exitRequest.findUniqueOrThrow({ where: { id } });
  if (ex.status !== "APPROVED") return { error: "Only approved resignations can be completed." };
  const list = JSON.parse(ex.checklist) as { done: boolean }[];
  if (list.some((i) => !i.done)) return { error: "Finish every checklist item first." };
  await db.exitRequest.update({ where: { id }, data: { status: "COMPLETED", exitInterview: str(fd, "exitInterview").slice(0, 3000) } });
  await db.user.update({ where: { id: ex.userId }, data: { active: false } });
  await audit(me, "complete", "ExitRequest", id);
  revalidatePath("/", "layout");
  return { ok: true, message: "Exit completed and the account deactivated." };
}
/** Reconsider an approved resignation: the employee stays and the exit is withdrawn. */
export async function retainEmployee(id: string) {
  const me = await requireAdmin();
  const ex = await db.exitRequest.findUniqueOrThrow({ where: { id } });
  if (ex.status !== "APPROVED") return { error: "Only an approved resignation can be reconsidered." };
  await db.exitRequest.update({ where: { id }, data: { status: "WITHDRAWN", remark: "Retained after reconsideration" } });
  await db.user.update({ where: { id: ex.userId }, data: { exitDate: null } });
  await notify(ex.userId, "Your resignation was withdrawn", "HR has retained you after reconsideration.", "/offboarding");
  await audit(me, "retain", "ExitRequest", id);
  revalidatePath("/", "layout");
  return { ok: true };
}
