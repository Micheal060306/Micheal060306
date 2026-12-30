import type { PrismaClient } from "@prisma/client";

// Starter data for a brand-new organization (no demo people).
export const LETTERS = {
  ADDRESS_PROOF: { title: "Address Proof", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) is working with {{orgName}} as {{designation}} in the {{department}} department since {{joinDate}}.\n\nAs per our records, the residential address of the employee is:\n{{address}}\n\nThis letter is issued on the employee's request for submission to {{purpose}}." },
  BONAFIDE: { title: "Bonafide Certificate", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) is a bonafide employee of {{orgName}}, working as {{designation}} in the {{department}} department since {{joinDate}}.\n\nThis certificate is issued on the employee's request for submission to {{purpose}}." },
  EXPERIENCE: { title: "Experience Letter", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) worked with {{orgName}} as {{designation}} in the {{department}} department from {{joinDate}} to {{lastWorkingDate}}.\n\nDuring this tenure we found the employee sincere, hardworking and professional. We wish them success in their future endeavours." },
};

/** Company leave policy (effective 2027): Annual Leave 6 a quarter, Restricted Holidays half-yearly, Marriage 5 days, Bereavement 2 days, Comp-off. */
export const BASE_LEAVE_TYPES = [
  {
    name: "Annual Leave", code: "AL", color: "#8B3DFF", quarterlyCredit: 6, carryForward: false,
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
  { name: "Loss of Pay", code: "LOP", color: "#6B6880", paid: false, carryForward: false },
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
export async function ensureRestrictedType(db: Pick<PrismaClient, "leaveType">) {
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
 * One-time switch of an existing organisation to the 2027 attendance and leave policy. Runs once (a flag in Settings).
 * - Shifts that start at 10:00 (or the only shift): 10:00–19:00 on weekdays, 10:00–15:00 on Saturdays.
 * - Adds Annual Leave (credits from 1 Jan 2027), Marriage Leave and Bereavement Leave; Restricted Holiday if missing.
 * - Casual, Sick and Earned Leave are set inactive (their history and balances are kept; HR can re-activate them).
 */
export async function applyPolicy2027(db: PrismaClient) {
  const FLAG = "migration:policy-2027";
  if (await db.setting.findUnique({ where: { key: FLAG } })) return false;
  try { await db.setting.create({ data: { key: FLAG, value: new Date().toISOString() } }); } catch { return false; }
  const shifts = await db.shift.findMany({ orderBy: { name: "asc" } });
  const targets = shifts.filter((x) => x.start === "10:00");
  for (const sh of targets.length ? targets : shifts.slice(0, 1))
    await db.shift.update({ where: { id: sh.id }, data: { start: "10:00", end: "19:00", saturday: "FULL", satEnd: "15:00" } });
  for (const t of BASE_LEAVE_TYPES) {
    if (t.code === "RH") continue;
    const p = JSON.parse(t.policy ?? "{}");
    if (t.code === "AL") p.creditFrom = "2027-01-01";
    const found = await db.leaveType.findFirst({ where: { OR: [{ code: t.code }, { name: t.name }] } });
    if (!found) await db.leaveType.create({ data: { ...t, policy: JSON.stringify(p) } });
    else if (t.code === "CO" && !found.description) await db.leaveType.update({ where: { id: found.id }, data: { description: t.description } });
  }
  await ensureRestrictedType(db);
  await db.leaveType.updateMany({ where: { code: { in: ["CL", "SL", "EL"] } }, data: { active: false } });
  await db.auditLog.create({ data: { actorName: "system", action: "update", entity: "Policy", details: "Applied the 2027 attendance and leave policy" } });
  return true;
}
