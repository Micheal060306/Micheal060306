"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { distanceM } from "@/lib/geo";
import { getSettings } from "@/lib/settings";
import { shiftFor } from "@/lib/shift";
import { saveDataUrl } from "@/lib/storage";
import { dateKey, fmtDate, hmToMin, minToHm, minutesOfDay } from "@/lib/time";
import { audit, notifyApprover } from "@/lib/notify";
import type { Result } from "./types";
import { isDate } from "@/lib/time";

type Loc = { lat: number; lng: number; accuracy: number };
/** Location is for reference only: check-in/out never fails for lack of it; we keep the reason instead. */
type LocInput = { loc: Loc | null; locNote?: string };
export type PlanRow = { startTime: string; endTime: string; projectId: string | null; task: string };

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const D = { test: (s: string) => isDate(s) }; // strict: real calendar dates only
const validLoc = (l: Loc | null): l is Loc => !!l && Number.isFinite(l.lat) && Number.isFinite(l.lng) && Math.abs(l.lat) <= 90 && Math.abs(l.lng) <= 180;
function locFields(input: LocInput, office: { lat: number | null; lng: number | null } | null) {
  const l = validLoc(input.loc) ? input.loc : null;
  return {
    lat: l?.lat ?? null, lng: l?.lng ?? null,
    accuracy: l && Number.isFinite(l.accuracy) ? Math.round(l.accuracy) : null,
    distance: l ? distanceFrom(office, l) : null,
    note: l ? null : String(input.locNote || "Location not available").slice(0, 160),
  };
}

/** Distance from the employee's work location, for reference only. */
function distanceFrom(loc: { lat: number | null; lng: number | null } | null, l: Loc) {
  return loc?.lat != null && loc.lng != null ? Math.round(distanceM(l.lat, l.lng, loc.lat, loc.lng)) : null;
}

export async function checkIn(input: { selfie: string; plan: PlanRow[] } & LocInput) {
  const user = await requireUser();
  const today = dateKey();
  if (!input.selfie) return { error: "A selfie is required to check in." };
  const plan = input.plan.filter((p) => p.task.trim());
  if (plan.length === 0) return { error: "Add at least one task to today's plan." };
  for (const p of plan) if (!HM.test(p.startTime) || !HM.test(p.endTime) || p.endTime <= p.startTime) return { error: `Invalid time range ${p.startTime}–${p.endTime}` };
  if (await db.attendance.findUnique({ where: { userId_date: { userId: user.id, date: today } } })) return { error: "You have already checked in today." };
  const cfg = await getSettings();
  if (cfg.blockCheckinOnLeave === "1") {
    const onLeave = await db.leaveRequest.findFirst({ where: { userId: user.id, status: "APPROVED", session: "FULL", fromDate: { lte: today }, toDate: { gte: today } } });
    if (onLeave) return { error: "You're on approved full-day leave today. Cancel the leave first to check in." };
  }

  const shift = await shiftFor(user);
  const now = new Date();
  // On approved first-half leave the day starts at mid-shift, so arriving then isn't late.
  const firstHalfOff = await db.leaveRequest.findFirst({ where: { userId: user.id, status: "APPROVED", session: "FIRST_HALF", fromDate: today } });
  const late = !firstHalfOff && minutesOfDay(now) > hmToMin(shift.start) + shift.graceMinutes;
  const ua = (await headers()).get("user-agent") || "";
  const att = await db.attendance.create({
    data: {
      userId: user.id, date: today, checkInAt: now, checkInSelfie: await saveDataUrl(input.selfie, `selfies/${today}`, user.id),
      ...(({ lat, lng, accuracy, distance, note }) => ({ checkInLat: lat, checkInLng: lng, checkInAccuracy: accuracy, checkInDistanceM: distance, checkInLocNote: note }))(locFields(input, user.location)),
      source: /Mobi|Android|iPhone/i.test(ua) ? "MOBILE" : "WEB", status: late ? "LATE" : "PRESENT",
    },
  }).catch((e) => { if (String(e).includes("Unique")) return null; throw e; }); // a second tap from another tab or a slow network
  if (!att) return { error: "You have already checked in today." };
  await db.timeLog.createMany({
    data: plan.map((p) => ({
      userId: user.id, date: today, startTime: p.startTime, endTime: p.endTime, minutes: hmToMin(p.endTime) - hmToMin(p.startTime),
      projectId: p.projectId || null, task: p.task.trim().slice(0, 500), planned: true, status: "PLANNED",
    })),
  });
  void att;
  revalidatePath("/", "layout");
  return { ok: true, late };
}

export async function checkOut(input: { selfie: string; note: string; updates: { id: string; status: string; remark: string }[] } & LocInput) {
  const user = await requireUser();
  const today = dateKey();
  const att = await db.attendance.findUnique({ where: { userId_date: { userId: user.id, date: today } } });
  if (!att) return { error: "You have not checked in today." };
  if (att.checkOutAt) return { error: "You have already checked out today." };
  if (!input.selfie) return { error: "A selfie is required to check out." };
  const shift = await shiftFor(user);
  const now = new Date();
  const worked = Math.round((now.getTime() - att.checkInAt.getTime()) / 60000);
  const done = await db.attendance.updateMany({
    where: { id: att.id, checkOutAt: null },
    data: {
      checkOutAt: now, checkOutSelfie: await saveDataUrl(input.selfie, `selfies/${today}`, user.id),
      ...(({ lat, lng, accuracy, distance, note }) => ({ checkOutLat: lat, checkOutLng: lng, checkOutAccuracy: accuracy, checkOutDistanceM: distance, checkOutLocNote: note }))(locFields(input, user.location)),
      checkOutNote: (input.note || "").slice(0, 500), workMinutes: worked, status: worked < shift.halfDayMinutes ? "HALF_DAY" : att.status,
    },
  });
  if (!done.count) return { error: "You have already checked out today." };
  const allowed = new Set(["DONE", "PARTIAL", "NOT_DONE", "PLANNED"]);
  for (const u of input.updates) {
    if (allowed.has(u.status)) await db.timeLog.updateMany({ where: { id: u.id, userId: user.id, timesheetId: null }, data: { status: u.status, remark: (u.remark || "").slice(0, 500) } });
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

// ───── Regularization ─────
export async function requestRegularization(_: Result, fd: FormData): Promise<Result> {
  const user = await requireUser();
  const date = String(fd.get("date") || ""), inTime = String(fd.get("inTime") || ""), outTime = String(fd.get("outTime") || "");
  const reason = String(fd.get("reason") || "").trim();
  if (!D.test(date) || date > dateKey()) return { error: "Pick a past or current date." };
  const cfg = await getSettings();
  if (cfg.regularizationEnabled !== "1") return { error: "Regularization is turned off by HR." };
  const win = Number(cfg.regularizationWindowDays) || 0;
  if (win > 0 && (Date.parse(dateKey()) - Date.parse(date)) / 86400000 > win) return { error: `Regularization is allowed only for the last ${win} days.` };
  if (!HM.test(inTime) || !HM.test(outTime) || outTime <= inTime) return { error: "Enter a valid check-in and check-out time." };
  if (!reason) return { error: "Please give a reason." };
  if (await db.regularization.findFirst({ where: { userId: user.id, date, status: "PENDING" } })) return { error: "A request for this date is already pending." };
  const r = await db.regularization.create({ data: { userId: user.id, date, inTime, outTime, reason: reason.slice(0, 500) } });
  await notifyApprover(user, `${user.name} requested attendance regularization`, `${date}: ${inTime}–${outTime}`);
  await audit(user, "create", "Regularization", r.id);
  revalidatePath("/attendance/regularization");
  return { ok: true, message: "Regularization request submitted." };
}

// ───── Hourly permission ─────
export async function requestPermission(_: Result, fd: FormData): Promise<Result> {
  const user = await requireUser();
  const date = String(fd.get("date") || ""), fromTime = String(fd.get("fromTime") || ""), toTime = String(fd.get("toTime") || "");
  const reason = String(fd.get("reason") || "").trim();
  if (!D.test(date)) return { error: "Pick a date." };
  if (!HM.test(fromTime) || !HM.test(toTime) || toTime <= fromTime) return { error: "Enter a valid time range." };
  if (!reason) return { error: "Please give a reason." };
  const minutes = hmToMin(toTime) - hmToMin(fromTime);
  const s = await getSettings();
  if (s.permissionEnabled !== "1") return { error: "Hourly permission is turned off by HR." };
  const limit = Number(s.permissionLimitMinutes);
  const month = date.slice(0, 7);
  const usedMin = (await db.hourlyPermission.aggregate({ where: { userId: user.id, date: { startsWith: month }, status: { in: ["PENDING", "APPROVED"] } }, _sum: { minutes: true } }))._sum.minutes ?? 0;
  if (limit > 0 && usedMin + minutes > limit) return { error: `Monthly permission limit is ${minToHm(limit)} h. You have ${minToHm(Math.max(0, limit - usedMin))} h left in ${month}.` };
  const r = await db.hourlyPermission.create({ data: { userId: user.id, date, fromTime, toTime, minutes, reason: reason.slice(0, 500) } });
  await notifyApprover(user, `${user.name} requested hourly permission`, `${date}: ${fromTime}–${toTime}`);
  await audit(user, "create", "HourlyPermission", r.id);
  revalidatePath("/attendance/permission");
  return { ok: true, message: "Permission request submitted." };
}

// ───── Time logs ─────
export async function saveTimeLog(input: {
  id?: string; date: string; startTime: string; endTime: string; hours?: number; projectId: string | null; jobId: string | null; task: string; billable: boolean; status?: string; remark?: string;
}) {
  const user = await requireUser();
  if (!D.test(input.date) || input.date > dateKey()) return { error: "You can't log time for a future date." };
  if (!input.task.trim()) return { error: "Describe what you worked on." };
  let minutes = 0;
  if (input.startTime || input.endTime) {
    if (!HM.test(input.startTime) || !HM.test(input.endTime) || input.endTime <= input.startTime) return { error: "End time must be after start time." };
    minutes = hmToMin(input.endTime) - hmToMin(input.startTime);
  } else {
    minutes = Math.round((input.hours ?? 0) * 60);
    if (minutes <= 0 || minutes > 24 * 60) return { error: "Enter hours worked." };
  }
  const data = {
    date: input.date, startTime: input.startTime, endTime: input.endTime, minutes, projectId: input.projectId || null, jobId: input.jobId || null,
    task: input.task.trim().slice(0, 500), billable: input.billable, status: input.status ?? "DONE", remark: (input.remark ?? "").slice(0, 500),
  };
  if (input.id) {
    const n = await db.timeLog.updateMany({ where: { id: input.id, userId: user.id, timesheetId: null }, data });
    if (!n.count) return { error: "This log is already submitted in a timesheet." };
  } else await db.timeLog.create({ data: { ...data, userId: user.id } });
  revalidatePath("/time");
  return { ok: true };
}

export async function deleteTimeLog(id: string) {
  const user = await requireUser();
  await db.timeLog.deleteMany({ where: { id, userId: user.id, timesheetId: null } });
  revalidatePath("/time");
  return { ok: true };
}

export async function startTimer(input: { projectId: string | null; jobId: string | null; task: string; billable: boolean }) {
  const user = await requireUser();
  if (await db.timeLog.findFirst({ where: { userId: user.id, timerStartedAt: { not: null } } })) return { error: "A timer is already running." };
  const now = new Date();
  await db.timeLog.create({
    data: { userId: user.id, date: dateKey(now), startTime: minToHm(minutesOfDay(now)), timerStartedAt: now, projectId: input.projectId || null, jobId: input.jobId || null, task: input.task.trim() || "Untitled work", billable: input.billable },
  });
  revalidatePath("/time");
  return { ok: true };
}

export async function stopTimer() {
  const user = await requireUser();
  const log = await db.timeLog.findFirst({ where: { userId: user.id, timerStartedAt: { not: null } } });
  if (!log) return { error: "No timer is running." };
  const now = new Date();
  const minutes = Math.max(1, Math.round((now.getTime() - log.timerStartedAt!.getTime()) / 60000));
  await db.timeLog.update({ where: { id: log.id }, data: { timerStartedAt: null, minutes, endTime: minToHm(Math.min(23 * 60 + 59, hmToMin(log.startTime) + minutes)) } });
  revalidatePath("/time");
  return { ok: true };
}

export async function submitTimesheet(_: Result, fd: FormData): Promise<Result> {
  const user = await requireUser();
  const fromDate = String(fd.get("fromDate") || ""), toDate = String(fd.get("toDate") || "");
  if (!D.test(fromDate) || !D.test(toDate) || toDate < fromDate) return { error: "Choose a valid period." };
  const logs = await db.timeLog.findMany({ where: { userId: user.id, date: { gte: fromDate, lte: toDate }, timesheetId: null, timerStartedAt: null } });
  if (!logs.length) return { error: "No unsubmitted time logs in this period." };
  const minutes = logs.reduce((a, l) => a + l.minutes, 0);
  const ts = await db.timesheet.create({ data: { userId: user.id, name: String(fd.get("name") || `Timesheet ${fmtDate(fromDate, { day: "numeric", month: "short" })} – ${fmtDate(toDate)}`).slice(0, 120), fromDate, toDate, minutes } });
  // Claim only logs that are still free (a double submit must not leave an empty timesheet behind).
  const n = await db.timeLog.updateMany({ where: { id: { in: logs.map((l) => l.id) }, timesheetId: null }, data: { timesheetId: ts.id } });
  if (n.count !== logs.length) {
    await db.timeLog.updateMany({ where: { timesheetId: ts.id }, data: { timesheetId: null } });
    await db.timesheet.delete({ where: { id: ts.id } });
    return { error: "These logs were just submitted. Refresh to see the timesheet." };
  }
  await notifyApprover(user, `${user.name} submitted a timesheet`, ts.name);
  revalidatePath("/time");
  return { ok: true, message: `Timesheet submitted with ${logs.length} log(s).` };
}
