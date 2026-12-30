import { db } from "./db";
import { priorityLabel, statusLabel as workStatusLabel, workTypeLabel } from "./work-plan";
import { balancesFor } from "./leave";
import { isAdmin } from "./roles";
import { dateKey, fmtTime, minToHm } from "./time";

type Me = { id: string; role: string };
export type Report = { key: string; title: string; description: string; group: string; adminOnly?: boolean };
export const REPORTS: Report[] = [
  { key: "attendance", title: "Daily attendance log", description: "Check-in, check-out, hours, status and source per day.", group: "Attendance" },
  { key: "regularization", title: "Regularization requests", description: "Attendance corrections and their status.", group: "Attendance" },
  { key: "permission", title: "Hourly permission", description: "Permission requests and minutes used.", group: "Attendance" },
  { key: "leave-requests", title: "Leave requests", description: "All leave applied in the period.", group: "Leave" },
  { key: "leave-balance", title: "Leave balance", description: "Credited, booked and available per leave type (current year).", group: "Leave" },
  { key: "time-logs", title: "Time logs", description: "Hours by project and job, billable and non-billable.", group: "Time Tracker" },
  { key: "headcount", title: "Headcount", description: "Active employees by department, location and type.", group: "Employee", adminOnly: true },
  { key: "exits", title: "Exit details", description: "Resignations, reasons and last working days.", group: "Employee", adminOnly: true },
];

async function scopeIds(me: Me) {
  if (isAdmin(me)) return null; // everyone
  if (me.role === "MANAGER") return [me.id, ...(await db.user.findMany({ where: { managerId: me.id }, select: { id: true } })).map((u) => u.id)];
  return [me.id];
}

export async function runReport(me: Me, key: string, from: string, to: string): Promise<{ columns: string[]; rows: (string | number)[][] } | null> {
  const r = REPORTS.find((x) => x.key === key);
  if (!r || (r.adminOnly && !isAdmin(me))) return null;
  const ids = await scopeIds(me);
  const uw = ids ? { userId: { in: ids } } : {};
  const range = { gte: from, lte: to };
  switch (key) {
    case "attendance": {
      const a = await db.attendance.findMany({ where: { ...uw, date: range }, include: { user: true }, orderBy: [{ date: "asc" }, { user: { name: "asc" } }] });
      return { columns: ["Date", "Employee ID", "Name", "Check-in", "Check-out", "Hours", "Status", "Source", "Check-in location (reference)"],
        rows: a.map((x) => [x.date, x.user.empCode, x.user.name, fmtTime(x.checkInAt), x.checkOutAt ? fmtTime(x.checkOutAt) : "", minToHm(x.workMinutes), x.status, x.source, x.checkInLat != null ? `${x.checkInLat.toFixed(5)},${x.checkInLng!.toFixed(5)}` : x.checkInLocNote ? `Not saved: ${x.checkInLocNote}` : ""]) };
    }
    case "regularization": {
      const a = await db.regularization.findMany({ where: { ...uw, date: range }, include: { user: true }, orderBy: { date: "asc" } });
      return { columns: ["Date", "Employee ID", "Name", "In", "Out", "Reason", "Status"], rows: a.map((x) => [x.date, x.user.empCode, x.user.name, x.inTime, x.outTime, x.reason, x.status]) };
    }
    case "permission": {
      const a = await db.hourlyPermission.findMany({ where: { ...uw, date: range }, include: { user: true }, orderBy: { date: "asc" } });
      return { columns: ["Date", "Employee ID", "Name", "From", "To", "Minutes", "Reason", "Status"], rows: a.map((x) => [x.date, x.user.empCode, x.user.name, x.fromTime, x.toTime, x.minutes, x.reason, x.status]) };
    }
    case "leave-requests": {
      const a = await db.leaveRequest.findMany({ where: { ...uw, fromDate: { lte: to }, toDate: { gte: from } }, include: { user: true, leaveType: true }, orderBy: { fromDate: "asc" } });
      return { columns: ["Employee ID", "Name", "Leave type", "From", "To", "Session", "Days", "Reason", "Status"], rows: a.map((x) => [x.user.empCode, x.user.name, x.leaveType.name, x.fromDate, x.toDate, x.session, x.days, x.reason, x.status]) };
    }
    case "leave-balance": {
      const users = await db.user.findMany({ where: { active: true, ...(ids ? { id: { in: ids } } : {}) }, orderBy: { name: "asc" } });
      const year = Number(dateKey().slice(0, 4));
      const rows: (string | number)[][] = [];
      for (const u of users) for (const b of await balancesFor(u.id, year)) rows.push([u.empCode, u.name, b.type.name, b.credited, b.used, b.pending, b.type.paid ? b.available : "—"]);
      return { columns: ["Employee ID", "Name", "Leave type", "Credited", "Booked", "Pending", "Available"], rows };
    }
    case "time-logs": {
      const a = await db.timeLog.findMany({ where: { ...uw, date: range, timerStartedAt: null }, include: { user: true, project: true, job: true }, orderBy: [{ date: "asc" }, { startTime: "asc" }] });
      return { columns: ["Date", "Employee ID", "Name", "Project", "Job", "Work type", "Work item", "Description", "Priority", "From plan", "Planned hours", "Actual hours", "Status", "Note", "Billable"],
        rows: a.map((x) => [x.date, x.user.empCode, x.user.name, x.project?.name ?? (x.planned ? "General" : ""), x.job?.name ?? "", workTypeLabel(x.category), x.task, x.description,
          x.planned ? priorityLabel(x.priority) : "", x.planned ? "Yes" : "No", x.planned ? (x.plannedMinutes / 60).toFixed(2) : "", (x.minutes / 60).toFixed(2),
          x.status === "PLANNED" ? "Not confirmed (no check-out)" : workStatusLabel(x.status), x.remark, x.billable ? "Yes" : "No"]) };
    }
    case "headcount": {
      const u = await db.user.findMany({ where: { active: true }, include: { department: true, location: true } });
      const m = new Map<string, number>();
      for (const x of u) { const k = `${x.department?.name ?? "—"}|${x.location?.name ?? "—"}|${x.employeeType}`; m.set(k, (m.get(k) ?? 0) + 1); }
      return { columns: ["Department", "Location", "Employee type", "Headcount"], rows: [...m].sort().map(([k, n]) => [...k.split("|"), n]) };
    }
    case "exits": {
      const a = await db.exitRequest.findMany({ where: { createdAt: { gte: new Date(from + "T00:00:00Z"), lte: new Date(to + "T23:59:59Z") } }, include: { user: true }, orderBy: { createdAt: "asc" } });
      return { columns: ["Employee ID", "Name", "Submitted", "Reason", "Requested LWD", "Approved LWD", "Status"], rows: a.map((x) => [x.user.empCode, x.user.name, dateKey(x.createdAt), x.reason, x.requestedLwd, x.approvedLwd ?? "", x.status]) };
    }
  }
  return null;
}

export function toCsv(columns: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // neutralise spreadsheet formulas
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
}
