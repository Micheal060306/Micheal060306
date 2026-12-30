/** Leave policy (4-step wizard): stored as JSON on LeaveType.policy. */
export type LeavePolicy = {
  effectiveAfterMonths: number; // entitlement starts N months after joining
  accrual: "QUARTERLY"; // credits run every quarter (the per-year entitlement ÷ 4)
  prorate: boolean; // joining quarter gets a share by months remaining
  resetCarryMax: number; // max days carried forward at year end (0 = use max balance)
  departments: string[]; // empty = all
  employmentTypes: string[]; // empty = all
  genders: string[]; // empty = all
  exceptUserIds: string[];
  exceed: "BLOCK" | "ALLOW";
  allowHalfDay: boolean;
  pastDays: number; // how many days back a request can start (-1 = any)
  futureDays: number; // how far ahead (-1 = any)
  noticeDays: number; // apply at least N days in advance
  minPerRequest: number;
  maxPerRequest: number; // 0 = no limit
  sandwich: boolean; // count weekly-offs/holidays inside the range
  adminOnly: boolean; // only HR can apply on the employee's behalf
  halfCarry: boolean; // half-yearly credit: unused Jan–Jun allowance carries into Jul–Dec (otherwise it lapses on 30 June)
};
export const DEFAULT_POLICY: LeavePolicy = {
  effectiveAfterMonths: 0, accrual: "QUARTERLY", prorate: true, resetCarryMax: 0,
  departments: [], employmentTypes: [], genders: [], exceptUserIds: [],
  exceed: "BLOCK", allowHalfDay: true, pastDays: 30, futureDays: 365, noticeDays: 0, minPerRequest: 0, maxPerRequest: 0,
  sandwich: false, adminOnly: false, halfCarry: false,
};
export function parsePolicy(json: string | null | undefined): LeavePolicy {
  try { return { ...DEFAULT_POLICY, ...(JSON.parse(json || "{}") as Partial<LeavePolicy>) }; } catch { return { ...DEFAULT_POLICY }; }
}

type U = { id: string; departmentId: string | null; employeeType: string; gender: string; joinDate: Date };
/** Is this leave type available to this employee? */
export function applicable(p: LeavePolicy, u: U) {
  if (p.exceptUserIds.includes(u.id)) return false;
  if (p.departments.length && !p.departments.includes(u.departmentId ?? "")) return false;
  if (p.employmentTypes.length && !p.employmentTypes.includes(u.employeeType)) return false;
  if (p.genders.length && !p.genders.includes(u.gender)) return false;
  return true;
}
export function entitledSince(p: LeavePolicy, joinDate: Date) {
  const d = new Date(joinDate); d.setMonth(d.getMonth() + p.effectiveAfterMonths); return d;
}

/** Restriction checks for a request. Returns an error message or null. */
export function checkRequest(p: LeavePolicy, r: { fromDate: string; toDate: string; session: string; days: number; today: string; byAdmin: boolean }) {
  const diff = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
  if (p.adminOnly && !r.byAdmin) return "Only HR can apply this leave type for you.";
  if (!p.allowHalfDay && r.session !== "FULL") return "Half-day requests aren't allowed for this leave type.";
  if (p.pastDays >= 0 && diff(r.today, r.fromDate) > p.pastDays) return `Requests can start at most ${p.pastDays} day(s) in the past.`;
  if (p.futureDays >= 0 && diff(r.fromDate, r.today) > p.futureDays) return `Requests can start at most ${p.futureDays} day(s) ahead.`;
  if (!r.byAdmin && p.noticeDays > 0 && diff(r.fromDate, r.today) < p.noticeDays) return `Apply at least ${p.noticeDays} day(s) in advance.`;
  if (p.minPerRequest > 0 && r.days < p.minPerRequest) return `Minimum ${p.minPerRequest} day(s) per request.`;
  if (p.maxPerRequest > 0 && r.days > p.maxPerRequest) return `Maximum ${p.maxPerRequest} day(s) per request.`;
  return null;
}
