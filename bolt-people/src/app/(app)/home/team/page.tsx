import { isAdmin } from "@/lib/roles";
import { Mail, MapPin, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { wallPosts } from "@/lib/wall";
import { addDays, dateKey, fmtDate, fmtTime } from "@/lib/time";
import { Wall } from "@/components/wall";
import { BirthdayBanner } from "@/components/birthday-banner";
import { birthdaysOn } from "@/lib/birthdays";
import { Avatar, Card, Empty } from "@/components/ui";

export default async function TeamSpace() {
  const me = await requireUser();
  const today = dateKey();
  if (!me.departmentId) return <Card><Empty title="You're not in a department yet" hint={isAdmin(me) ? "Create departments in the admin panel (Operations → Employees → Departments), then assign people to them." : "HR will add you to a department. Your team appears here once they do."} /></Card>;
  const [dept, members, posts, bdays] = await Promise.all([
    db.department.findUnique({ where: { id: me.departmentId } }),
    db.user.findMany({ where: { departmentId: me.departmentId, active: true }, include: { attendance: { where: { date: today } }, location: true }, orderBy: { name: "asc" } }),
    wallPosts(me.id, { departmentId: me.departmentId }),
    birthdaysOn(today),
  ]);
  // Department-mates first, then the rest of the company
  const inNow = members.filter((m) => m.attendance[0]);
  const recent = [...inNow].sort((a, b) => b.attendance[0].checkInAt.getTime() - a.attendance[0].checkInAt.getTime()).slice(0, 5);
  const locs = new Map<string, number>();
  for (const m of members) locs.set(m.location?.name ?? "Unassigned", (locs.get(m.location?.name ?? "Unassigned") ?? 0) + 1);
  const anniversaries = members.filter((m) => dateKey(m.joinDate).slice(5, 7) === today.slice(5, 7) && dateKey(m.joinDate).slice(0, 4) < today.slice(0, 4));
  const hires = members.filter((m) => dateKey(m.joinDate) >= addDays(today, -15));

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <h1 className="sr-only">Team space</h1>
      <div className="min-w-0 space-y-5">
        <div className="card flex flex-wrap items-center gap-5 p-5">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500 text-onbrand"><Users size={26} /></span>
          <div className="flex-1">
            <div className="font-display text-xl font-bold">{dept?.name}</div>
            <div className="mt-1 flex flex-wrap gap-4 text-sm text-muted">
              {dept?.email && <span className="flex items-center gap-1"><Mail size={14} />{dept.email}</span>}
              <span>Team strength: <b className="text-ink">{members.length}</b></span>
            </div>
          </div>
        </div>
        <h2 className="text-[15px] font-semibold">Department Wall</h2>
        <BirthdayBanner meId={me.id} departmentId={me.departmentId} people={[...bdays.filter((b) => b.departmentId === me.departmentId), ...bdays.filter((b) => b.departmentId !== me.departmentId)]} />
        <Wall posts={posts} departmentId={me.departmentId} placeholder={`Post to the ${dept?.name} wall — @mention teammates`} />
      </div>
      <div className="space-y-5">
        <Card title="Team Availability">
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-emerald-50 p-3"><div className="font-display text-2xl font-bold text-emerald-700">{inNow.length}</div><div className="text-xs font-semibold text-emerald-700">In</div></div>
            <div className="rounded-xl bg-sun-100 p-3"><div className="font-display text-2xl font-bold text-amber-800">{members.length - inNow.length}</div><div className="text-xs font-semibold text-amber-800">Yet to check-in</div></div>
          </div>
        </Card>
        <Card title="Location Diversity">
          {[...locs].map(([name, n]) => (
            <div key={name} className="mb-2 text-sm"><div className="flex justify-between"><span className="flex items-center gap-1"><MapPin size={13} className="text-muted" />{name}</span><b>{n}</b></div>
              <div className="mt-1 h-1.5 rounded-full bg-line"><div className="h-full rounded-full bg-brand-500" style={{ width: `${(n / members.length) * 100}%` }} /></div></div>
          ))}
        </Card>
        <Card title="Recently Checked In" pad={false}>
          {recent.length === 0 ? <p className="p-5 text-sm text-muted">Nobody yet today.</p> : <ul className="divide-y divide-line">{recent.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-2.5"><Avatar name={m.name} photo={m.photo} size={30} /><span className="flex-1 text-sm">{m.name}</span><span className="text-xs text-muted">{fmtTime(m.attendance[0].checkInAt)}</span></li>
          ))}</ul>}
        </Card>
        <Card title="Work Anniversary" pad={false}>
          {anniversaries.length === 0 ? <p className="p-5 text-sm text-muted">None this month.</p> : <ul className="divide-y divide-line">{anniversaries.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-2.5"><Avatar name={m.name} photo={m.photo} size={30} /><span className="flex-1 text-sm">{m.name}</span><span className="text-xs text-muted">{Number(today.slice(0, 4)) - m.joinDate.getUTCFullYear()} yr · {fmtDate(dateKey(m.joinDate), { day: "numeric", month: "short" })}</span></li>
          ))}</ul>}
        </Card>
        <Card title="New Hires (last 15 days)" pad={false}>
          {hires.length === 0 ? <p className="p-5 text-sm text-muted">No new hires.</p> : <ul className="divide-y divide-line">{hires.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-2.5"><Avatar name={m.name} photo={m.photo} size={30} /><div className="text-sm"><div>{m.name}</div><div className="text-xs text-muted">{m.designation}</div></div></li>
          ))}</ul>}
        </Card>
      </div>
    </div>
  );
}
