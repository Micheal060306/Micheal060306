import type { Shift } from "@prisma/client";
import { db } from "./db";
import { eachDay, hmToMin, weekday } from "./time";

export const DEFAULT_SHIFT = { name: "General", start: "10:00", end: "18:30", graceMinutes: 15, halfDayMinutes: 270, saturday: "HALF", sundayOff: true };
export type ShiftLike = Pick<Shift, "name" | "start" | "end" | "graceMinutes" | "halfDayMinutes" | "saturday" | "sundayOff">;

export async function shiftFor(user: { shiftId: string | null }): Promise<ShiftLike> {
  if (user.shiftId) {
    const s = await db.shift.findUnique({ where: { id: user.shiftId } });
    if (s) return s;
  }
  return (await db.shift.findFirst({ orderBy: { name: "asc" } })) ?? DEFAULT_SHIFT;
}

export const shiftMinutes = (s: ShiftLike) => hmToMin(s.end) - hmToMin(s.start);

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

export async function holidaysBetween(from: string, to: string, locationId: string | null) {
  return db.holiday.findMany({
    where: { date: { gte: from, lte: to }, classification: "HOLIDAY", OR: [{ locationId: null }, ...(locationId ? [{ locationId }] : [])] },
    orderBy: { date: "asc" },
  });
}

/** Expected working minutes for each date (0 for weekly-offs and holidays) */
export async function expectedByDay(from: string, to: string, shift: ShiftLike, locationId: string | null) {
  const hol = new Set((await holidaysBetween(from, to, locationId)).map((h) => h.date));
  const full = shiftMinutes(shift);
  return eachDay(from, to).map((d) => ({ date: d, weight: hol.has(d) ? 0 : dayWeight(d, shift), holiday: hol.has(d), minutes: hol.has(d) ? 0 : Math.round(dayWeight(d, shift) * full) }));
}
