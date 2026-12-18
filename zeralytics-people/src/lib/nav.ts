export type Sub = { label: string; href: string; adminOnly?: boolean; managerOnly?: boolean };
export type Tab = { label: string; subs: Sub[] };
export type Module = { key: string; label: string; icon: string; tabs: Tab[]; adminOnly?: boolean; more?: boolean };

export const MODULES: Module[] = [
  { key: "home", label: "Home", icon: "home", tabs: [
    { label: "My Space", subs: [{ label: "Overview", href: "/home" }, { label: "Dashboard", href: "/home/dashboard" }, { label: "Calendar", href: "/home/calendar" }, { label: "Profile", href: "/profile" }] },
    { label: "Team", subs: [{ label: "Team Space", href: "/home/team" }, { label: "Members", href: "/home/team/members" }, { label: "Approvals", href: "/home/approvals" }] },
    { label: "Organization", subs: [
      { label: "Overview", href: "/home/org" }, { label: "Announcements", href: "/home/org/announcements" }, { label: "Policies", href: "/home/org/policies" },
      { label: "Employee Tree", href: "/home/org/tree" }, { label: "Department Directory", href: "/home/org/directory" }, { label: "Birthday Folks", href: "/home/org/birthdays" },
    ] },
  ] },
  { key: "leave", label: "Leave Tracker", icon: "leave", tabs: [
    { label: "My Data", subs: [{ label: "Leave Summary", href: "/leave" }, { label: "Leave Requests", href: "/leave/requests" }, { label: "Compensatory Request", href: "/leave/comp-off" }] },
    { label: "Team", subs: [{ label: "Team Leave", href: "/leave/team" }] },
    { label: "Holidays", subs: [{ label: "Holidays", href: "/leave/holidays" }] },
  ] },
  { key: "attendance", label: "Attendance", icon: "attendance", tabs: [
    { label: "My Data", subs: [
      { label: "Attendance Summary", href: "/attendance" }, { label: "Calendar", href: "/attendance/calendar" }, { label: "Expected vs Worked Hours", href: "/attendance/hours" },
      { label: "Regularization", href: "/attendance/regularization" }, { label: "Hourly Permission", href: "/attendance/permission" },
    ] },
    { label: "Team", subs: [{ label: "Team Attendance", href: "/attendance/team" }] },
  ] },
  { key: "time", label: "Time Tracker", icon: "time", tabs: [
    { label: "Time Tracker", subs: [{ label: "Time Logs", href: "/time" }, { label: "Timesheets", href: "/time/timesheets" }, { label: "Jobs", href: "/time/jobs" }, { label: "Projects", href: "/time/projects" }, { label: "Job Schedule", href: "/time/schedule" }] },
  ] },
  { key: "files", label: "Files", icon: "files", tabs: [
    { label: "Files", subs: [{ label: "Organization Files", href: "/files" }, { label: "Department Files", href: "/files/department" }] },
  ] },
  { key: "letters", label: "HR Letters", icon: "letters", tabs: [{ label: "HR Letters", subs: [{ label: "My Requests", href: "/letters" }] }] },
  { key: "tasks", label: "Tasks", icon: "tasks", more: true, tabs: [
    { label: "Tasks", subs: [{ label: "My Tasks", href: "/tasks" }, { label: "Track Tasks", href: "/tasks/assigned" }, { label: "Checklists", href: "/tasks/checklists" }] },
  ] },
  { key: "offboarding", label: "Offboarding", icon: "offboarding", more: true, tabs: [{ label: "Offboarding", subs: [{ label: "Exit Request", href: "/offboarding" }] }] },
  { key: "reports", label: "Reports", icon: "reports", tabs: [{ label: "Reports", subs: [{ label: "All Reports", href: "/reports" }] }] },
  { key: "admin", label: "HR Admin", icon: "admin", adminOnly: true, tabs: [
    { label: "HR Admin", subs: [
      { label: "Dashboard", href: "/admin" }, { label: "Employees", href: "/admin/employees" }, { label: "Attendance Log", href: "/admin/attendance" },
      { label: "Leave Settings", href: "/admin/leave" }, { label: "Offboarding", href: "/admin/offboarding" }, { label: "Settings", href: "/admin/settings" }, { label: "Audit Log", href: "/admin/audit" },
    ] },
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
  { label: "Log Time", href: "/time?log=1" },
];
