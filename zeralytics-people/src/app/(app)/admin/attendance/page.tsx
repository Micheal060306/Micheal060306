import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, MapPin } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, dateKey, fmtDate, fmtDuration, fmtTime } from "@/lib/time";
import { mapsLink } from "@/lib/geo";
import { Avatar, Badge, Card, PageHeader, Status } from "@/components/ui";
import { SelfieThumb } from "@/components/selfie-thumb";

export default async function AdminAttendance({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = dateKey();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;
  const [users, leaves] = await Promise.all([
    db.user.findMany({
      where: { active: true },
      include: { attendance: { where: { date }, include: { timesheet: true } }, office: true, department: true },
      orderBy: { name: "asc" },
    }),
    db.leaveRequest.findMany({ where: { status: "APPROVED", fromDate: { lte: date }, toDate: { gte: date } }, include: { leaveType: true } }),
  ]);
  const leaveBy = new Map(leaves.map((l) => [l.userId, l.leaveType.name]));

  return (
    <div>
      <PageHeader title="Attendance log" subtitle="Selfies, GPS location and geofence result for every check-in and check-out."
        actions={
          <>
            <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1">
              <Link href={`?date=${addDays(date, -1)}`} className="rounded-lg p-2 hover:bg-canvas" aria-label="Previous day"><ChevronLeft size={16} /></Link>
              <span className="min-w-40 text-center text-sm font-semibold">{fmtDate(date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
              <Link href={`?date=${addDays(date, 1)}`} className="rounded-lg p-2 hover:bg-canvas" aria-label="Next day"><ChevronRight size={16} /></Link>
            </div>
            <a href={`/api/export/attendance?month=${date.slice(0, 7)}`} className="btn-ghost"><Download size={16} /> Export month (CSV)</a>
          </>
        } />
      <Card pad={false}>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Employee</th><th>Check in</th><th>Check out</th><th>Worked</th><th>In location</th><th>Out location</th><th>Plan</th><th>Status</th></tr></thead>
            <tbody>
              {users.map((u) => {
                const a = u.attendance[0];
                const done = a?.timesheet.filter((t) => t.status === "DONE").length ?? 0;
                return (
                  <tr key={u.id}>
                    <td><div className="flex items-center gap-3"><Avatar name={u.name} size={32} /><div><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.empCode} · {u.department?.name ?? "—"}</div></div></div></td>
                    {a ? (
                      <>
                        <td><div className="flex items-center gap-2"><SelfieThumb k={a.checkInSelfie} size={36} /><span className="whitespace-nowrap">{fmtTime(a.checkInAt)}</span></div></td>
                        <td><div className="flex items-center gap-2">{a.checkOutSelfie && <SelfieThumb k={a.checkOutSelfie} size={36} />}<span className="whitespace-nowrap">{fmtTime(a.checkOutAt)}</span></div></td>
                        <td>{a.checkOutAt ? fmtDuration(a.workMinutes) : <Badge tone="blue">Working</Badge>}</td>
                        <td><Loc lat={a.checkInLat} lng={a.checkInLng} ok={a.checkInInFence} d={a.checkInDistanceM} acc={a.checkInAccuracy} /></td>
                        <td>{a.checkOutLat != null ? <Loc lat={a.checkOutLat} lng={a.checkOutLng!} ok={!!a.checkOutInFence} d={a.checkOutDistanceM} acc={a.checkOutAccuracy ?? 0} /> : "—"}</td>
                        <td><Link href={`/admin/timesheets?date=${date}&user=${u.id}`} className="text-xs font-semibold text-brand-500 hover:underline">{done}/{a.timesheet.length} done</Link></td>
                        <td><Status s={a.status} /></td>
                      </>
                    ) : (
                      <><td colSpan={6} className="text-muted">{leaveBy.has(u.id) ? `On leave · ${leaveBy.get(u.id)}` : date > today ? "—" : "No check-in"}</td><td>{leaveBy.has(u.id) ? <Status s="LEAVE" /> : date <= today ? <Status s="ABSENT" /> : null}</td></>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Loc({ lat, lng, ok, d, acc }: { lat: number; lng: number; ok: boolean; d: number | null; acc: number }) {
  return (
    <a href={mapsLink(lat, lng)} target="_blank" rel="noreferrer" className="group inline-flex flex-col text-xs">
      <span className={`inline-flex items-center gap-1 font-semibold ${ok ? "text-emerald-700" : "text-amber-700"}`}><MapPin size={12} />{ok ? "Inside fence" : "Outside fence"}</span>
      <span className="text-muted group-hover:underline">{d != null ? `${d} m` : `${lat.toFixed(4)}, ${lng.toFixed(4)}`} · ±{Math.round(acc)} m</span>
    </a>
  );
}
