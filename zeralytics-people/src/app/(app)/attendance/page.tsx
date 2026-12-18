import Link from "next/link";
import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { monthStatuses } from "@/lib/attendance";
import { dateKey, fmtDate, fmtDuration, fmtTime } from "@/lib/time";
import { mapsLink } from "@/lib/geo";
import { Card, PageHeader, Stat, Status, cx } from "@/components/ui";
import { SelfieThumb } from "@/components/selfie-thumb";

const dayColors: Record<string, string> = {
  PRESENT: "bg-emerald-50 text-emerald-700 ring-emerald-200", LATE: "bg-sun-100 text-amber-800 ring-sun-300",
  HALF_DAY: "bg-sky-50 text-sky-700 ring-sky-200", ABSENT: "bg-red-50 text-red-600 ring-red-200",
  LEAVE: "bg-brand-50 text-brand-600 ring-brand-200", HOLIDAY: "bg-gray-100 text-gray-600 ring-gray-200",
  WEEKOFF: "bg-canvas text-muted ring-line", UPCOMING: "bg-white text-muted ring-line",
};

function monthRange(m: string) {
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { from: `${m}-01`, to: `${m}-${String(last).padStart(2, "0")}` };
}
function shift(m: string, n: number) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : dateKey().slice(0, 7);
  const { from, to } = monthRange(month);
  const days = await monthStatuses(user.id, from, to, user.joinDate);
  const count = (s: string) => days.filter((d) => d.status === s).length;
  const minutes = days.reduce((a, d) => a + (d.att?.workMinutes ?? 0), 0);
  const firstDow = new Date(from + "T00:00:00Z").getUTCDay();

  return (
    <div>
      <PageHeader title="My attendance" subtitle="Every check-in is verified with a selfie and your location."
        actions={
          <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1">
            <Link href={`?month=${shift(month, -1)}`} className="rounded-lg p-2 hover:bg-canvas" aria-label="Previous month"><ChevronLeft size={16} /></Link>
            <span className="min-w-32 text-center text-sm font-semibold">{fmtDate(from, { month: "long", year: "numeric" })}</span>
            <Link href={`?month=${shift(month, 1)}`} className="rounded-lg p-2 hover:bg-canvas" aria-label="Next month"><ChevronRight size={16} /></Link>
          </div>
        } />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Present" value={count("PRESENT") + count("LATE") + count("HALF_DAY")} accent="green" />
        <Stat label="Late" value={count("LATE")} accent="sun" />
        <Stat label="Absent" value={count("ABSENT")} accent="red" />
        <Stat label="On leave" value={count("LEAVE")} accent="brand" />
        <Stat label="Hours" value={fmtDuration(minutes)} accent="blue" />
      </div>

      <Card className="mb-6">
        <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d}>{d}</div>)}
        </div>
        <div className="mt-2 grid grid-cols-7 gap-2">
          {Array.from({ length: firstDow }).map((_, i) => <div key={"b" + i} />)}
          {days.map((d) => (
            <div key={d.date} className={cx("flex min-h-[72px] flex-col rounded-xl p-2 text-left ring-1 ring-inset", dayColors[d.status])} title={d.label || d.status}>
              <span className="text-sm font-bold">{Number(d.date.slice(8))}</span>
              <span className="mt-auto hidden truncate text-[10px] font-semibold sm:block">
                {d.att ? `${fmtTime(d.att.checkInAt)}` : d.status === "UPCOMING" ? "" : d.label || { ABSENT: "Absent", WEEKOFF: "Off", HOLIDAY: "Holiday", LEAVE: "Leave" }[d.status as string]}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Daily log" pad={false}>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Date</th><th>Check in</th><th>Check out</th><th>Hours</th><th>Location</th><th>Status</th></tr></thead>
            <tbody>
              {days.filter((d) => d.att).reverse().map(({ date, att }) => (
                <tr key={date}>
                  <td className="font-medium">{fmtDate(date, { weekday: "short", day: "numeric", month: "short" })}</td>
                  <td><div className="flex items-center gap-2"><SelfieThumb k={att!.checkInSelfie} />{fmtTime(att!.checkInAt)}</div></td>
                  <td><div className="flex items-center gap-2">{att!.checkOutSelfie && <SelfieThumb k={att!.checkOutSelfie} />}{fmtTime(att!.checkOutAt)}</div></td>
                  <td>{att!.checkOutAt ? fmtDuration(att!.workMinutes) : "—"}</td>
                  <td>
                    <a href={mapsLink(att!.checkInLat, att!.checkInLng)} target="_blank" rel="noreferrer" className={cx("inline-flex items-center gap-1 text-xs font-semibold", att!.checkInInFence ? "text-emerald-600" : "text-amber-700")}>
                      <MapPin size={13} />{att!.checkInInFence ? "In office" : `${att!.checkInDistanceM ?? "?"} m away`}
                    </a>
                  </td>
                  <td><Status s={att!.status} /></td>
                </tr>
              ))}
              {!days.some((d) => d.att) && <tr><td colSpan={6} className="py-10 text-center text-muted">No check-ins this month.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
