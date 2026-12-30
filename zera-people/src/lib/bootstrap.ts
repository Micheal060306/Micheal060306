import type { PrismaClient } from "@prisma/client";

// Starter data for a brand-new organization (no demo people).
export const LETTERS = {
  ADDRESS_PROOF: { title: "Address Proof", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) is working with {{orgName}} as {{designation}} in the {{department}} department since {{joinDate}}.\n\nAs per our records, the residential address of the employee is:\n{{address}}\n\nThis letter is issued on the employee's request for submission to {{purpose}}." },
  BONAFIDE: { title: "Bonafide Certificate", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) is a bonafide employee of {{orgName}}, working as {{designation}} in the {{department}} department since {{joinDate}}.\n\nThis certificate is issued on the employee's request for submission to {{purpose}}." },
  EXPERIENCE: { title: "Experience Letter", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) worked with {{orgName}} as {{designation}} in the {{department}} department from {{joinDate}} to {{lastWorkingDate}}.\n\nDuring this tenure we found the employee sincere, hardworking and professional. We wish them success in their future endeavours." },
};

export const BASE_LEAVE_TYPES = [
  { name: "Casual Leave", code: "CL", color: "#8B3DFF", quarterlyCredit: 2, carryForward: false },
  { name: "Sick Leave", code: "SL", color: "#0EA5E9", quarterlyCredit: 1.5, carryForward: false },
  { name: "Earned Leave", code: "EL", color: "#D99A00", quarterlyCredit: 3, maxBalance: 30, carryForward: true },
  { name: "Compensatory Off", code: "CO", color: "#10B981", isCompOff: true, carryForward: false },
  { name: "Loss of Pay", code: "LOP", color: "#6B6880", paid: false, carryForward: false },
  RESTRICTED_TYPE(),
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
    ?? (await db.shift.create({ data: { name: "General", start: "10:00", end: "18:30", graceMinutes: 15, halfDayMinutes: 270, saturday: "HALF", sundayOff: true } }));
  for (const t of BASE_LEAVE_TYPES) if (!(await db.leaveType.findUnique({ where: { code: t.code } }))) await db.leaveType.create({ data: t });
  for (const [type, t] of Object.entries(LETTERS))
    if (!(await db.letterTemplate.findUnique({ where: { type } }))) await db.letterTemplate.create({ data: { type, title: t.title, body: t.body, signatory } });
  return shift.id;
}
