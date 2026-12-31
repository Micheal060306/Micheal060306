import type { Shift } from "@prisma/client";
import { db, type Db } from "./db";
import { eachDay, hmToMin, weekday } from "./time";

export const DEFAULT_SHIFT = { name: "General", start: "10:00", end: "19:00", graceMinutes: 15, halfDayMinutes: 270, saturday: "FULL", satEnd: "15:00", sundayOff: true };
export type ShiftLike = Pick<Shift, "name" | "start" | "end" | "graceMinutes" | "halfDayMinutes" | "saturday" | "sundayOff"> & { satEnd?: string };

export async function shiftFor(user: { shiftId: string | null }, c: Db = db): Promise<ShiftLike> {
  if (user.shiftId) {
    const s = await c.shift.findUnique({ where: { id: user.shiftId } });
    if (s) return s;
  }
  return (await db.shift.findFirst({ orderBy: { name: "asc" } })) ?? DEFAULT_SHIFT;
}

export const shiftMinutes = (s: ShiftLike) => hmToMin(s.end) - hmToMin(s.start);
/** The shift's end time on a given date (Saturdays can end earlier). */
export const endOn = (date: string, s: ShiftLike) => (weekday(date) === 6 && s.satEnd ? s.satEnd : s.end);
/** Minutes that must be worked on a date: the full shift (shorter on Saturdays, half on a half-day Saturday). */
export function requiredMinutes(date: string, s: ShiftLike) {
  const full = hmToMin(endOn(date, s)) - hmToMin(s.start);
  const w = dayWeight(date, s);
  return Math.round(full * (w === 0.5 ? 0.5 : 1));
}

/** 1 = full working day, 0.5 = half day ("0.5 Weekend"), 0 = weekly off */
export function dayWeight(date: string, s: ShiftLike) {
  const wd = weekday(date);
  if (wd === 0) return s.sundayOff ? 0 : 1;
  if (wd !== 6) return 1;
  if (s.saturday === "FULL") return 1;
  if (s.saturday === "HALF") return 0.5;
  if (s.saturday === "OFF") return 0;
  const nth = Math.ceil(Number(date.slice(8, 10)) / 7); // ALT: 2nd & 4th Saturdays off
  return nth === 2 || nth === 4 ? 0 : 1;
}

export async function holidaysBetween(from: string, to: string, locationId: string | null, c: Db = db) {
  return c.holiday.findMany({
    where: { date: { gte: from, lte: to }, classification: "HOLIDAY", OR: [{ locationId: null }, ...(locationId ? [{ locationId }] : [])] },
    orderBy: { date: "asc" },
  });
}

/** Exceptional working days: weekly-offs the organisation works on (Holiday rows with classification WORKING). */
export async function workingDaysBetween(from: string, to: string, locationId: string | null, c: Db = db) {
  const rows = await c.holiday.findMany({ where: { date: { gte: from, lte: to }, classification: "WORKING", OR: [{ locationId: null }, ...(locationId ? [{ locationId }] : [])] } });
  return new Set(rows.map((r) => r.date));
}

/** Expected working minutes for each date (0 for weekly-offs and holidays) */
export async function expectedByDay(from: string, to: string, shift: ShiftLike, locationId: string | null) {
  const hol = new Set((await holidaysBetween(from, to, locationId)).map((h) => h.date));
  const work = await workingDaysBetween(from, to, locationId);
  const full = shiftMinutes(shift);
  const w = (d: string) => (hol.has(d) ? 0 : work.has(d) ? 1 : dayWeight(d, shift));
  return eachDay(from, to).map((d) => ({ date: d, weight: w(d), holiday: hol.has(d), minutes: Math.round(w(d) * full) }));
}
