import { checkInCutoffMin } from "./day-rule";
import { db } from "./db";
import { dateKey, eachDay, hmToMin } from "./time";
import { dayWeight, endOn, holidaysBetween, shiftFor, workingDaysBetween } from "./shift";
import { getSettings } from "./settings";
import { minutesOfDay } from "./time";

export type DayStatus = "PRESENT" | "LATE" | "HALF_DAY" | "ABSENT" | "LEAVE" | "HOLIDAY" | "WEEKOFF" | "UPCOMING";

type U = { id: string; joinDate: Date; shiftId: string | null; locationId: string | null };

/** Resolve each calendar day's status for one employee. */
export async function dayStatuses(user: U, from: string, to: string) {
  const shift = await shiftFor(user);
  const today = dateKey();
  const joined = dateKey(user.joinDate);
  // Today counts as absent once check-in has closed (11:00, or 1 hour after a later shift starts) without a check-in.
  const cutMin = checkInCutoffMin((await getSettings()).checkInCutoff, shift);
  const todayClosed = cutMin !== null && minutesOfDay() >= cutMin;
  const [att, hol, leaves, working] = await Promise.all([
    db.attendance.findMany({ where: { userId: user.id, date: { gte: from, lte: to } }, orderBy: { date: "asc" } }),
    holidaysBetween(from, to, user.locationId),
    db.leaveRequest.findMany({ where: { userId: user.id, status: "APPROVED", fromDate: { lte: to }, toDate: { gte: from } }, include: { leaveType: true } }),
    workingDaysBetween(from, to, user.locationId),
  ]);
  const byDate = new Map(att.map((a) => [a.date, a]));
  const holMap = new Map(hol.map((h) => [h.date, h.name]));
  return eachDay(from, to).map((d) => {
    const a = byDate.get(d) ?? null;
    const leave = leaves.find((l) => l.fromDate <= d && l.toDate >= d);
    // Exceptional working days turn a weekly off into a full working day; holidays win over both.
    const weight = holMap.has(d) ? 0 : working.has(d) ? 1 : dayWeight(d, shift);
    let status: DayStatus;
    let label = "";
    // A day auto-marked absent (missed check-out) that is covered by approved full-day leave counts as leave.
    if (a && a.status === "ABSENT" && leave && leave.session === "FULL") { status = "LEAVE"; label = leave.leaveType.name; }
    else if (a) status = a.status as DayStatus;
    else if (holMap.has(d)) { status = "HOLIDAY"; label = holMap.get(d)!; }
    else if (weight === 0) status = "WEEKOFF";
    else if (leave) { status = "LEAVE"; label = leave.leaveType.name + (leave.session !== "FULL" ? " (½)" : ""); }
    else if (d > today || d < joined || (d === today && !todayClosed)) status = "UPCOMING";
    else status = "ABSENT";
    if (weight === 0.5 && status !== "HOLIDAY") label = label || "0.5 Weekend";
    return { date: d, status, label, weight, att: a, leaveSession: leave?.session ?? null };
  });
}

/** Monthly expected vs worked hours with running balance from January. */
export async function hoursBalance(user: U, year: number) {
  const shift = await shiftFor(user);
  const full = (d: string) => hmToMin(endOn(d, shift)) - hmToMin(shift.start); // Saturdays can be shorter
  const today = dateKey();
  const joined = dateKey(user.joinDate);
  const rows = [];
  let carry = 0;
  for (let m = 1; m <= 12; m++) {
    const from = `${year}-${String(m).padStart(2, "0")}-01`;
    if (from > today) break;
    const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
    let to = `${year}-${String(m).padStart(2, "0")}-${last}`;
    if (to > today) to = today;
    const [days, perms] = await Promise.all([
      dayStatuses(user, from, to),
      db.hourlyPermission.findMany({ where: { userId: user.id, status: "APPROVED", date: { gte: from, lte: to } } }),
    ]);
    let expected = 0, worked = 0, leave = 0;
    for (const d of days) {
      if (d.date < joined) continue;
      if (!["HOLIDAY", "WEEKOFF"].includes(d.status)) expected += Math.round(d.weight * full(d.date));
      worked += d.att?.workMinutes ?? 0;
      if (d.status === "LEAVE") leave += Math.round((d.label.includes("½") ? 0.5 : d.weight) * full(d.date));
      // Approved half-day leave on a day that was also worked: the leave half is credited too (the worked half is in "worked").
      else if (d.att && d.leaveSession && d.leaveSession !== "FULL" && !["HOLIDAY", "WEEKOFF"].includes(d.status)) leave += Math.round(0.5 * full(d.date));
    }
    const permission = perms.reduce((a, p) => a + p.minutes, 0);
    const payable = worked + leave + permission;
    const balance = carry + payable - expected;
    rows.push({ from, to, previous: carry, expected, worked, leave, permission, payable, balance });
    carry = balance;
  }
  return rows;
}

export const minutesBetween = (a: string, b: string) => hmToMin(b) - hmToMin(a);
