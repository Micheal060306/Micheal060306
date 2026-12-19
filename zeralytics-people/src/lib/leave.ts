import { db } from "./db";
import { dateKey, eachDay, quarterOf } from "./time";
import { dayWeight, holidaysBetween, shiftFor, workingDaysBetween } from "./shift";
import { applicable, entitledSince, parsePolicy } from "./policy";

/** Leave days between two dates for a user: weekly-offs and holidays excluded, half Saturdays count 0.5. */
export async function countLeaveDays(user: { shiftId: string | null; locationId: string | null }, from: string, to: string, session: string, sandwich = false) {
  if (to < from) return 0;
  const shift = await shiftFor(user);
  const hol = new Set((await holidaysBetween(from, to, user.locationId)).map((h) => h.date));
  const work = await workingDaysBetween(from, to, user.locationId);
  let days = 0;
  for (const d of eachDay(from, to)) days += sandwich ? 1 : hol.has(d) ? 0 : work.has(d) ? 1 : dayWeight(d, shift);
  if (session !== "FULL") return days > 0 ? 0.5 : 0;
  return days;
}

export async function getOrCreateBalance(userId: string, leaveTypeId: string, year: number) {
  const existing = await db.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId, leaveTypeId, year } } });
  if (existing) return existing;
  const type = await db.leaveType.findUniqueOrThrow({ where: { id: leaveTypeId } });
  let opening = 0;
  if (type.carryForward && !type.isCompOff) {
    const prev = await db.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId, leaveTypeId, year: year - 1 } } });
    if (prev) opening = Math.max(0, prev.credited - prev.used);
    if (type.maxBalance > 0) opening = Math.min(opening, type.maxBalance);
    const carryMax = parsePolicy(type.policy).resetCarryMax;
    if (carryMax > 0) opening = Math.min(opening, carryMax);
  }
  return db.leaveBalance.create({ data: { userId, leaveTypeId, year, credited: opening } });
}

/** Credit one quarter to every eligible employee. Idempotent via LeaveCredit rows. */
export async function creditQuarter(year: number, quarter: number) {
  const quarterEnd = new Date(Date.UTC(year, quarter * 3, 0, 23, 59, 59));
  const [users, types] = await Promise.all([
    db.user.findMany({ where: { active: true, joinDate: { lte: quarterEnd } } }),
    db.leaveType.findMany({ where: { active: true, isCompOff: false, quarterlyCredit: { gt: 0 } } }),
  ]);
  let credited = 0;
  for (const u of users) {
    for (const t of types) {
      const p = parsePolicy(t.policy);
      if (!applicable(p, u) || entitledSince(p, u.joinDate) > quarterEnd) continue;
      const done = await db.leaveCredit.findUnique({ where: { userId_leaveTypeId_year_quarter: { userId: u.id, leaveTypeId: t.id, year, quarter } } });
      if (done) continue;
      const bal = await getOrCreateBalance(u.id, t.id, year);
      let amount = t.quarterlyCredit;
      // Pro-rate the joining quarter by whole months left (rounded down to half days)
      const since = entitledSince(p, u.joinDate), qStart = new Date(Date.UTC(year, (quarter - 1) * 3, 1));
      if (p.prorate && since > qStart) amount = Math.floor(((3 - (since.getUTCMonth() - (quarter - 1) * 3)) / 3) * amount * 2) / 2;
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

export async function ensureQuartersCredited() {
  const today = dateKey();
  const year = Number(today.slice(0, 4));
  let n = 0;
  for (let i = 1; i <= quarterOf(today); i++) n += await creditQuarter(year, i);
  return n;
}

/** Comp-off: earned from approved requests; used FIFO, unused credits lapse after their expiry date. */
async function compOffBalance(userId: string, year: number, used: number) {
  const today = dateKey();
  const earned = await db.compOff.findMany({ where: { userId, status: "APPROVED", workedDate: { startsWith: String(year) } } });
  const total = earned.reduce((a, c) => a + c.duration, 0);
  const expired = earned.filter((c) => c.expiryDate < today).reduce((a, c) => a + c.duration, 0);
  const live = total - expired;
  const lapsed = Math.max(0, expired - used);
  return { credited: total, available: Math.max(0, live - Math.max(0, used - expired)), lapsed };
}

export async function balancesFor(userId: string, year: number) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const types = (await db.leaveType.findMany({ where: { active: true }, orderBy: [{ paid: "desc" }, { isCompOff: "asc" }, { name: "asc" }] }))
    .filter((t) => applicable(parsePolicy(t.policy), user));
  const out = [];
  for (const t of types) {
    const b = await getOrCreateBalance(userId, t.id, year);
    const pending = (await db.leaveRequest.aggregate({
      where: { userId, leaveTypeId: t.id, status: "PENDING", fromDate: { startsWith: String(year) } }, _sum: { days: true },
    }))._sum.days ?? 0;
    if (t.isCompOff) {
      const c = await compOffBalance(userId, year, b.used);
      out.push({ type: t, credited: c.credited, used: b.used, pending, available: c.available, lapsed: c.lapsed });
    } else {
      out.push({ type: t, credited: b.credited, used: b.used, pending, available: b.credited - b.used, lapsed: 0 });
    }
  }
  return out;
}
