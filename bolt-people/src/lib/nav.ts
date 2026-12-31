export type Sub = { label: string; href: string; adminOnly?: boolean; managerOnly?: boolean };
export type Tab = { label: string; subs: Sub[] };
export type Module = { key: string; label: string; icon: string; tabs: Tab[]; adminOnly?: boolean; more?: boolean; ops?: boolean; settings?: boolean; desc?: string };
const ops = (key: string, label: string, icon: string, desc: string, subs: [string, string][]): Module =>
  ({ key: `ops-${key}`, label, icon, desc, ops: true, adminOnly: true, tabs: [{ label, subs: subs.map(([l, href]) => ({ label: l, href })) }] });

export const MODULES: Module[] = [
  { key: "home", label: "Home", icon: "home", tabs: [
    { label: "My Space", subs: [{ label: "Overview", href: "/home" }, { label: "Dashboard", href: "/home/dashboard" }, { label: "Calendar", href: "/home/calendar" }, { label: "Profile", href: "/profile" }] },
    { label: "Team", subs: [{ label: "Team Space", href: "/home/team" }, { label: "Members", href: "/home/team/members" }, { label: "Approvals", href: "/home/approvals" }] },
    { label: "Organization", subs: [
      { label: "Overview", href: "/home/org" }, { label: "Announcements", href: "/home/org/announcements" }, { label: "Policies", href: "/home/org/policies" },
      { label: "Employee Tree", href: "/home/org/tree" }, { label: "Department Directory", href: "/home/org/directory" }, { label: "Birthday Folks", href: "/home/org/birthdays" },
    ] },
  ] },
  { key: "onboarding", label: "Onboarding", icon: "onboarding", tabs: [{ label: "Onboarding", subs: [{ label: "My Onboarding", href: "/onboarding" }] }] },
  { key: "leave", label: "Time Off", icon: "leave", tabs: [
    { label: "My Data", subs: [{ label: "Leave Summary", href: "/leave" }, { label: "Leave Requests", href: "/leave/requests" }, { label: "Compensatory Request", href: "/leave/comp-off" }] },
    { label: "Team", subs: [{ label: "Team Leave", href: "/leave/team" }] },
    { label: "Holidays", subs: [{ label: "Holidays", href: "/leave/holidays" }] },
  ] },
  { key: "attendance", label: "Attendance", icon: "attendance", tabs: [
    { label: "My Data", subs: [
      { label: "Attendance Summary", href: "/attendance" }, { label: "Calendar", href: "/attendance/calendar" }, { label: "Expected vs Worked Hours", href: "/attendance/hours" },
      { label: "Regularization", href: "/attendance/regularization" }, { label: "Hourly Permission", href: "/attendance/permission" }, { label: "Shift", href: "/attendance/shift" },
    ] },
    { label: "Team", subs: [{ label: "Team Attendance", href: "/attendance/team" }] },
  ] },
  { key: "time", label: "Timesheet", icon: "time", more: true, tabs: [
    { label: "Timesheet", subs: [{ label: "Time Logs", href: "/time" }, { label: "Timesheets", href: "/time/timesheets" }, { label: "Jobs", href: "/time/jobs" }, { label: "Department Hours", href: "/time/departments" }, { label: "Job Schedule", href: "/time/schedule" }] },
  ] },
  { key: "files", label: "Files", icon: "files", more: true, tabs: [
    { label: "Files", subs: [{ label: "Organization Files", href: "/files" }, { label: "Department Files", href: "/files/department" }] },
  ] },
  { key: "letters", label: "HR Letters", icon: "letters", more: true, tabs: [{ label: "HR Letters", subs: [{ label: "My Requests", href: "/letters" }] }] },
  { key: "tasks", label: "Tasks", icon: "tasks", more: true, tabs: [
    { label: "Tasks", subs: [{ label: "My Tasks", href: "/tasks" }, { label: "Track Tasks", href: "/tasks/assigned" }, { label: "Checklists", href: "/tasks/checklists" }] },
  ] },
  { key: "general", label: "General", icon: "general", more: true, tabs: [{ label: "General", subs: [{ label: "Exit Details", href: "/general" }] }] },
  { key: "offboarding", label: "Offboarding", icon: "offboarding", more: true, tabs: [{ label: "Offboarding", subs: [{ label: "Exit Request", href: "/offboarding" }] }] },
  { key: "operations", label: "Operations", icon: "admin", adminOnly: true, tabs: [{ label: "Operations", subs: [{ label: "Services", href: "/operations" }] }] },
  { key: "reports", label: "Reports", icon: "reports", tabs: [{ label: "Reports", subs: [{ label: "All Reports", href: "/reports" }] }] },

  // ── Operations services (13 tiles) ──
  ops("employees", "Employee Information", "users", "Employee records, departments, designations and insights.", [["Employees", "/operations/employees"], ["User-specific Operations", "/operations/employees/user"], ["Insights", "/operations/employees/insights"], ["Departments", "/operations/employees/departments"], ["Designations", "/operations/employees/designations"]]),
  ops("onboarding", "Onboarding", "onboarding", "Track new joiners, candidates and their forms.", [["Track Onboarding", "/operations/onboarding"], ["Candidates", "/operations/onboarding/candidates"]]),
  ops("leave", "Time Off", "leave", "Leave requests, balances, policies and holidays.", [["Leave Requests", "/operations/leave"], ["Compensatory Request", "/operations/leave/comp-off"], ["Holidays", "/operations/leave/holidays"], ["Customize Balance", "/operations/leave/balance"], ["Customize Policy", "/operations/leave/policy"], ["Exceptional Working Days", "/operations/leave/working-days"]]),
  ops("attendance", "Attendance", "attendance", "Regularization, permissions, daily log, biometric IDs, import and export.", [["Regularization", "/operations/attendance"], ["Hourly Permission", "/operations/attendance/permission"], ["Attendance Log", "/operations/attendance/log"], ["Biometric ID Mapping", "/operations/attendance/biometric"], ["Check-in/out Import & Export", "/operations/attendance/import"]]),
  ops("shift", "Shift", "shift", "Shifts and who works which shift.", [["Manage Shifts", "/operations/shift"], ["Employee Shift Mapping", "/operations/shift/mapping"]]),
  ops("timesheet", "Timesheet", "time", "Logged hours by employee and department.", [["Overview", "/operations/timesheet"]]),
  ops("files", "Files", "files", "Organization and employee files, acknowledgements.", [["Files", "/operations/files"]]),
  ops("letters", "HR Letters", "letters", "Letter requests and templates.", [["Letter Requests", "/operations/letters"]]),
  ops("tasks", "Tasks", "tasks", "All tasks and reusable checklists.", [["All Tasks", "/operations/tasks"]]),
  ops("general", "General", "general", "Custom forms: exit details.", [["Exit Details", "/operations/general"]]),
  ops("offboarding", "Offboarding", "offboarding", "Resignations, terminations and clearances.", [["Track Offboarding", "/operations/offboarding"], ["Manage Requests", "/operations/offboarding/requests"], ["Clearances", "/operations/offboarding/clearances"]]),
  ops("approvals", "Approvals", "approvals", "Every pending request in one inbox.", [["All Approvals", "/operations/approvals"]]),
  ops("data", "Data Administration", "data", "Import and export logs, activity log, localization.", [["Import Log", "/operations/data"], ["Export Log", "/operations/data/export"], ["Activity Log", "/operations/data/activity"], ["Localization", "/operations/data/localization"]]),

  // ── Settings console (gear) ──
  { key: "settings", label: "Settings", icon: "settings", adminOnly: true, settings: true, tabs: [
    { label: "Manage Accounts", subs: [{ label: "Users", href: "/settings/users" }] },
    { label: "Organization", subs: [{ label: "Organization Setup", href: "/settings/org" }] },
    { label: "Access Control", subs: [{ label: "Roles & Permissions", href: "/settings/access" }] },
    { label: "Services", subs: [{ label: "Attendance", href: "/settings/attendance" }, { label: "Time Off", href: "/settings/leave" }, { label: "Approvals", href: "/settings/approvals" }] },
    { label: "Automation", subs: [{ label: "Workflows", href: "/settings/automation" }] },
  ] },
];

/** Find the module, tab and sub for a path (longest matching href wins). */
export function locate(path: string) {
  let best: { m: Module; t: Tab; s: Sub; len: number } | null = null;
  for (const m of MODULES) for (const t of m.tabs) for (const s of t.subs) {
    const hit = path === s.href || path.startsWith(s.href + "/");
    if (hit && (!best || s.href.length > best.len)) best = { m, t, s, len: s.href.length };
  }
  return best;
}

export const QUICK_ACTIONS = [
  { label: "Leave", href: "/leave?apply=1" },
  { label: "Regularization", href: "/attendance/regularization?new=1" },
  { label: "Hourly Permission", href: "/attendance/permission?new=1" },
  { label: "Comp-off", href: "/leave/comp-off?new=1" },
  { label: "Address Proof", href: "/letters?new=ADDRESS_PROOF" },
  { label: "Bonafide Letter", href: "/letters?new=BONAFIDE" },
  { label: "Experience Letter", href: "/letters?new=EXPERIENCE" },
  { label: "Task", href: "/tasks?new=1" },
  { label: "Resignation", href: "/offboarding?new=1" },
  { label: "Log Time", href: "/time?log=1" },
];
