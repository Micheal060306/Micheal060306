import Link from "next/link";
import { CalendarCheck2, Clock, LogOut, UserPlus, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { approvalsFor, kindLabel } from "@/lib/approvals";
import { db } from "@/lib/db";
import { addDays, dateKey, fmtDate } from "@/lib/time";
import { Avatar, Card, Stat } from "@/components/ui";

export default async function AdminHome() {
  const me = await requireAdmin();
  const today = dateKey();
  const [active, inToday, late, onLeave, pending, joiners, exits, depts] = await Promise.all([
    db.user.count({ where: { active: true } }),
    db.attendance.count({ where: { date: today } }),
    db.attendance.count({ where: { date: today, status: "LATE" } }),
    db.leaveRequest.count({ where: { status: "APPROVED", fromDate: { lte: today }, toDate: { gte: today } } }),
    approvalsFor(me, "PENDING"),
    db.user.findMany({ where: { active: true, joinDate: { gte: new Date(addDays(today, -30) + "T00:00:00Z") } }, orderBy: { joinDate: "desc" }, take: 5 }),
    db.exitRequest.findMany({ where: { status: "APPROVED" }, include: { user: true }, orderBy: { approvedLwd: "asc" }, take: 5 }),
    db.department.findMany({ include: { _count: { select: { users: { where: { active: true } } } } }, orderBy: { name: "asc" } }),
  ]);
  const byKind = Object.entries(pending.reduce<Record<string, number>>((a, p) => ({ ...a, [p.kind]: (a[p.kind] ?? 0) + 1 }), {}));
  const max = Math.max(1, ...depts.map((d) => d._count.users));
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">HR Admin</h1><p className="text-sm text-muted">{fmtDate(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Active employees" value={active} icon={<Users size={20} />} />
        <Stat label="Checked in today" value={`${inToday}/${active}`} hint={`${late} late`} accent="green" icon={<Clock size={20} />} />
        <Stat label="On leave today" value={onLeave} accent="sun" icon={<CalendarCheck2 size={20} />} />
        <Stat label="Pending approvals" value={pending.length} accent="red" icon={<LogOut size={20} />} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Pending approvals" action={<Link href="/home/approvals" className="text-xs font-semibold text-brand-600">Open</Link>}>
          {byKind.length === 0 ? <p className="text-sm text-muted">All caught up.</p> : <ul className="space-y-2 text-sm">{byKind.map(([k, n]) => <li key={k} className="flex justify-between"><span>{kindLabel(k as never)}</span><b>{n}</b></li>)}</ul>}
        </Card>
        <Card title="New joiners (30 days)" action={<Link href="/admin/employees?new=1" className="text-xs font-semibold text-brand-600"><UserPlus size={14} className="inline" /> Add</Link>} pad={false}>
          {joiners.length === 0 ? <p className="p-5 text-sm text-muted">None.</p> : <ul className="divide-y divide-line">{joiners.map((u) => <li key={u.id} className="flex items-center gap-3 px-5 py-2.5"><Avatar name={u.name} photo={u.photo} size={28} /><span className="flex-1 text-sm">{u.name}</span><span className="text-xs text-muted">{fmtDate(dateKey(u.joinDate), { day: "numeric", month: "short" })}</span></li>)}</ul>}
        </Card>
        <Card title="Upcoming exits" action={<Link href="/admin/offboarding" className="text-xs font-semibold text-brand-600">Manage</Link>} pad={false}>
          {exits.length === 0 ? <p className="p-5 text-sm text-muted">None.</p> : <ul className="divide-y divide-line">{exits.map((e) => <li key={e.id} className="flex items-center gap-3 px-5 py-2.5"><Avatar name={e.user.name} photo={e.user.photo} size={28} /><span className="flex-1 text-sm">{e.user.name}</span><span className="text-xs text-muted">{e.approvedLwd ? fmtDate(e.approvedLwd, { day: "numeric", month: "short" }) : "—"}</span></li>)}</ul>}
        </Card>
      </div>
      <Card title="Headcount by department">
        <div className="space-y-2">{depts.map((d) => <div key={d.id} className="grid grid-cols-[160px_1fr_40px] items-center gap-3 text-sm"><span className="truncate">{d.name}</span><div className="h-2 rounded-full bg-line"><div className="h-full rounded-full bg-brand-500" style={{ width: `${(d._count.users / max) * 100}%` }} /></div><b className="text-right">{d._count.users}</b></div>)}</div>
      </Card>
    </div>
  );
}
