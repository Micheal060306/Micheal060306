import { db } from "./db";
import { getSettings } from "./settings";
import { dateKey, eachDay, weekday } from "./time";

export type DayStatus = "PRESENT" | "LATE" | "HALF_DAY" | "ABSENT" | "LEAVE" | "HOLIDAY" | "WEEKOFF" | "UPCOMING";

/** Resolve each calendar day's status for one employee. */
export async function monthStatuses(userId: string, from: string, to: string, joinDate: Date) {
  const s = await getSettings();
  const working = new Set(s.workingDays.split(",").map(Number));
  const today = dateKey();
  const joined = dateKey(joinDate);
  const [att, hol, leaves] = await Promise.all([
    db.attendance.findMany({ where: { userId, date: { gte: from, lte: to } }, orderBy: { date: "asc" } }),
    db.holiday.findMany({ where: { date: { gte: from, lte: to } } }),
    db.leaveRequest.findMany({ where: { userId, status: "APPROVED", fromDate: { lte: to }, toDate: { gte: from } }, include: { leaveType: true } }),
  ]);
  const byDate = new Map(att.map((a) => [a.date, a]));
  const holMap = new Map(hol.map((h) => [h.date, h.name]));
  return eachDay(from, to).map((d) => {
    const a = byDate.get(d);
    const leave = leaves.find((l) => l.fromDate <= d && l.toDate >= d);
    let status: DayStatus;
    let label = "";
    if (a) status = a.status as DayStatus;
    else if (holMap.has(d)) { status = "HOLIDAY"; label = holMap.get(d)!; }
    else if (!working.has(weekday(d))) status = "WEEKOFF";
    else if (leave) { status = "LEAVE"; label = leave.leaveType.name; }
    else if (d >= today || d < joined) status = "UPCOMING";
    else status = "ABSENT";
    return { date: d, status, label, att: a ?? null };
  });
}
