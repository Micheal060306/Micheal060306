import { MapPin, MapPinOff } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { mapsLink } from "@/lib/geo";
import { isAdmin } from "@/lib/roles";
import { dateKey, fmtDate, fmtTime } from "@/lib/time";
import { SelfieThumb } from "@/components/selfie-thumb";
import { Avatar, PageHeader } from "@/components/ui";

export default async function TeamAttendance({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const me = await requireUser();
  const today = dateKey();
  const date = (await searchParams).date ?? today;
  const scope = isAdmin(me) ? {} : me.role === "MANAGER" ? { managerId: me.id } : { departmentId: me.departmentId ?? "__none__", id: { not: me.id } };
  const [users, leaves] = await Promise.all([
    db.user.findMany({ where: { active: true, ...scope }, include: { attendance: { where: { date } }, department: true }, orderBy: { name: "asc" } }),
    db.leaveRequest.findMany({ where: { status: "APPROVED", fromDate: { lte: date }, toDate: { gte: date } }, include: { leaveType: true } }),
  ]);
  const onLeave = (id: string) => leaves.find((l) => l.userId === id);
  const cols = [
    { key: "in", title: "In", tone: "bg-emerald-500", items: users.filter((u) => u.attendance[0] && !u.attendance[0].checkOutAt && u.attendance[0].status !== "ABSENT") },
    { key: "out", title: "Checked out", tone: "bg-slate-400", items: users.filter((u) => u.attendance[0]?.checkOutAt) },
    { key: "leave", title: "On leave", tone: "bg-brand-500", items: users.filter((u) => !u.attendance[0] && onLeave(u.id)) },
    { key: "yet", title: date === today ? "Yet to check-in" : "Absent", tone: "bg-amber-400", items: users.filter((u) => (!u.attendance[0] && !onLeave(u.id)) || u.attendance[0]?.status === "ABSENT") },
  ];
  return (
    <div>
      <PageHeader title="Team Attendance" subtitle={`${fmtDate(date, { weekday: "long", day: "numeric", month: "long" })} · ${users.length} people`}
        actions={<form className="flex gap-2"><input type="date" name="date" defaultValue={date} max={today} className="input" aria-label="Date" /><button className="btn-ghost">Go</button></form>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cols.map((c) => (
          <div key={c.key} className="rounded-2xl bg-surface/60 p-3 ring-1 ring-line">
            <div className="mb-3 flex items-center gap-2 px-1 text-sm font-semibold"><span className={`h-2.5 w-2.5 rounded-full ${c.tone}`} />{c.title}<span className="ml-auto rounded-full bg-canvas px-2 text-xs text-muted">{c.items.length}</span></div>
            <div className="space-y-2">
              {c.items.map((u) => {
                const a = u.attendance[0];
                const l = onLeave(u.id);
                return (
                  <div key={u.id} className="card flex items-center gap-3 p-3">
                    {a?.checkInSelfie ? <SelfieThumb k={a.checkInSelfie} size={36} /> : <Avatar name={u.name} photo={u.photo} size={36} />}
                    <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{u.name}</div>
                      <div className="truncate text-[11px] text-muted">{a ? `${fmtTime(a.checkInAt)}${a.checkOutAt ? ` – ${fmtTime(a.checkOutAt)}` : ""} · ${a.source.toLowerCase()}${a.status === "LATE" ? " · late" : a.status === "ABSENT" ? " · no check-out" : ""}` : l ? l.leaveType.name : u.designation}</div></div>
                    {a?.checkInLat != null && <a href={mapsLink(a.checkInLat, a.checkInLng!)} target="_blank" rel="noreferrer" className="text-muted hover:text-brand-500" aria-label="Location"><MapPin size={14} /></a>}{a?.checkInLocNote && a.checkInLat == null && <span title={`No location: ${a.checkInLocNote}`} className="text-amber-500"><MapPinOff size={14} aria-label={`No location: ${a.checkInLocNote}`} /></span>}
                  </div>
                );
              })}
              {c.items.length === 0 && <p className="px-1 py-3 text-xs text-muted">No one</p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
