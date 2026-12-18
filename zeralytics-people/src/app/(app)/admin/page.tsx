import Link from "next/link";
import { AlertTriangle, CalendarDays, Clock, MapPin, UserCheck, UserX, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { pendingApprovals } from "@/lib/approvals";
import { ensureQuartersCredited } from "@/lib/leave";
import { getSettings } from "@/lib/settings";
import { dateKey, fmtDate, fmtTime, weekday } from "@/lib/time";
import { mapsLink } from "@/lib/geo";
import { Approvals } from "@/components/approvals";
import { Avatar, Badge, Card, PageHeader, Stat, Status } from "@/components/ui";
import { SelfieThumb } from "@/components/selfie-thumb";

export default async function AdminDashboard() {
  await requireAdmin();
  await ensureQuartersCredited();
  const today = dateKey();
  const s = await getSettings();
  const [users, att, leave, items, holiday] = await Promise.all([
    db.user.findMany({ where: { active: true }, include: { department: true }, orderBy: { name: "asc" } }),
    db.attendance.findMany({ where: { date: today }, include: { user: { include: { office: true } } }, orderBy: { checkInAt: "desc" } }),
    db.leaveRequest.findMany({ where: { status: "APPROVED", fromDate: { lte: today }, toDate: { gte: today } }, include: { leaveType: true } }),
    pendingApprovals({}),
    db.holiday.findUnique({ where: { date: today } }),
  ]);
  const working = s.workingDays.split(",").map(Number).includes(weekday(today)) && !holiday;
  const inIds = new Set(att.map((a) => a.userId)), leaveIds = new Set(leave.map((l) => l.userId));
  const notIn = working ? users.filter((u) => !inIds.has(u.id) && !leaveIds.has(u.id)) : [];
  const late = att.filter((a) => a.status === "LATE").length;
  const outside = att.filter((a) => !a.checkInInFence);

  return (
    <div className="space-y-6">
      <PageHeader title="Organisation dashboard" subtitle={`${fmtDate(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${holiday ? ` · Holiday: ${holiday.name}` : !working ? " · Weekly off" : ""}`}
        actions={<Link href="/admin/attendance" className="btn-ghost">Full attendance log</Link>} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Employees" value={users.length} icon={<Users size={20} />} />
        <Stat label="Checked in" value={att.length} hint={`${users.length ? Math.round((att.length / users.length) * 100) : 0}% of team`} accent="green" icon={<UserCheck size={20} />} />
        <Stat label="Late" value={late} hint={`after ${s.shiftStart} + ${s.graceMinutes}m`} accent="sun" icon={<Clock size={20} />} />
        <Stat label="On leave" value={leave.length} accent="blue" icon={<CalendarDays size={20} />} />
        <Stat label="Not in yet" value={notIn.length} accent="red" icon={<UserX size={20} />} />
      </div>

      {outside.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-sun-300 bg-sun-100 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div><b>{outside.length} check-in(s) outside the geofence today:</b> {outside.map((a) => `${a.user.name} (${a.checkInDistanceM ?? "?"} m)`).join(", ")}</div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Live check-ins" pad={false}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Employee</th><th>In</th><th>Out</th><th>Location</th><th>Status</th></tr></thead>
              <tbody>
                {att.map((a) => (
                  <tr key={a.id}>
                    <td><div className="flex items-center gap-3"><SelfieThumb k={a.checkInSelfie} size={38} /><div><div className="font-medium">{a.user.name}</div><div className="text-xs text-muted">{a.user.designation}</div></div></div></td>
                    <td className="whitespace-nowrap">{fmtTime(a.checkInAt)}</td>
                    <td className="whitespace-nowrap">{fmtTime(a.checkOutAt)}</td>
                    <td>
                      <a href={mapsLink(a.checkInLat, a.checkInLng)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold hover:underline">
                        <MapPin size={13} className={a.checkInInFence ? "text-emerald-600" : "text-amber-600"} />
                        {a.checkInInFence ? <span className="text-emerald-700">{a.user.office?.name ?? "Recorded"}</span> : <span className="text-amber-700">{a.checkInDistanceM} m away</span>}
                      </a>
                    </td>
                    <td><Status s={a.status} /></td>
                  </tr>
                ))}
                {att.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-muted">No check-ins yet today.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Not checked in" pad={false}>
          <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
            {notIn.map((u) => (
              <li key={u.id} className="flex items-center gap-3 px-5 py-3">
                <Avatar name={u.name} size={32} />
                <div className="flex-1 text-sm"><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.department?.name ?? u.designation}</div></div>
                <Badge tone="red">Absent</Badge>
              </li>
            ))}
            {notIn.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted">{working ? "Everyone is accounted for." : "Not a working day."}</li>}
          </ul>
        </Card>
      </div>
      <Card title={`Pending leave approvals (${items.length})`} pad={false}><Approvals items={items} /></Card>
    </div>
  );
}
