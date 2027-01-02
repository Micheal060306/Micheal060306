import { db, type Db } from "./db";
import { dateKey, eachDay, quarterOf } from "./time";
import { dayWeight, holidaysBetween, shiftFor, workingDaysBetween } from "./shift";
import { applicable, entitledSince, parsePolicy, proRata } from "./policy";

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

/** Approved paid days of one type in one year (used for years whose balance row doesn't exist yet). */
export async function approvedDays(userId: string, leaveTypeId: string, year: number, c: Db = db) {
  return (await c.leaveRequest.aggregate({ where: { userId, leaveTypeId, status: "APPROVED", fromDate: { startsWith: String(year) } }, _sum: { days: true } }))._sum.days ?? 0;
}

/** Balance for a year that hasn't started: the stored row if any, otherwise the carry-forward it would open with. Nothing is saved. */
async function previewBalance(userId: string, t: { id: string; carryForward: boolean; isCompOff: boolean; maxBalance: number; policy: string }, year: number) {
  const row = await db.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId, leaveTypeId: t.id, year } } });
  if (row) return row;
  let credited = 0;
  if (t.carryForward && !t.isCompOff) {
    const prev = await db.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId, leaveTypeId: t.id, year: year - 1 } } });
    if (prev) credited = Math.max(0, prev.credited - prev.used);
    if (t.maxBalance > 0) credited = Math.min(credited, t.maxBalance);
    const carryMax = parsePolicy(t.policy).resetCarryMax;
    if (carryMax > 0) credited = Math.min(credited, carryMax);
  }
  return { credited, used: await approvedDays(userId, t.id, year) };
}

/** Carried amount rule used when next year's balance opens: what is left, never negative, within the type's caps. */
function carryOf(type: { maxBalance: number; policy: string }, left: number) {
  let v = Math.max(0, left);
  if (type.maxBalance > 0) v = Math.min(v, type.maxBalance);
  const carryMax = parsePolicy(type.policy).resetCarryMax;
  if (carryMax > 0) v = Math.min(v, carryMax);
  return v;
}

/** After a year's balance changes (approval, cancellation, HR adjustment) while next year's balance already exists,
 *  move next year's carried-in amount by the same difference the carry rule gives (ZP-19). Only for leave types with
 *  carry-forward on; a no-op otherwise. */
export async function resyncCarry(c: Db, userId: string, leaveTypeId: string, year: number, before: { credited: number; used: number }, after: { credited: number; used: number }) {
  const type = await c.leaveType.findUnique({ where: { id: leaveTypeId } });
  if (!type?.carryForward || type.isCompOff) return;
  const next = await c.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId, leaveTypeId, year: year + 1 } } });
  if (!next) return;
  const delta = carryOf(type, after.credited - after.used) - carryOf(type, before.credited - before.used);
  if (delta) await c.leaveBalance.update({ where: { id: next.id }, data: { credited: { increment: delta } } });
}

export async function getOrCreateBalance(userId: string, leaveTypeId: string, year: number, c: Db = db) {
  const existing = await c.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId, leaveTypeId, year } } });
  if (existing) return existing;
  const type = await c.leaveType.findUniqueOrThrow({ where: { id: leaveTypeId } });
  let opening = 0;
  if (type.carryForward && !type.isCompOff) {
    const prev = await c.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId, leaveTypeId, year: year - 1 } } });
    if (prev) opening = Math.max(0, prev.credited - prev.used);
    if (type.maxBalance > 0) opening = Math.min(opening, type.maxBalance);
    const carryMax = parsePolicy(type.policy).resetCarryMax;
    if (carryMax > 0) opening = Math.min(opening, carryMax);
  }
  // Leave for this year approved before the year began wasn't stored anywhere yet: count it now.
  const used = await approvedDays(userId, leaveTypeId, year, c);
  try {
    return await c.leaveBalance.create({ data: { userId, leaveTypeId, year, credited: opening, used } });
  } catch (e) {
    // Two requests opened the same year at once: use the row the other one created.
    if (!String(e).includes("Unique") && !String(e).includes("P2002")) throw e;
    return c.leaveBalance.findUniqueOrThrow({ where: { userId_leaveTypeId_year: { userId, leaveTypeId, year } } });
  }
}

/** Credit one quarter to every eligible employee. Idempotent via LeaveCredit rows. */
export async function creditQuarter(year: number, quarter: number) {
  const quarterEnd = new Date(Date.UTC(year, quarter * 3, 0, 23, 59, 59));
  const [users, types] = await Promise.all([
    // Not for people whose last working day was before this period started.
    db.user.findMany({ where: { active: true, joinDate: { lte: quarterEnd }, OR: [{ exitDate: null }, { exitDate: { gte: new Date(Date.UTC(year, (quarter - 1) * 3, 1)) } }] } }),
    db.leaveType.findMany({ where: { active: true, isCompOff: false, OR: [{ quarterlyCredit: { gt: 0 } }, { halfYearlyCredit: { gt: 0 } }] } }),
  ]);
  const halfEnd = new Date(Date.UTC(year, quarter <= 2 ? 6 : 12, 0, 23, 59, 59));
  // One query for what already ran, instead of one per employee and type.
  const ran = new Set((await db.leaveCredit.findMany({ where: { year, quarter }, select: { userId: true, leaveTypeId: true } })).map((c) => `${c.userId}:${c.leaveTypeId}`));
  let credited = 0;
  for (const u of users) {
    for (const t of types) {
      if (ran.has(`${u.id}:${t.id}`)) continue;
      const p = parsePolicy(t.policy);
      const halfYearly = t.halfYearlyCredit > 0;
      if (halfYearly && quarter !== 1 && quarter !== 3) continue; // half-yearly credits run in Q1 (Jan–Jun) and Q3 (Jul–Dec)
      if (!applicable(p, u) || entitledSince(p, u.joinDate) > (halfYearly ? halfEnd : quarterEnd)) continue;
      const bal = await getOrCreateBalance(u.id, t.id, year);
      let amount = halfYearly ? t.halfYearlyCredit : t.quarterlyCredit;
      // Pro-rate the joining quarter by whole months left (rounded down to half days)
      const since = entitledSince(p, u.joinDate), qStart = new Date(Date.UTC(year, (quarter - 1) * 3, 1));
      if (!halfYearly && p.prorate && since > qStart) amount = proRata(amount, since, year, quarter);
      if (!halfYearly && t.maxBalance > 0) amount = Math.max(0, Math.min(amount, t.maxBalance - (bal.credited - bal.used)));
      try {
        await db.$transaction([
          db.leaveCredit.create({ data: { userId: u.id, leaveTypeId: t.id, year, quarter, amount } }),
          db.leaveBalance.update({ where: { id: bal.id }, data: { credited: { increment: amount } } }),
        ]);
        credited++;
      } catch (e) {
        // Another request credited this one at the same moment: the unique key stopped a double credit.
        if (!String(e).includes("Unique") && !String(e).includes("P2002")) throw e;
      }
    }
  }
  return credited;
}

let lastRun = { key: "", at: 0 };
/** Runs the credits due so far this year. Cheap to call often: repeated calls within a minute are skipped.
 *  `force`: run now, e.g. right after someone is added, so a new joiner's pro rata leave shows at once. */
export async function ensureQuartersCredited(opts: { force?: boolean } = {}) {
  const today = dateKey();
  if (!opts.force && lastRun.key === today && Date.now() - lastRun.at < 60_000) return 0;
  lastRun = { key: today, at: Date.now() };
  const year = Number(today.slice(0, 4));
  let n = 0;
  for (let i = 1; i <= quarterOf(today); i++) n += await creditQuarter(year, i);
  return n;
}

/**
 * Comp-off: earned from approved requests and spent oldest-expiry first; a credit can be used on any date up to its expiry,
 * across calendar years (worked in December, taken in January). Unused credits lapse after their expiry date.
 * Returns the position as it stands on `asOf`.
 */
export async function compOffStatus(userId: string, leaveTypeId: string, asOf: string, c: Db = db) {
  const [credits, taken] = await Promise.all([
    c.compOff.findMany({ where: { userId, status: "APPROVED" }, orderBy: { expiryDate: "asc" } }),
    c.leaveRequest.findMany({ where: { userId, leaveTypeId, status: "APPROVED" }, orderBy: { fromDate: "asc" }, select: { fromDate: true, days: true } }),
  ]);
  const left = credits.map((k) => ({ worked: k.workedDate, expiry: k.expiryDate, left: k.duration }));
  let overdrawn = 0;
  for (const l of taken) {
    let need = l.days;
    for (const k of left) {
      if (need <= 0) break;
      if (k.left <= 0 || k.worked > l.fromDate || k.expiry < l.fromDate) continue;
      const use = Math.min(k.left, need); k.left -= use; need -= use;
    }
    overdrawn += need; // approved by HR beyond the credits (e.g. before this rule existed)
  }
  const available = left.filter((k) => k.worked <= asOf && k.expiry >= asOf).reduce((a, k) => a + k.left, 0);
  const lapsed = left.filter((k) => k.expiry < asOf).reduce((a, k) => a + k.left, 0);
  return { available: Math.max(0, available - overdrawn), lapsed };
}

/** Days covered by approved full-day leave, for the given people and range: an attendance row auto-marked ABSENT on
 *  such a day counts as leave (the same rule the attendance screens use). Returns a lookup (userId, date) → covered. */
export async function fullLeaveCover(userIds: string[] | null, from: string, to: string) {
  const leaves = await db.leaveRequest.findMany({
    where: { ...(userIds ? { userId: { in: userIds } } : {}), status: "APPROVED", session: "FULL", fromDate: { lte: to }, toDate: { gte: from } },
    select: { userId: true, fromDate: true, toDate: true },
  });
  return (userId: string, date: string) => leaves.some((l) => l.userId === userId && l.fromDate <= date && l.toDate >= date);
}

export async function balancesFor(userId: string, year: number) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const types = (await db.leaveType.findMany({ where: { active: true }, orderBy: [{ paid: "desc" }, { isCompOff: "asc" }, { name: "asc" }] }))
    .filter((t) => applicable(parsePolicy(t.policy), user));
  const out = [];
  for (const t of types) out.push(await balanceFor(user, t, year));
  return out;
}

/** One leave type's balance for one person, as the employee's Leave page shows it (HR's balance page uses the same). */
export async function balanceFor(user: Awaited<ReturnType<typeof db.user.findUniqueOrThrow>>, t: Awaited<ReturnType<typeof db.leaveType.findUniqueOrThrow>>, year: number) {
  const userId = user.id;
  const thisYear = Number(dateKey().slice(0, 4));
  // A future year is only previewed: creating its row now would freeze the carry-forward before this year ends.
  const b = year > thisYear ? await previewBalance(userId, t, year) : await getOrCreateBalance(userId, t.id, year);
  const pending = (await db.leaveRequest.aggregate({
    where: { userId, leaveTypeId: t.id, status: "PENDING", fromDate: { startsWith: String(year) } }, _sum: { days: true },
  }))._sum.days ?? 0;
  if (t.restrictedOnly) {
    const r = await restrictedStatus(user, t, dateKey() < `${year}-01-01` ? `${year}-01-01` : dateKey().startsWith(String(year)) ? dateKey() : `${year}-12-31`);
    return ({ type: t, credited: r.credited, used: r.used, pending: r.pending, available: r.available, lapsed: r.lapsed, half: r.label });
  } else if (parsePolicy(t.policy).eventBased) {
    // Per-occasion leave (marriage, bereavement): no balance; shows days per occasion and whether an occasion is left.
    const p = parsePolicy(t.policy);
    const used = (await db.leaveRequest.aggregate({ where: { userId, leaveTypeId: t.id, status: "APPROVED", fromDate: { startsWith: String(year) } }, _sum: { days: true } }))._sum.days ?? 0;
    const times = p.eventLimit > 0 ? await db.leaveRequest.count({ where: { userId, leaveTypeId: t.id, status: { in: ["PENDING", "APPROVED"] }, ...(p.eventScope === "YEAR" ? { fromDate: { startsWith: String(year) } } : {}) } }) : 0;
    const left = p.eventLimit === 0 || times < p.eventLimit;
    return ({ type: t, credited: p.maxPerRequest, used, pending, available: left ? p.maxPerRequest : 0, lapsed: 0, event: { perOccasion: p.maxPerRequest, limit: p.eventLimit, scope: p.eventScope, left } });
  } else if (t.isCompOff) {
    const asOf = dateKey() < `${year}-01-01` ? `${year}-01-01` : dateKey().startsWith(String(year)) ? dateKey() : `${year}-12-31`;
    const c = await compOffStatus(userId, t.id, asOf);
    const earned = (await db.compOff.aggregate({ where: { userId, status: "APPROVED", workedDate: { startsWith: String(year) } }, _sum: { duration: true } }))._sum.duration ?? 0;
    return ({ type: t, credited: earned, used: b.used, pending, available: c.available, lapsed: c.lapsed });
  } else if (year > thisYear) {
    // Next year's preview: include the credit due on 1 January, as the apply check does.
    const available = (await availableFor(user, t, `${year}-01-01`)) + pending;
    return ({ type: t, credited: available + b.used, used: b.used, pending, available, lapsed: 0 });
  } else {
    return ({ type: t, credited: b.credited, used: b.used, pending, available: b.credited - b.used, lapsed: 0 });
  }
}

// ───── Restricted holidays and future-dated requests ─────

type LT = { id: string; quarterlyCredit: number; halfYearlyCredit: number; maxBalance: number; carryForward: boolean; isCompOff: boolean; policy: string; restrictedOnly: boolean };
type UserLike = { id: string; departmentId: string | null; employeeType: string; gender: string; joinDate: Date };

export function halfOf(date: string) {
  const y = date.slice(0, 4), h = Number(date.slice(5, 7)) <= 6 ? 1 : 2;
  return { half: h, from: `${y}-${h === 1 ? "01-01" : "07-01"}`, to: `${y}-${h === 1 ? "06-30" : "12-31"}`, quarter: h === 1 ? 1 : 3, label: h === 1 ? `Jan–Jun ${y}` : `Jul–Dec ${y}` };
}

/** Allowance for the half-year containing `date`: credited (or due to be credited), used, pending, available; lapsed = earlier half's unused allowance. */
export async function restrictedStatus(user: UserLike, t: LT, date: string, c: Db = db) {
  const year = Number(date.slice(0, 4));
  const one = async (h: ReturnType<typeof halfOf>) => {
    const credit = await c.leaveCredit.findUnique({ where: { userId_leaveTypeId_year_quarter: { userId: user.id, leaveTypeId: t.id, year, quarter: h.quarter } } });
    const p = parsePolicy(t.policy);
    const eligible = applicable(p, user) && entitledSince(p, user.joinDate) <= new Date(`${h.to}T23:59:59Z`);
    const credited = credit ? credit.amount : eligible ? t.halfYearlyCredit : 0; // not credited yet → what the credit run will give
    const reqs = await c.leaveRequest.groupBy({ by: ["status"], where: { userId: user.id, leaveTypeId: t.id, status: { in: ["PENDING", "APPROVED"] }, fromDate: { gte: h.from, lte: h.to } }, _sum: { days: true } });
    const used = reqs.find((r) => r.status === "APPROVED")?._sum.days ?? 0, pending = reqs.find((r) => r.status === "PENDING")?._sum.days ?? 0;
    return { credited, used, pending };
  };
  const h = halfOf(date);
  const cur = await one(h);
  let lapsed = 0;
  if (h.half === 2) {
    const first = await one(halfOf(`${year}-01-01`));
    const left = Math.max(0, first.credited - first.used - first.pending);
    if (parsePolicy(t.policy).halfCarry) cur.credited += left; else lapsed = Math.max(0, first.credited - first.used);
  }
  return { ...cur, available: Math.max(0, cur.credited - cur.used), lapsed, label: h.label };
}

/**
 * Balance a new request is checked against, as it will stand on `fromDate`:
 * credits for quarters up to that date that haven't run yet (e.g. applying in December for January) are counted,
 * and next year's carry-forward is worked out without freezing it early.
 */
/** `c`: pass the transaction when called inside one, so its reads don't need a second pooled connection. */
export async function availableFor(user: UserLike, t: LT, fromDate: string, c: Db = db) {
  const year = Number(fromDate.slice(0, 4));
  if (t.restrictedOnly) { const r = await restrictedStatus(user, t, fromDate, c); return r.available - r.pending; }
  const pending = (await c.leaveRequest.aggregate({ where: { userId: user.id, leaveTypeId: t.id, status: "PENDING", fromDate: { startsWith: String(year) } }, _sum: { days: true } }))._sum.days ?? 0;
  if (t.isCompOff) {
    const allPending = (await c.leaveRequest.aggregate({ where: { userId: user.id, leaveTypeId: t.id, status: "PENDING" }, _sum: { days: true } }))._sum.days ?? 0;
    return (await compOffStatus(user.id, t.id, fromDate, c)).available - allPending;
  }
  const row = await c.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId: user.id, leaveTypeId: t.id, year } } });
  let credited = row?.credited ?? 0;
  const used = row ? row.used : await approvedDays(user.id, t.id, year, c);
  if (!row && t.carryForward) {
    const prev = await c.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId: user.id, leaveTypeId: t.id, year: year - 1 } } });
    if (prev) {
      const prevPending = (await c.leaveRequest.aggregate({ where: { userId: user.id, leaveTypeId: t.id, status: "PENDING", fromDate: { startsWith: String(year - 1) } }, _sum: { days: true } }))._sum.days ?? 0;
      credited = Math.max(0, prev.credited - prev.used - prevPending);
      if (t.maxBalance > 0) credited = Math.min(credited, t.maxBalance);
      const carryMax = parsePolicy(t.policy).resetCarryMax;
      if (carryMax > 0) credited = Math.min(credited, carryMax);
    }
  }
  if (t.quarterlyCredit > 0 || t.halfYearlyCredit > 0) {
    const p = parsePolicy(t.policy);
    const half = t.halfYearlyCredit > 0;
    if (applicable(p, user)) {
      const done = new Set((await c.leaveCredit.findMany({ where: { userId: user.id, leaveTypeId: t.id, year }, select: { quarter: true } })).map((k) => k.quarter));
      for (let q = 1; q <= quarterOf(fromDate); q++) {
        if (half && q !== 1 && q !== 3) continue;
        const periodEnd = new Date(Date.UTC(year, half ? (q === 1 ? 6 : 12) : q * 3, 0, 23, 59, 59));
        if (done.has(q) || entitledSince(p, user.joinDate) > periodEnd) continue;
        credited += half ? t.halfYearlyCredit : p.prorate ? proRata(t.quarterlyCredit, entitledSince(p, user.joinDate), year, q) : t.quarterlyCredit;
        if (t.maxBalance > 0) credited = Math.min(credited, t.maxBalance + used);
      }
    }
  }
  return credited - used - pending;
}
