"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { creditQuarter } from "@/lib/leave";
import { saveSettings, DEFAULT_SETTINGS } from "@/lib/settings";
import type { Result } from "./types";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => Number(fd.get(k));

export async function upsertEmployee(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const id = str(fd, "id");
  const data = {
    empCode: str(fd, "empCode"), name: str(fd, "name"), email: str(fd, "email").toLowerCase(),
    role: str(fd, "role") || "EMPLOYEE", designation: str(fd, "designation"), phone: str(fd, "phone"),
    joinDate: new Date(str(fd, "joinDate") + "T00:00:00Z"),
    departmentId: str(fd, "departmentId") || null, officeId: str(fd, "officeId") || null,
    managerId: str(fd, "managerId") || null, allowRemote: fd.get("allowRemote") === "on",
    active: id ? fd.get("active") === "on" : true,
  };
  if (!data.empCode || !data.name || !data.email) return { error: "Employee ID, name and email are required." };
  if (isNaN(data.joinDate.getTime())) return { error: "Join date is required." };
  if (!["ADMIN", "MANAGER", "EMPLOYEE"].includes(data.role)) return { error: "Invalid role." };
  if (id && data.managerId === id) return { error: "An employee can't report to themselves." };
  const password = str(fd, "password");
  if (!id && password.length < 8) return { error: "Set an initial password of at least 8 characters." };
  try {
    if (id) {
      await db.user.update({
        where: { id },
        data: { ...data, ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) },
      });
    } else {
      await db.user.create({ data: { ...data, passwordHash: await bcrypt.hash(password, 10) } });
    }
  } catch (e) {
    if (String(e).includes("Unique constraint")) return { error: "Employee ID or email already exists." };
    throw e;
  }
  revalidatePath("/admin/employees");
  return { ok: true, message: id ? "Employee updated." : "Employee added." };
}

export async function upsertOffice(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const id = str(fd, "id");
  const data = { name: str(fd, "name"), address: str(fd, "address"), lat: num(fd, "lat"), lng: num(fd, "lng"), radiusM: Math.round(num(fd, "radiusM")) };
  if (!data.name) return { error: "Office name is required." };
  if (!Number.isFinite(data.lat) || !Number.isFinite(data.lng) || Math.abs(data.lat) > 90 || Math.abs(data.lng) > 180)
    return { error: "Enter valid latitude and longitude." };
  if (!(data.radiusM >= 20 && data.radiusM <= 5000)) return { error: "Radius must be between 20 and 5000 metres." };
  if (id) await db.office.update({ where: { id }, data });
  else await db.office.create({ data });
  revalidatePath("/admin/settings");
  return { ok: true, message: "Office saved." };
}

export async function saveOrgSettings(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const vals: Record<string, string> = {};
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    if (k === "workingDays") continue;
    if (fd.has(k)) vals[k] = str(fd, k);
  }
  vals.workingDays = fd.getAll("workingDays").map(String).join(",");
  if (!vals.workingDays) return { error: "Select at least one working day." };
  if (vals.shiftEnd <= vals.shiftStart) return { error: "Shift end must be after shift start." };
  await saveSettings(vals);
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved." };
}

export async function upsertLeaveType(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const id = str(fd, "id");
  const data = {
    name: str(fd, "name"), code: str(fd, "code").toUpperCase(), color: str(fd, "color") || "#8B3DFF",
    quarterlyCredit: num(fd, "quarterlyCredit") || 0, maxBalance: num(fd, "maxBalance") || 0,
    carryForward: fd.get("carryForward") === "on", paid: fd.get("paid") === "on", active: id ? fd.get("active") === "on" : true,
  };
  if (!data.name || !data.code) return { error: "Name and code are required." };
  if (data.quarterlyCredit < 0 || data.maxBalance < 0) return { error: "Values can't be negative." };
  try {
    if (id) await db.leaveType.update({ where: { id }, data });
    else await db.leaveType.create({ data });
  } catch (e) {
    if (String(e).includes("Unique constraint")) return { error: "That code is already used." };
    throw e;
  }
  revalidatePath("/admin/leave");
  return { ok: true, message: "Leave type saved." };
}

export async function runQuarterCredit(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const year = num(fd, "year"), quarter = num(fd, "quarter");
  if (!(quarter >= 1 && quarter <= 4) || !(year > 2000)) return { error: "Choose a valid quarter." };
  const n = await creditQuarter(year, quarter);
  revalidatePath("/", "layout");
  return { ok: true, message: n ? `Credited ${n} balance(s) for Q${quarter} ${year}.` : `Q${quarter} ${year} was already credited for everyone.` };
}

export async function addHoliday(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const date = str(fd, "date"), name = str(fd, "name");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !name) return { error: "Date and name are required." };
  await db.holiday.upsert({ where: { date }, create: { date, name }, update: { name } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Holiday saved." };
}
export async function deleteHoliday(id: string) {
  await requireAdmin();
  await db.holiday.delete({ where: { id } });
  revalidatePath("/", "layout");
}

export async function postAnnouncement(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const title = str(fd, "title"), body = str(fd, "body");
  if (!title || !body) return { error: "Title and message are required." };
  await db.announcement.create({ data: { title, body } });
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
  const name = str(fd, "name");
  if (!name) return { error: "Project name is required." };
  try {
    await db.project.create({ data: { name, client: str(fd, "client"), color: str(fd, "color") || "#8B3DFF" } });
  } catch {
    return { error: "A project with that name exists." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Project added." };
}
export async function toggleProject(id: string) {
  await requireAdmin();
  const p = await db.project.findUniqueOrThrow({ where: { id } });
  await db.project.update({ where: { id }, data: { active: !p.active } });
  revalidatePath("/", "layout");
}

export async function addDepartment(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const name = str(fd, "name");
  if (!name) return { error: "Department name is required." };
  await db.department.upsert({ where: { name }, create: { name }, update: {} });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Department added." };
}
