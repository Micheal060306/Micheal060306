import { db } from "./db";
import { dateKey, eachDay, quarterOf, weekday } from "./time";
import { getSettings } from "./settings";

/** Working days between two dates, excluding weekly-offs and holidays. */
export async function countLeaveDays(from: string, to: string, halfDay: boolean) {
  if (to < from) return 0;
  const s = await getSettings();
  const working = new Set(s.workingDays.split(",").map(Number));
  const hol = new Set((await db.holiday.findMany({ where: { date: { gte: from, lte: to } } })).map((h) => h.date));
  const days = eachDay(from, to).filter((d) => working.has(weekday(d)) && !hol.has(d)).length;
  if (halfDay) return days > 0 ? 0.5 : 0;
  return days;
}

/** Balance row for a year; creates it (with carry-forward from last year) if missing. */
export async function getOrCreateBalance(userId: string, leaveTypeId: string, year: number) {
  const existing = await db.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId, leaveTypeId, year } } });
  if (existing) return existing;
  const type = await db.leaveType.findUniqueOrThrow({ where: { id: leaveTypeId } });
  let opening = 0;
  if (type.carryForward) {
    const prev = await db.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId, leaveTypeId, year: year - 1 } } });
    if (prev) opening = Math.max(0, prev.credited - prev.used);
    if (type.maxBalance > 0) opening = Math.min(opening, type.maxBalance);
  }
  return db.leaveBalance.create({ data: { userId, leaveTypeId, year, credited: opening } });
}

/**
 * Credit one quarter's leave to every eligible employee. Idempotent: a LeaveCredit
 * row per user/type/quarter guarantees nobody is credited twice.
 */
export async function creditQuarter(year: number, quarter: number) {
  const quarterEnd = new Date(Date.UTC(year, quarter * 3, 0, 23, 59, 59));
  const [users, types] = await Promise.all([
    db.user.findMany({ where: { active: true, joinDate: { lte: quarterEnd } } }),
    db.leaveType.findMany({ where: { active: true, quarterlyCredit: { gt: 0 } } }),
  ]);
  let credited = 0;
  for (const u of users) {
    for (const t of types) {
      const done = await db.leaveCredit.findUnique({
        where: { userId_leaveTypeId_year_quarter: { userId: u.id, leaveTypeId: t.id, year, quarter } },
      });
      if (done) continue;
      const bal = await getOrCreateBalance(u.id, t.id, year);
      let amount = t.quarterlyCredit;
      if (t.maxBalance > 0) amount = Math.max(0, Math.min(amount, t.maxBalance - (bal.credited - bal.used)));
      await db.$transaction([
        db.leaveCredit.create({ data: { userId: u.id, leaveTypeId: t.id, year, quarter, amount } }),
        db.leaveBalance.update({ where: { id: bal.id }, data: { credited: { increment: amount } } }),
      ]);
      credited++;
    }
  }
  return credited;
}

/** Make sure every quarter of the current year up to today has been credited. */
export async function ensureQuartersCredited() {
  const today = dateKey();
  const year = Number(today.slice(0, 4));
  const q = quarterOf(today);
  let n = 0;
  for (let i = 1; i <= q; i++) n += await creditQuarter(year, i);
  return n;
}

export async function balancesFor(userId: string, year: number) {
  const types = await db.leaveType.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  const out = [];
  for (const t of types) {
    const b = await getOrCreateBalance(userId, t.id, year);
    const pending = await db.leaveRequest.aggregate({
      where: { userId, leaveTypeId: t.id, status: "PENDING", fromDate: { startsWith: String(year) } },
      _sum: { days: true },
    });
    out.push({ type: t, credited: b.credited, used: b.used, pending: pending._sum.days ?? 0, available: b.credited - b.used });
  }
  return out;
}
