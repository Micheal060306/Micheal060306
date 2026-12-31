import "server-only";
import { db } from "./db";
import { getSettings } from "./settings";
import { dateKey } from "./time";

export type GuideStep = { key: string; title: string; hint: string; href: string; done: boolean; manual: boolean };
export type GuideState = { steps: GuideStep[]; done: number; total: number; hidden: boolean };

/** The admin's first-time setup checklist. Each step is ticked from real data, or marked done by hand where nothing can be detected. */
export async function setupGuide(): Promise<GuideState> {
  const year = dateKey().slice(0, 4);
  const [s, locations, departments, holidays, people, audits, row] = await Promise.all([
    getSettings(),
    db.location.count(),
    db.department.count(),
    db.holiday.count({ where: { date: { startsWith: year }, classification: { not: "WORKING" } } }),
    db.user.count({ where: { active: true } }),
    db.auditLog.findMany({ where: { OR: [{ entity: { in: ["Shift", "LeavePolicy", "ApprovalRoutes"] } }, { action: "invite" }] }, select: { entity: true, action: true } }),
    db.setting.findUnique({ where: { key: "setupGuide" } }),
  ]);
  let saved: { done?: string[]; hidden?: boolean } = {};
  try { saved = JSON.parse(row?.value || "{}"); } catch { /* ignore */ }
  const marked = new Set(saved.done ?? []);
  const did = (entity: string) => audits.some((a) => a.entity === entity);
  const steps: (Omit<GuideStep, "done"> & { auto: boolean })[] = [];
  const add = (key: string, title: string, hint: string, href: string, auto: boolean, manual = false) =>
    steps.push({ key, title, hint, href, manual, auto });
  add("profile", "Add your company details", "Contact email, phone and registered address. They appear on letters and the organization page.", "/settings/org", !!(s.contactEmail || s.orgAddress));
  add("locations", "Add your office locations", "Employees and holidays can be assigned to an office.", "/settings/org?tab=locations", locations > 0);
  add("departments", "Create departments", "For example Sales, Training, Operations. Employees pick a department when they add work; Sales employees check in without adding any.", "/operations/employees/departments", departments > 0);
  add("shift", "Check working hours", "The General shift is 10:00–19:00 on weekdays and 10:00–15:00 on Saturdays. Change it if yours is different.", "/operations/shift", did("Shift"), true);
  add("holidays", `Add holidays for ${year}`, "Public and optional holidays. Leave and attendance skip them automatically.", "/operations/leave/holidays", holidays > 0);
  add("leave", "Review leave policies", "Casual, sick and earned leave are set up and credited every quarter. Adjust the days if needed.", "/operations/leave/policy", did("LeavePolicy"), true);
  add("approvals", "Choose who approves requests", "Leave, attendance and timesheets go to the reporting manager by default.", "/settings/approvals", did("ApprovalRoutes"), true);
  add("employees", "Add your employees", "One by one, or import a spreadsheet (CSV).", "/operations/employees", people > 1);
  add("invite", "Invite them to sign in", "Each person gets a private link to set their password.", "/settings/users", audits.some((a) => a.action === "invite"));
  add("app", "Install the app on your phone", "Profile menu → Install app. Check-in takes one tap from the home screen.", "/home", false, true);
  const list = steps.map(({ auto, ...st }) => ({ ...st, done: auto || marked.has(st.key) }));
  const done = list.filter((x) => x.done).length;
  return { steps: list, done, total: list.length, hidden: !!saved.hidden };
}
