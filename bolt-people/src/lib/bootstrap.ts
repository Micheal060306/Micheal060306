import type { PrismaClient } from "@prisma/client";
import type { Db } from "./db";
import { ensureLockRow, lockRow } from "./reporting";

// Starter data for a brand-new organization (no demo people).
export const LETTERS = {
  ADDRESS_PROOF: { title: "Address Proof", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) is working with {{orgName}} as {{designation}} in the {{department}} department since {{joinDate}}.\n\nAs per our records, the residential address of the employee is:\n{{address}}\n\nThis letter is issued on the employee's request for submission to {{purpose}}." },
  BONAFIDE: { title: "Bonafide Certificate", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) is a bonafide employee of {{orgName}}, working as {{designation}} in the {{department}} department since {{joinDate}}.\n\nThis certificate is issued on the employee's request for submission to {{purpose}}." },
  EXPERIENCE: { title: "Experience Letter", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) worked with {{orgName}} as {{designation}} in the {{department}} department from {{joinDate}} to {{lastWorkingDate}}.\n\nDuring this tenure we found the employee sincere, hardworking and professional. We wish them success in their future endeavours." },
};

/** Company leave policy (effective 2027): Annual Leave 6 a quarter, Restricted Holidays half-yearly, Marriage 5 days, Bereavement 2 days, Comp-off. */
export const BASE_LEAVE_TYPES = [
  {
    name: "Annual Leave", code: "AL", color: "#FF7F00", quarterlyCredit: 6, carryForward: false,
    description: "6 days are credited every quarter (24 a year). Someone joining part-way through a quarter gets a pro rata share for that quarter.",
    policy: JSON.stringify({ prorate: true, allowHalfDay: true }),
  },
  RESTRICTED_TYPE(),
  {
    name: "Marriage Leave", code: "ML", color: "#EC4899", carryForward: false,
    description: "Up to 5 days for your wedding.",
    policy: JSON.stringify({ eventBased: true, maxPerRequest: 5, eventLimit: 1, eventScope: "SERVICE", allowHalfDay: false, prorate: false }),
  },
  {
    name: "Bereavement Leave", code: "BL", color: "#64748B", carryForward: false,
    description: "2 days for a sudden demise in the family.",
    policy: JSON.stringify({ eventBased: true, maxPerRequest: 2, eventLimit: 0, eventScope: "SERVICE", allowHalfDay: false, prorate: false }),
  },
  {
    name: "Compensatory Off", code: "CO", color: "#10B981", isCompOff: true, carryForward: false,
    description: "Worked on a holiday or weekly off? Request comp-off; once your manager approves, take it as a half day or a full day.",
    policy: JSON.stringify({ allowHalfDay: true }),
  },
  { name: "Loss of Pay", code: "LOP", color: "#66625c", paid: false, carryForward: false },
];

/** Optional holidays: 2 per half-year, taken only on a restricted-holiday date. */
function RESTRICTED_TYPE() {
  return {
    name: "Restricted Holiday", code: "RH", color: "#14B8A6", halfYearlyCredit: 2, restrictedOnly: true, carryForward: false,
    description: "Pick from the restricted holidays in the holiday calendar. 2 are credited for January–June and 2 for July–December; unused ones lapse at the end of each half.",
    policy: JSON.stringify({ prorate: false, allowHalfDay: false, pastDays: 30 }),
  };
}

/** Adds the Restricted Holiday leave type if this organisation doesn't have one yet. */
export async function ensureRestrictedType(db: { leaveType: Pick<PrismaClient["leaveType"], "findFirst" | "findUnique" | "create"> }) {
  const found = await db.leaveType.findFirst({ where: { restrictedOnly: true } });
  if (found) return found;
  const t = RESTRICTED_TYPE();
  return (await db.leaveType.findUnique({ where: { code: t.code } }))
    ? db.leaveType.create({ data: { ...t, code: "RSH" } })
    : db.leaveType.create({ data: t });
}

/** Shift, leave types and letter templates. Safe to run twice: it only adds what is missing. Returns the default shift id. */
export async function createBaseData(db: Pick<PrismaClient, "shift" | "leaveType" | "letterTemplate">, signatory: string) {
  const shift = (await db.shift.findFirst({ orderBy: { name: "asc" } }))
    ?? (await db.shift.create({ data: { name: "General", start: "10:00", end: "19:00", graceMinutes: 15, halfDayMinutes: 270, saturday: "FULL", satEnd: "15:00", sundayOff: true } }));
  for (const t of BASE_LEAVE_TYPES) if (!(await db.leaveType.findUnique({ where: { code: t.code } }))) await db.leaveType.create({ data: t });
  for (const [type, t] of Object.entries(LETTERS))
    if (!(await db.letterTemplate.findUnique({ where: { type } }))) await db.letterTemplate.create({ data: { type, title: t.title, body: t.body, signatory } });
  return shift.id;
}

/**
 * One-time switch of an existing organisation to the 2027 attendance and leave policy (ZP-20: safe version).
 * Policy content is unchanged: 10:00–19:00 on weekdays, 10:00–15:00 on Saturdays; Annual Leave (credits from 1 Jan 2027),
 * Marriage and Bereavement Leave and Restricted Holiday added if missing; Casual, Sick and Earned Leave set inactive
 * (never deleted; history and balances kept).
 *
 * Safety rules:
 * - Explicit targets only. A shift is changed only if it is exactly the pre-2027 built-in default (10:00–18:30,
 *   Saturday HALF, no Saturday end time). A shift already on the 2027 values counts as done. If any other shift starts
 *   at 10:00 (a custom shift), or there is neither a default nor a done shift, NOTHING is changed: HR admins get one
 *   notice with the values to apply themselves in Settings → Shifts. There is no fallback to "the first shift".
 * - Atomic: every change, the before/after snapshot, the audit entry and the completion flag are written in one
 *   transaction, behind a lock row, so a failure leaves nothing half-done and simultaneous runs apply it once.
 * - The completion flag is written only with a successful run. A failure is retried at most once an hour, and HR
 *   admins get at most one failure notice a day.
 * - An old flag without its completion audit entry (an interrupted run of the earlier version) is reported to HR with
 *   what is missing; nothing is repaired automatically.
 * Rollback: docs/POLICY-2027.md (restores only items that still have the values this run gave them).
 */
const FLAG = "migration:policy-2027";
const DONE_AUDIT = "Applied the 2027 attendance and leave policy";
const OLD_DEFAULT = { start: "10:00", end: "18:30", saturday: "HALF", satEnd: "" };
const NEW_VALUES = { start: "10:00", end: "19:00", saturday: "FULL", satEnd: "15:00" };
const same = (x: { start: string; end: string; saturday: string; satEnd: string }, v: typeof NEW_VALUES) =>
  x.start === v.start && x.end === v.end && x.saturday === v.saturday && x.satEnd === v.satEnd;

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
/** A notice to HR admins at most once per key: the key and the notices are written together. */
async function noticeOnce(c: Tx | PrismaClient, key: string, title: string, body: string) {
  if (await c.setting.findUnique({ where: { key } })) return;
  await c.setting.create({ data: { key, value: new Date().toISOString() } });
  const admins = await c.user.findMany({ where: { active: true, role: { in: ["ADMIN", "SUPER_ADMIN"] } }, select: { id: true } });
  await c.notification.createMany({ data: admins.map((a) => ({ userId: a.id, title, body: body.slice(0, 2000), link: "/settings" })) });
}

export async function applyPolicy2027(db: PrismaClient): Promise<boolean> {
  const flag = await db.setting.findUnique({ where: { key: FLAG } });
  if (flag) {
    if (flag.value === "seed" || (await db.auditLog.findFirst({ where: { entity: "Policy", details: DONE_AUDIT }, select: { id: true } }))) return false;
    // Flag without its completion entry: an earlier version was interrupted. Report what's missing, change nothing.
    const missing: string[] = [];
    for (const t of BASE_LEAVE_TYPES) if (t.code !== "RH" && !(await db.leaveType.findFirst({ where: { OR: [{ code: t.code }, { name: t.name }] } }))) missing.push(`${t.name} missing`);
    if (!(await db.leaveType.findFirst({ where: { restrictedOnly: true } }))) missing.push("Restricted Holiday missing");
    for (const t of await db.leaveType.findMany({ where: { code: { in: ["CL", "SL", "EL"] }, active: true } })) missing.push(`${t.name} still active`);
    await noticeOnce(db, `${FLAG}:notice:partial`, "2027 policy update may be incomplete",
      `An earlier automatic update was interrupted. Please check in Settings: ${missing.join("; ") || "leave types look complete; check that your shifts use 10:00–19:00 and 10:00–15:00 on Saturdays"}. Nothing was changed automatically.`);
    return false;
  }
  const lastFail = await db.setting.findUnique({ where: { key: `${FLAG}:last-fail` } });
  if (lastFail && Date.now() - new Date(lastFail.value).getTime() < 3600_000) return false;
  await ensureLockRow(db, "lock:policy-2027");
  try {
    return await db.$transaction(async (tx) => {
      // Lock row: a second run waits here, then sees the flag and stops.
      await lockRow(tx as unknown as Db, "lock:policy-2027");
      if (await tx.setting.findUnique({ where: { key: FLAG } })) return false;
      const shifts = await tx.shift.findMany({ orderBy: { name: "asc" } });
      const targets = shifts.filter((x) => same(x, OLD_DEFAULT));
      const done = shifts.filter((x) => same(x, NEW_VALUES));
      const custom = shifts.filter((x) => x.start === "10:00" && !targets.includes(x) && !done.includes(x));
      if (custom.length || (!targets.length && !done.length)) {
        await noticeOnce(tx, `${FLAG}:notice:no-target`, "2027 shift timings need your review",
          `The automatic 2027 policy update changed nothing because it couldn't tell which shift to update safely. Shifts: ${shifts.map((x) => `${x.name} ${x.start}–${x.end}, Saturday ${x.saturday}${x.satEnd ? ` until ${x.satEnd}` : ""}`).join("; ") || "none"}. The 2027 policy uses 10:00–19:00 on weekdays and 10:00–15:00 on Saturdays (Saturday rule "Full day", Saturday end 15:00). Update the right shift in Settings → Shifts, and review the leave types in Settings.`);
        await tx.auditLog.create({ data: { actorName: "system", action: "skip", entity: "Policy", details: `2027 policy not applied: no unambiguous shift (${custom.length} custom 10:00 shift(s))` } });
        return false;
      }
      const snap: { shifts: { id: string; name: string; before: typeof OLD_DEFAULT; after: typeof NEW_VALUES }[]; created: { id: string; code: string }[]; deactivated: { id: string; code: string }[]; at: string } =
        { shifts: [], created: [], deactivated: [], at: new Date().toISOString() };
      for (const sh of targets) {
        await tx.shift.update({ where: { id: sh.id }, data: NEW_VALUES });
        snap.shifts.push({ id: sh.id, name: sh.name, before: { ...OLD_DEFAULT }, after: { ...NEW_VALUES } });
      }
      for (const t of BASE_LEAVE_TYPES) {
        if (t.code === "RH") continue;
        const p = JSON.parse(t.policy ?? "{}");
        if (t.code === "AL") p.creditFrom = "2027-01-01";
        const found = await tx.leaveType.findFirst({ where: { OR: [{ code: t.code }, { name: t.name }] } });
        if (!found) snap.created.push({ id: (await tx.leaveType.create({ data: { ...t, policy: JSON.stringify(p) } })).id, code: t.code });
        else if (t.code === "CO" && !found.description) await tx.leaveType.update({ where: { id: found.id }, data: { description: t.description } });
      }
      if (!(await tx.leaveType.findFirst({ where: { restrictedOnly: true } }))) snap.created.push({ id: (await ensureRestrictedType(tx)).id, code: "RH" });
      for (const t of await tx.leaveType.findMany({ where: { code: { in: ["CL", "SL", "EL"] }, active: true } })) {
        await tx.leaveType.update({ where: { id: t.id }, data: { active: false } });
        snap.deactivated.push({ id: t.id, code: t.code });
      }
      await tx.setting.create({ data: { key: `${FLAG}:snapshot`, value: JSON.stringify(snap) } });
      await tx.auditLog.create({ data: { actorName: "system", action: "update", entity: "Policy", details: DONE_AUDIT } });
      await tx.auditLog.create({ data: { actorName: "system", action: "update", entity: "Policy", details: `2027 policy details: ${snap.shifts.length} shift(s) updated (${snap.shifts.map((x) => x.name).join(", ") || "none"}), leave types added: ${snap.created.map((x) => x.code).join(", ") || "none"}, set inactive: ${snap.deactivated.map((x) => x.code).join(", ") || "none"}` } });
      await tx.setting.create({ data: { key: FLAG, value: snap.at } }); // completion flag, only with everything above
      return true;
    }, { timeout: 30000 });
  } catch (e) {
    const now = new Date().toISOString();
    await db.setting.upsert({ where: { key: `${FLAG}:last-fail` }, create: { key: `${FLAG}:last-fail`, value: now }, update: { value: now } }).catch(() => {});
    await noticeOnce(db, `${FLAG}:notice:failed:${now.slice(0, 10)}`, "2027 policy update failed", "The automatic 2027 attendance and leave policy update failed and nothing was changed. It will try again in an hour. If this repeats, check the server log.").catch(() => {});
    throw e;
  }
}
