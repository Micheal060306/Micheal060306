import Link from "next/link";
import { Download, MapPin, MapPinOff } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { mapsLink } from "@/lib/geo";
import { dateKey, fmtDate, fmtDuration, fmtTime } from "@/lib/time";
import { SelfieThumb } from "@/components/selfie-thumb";
import { Avatar, Card, PageHeader, Status } from "@/components/ui";

export default async function AttendanceLog({ searchParams }: { searchParams: Promise<{ date?: string; dept?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const date = sp.date ?? dateKey();
  const [users, depts] = await Promise.all([
    db.user.findMany({ where: { active: true, ...(sp.dept ? { departmentId: sp.dept } : {}) }, include: { attendance: { where: { date } }, department: true }, orderBy: { name: "asc" } }),
    db.department.findMany({ orderBy: { name: "asc" } }),
  ]);
  const present = users.filter((u) => u.attendance[0]).length;
  return (
    <div>
      <PageHeader title="Attendance Log" subtitle={`${fmtDate(date, { weekday: "long", day: "numeric", month: "long" })} · ${present}/${users.length} checked in. Location is recorded for reference only.`}
        actions={<Link href={`/reports/attendance?from=${date.slice(0, 7)}-01&to=${date}`} className="btn-ghost"><Download size={15} />Monthly report</Link>} />
      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <label><span className="label">Date</span><input type="date" name="date" defaultValue={date} className="input" /></label>
        <label><span className="label">Department</span><select name="dept" defaultValue={sp.dept ?? ""} className="input w-48"><option value="">All</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <button className="btn-primary">View</button>
      </form>
      <Card pad={false}>
        <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Employee</th><th>Check-in</th><th>Check-out</th><th>Hours</th><th>Source</th><th>Note</th><th>Status</th></tr></thead><tbody>
          {users.map((u) => {
            const a = u.attendance[0];
            return (
              <tr key={u.id}>
                <td><div className="flex items-center gap-3"><Avatar name={u.name} photo={u.photo} size={30} /><div><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.empCode} · {u.department?.name ?? "—"}</div></div></div></td>
                <td>{a ? <div className="flex items-center gap-2">{a.checkInSelfie && <SelfieThumb k={a.checkInSelfie} size={28} />}{fmtTime(a.checkInAt)}{a.checkInLat != null && <a href={mapsLink(a.checkInLat, a.checkInLng!)} target="_blank" rel="noreferrer" className="text-muted hover:text-brand-500" aria-label="Check-in location"><MapPin size={13} /></a>}{a.checkInLocNote && a.checkInLat == null && <span title={`No location: ${a.checkInLocNote}`} className="text-amber-500"><MapPinOff size={13} aria-label={`No location: ${a.checkInLocNote}`} /></span>}</div> : "—"}</td>
                <td>{a?.checkOutAt ? <div className="flex items-center gap-2">{a.checkOutSelfie && <SelfieThumb k={a.checkOutSelfie} size={28} />}{fmtTime(a.checkOutAt)}{a.checkOutLat != null && <a href={mapsLink(a.checkOutLat, a.checkOutLng!)} target="_blank" rel="noreferrer" className="text-muted hover:text-brand-500" aria-label="Check-out location"><MapPin size={13} /></a>}{a.checkOutLocNote && a.checkOutLat == null && <span title={`No location: ${a.checkOutLocNote}`} className="text-amber-500"><MapPinOff size={13} aria-label={`No location: ${a.checkOutLocNote}`} /></span>}</div> : "—"}</td>
                <td>{a?.checkOutAt ? fmtDuration(a.workMinutes) : "—"}</td>
                <td className="text-xs text-muted">{a?.source.toLowerCase() ?? ""}</td>
                <td className="max-w-48 truncate text-xs text-muted">{a?.checkOutNote}</td>
                <td>{a ? <Status s={a.status} /> : <span className="text-xs text-muted">Not checked in</span>}</td>
              </tr>
            );
          })}
        </tbody></table></div>
      </Card>
    </div>
  );
}
