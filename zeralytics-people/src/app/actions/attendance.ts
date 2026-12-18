"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { distanceM } from "@/lib/geo";
import { getSettings } from "@/lib/settings";
import { saveSelfie } from "@/lib/storage";
import { dateKey, hmToMin, minutesOfDay } from "@/lib/time";

type Loc = { lat: number; lng: number; accuracy: number };
export type PlanRow = { startTime: string; endTime: string; projectId: string | null; task: string };

function validLoc(l: Loc) {
  return Number.isFinite(l.lat) && Number.isFinite(l.lng) && Math.abs(l.lat) <= 90 && Math.abs(l.lng) <= 180;
}
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

async function fence(user: { allowRemote: boolean; office: { lat: number; lng: number; radiusM: number } | null }, l: Loc) {
  if (!user.office) return { distance: null as number | null, inFence: true };
  const d = distanceM(l.lat, l.lng, user.office.lat, user.office.lng);
  // Give the benefit of GPS accuracy (capped) so a weak indoor fix is not rejected unfairly.
  const inFence = d - Math.min(l.accuracy || 0, 100) <= user.office.radiusM;
  return { distance: Math.round(d), inFence: inFence || user.allowRemote };
}

export async function checkIn(input: { selfie: string; loc: Loc; plan: PlanRow[] }) {
  const user = await requireUser();
  const today = dateKey();
  if (!input.selfie) return { error: "A selfie is required to check in." };
  if (!validLoc(input.loc)) return { error: "Location is required to check in." };
  const plan = input.plan.filter((p) => p.task.trim());
  if (plan.length === 0) return { error: "Add at least one task to today's timesheet plan." };
  for (const p of plan) {
    if (!HM.test(p.startTime) || !HM.test(p.endTime) || p.endTime <= p.startTime)
      return { error: `Invalid time range ${p.startTime}–${p.endTime}` };
  }
  if (await db.attendance.findUnique({ where: { userId_date: { userId: user.id, date: today } } }))
    return { error: "You have already checked in today." };

  const s = await getSettings();
  const f = await fence(user, input.loc);
  if (!f.inFence && s.geofenceMode === "block")
    return { error: `You are ${f.distance} m from ${user.office?.name}. Check-in is only allowed inside the office geofence.` };

  const now = new Date();
  const late = minutesOfDay(now) > hmToMin(s.shiftStart) + Number(s.graceMinutes);
  const selfieKey = await saveSelfie(input.selfie, user.id, today);
  const ua = (await headers()).get("user-agent") || "";

  const att = await db.attendance.create({
    data: {
      userId: user.id, date: today, checkInAt: now, checkInSelfie: selfieKey,
      checkInLat: input.loc.lat, checkInLng: input.loc.lng, checkInAccuracy: input.loc.accuracy,
      checkInDistanceM: f.distance, checkInInFence: f.inFence, checkInDevice: ua.slice(0, 250),
      status: late ? "LATE" : "PRESENT",
    },
  });
  await db.timesheetEntry.createMany({
    data: plan.map((p) => ({
      userId: user.id, date: today, attendanceId: att.id, startTime: p.startTime, endTime: p.endTime,
      projectId: p.projectId || null, task: p.task.trim().slice(0, 500),
    })),
  });
  revalidatePath("/", "layout");
  return { ok: true, inFence: f.inFence, distance: f.distance, late };
}

export async function checkOut(input: {
  selfie: string; loc: Loc; updates: { id: string; status: string; remark: string }[];
}) {
  const user = await requireUser();
  const today = dateKey();
  const att = await db.attendance.findUnique({ where: { userId_date: { userId: user.id, date: today } } });
  if (!att) return { error: "You have not checked in today." };
  if (att.checkOutAt) return { error: "You have already checked out today." };
  if (!input.selfie) return { error: "A selfie is required to check out." };
  if (!validLoc(input.loc)) return { error: "Location is required to check out." };

  const s = await getSettings();
  const f = await fence(user, input.loc);
  const now = new Date();
  const worked = Math.round((now.getTime() - att.checkInAt.getTime()) / 60000);
  const selfieKey = await saveSelfie(input.selfie, user.id, today);
  const status = worked < Number(s.halfDayMinutes) ? "HALF_DAY" : att.status;

  await db.attendance.update({
    where: { id: att.id },
    data: {
      checkOutAt: now, checkOutSelfie: selfieKey, checkOutLat: input.loc.lat, checkOutLng: input.loc.lng,
      checkOutAccuracy: input.loc.accuracy, checkOutDistanceM: f.distance, checkOutInFence: f.inFence,
      workMinutes: worked, status,
    },
  });
  const allowed = new Set(["DONE", "PARTIAL", "NOT_DONE", "PLANNED"]);
  for (const u of input.updates) {
    if (!allowed.has(u.status)) continue;
    await db.timesheetEntry.updateMany({
      where: { id: u.id, userId: user.id },
      data: { status: u.status, remark: (u.remark || "").slice(0, 500) },
    });
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveTimesheetEntry(input: {
  id?: string; date: string; startTime: string; endTime: string; projectId: string | null; task: string; status: string; remark: string;
}) {
  const user = await requireUser();
  if (!HM.test(input.startTime) || !HM.test(input.endTime) || input.endTime <= input.startTime)
    return { error: "End time must be after start time." };
  if (!input.task.trim()) return { error: "Task description is required." };
  if (input.date > dateKey()) return { error: "You can't log time for a future date." };
  const data = {
    date: input.date, startTime: input.startTime, endTime: input.endTime, projectId: input.projectId || null,
    task: input.task.trim().slice(0, 500), status: input.status, remark: input.remark.slice(0, 500),
  };
  if (input.id) await db.timesheetEntry.updateMany({ where: { id: input.id, userId: user.id }, data });
  else await db.timesheetEntry.create({ data: { ...data, userId: user.id } });
  revalidatePath("/timesheets");
  return { ok: true };
}

export async function deleteTimesheetEntry(id: string) {
  const user = await requireUser();
  await db.timesheetEntry.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/timesheets");
  return { ok: true };
}
