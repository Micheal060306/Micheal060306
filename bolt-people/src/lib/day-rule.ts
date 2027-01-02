import { db, type Db } from "./db";
import { getSettings } from "./settings";
import { dayWeight, holidaysBetween, requiredMinutes, shiftFor, workingDaysBetween, type ShiftLike } from "./shift";
import { fmtHm, hmToMin, minutesOfDay } from "./time";

/**
 * Attendance status for one day, from check-in / check-out.
 * Strict hours (default): the full shift must be worked (9 h on weekdays, Saturday's shorter shift on Saturdays).
 * An approved hourly permission covers a shortfall; otherwise a short day counts as a half day (half the hours worked)
 * or absent (less than half). Approved half-day leave halves what is required.
 */
export async function dayStatus(userId: string, date: string, checkInAt: Date, checkOutAt: Date | null, shift?: ShiftLike, c: Db = db) {
  const u = await c.user.findUnique({ where: { id: userId }, select: { shiftId: true, locationId: true } });
  const s = shift ?? (await shiftFor(u ?? { shiftId: null }, c));
  const [cfg, halfLeave, perms, hol, extra] = await Promise.all([
    getSettings(c),
    c.leaveRequest.findFirst({ where: { userId, status: "APPROVED", session: { not: "FULL" }, fromDate: date } }),
    c.hourlyPermission.aggregate({ where: { userId, date, status: "APPROVED" }, _sum: { minutes: true } }),
    holidaysBetween(date, date, u?.locationId ?? null, c),
    workingDaysBetween(date, date, u?.locationId ?? null, c),
  ]);
  // Work on a weekly off or a holiday (comp-off) has no hours requirement and is never late.
  const offDay = hol.length > 0 || (!extra.has(date) && dayWeight(date, s) === 0);
  if (offDay) {
    const worked = checkOutAt ? Math.max(0, Math.round((checkOutAt.getTime() - checkInAt.getTime()) / 60000)) : 0;
    return { status: "PRESENT", worked, required: 0, short: 0, permission: 0 };
  }
  const late = !(halfLeave?.session === "FIRST_HALF") && minutesOfDay(checkInAt) > hmToMin(s.start) + s.graceMinutes;
  const base = late ? "LATE" : "PRESENT";
  if (!checkOutAt) return { status: base, worked: 0, required: 0, short: 0, permission: 0 };
  const worked = Math.max(0, Math.round((checkOutAt.getTime() - checkInAt.getTime()) / 60000));
  const permission = perms._sum.minutes ?? 0;
  if (cfg.strictHours !== "1") return { status: worked < s.halfDayMinutes ? "HALF_DAY" : base, worked, required: s.halfDayMinutes, short: 0, permission };
  let required = requiredMinutes(date, s);
  if (halfLeave) required = Math.round(required / 2);
  const counted = worked + permission;
  const short = Math.max(0, required - counted);
  const status = short === 0 ? base : counted >= required / 2 ? "HALF_DAY" : "ABSENT";
  return { status, worked, required, short, permission };
}

/** Weekly off or company holiday (unless declared a working day) for this person. */
export async function isOffDay(user: { shiftId: string | null; locationId: string | null }, date: string) {
  const [s, hol, extra] = await Promise.all([shiftFor(user), holidaysBetween(date, date, user.locationId), workingDaysBetween(date, date, user.locationId)]);
  return hol.length > 0 || (!extra.has(date) && dayWeight(date, s) === 0);
}

/** Minute of the day when check-in closes for this shift: the cutoff (11:00), but never earlier than 1 hour after the
 *  shift starts, so a later shift (say 14:00–23:00) can still check in. null = no cutoff. */
export function checkInCutoffMin(cut: string, shift: { start: string }) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cut)) return null;
  return Math.max(hmToMin(cut), hmToMin(shift.start) + 60);
}

/** Check-in closes at the cutoff (11:00) on working days, unless the person is on approved first-half leave. Returns the reason, or "". */
export async function checkInClosedReason(user: { id: string; shiftId: string | null; locationId: string | null }, date: string) {
  const cutMin = checkInCutoffMin((await getSettings()).checkInCutoff, await shiftFor(user));
  if (cutMin === null || minutesOfDay() < cutMin) return "";
  if (await isOffDay(user, date)) return "";
  const firstHalf = await db.leaveRequest.findFirst({ where: { userId: user.id, status: "APPROVED", session: "FIRST_HALF", fromDate: date } });
  const at = `${String(Math.floor(cutMin / 60)).padStart(2, "0")}:${String(cutMin % 60).padStart(2, "0")}`;
  return firstHalf ? "" : `Check-in closed at ${fmtHm(at)}. Today counts as leave: apply leave, or raise a regularization if you were working.`;
}

/** Re-evaluate a completed day after something that changes it was decided (permission, half-day leave). */
export async function recheckDay(userId: string, date: string, c: Db = db) {
  const a = await c.attendance.findUnique({ where: { userId_date: { userId, date } } });
  if (!a || !a.checkOutAt) return; // open or auto-closed days are handled by the check-out cutoff rule
  const r = await dayStatus(userId, date, a.checkInAt, a.checkOutAt, undefined, c);
  if (r.status !== a.status) await c.attendance.update({ where: { id: a.id }, data: { status: r.status } });
}
