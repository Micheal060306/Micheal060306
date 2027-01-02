"use server";
import { isDate } from "@/lib/time";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { revokeAllFor } from "@/lib/session-revoke";
import { departmentLoop, ensureReportingLock, lockReporting, reportingLoop } from "@/lib/reporting";
import { requireAdmin } from "@/lib/auth";
import { countLeaveDays, creditQuarter, ensureQuartersCredited } from "@/lib/leave";
import { ensureRestrictedType } from "@/lib/bootstrap";
import { parseHolidayLines } from "@/lib/holiday-import";
import { parsePolicy } from "@/lib/policy";
import { audit, notify } from "@/lib/notify";
import { saveSettings, DEFAULT_SETTINGS } from "@/lib/settings";
import { discardNew, saveUpload } from "@/lib/storage";
import type { Result } from "./types";
import { randomBytes } from "crypto";
import { cleanSensitive, encryptJson, readStored, storedVersion } from "@/lib/crypto";
import { runWorkflows } from "@/lib/workflows";
import { issueInvite } from "@/lib/invite";
import { startOnboarding } from "@/lib/onboarding";
import { parseClearances, parseExitDetails } from "@/lib/exit";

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
  const firstName = str(fd, "firstName"), lastName = str(fd, "lastName");
  const name = str(fd, "name") || [firstName, lastName].filter(Boolean).join(" ");
  const data = {
    empCode: str(fd, "empCode"), name, firstName, lastName, preferredName: str(fd, "preferredName"), email: str(fd, "email").toLowerCase(),
    role: str(fd, "role") || "EMPLOYEE", designation: str(fd, "designation"), phone: str(fd, "phone"),
    joinDate: new Date(str(fd, "joinDate") + "T00:00:00Z"), employeeType: str(fd, "employeeType") || "PERMANENT",
    dob: str(fd, "dob") || null, gender: str(fd, "gender"), maritalStatus: str(fd, "maritalStatus"), sourceOfHire: str(fd, "sourceOfHire"),
    departmentId: str(fd, "departmentId") || null, locationId: str(fd, "locationId") || null, shiftId: str(fd, "shiftId") || null,
    managerId: str(fd, "managerId") || null,
    aboutMe: str(fd, "aboutMe").slice(0, 1000), expertise: str(fd, "expertise").slice(0, 300), workPhone: str(fd, "workPhone"), extension: str(fd, "extension"),
    seatingLocation: str(fd, "seatingLocation"), tags: str(fd, "tags").slice(0, 200), personalEmail: str(fd, "personalEmail").toLowerCase(),
    address: str(fd, "address").slice(0, 500), permanentAddress: str(fd, "permanentAddress").slice(0, 500),
    emergencyName: str(fd, "emergencyName"), emergencyPhone: str(fd, "emergencyPhone"), biometricId: str(fd, "biometricId"),
    exitDate: str(fd, "exitDate") ? new Date(str(fd, "exitDate") + "T00:00:00Z") : null,
    active: id ? str(fd, "status") !== "EXITED" : true,
    modifiedBy: me.name,
  };
  if (!data.empCode || !data.name || !data.email) return { error: "Employee ID, name and email are required." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) return { error: "Enter a valid work email." };
  if (isNaN(data.joinDate.getTime())) return { error: "Date of joining is required." };
  if (!["SUPER_ADMIN", "ADMIN", "MANAGER", "EMPLOYEE"].includes(data.role)) return { error: "Invalid role." };
  if (data.role === "SUPER_ADMIN" && me.role !== "SUPER_ADMIN") return { error: "Only a super admin can grant super admin." };
  if (id && data.managerId === id) return { error: "An employee can't report to themselves." };
  // Real calendar dates only (no 31 Feb), and references that exist: clear messages instead of a silent date roll-over
  // or an error screen (ZP-38).
  if (!isDate(str(fd, "joinDate"))) return { error: "Enter a valid date of joining." };
  if (data.dob && !isDate(data.dob)) return { error: "Enter a valid date of birth." };
  if (str(fd, "exitDate") && !isDate(str(fd, "exitDate"))) return { error: "Enter a valid exit date." };
  const [dep, loc, sh, mgr] = await Promise.all([
    data.departmentId ? db.department.findUnique({ where: { id: data.departmentId }, select: { id: true } }) : true,
    data.locationId ? db.location.findUnique({ where: { id: data.locationId }, select: { id: true } }) : true,
    data.shiftId ? db.shift.findUnique({ where: { id: data.shiftId }, select: { id: true } }) : true,
    data.managerId ? db.user.findUnique({ where: { id: data.managerId }, select: { id: true } }) : true,
  ]);
  if (!dep || !loc || !sh) return { error: "The selected department, location or shift no longer exists. Reload and choose again." };
  if (!mgr) return { error: "The selected reporting manager no longer exists. Reload and choose again." };
  // One biometric ID per person, so attendance imports can't match the wrong employee.
  if (data.biometricId && (await db.user.findFirst({ where: { biometricId: data.biometricId, ...(id ? { id: { not: id } } : {}) }, select: { name: true } })))
    return { error: `Biometric ID ${data.biometricId} is already used by another employee.` };
  const sens = cleanSensitive(fd);
  if ("error" in sens) return { error: sens.error };
  const password = str(fd, "password");
  const invite = !id && fd.get("invite") === "on";
  if (!id && !invite && password.length < 8) return { error: "Set an initial password of at least 8 characters, or send an invitation instead." };
  if (password && password.length < 8) return { error: "Passwords must be at least 8 characters." };
  try {
    if (id) {
      const before = await db.user.findUniqueOrThrow({ where: { id } });
      if (before.role === "SUPER_ADMIN" && me.role !== "SUPER_ADMIN") return { error: "Only a super admin can edit a super admin." };
      const passwordHash = password ? await bcrypt.hash(password, 10) : null;
      await ensureReportingLock(db);
      // A manager change waits for any other reporting-line change and is checked for loops under that lock (ZP-33).
      const loop = await db.$transaction(async (tx) => {
        if (data.managerId && data.managerId !== before.managerId) {
          await lockReporting(tx);
          const l = await reportingLoop(tx, id, data.managerId);
          if (l) return l;
        }
        // Setting a password for someone still waiting on an invitation lets them sign in with it straight away.
        await tx.user.update({ where: { id }, data: { ...data, ...(passwordHash ? { passwordHash, ...(before.loginStatus === "INVITED" ? { loginStatus: "ENABLED", inviteToken: null, inviteExpires: null } : {}) } : {}) } });
        return null;
      }, { timeout: 15000 });
      if (loop === "loop") return { error: "That manager already reports (directly or indirectly) to this employee; this would create a reporting loop." };
      if (loop === "unverified") return { error: "That manager's reporting chain is too long to check for loops. Choose another manager." };
      if (password) await revokeAllFor(id); // a password reset ends the sessions signed in with the old password
      const sensNote = fd.get("sensitiveTouched") === "1" ? await writeSensitive(id, sens.value, fd.get("sensitiveVersion")) : "";
      const changed = (Object.keys(data) as (keyof typeof data)[]).filter((k) => k !== "modifiedBy" && String(before[k as keyof typeof before] ?? "") !== String(data[k] ?? ""));
      await audit(me, "update", "Employee", id, `${data.empCode}: ${changed.join(", ") || "no field changes"}${sensNote === "saved" ? " + identity/bank details" : sensNote === "unreadable" ? " (identity/bank details unreadable — left unchanged)" : sensNote === "stale" ? " (identity/bank details changed elsewhere — left unchanged)" : ""}`);
      if (sensNote === "unreadable" || sensNote === "stale") {
        revalidatePath("/", "layout");
        return { ok: true, message: sensNote === "unreadable"
          ? "Employee updated. Identity & bank details were NOT changed: the stored details can't be read with the server's current encryption key."
          : "Employee updated. Identity & bank details were NOT changed: they were changed by someone else after you opened this page. Reload and try again." };
      }
    } else {
      const u = await db.user.create({ data: {
        ...data, addedBy: me.name, passwordHash: await bcrypt.hash(password || randomBytes(18).toString("base64url"), 10),
        loginStatus: invite ? "INVITED" : "ENABLED",
        onboardingStatus: fd.get("startOnboarding") === "on" ? "IN_PROGRESS" : "COMPLETED",
      } });
      if (Object.keys(sens.value).length) await db.employeeSensitive.create({ data: { userId: u.id, data: encryptJson(sens.value) } });
      if (fd.get("startOnboarding") === "on") await startOnboarding(u.id, me.id);
      for (const c of await db.checklist.findMany({ where: { assignOnJoin: true } })) await assignChecklistTo(c.id, u.id, me.id);
      await audit(me, "create", "Employee", u.id, data.empCode);
      await ensureQuartersCredited({ force: true }).catch(() => 0); // the new joiner's leave for this quarter (pro rata) shows at once
      const inv = invite ? await issueInvite(u.id) : null;
      if (invite) await audit(me, "invite", "Account", u.id, u.email);
      await runWorkflows("EMPLOYEE_CREATED", { subjectId: u.id, subjectName: u.name, managerId: u.managerId, actorId: me.id, text: `${u.designation} joining ${data.joinDate.toISOString().slice(0, 10)}` });
      revalidatePath("/", "layout");
      return { ok: true, stay: !!inv, message: inv
        ? `Employee added. ${inv.emailed ? `Invitation emailed to ${inv.email}. ` : ""}Invitation link (valid 7 days): ${inv.link} (also on the employee's page: Send invite).`
        : "Employee added. Onboarding checklists were assigned." };
    }
  } catch (e) {
    const u = uniqueErr(e, "Employee ID or email already exists."); if (u) return u; throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Employee updated." };
}

/**
 * Writes identity/bank details only when that is safe: never over a stored record the current key can't read
 * (it stays byte-for-byte as it is), and never over a record that changed since the form was opened
 * (compare-and-swap on the stored value). Returns "saved", "unreadable" or "stale".
 */
async function writeSensitive(userId: string, value: Record<string, string>, version: FormDataEntryValue | null): Promise<"saved" | "unreadable" | "stale"> {
  const row = await db.employeeSensitive.findUnique({ where: { userId } });
  if (row && readStored(row.data).state === "unreadable") return "unreadable";
  if (typeof version !== "string" || version !== storedVersion(row?.data)) return "stale";
  if (!row) {
    try { await db.employeeSensitive.create({ data: { userId, data: encryptJson(value) } }); } catch (e) { if (uniqueErr(e, "")) return "stale"; throw e; }
    return "saved";
  }
  const r = await db.employeeSensitive.updateMany({ where: { userId, data: row.data }, data: { data: encryptJson(value) } });
  return r.count === 1 ? "saved" : "stale";
}

export async function upsertShift(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id");
  const data = {
    name: str(fd, "name"), start: str(fd, "start"), end: str(fd, "end"), graceMinutes: Math.max(0, Math.round(num(fd, "graceMinutes"))),
    halfDayMinutes: Math.max(0, Math.round(num(fd, "halfDayMinutes"))), saturday: str(fd, "saturday"), satEnd: str(fd, "satEnd"), sundayOff: fd.get("sundayOff") === "on",
  };
  if (!data.name || !HM.test(data.start) || !HM.test(data.end) || data.end <= data.start) return { error: "Enter a name and a valid start and end time." };
  if (data.satEnd && (!HM.test(data.satEnd) || data.satEnd <= data.start)) return { error: "Saturday end time must be after the start time." };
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

export async function runQuarterCredit(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const year = num(fd, "year"), quarter = num(fd, "quarter");
  if (!(quarter >= 1 && quarter <= 4) || !(year > 2000)) return { error: "Choose a valid quarter." };
  const n = await creditQuarter(year, quarter);
  await audit(me, "run", "QuarterCredit", "", `Q${quarter} ${year}: ${n}`);
  revalidatePath("/", "layout");
  return { ok: true, message: n ? `Credited ${n} balance(s) for Q${quarter} ${year}.` : `Q${quarter} ${year} was already credited for everyone.` };
}

/**
 * A company holiday added or removed after people applied for leave changes how many days those requests take
 * (e.g. CL 14–16 Jan becomes 2 days once 15 Jan is Pongal). Recount open and approved requests over those dates.
 */
async function recountLeaveOver(dates: string[]) {
  if (!dates.length) return 0;
  const lo = dates.reduce((a, b) => (a < b ? a : b)), hi = dates.reduce((a, b) => (a > b ? a : b));
  const reqs = await db.leaveRequest.findMany({ where: { status: { in: ["PENDING", "APPROVED"] }, fromDate: { lte: hi }, toDate: { gte: lo } }, include: { leaveType: true, user: true } });
  let changed = 0;
  for (const r of reqs) {
    if (r.leaveType.restrictedOnly || !dates.some((d) => d >= r.fromDate && d <= r.toDate)) continue;
    const days = await countLeaveDays(r.user, r.fromDate, r.toDate, r.session, parsePolicy(r.leaveType.policy).sandwich);
    if (days === r.days) continue;
    await db.$transaction(async (tx) => {
      await tx.leaveRequest.update({ where: { id: r.id }, data: { days } });
      if (r.status === "APPROVED" && r.leaveType.paid)
        await tx.leaveBalance.updateMany({ where: { userId: r.userId, leaveTypeId: r.leaveTypeId, year: Number(r.fromDate.slice(0, 4)) }, data: { used: { increment: days - r.days } } });
    });
    await notify(r.userId, "Leave recalculated for a holiday change", `${r.leaveType.name} ${r.fromDate}${r.toDate !== r.fromDate ? ` – ${r.toDate}` : ""} now takes ${days} day(s) instead of ${r.days}.`, "/leave");
    changed++;
  }
  return changed;
}

export async function addHoliday(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const date = str(fd, "date"), name = str(fd, "name");
  if (!isDate(date) || !name) return { error: "Date and name are required." };
  const cls = str(fd, "classification");
  const data = { date, name: name.slice(0, 120), classification: cls === "RESTRICTED" || cls === "WORKING" ? cls : "HOLIDAY", locationId: str(fd, "locationId") || null };
  const clash = await locationClash(date, data.name, data.locationId);
  if (clash) return { error: clash };
  if (data.classification === "RESTRICTED") await ensureRestrictedType(db);
  await db.holiday.upsert({ where: { date_name: { date, name: data.name } }, create: data, update: data });
  const n = await recountLeaveOver([date]);
  await audit(me, "create", "Holiday", date, `${name} (${data.classification})`);
  revalidatePath("/", "layout");
  return { ok: true, message: `Holiday saved.${n ? ` ${n} leave request(s) recalculated.` : ""}` };
}

/** A holiday with this date and name already belongs to another location (or to all locations): saving would move it
 *  away from that location, so it is refused. Returns the reason, or "". Same location = a normal update. */
async function locationClash(date: string, name: string, locationId: string | null) {
  const h = await db.holiday.findUnique({ where: { date_name: { date, name } }, include: { location: true } });
  if (!h || h.locationId === locationId) return "";
  return `${name} on ${date} is already set for ${h.location?.name ?? "all locations"}. Edit that entry, or give this one a distinct name (for example "${name} (location)").`;
}

async function saveHolidays(rows: { date: string; name: string; classification: string }[], locationId: string | null) {
  const skipped: string[] = [], saved: typeof rows = [];
  for (const r of rows) { const c = await locationClash(r.date, r.name, locationId); if (c) skipped.push(c); else saved.push(r); }
  if (saved.some((r) => r.classification === "RESTRICTED")) await ensureRestrictedType(db);
  for (const r of saved) {
    const data = { ...r, locationId };
    await db.holiday.upsert({ where: { date_name: { date: r.date, name: r.name } }, create: data, update: data });
  }
  return { n: await recountLeaveOver(saved.filter((r) => r.classification !== "RESTRICTED").map((r) => r.date)), saved, skipped };
}

export async function importHolidays(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const { rows, bad } = parseHolidayLines(str(fd, "lines"));
  if (!rows.length) return { error: bad.length ? `Couldn't read: ${bad.slice(0, 3).join(" · ")}` : "Paste at least one holiday." };
  const { n, saved, skipped } = await saveHolidays(rows, str(fd, "locationId") || null);
  await audit(me, "import", "Holiday", "", `${saved.length} rows${skipped.length ? `, ${skipped.length} refused (other location)` : ""}`);
  revalidatePath("/", "layout");
  const ch = saved.filter((r) => r.classification === "HOLIDAY").length;
  const msg = `Saved ${saved.length} holiday(s): ${ch} company, ${saved.length - ch} restricted.${bad.length ? ` Skipped ${bad.length} line(s) that weren't dates.` : ""}${n ? ` ${n} leave request(s) recalculated.` : ""}`;
  // Rows that would have moved another location's holiday are not saved; say which, so nothing is lost silently.
  return skipped.length ? { error: `${msg} Not saved (${skipped.length}): ${skipped.slice(0, 3).join(" ")}${skipped.length > 3 ? " …" : ""}` } : { ok: true, message: msg };
}

/** Edit one holiday. Changing a booked restricted holiday's date or kind is refused; company-holiday changes recount leave. */
export async function updateHoliday(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id"), date = str(fd, "date"), name = str(fd, "name");
  const h = await db.holiday.findUnique({ where: { id } });
  if (!h) return { error: "That holiday no longer exists." };
  if (!isDate(date) || !name) return { error: "Date and name are required." };
  const cls = str(fd, "classification");
  const classification = h.classification === "WORKING" ? "WORKING" : cls === "RESTRICTED" ? "RESTRICTED" : "HOLIDAY";
  if (h.classification === "RESTRICTED" && (date !== h.date || classification !== "RESTRICTED")) {
    const taken = await bookedRestricted(h.date);
    if (taken) return { error: `${taken} restricted-holiday request(s) are booked on ${h.name}. Reject or cancel them before changing its date or kind.` };
  }
  const clash = await db.holiday.findFirst({ where: { date, name, id: { not: id } } });
  if (clash) return { error: `${name} on ${date} already exists.` };
  if (classification === "RESTRICTED") await ensureRestrictedType(db);
  await db.holiday.update({ where: { id }, data: { date, name: name.slice(0, 120), classification, locationId: str(fd, "locationId") || null } });
  const n = await recountLeaveOver([...new Set([h.date, date])]);
  await audit(me, "update", "Holiday", id, `${h.date} ${h.name} → ${date} ${name} (${classification})`);
  revalidatePath("/", "layout");
  return { ok: true, message: `Holiday updated.${n ? ` ${n} leave request(s) recalculated.` : ""}` };
}

async function bookedRestricted(date: string) {
  return db.leaveRequest.count({ where: { fromDate: date, status: { in: ["PENDING", "APPROVED"] }, leaveType: { restrictedOnly: true } } });
}

/** Copy last year's list into an empty year (same day and month). HR then corrects festival dates that move. */
export async function copyHolidays(year: number, working: boolean) {
  const me = await requireAdmin();
  if (!Number.isInteger(year) || year < 1900 || year > 2200) return { error: "Choose a valid year." };
  const where = (y: number) => ({ date: { startsWith: String(y) }, classification: working ? "WORKING" : { in: ["HOLIDAY", "RESTRICTED"] } });
  if (await db.holiday.count({ where: where(year) })) return { error: `${year} already has entries. Clear it first or add the missing ones.` };
  const prev = await db.holiday.findMany({ where: where(year - 1) });
  if (!prev.length) return { error: `${year - 1} has nothing to copy.` };
  const rows = prev.filter((h) => !(h.date.slice(5) === "02-29" && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))))
    .map((h) => ({ date: `${year}${h.date.slice(4)}`, name: h.name, classification: h.classification }));
  if (rows.some((r) => r.classification === "RESTRICTED")) await ensureRestrictedType(db);
  for (const r of rows) {
    const loc = prev.find((p) => p.name === r.name && p.date.slice(4) === r.date.slice(4))?.locationId ?? null;
    await db.holiday.upsert({ where: { date_name: { date: r.date, name: r.name } }, create: { ...r, locationId: loc }, update: {} });
  }
  await recountLeaveOver(rows.filter((r) => r.classification === "HOLIDAY").map((r) => r.date));
  await audit(me, "import", "Holiday", String(year), `copied ${rows.length} from ${year - 1}`);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Remove every entry of a year (holidays page or exceptional working days page). Booked restricted holidays block it. */
export async function clearHolidays(year: number, working: boolean) {
  const me = await requireAdmin();
  const list = await db.holiday.findMany({ where: { date: { startsWith: String(year) }, classification: working ? "WORKING" : { in: ["HOLIDAY", "RESTRICTED"] } } });
  for (const h of list.filter((x) => x.classification === "RESTRICTED")) {
    const taken = await bookedRestricted(h.date);
    if (taken) return { error: `${taken} restricted-holiday request(s) are booked on ${h.name} (${h.date}). Reject or cancel them first.` };
  }
  await db.holiday.deleteMany({ where: { id: { in: list.map((h) => h.id) } } });
  await recountLeaveOver(list.filter((h) => h.classification !== "RESTRICTED").map((h) => h.date));
  await audit(me, "delete", "Holiday", String(year), `${list.length} entries`);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteHoliday(id: string) {
  await requireAdmin();
  const h = await db.holiday.findUnique({ where: { id } });
  if (!h) return;
  if (h.classification === "RESTRICTED") {
    const taken = await bookedRestricted(h.date);
    if (taken) return { error: `${taken} restricted-holiday request(s) are booked on ${h.name}. Reject or cancel them first.` };
  }
  await db.holiday.delete({ where: { id } });
  if (h.classification !== "RESTRICTED") await recountLeaveOver([h.date]);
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

export async function upsertJob(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const id = str(fd, "id");
  const data = {
    name: str(fd, "name"), departmentId: str(fd, "departmentId"), assigneeIds: fd.getAll("assigneeIds").map(String).join(","),
    hours: num(fd, "hours") || 0, ratePerHour: num(fd, "ratePerHour") || 0, status: str(fd, "status") || "IN_PROGRESS",
    startDate: str(fd, "startDate") || null, endDate: str(fd, "endDate") || null,
  };
  if (!data.name || !data.departmentId) return { error: "Job name and department are required." };
  if (id) await db.job.update({ where: { id }, data }); else await db.job.create({ data });
  revalidatePath("/", "layout");
  return { ok: true, message: "Job saved." };
}

export async function addDepartment(_: Result, fd: FormData): Promise<Result> {
  await requireAdmin();
  const id = str(fd, "id");
  const data = { name: str(fd, "name"), email: str(fd, "email"), headId: str(fd, "headId") || null, parentId: str(fd, "parentId") || null, color: /^#[0-9a-f]{6}$/i.test(str(fd, "color")) ? str(fd, "color") : "#FF7F00" };
  if (!data.name) return { error: "Department name is required." };
  if (id && data.parentId === id) return { error: "A department can't be its own parent." };
  if (data.parentId && !(await db.department.findUnique({ where: { id: data.parentId }, select: { id: true } }))) return { error: "The selected parent department no longer exists." };
  try {
    // A parent change is checked for loops in the department tree under the reporting-line lock (ZP-33).
    await ensureReportingLock(db);
    const loop = await db.$transaction(async (tx) => {
      if (id && data.parentId) { await lockReporting(tx); if (await departmentLoop(tx, id, data.parentId)) return true; }
      if (id) await tx.department.update({ where: { id }, data }); else await tx.department.create({ data });
      return false;
    });
    if (loop) return { error: "That parent is already under this department; this would create a loop in the department tree." };
  }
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
  }).catch(async (e) => { await discardNew(key); throw e; }); // no file left behind without its record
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
  // Read-modify-write under a row lock, so simultaneous toggles don't overwrite each other.
  const list = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM ExitRequest WHERE id = ${id} FOR UPDATE`;
    const ex = await tx.exitRequest.findUniqueOrThrow({ where: { id } });
    const l = JSON.parse(ex.checklist) as { item: string; done: boolean }[];
    if (l[index]) l[index].done = !l[index].done;
    await tx.exitRequest.update({ where: { id }, data: { checklist: JSON.stringify(l) } });
    return l;
  });
  await audit(me, "update", "ExitChecklist", id, list[index]?.item);
  revalidatePath("/operations/offboarding");
}
export async function completeExit(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id");
  const ex = await db.exitRequest.findUniqueOrThrow({ where: { id } });
  if (ex.status !== "APPROVED") return { error: "Only approved resignations can be completed." };
  const list = JSON.parse(ex.checklist) as { done: boolean }[];
  if (list.some((i) => !i.done)) return { error: "Finish every checklist item first." };
  if (parseClearances(ex.clearances).some((c) => !c.done)) return { error: "Every department must give clearance first (Offboarding → Clearances)." };
  const notes = str(fd, "exitInterview").slice(0, 3000);
  const details = { ...parseExitDetails(ex.exitInterview), ...(notes ? { notes } : {}) };
  // Exit status and account deactivation together; only if the exit is still approved (not completed or withdrawn meanwhile).
  const ok = await db.$transaction(async (tx) => {
    const n = await tx.exitRequest.updateMany({ where: { id, status: "APPROVED" }, data: { status: "COMPLETED", exitInterview: JSON.stringify(details) } });
    if (!n.count) return false;
    await tx.user.update({ where: { id: ex.userId }, data: { active: false } });
    return true;
  });
  if (!ok) return { error: "This exit was just changed by someone else. Refresh and try again." };
  await revokeAllFor(ex.userId); // reactivating the account later must not revive old sessions
  await audit(me, "complete", "ExitRequest", id);
  revalidatePath("/", "layout");
  return { ok: true, message: "Exit completed and the account deactivated." };
}
/** Reconsider an approved resignation: the employee stays and the exit is withdrawn. */
export async function retainEmployee(id: string) {
  const me = await requireAdmin();
  const ex = await db.exitRequest.findUniqueOrThrow({ where: { id } });
  if (ex.status !== "APPROVED") return { error: "Only an approved resignation can be reconsidered." };
  const ok = await db.$transaction(async (tx) => {
    const n = await tx.exitRequest.updateMany({ where: { id, status: "APPROVED" }, data: { status: "WITHDRAWN", remark: "Retained after reconsideration" } });
    if (!n.count) return false;
    await tx.user.update({ where: { id: ex.userId }, data: { exitDate: null } });
    return true;
  });
  if (!ok) return { error: "This exit was just changed by someone else. Refresh and try again." };
  await notify(ex.userId, "Your resignation was withdrawn", "HR has retained you after reconsideration.", "/offboarding");
  await audit(me, "retain", "ExitRequest", id);
  revalidatePath("/", "layout");
  return { ok: true };
}
