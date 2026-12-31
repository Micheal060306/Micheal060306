import Link from "next/link";
import { MapPin, MapPinOff } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { dayStatuses } from "@/lib/attendance";
import { mapsLink } from "@/lib/geo";
import { shiftFor, shiftMinutes } from "@/lib/shift";
import { addDays, dateKey, fmtDate, fmtDuration, fmtTime, hmToMin, minutesOfDay, weekday } from "@/lib/time";
import { SelfieThumb } from "@/components/selfie-thumb";
import { Card, PageHeader, Status, cx } from "@/components/ui";

const AXIS_START = 9 * 60, AXIS_END = 20 * 60; // 9 AM – 8 PM
const pct = (m: number) => `${Math.max(0, Math.min(100, ((m - AXIS_START) / (AXIS_END - AXIS_START)) * 100))}%`;
const mins = (d: Date) => minutesOfDay(d);

export default async function AttendanceSummary({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const me = await requireUser();
  const today = dateKey();
  const base = (await searchParams).week ?? today;
  const start = addDays(base, -((weekday(base) + 6) % 7));
  const end = addDays(start, 6);
  const [days, shift] = await Promise.all([dayStatuses(me, start, end), shiftFor(me)]);
  const worked = days.reduce((a, d) => a + (d.att?.workMinutes ?? 0), 0);
  const expected = days.filter((d) => !["HOLIDAY", "WEEKOFF"].includes(d.status) && d.date <= today).reduce((a, d) => a + d.weight * shiftMinutes(shift), 0);
  const present = days.filter((d) => d.att && d.status !== "ABSENT").length;
  const ticks = Array.from({ length: (AXIS_END - AXIS_START) / 60 + 1 }, (_, i) => AXIS_START + i * 60);
  const sS = hmToMin(shift.start), sE = hmToMin(shift.end);

  return (
    <div className="space-y-5">
      <PageHeader title="Attendance Summary" subtitle={`${fmtDate(start, { day: "numeric", month: "short" })} – ${fmtDate(end)} · General shift ${shift.start}–${shift.end}`}
        actions={<div className="flex gap-2"><Link href={`?week=${addDays(start, -7)}`} className="btn-ghost btn-sm">‹ Prev</Link><Link href="?" className="btn-ghost btn-sm">This week</Link><Link href={`?week=${addDays(start, 7)}`} className="btn-ghost btn-sm">Next ›</Link></div>} />
      <div className="grid gap-4 sm:grid-cols-4">
        {[["Days present", String(present)], ["Hours worked", fmtDuration(worked)], ["Expected", fmtDuration(Math.round(expected))], ["Balance", `${worked - expected >= 0 ? "+" : "−"}${fmtDuration(Math.abs(Math.round(worked - expected)))}`]].map(([k, v]) => (
          <div key={k} className="card p-4"><div className="text-xs text-muted">{k}</div><div className="font-display text-xl font-bold">{v}</div></div>
        ))}
      </div>
      <Card pad={false}>
        <div className="grid grid-cols-[120px_1fr_190px] border-b border-line px-5 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted max-md:hidden">
          <span>Day</span>
          <div className="relative h-4">{ticks.map((t) => <span key={t} className="absolute -translate-x-1/2" style={{ left: pct(t) }}>{t % 120 === 0 || t === AXIS_START ? `${((t / 60 + 11) % 12) + 1}${t < 720 ? "AM" : "PM"}` : ""}</span>)}</div>
          <span className="text-right">Hours</span>
        </div>
        <ul className="divide-y divide-line">
          {days.map((d) => {
            const a = d.att;
            const inM = a ? mins(a.checkInAt) : 0;
            const outM = a ? (a.checkOutAt ? mins(a.checkOutAt) : d.date === today ? minutesOfDay() : inM) : 0;
            return (
              <li key={d.date} className={cx("grid items-center gap-3 px-5 py-3 md:grid-cols-[120px_1fr_190px]", d.date === today && "bg-brand-50/40")}>
                <div><div className="text-sm font-semibold">{fmtDate(d.date, { weekday: "short" })} <span className="text-muted">{d.date.slice(8)}</span></div>
                  {d.label && <div className="text-[11px] text-muted">{d.label}</div>}</div>
                <div className="relative h-9 rounded-lg bg-canvas">
                  <div className="absolute inset-y-0 border-x border-dashed border-brand-200 bg-brand-50/50" style={{ left: pct(sS), width: `calc(${pct(sE)} - ${pct(sS)})` }} />
                  {a?.status === "ABSENT" ? (
                    <span className="absolute inset-0 flex items-center justify-center gap-1 text-[11px] font-semibold text-red-500">
                      Absent · checked in {fmtTime(a.checkInAt)} but no check-out ·
                      <Link href={`/attendance/regularization?new=1&date=${d.date}`} className="underline">Regularize</Link>
                    </span>
                  ) : a ? (
                    <>
                      <div className={cx("absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full", a.status === "LATE" ? "bg-amber-400" : a.status === "HALF_DAY" ? "bg-sky-500" : "bg-emerald-500")} style={{ left: pct(inM), width: `calc(${pct(Math.max(outM, inM + 5))} - ${pct(inM)})` }} />
                      <span className="absolute -top-0.5 -translate-x-1/2 text-[10px] font-semibold text-ink/70" style={{ left: pct(inM) }}>{fmtTime(a.checkInAt)}</span>
                      {a.checkOutAt && <span className="absolute -bottom-0.5 -translate-x-1/2 text-[10px] font-semibold text-ink/70" style={{ left: pct(outM) }}>{fmtTime(a.checkOutAt)}</span>}
                    </>
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold text-muted">
                      {d.status === "WEEKOFF" ? "Weekend" : d.status === "HOLIDAY" ? `Holiday · ${d.label}` : d.status === "LEAVE" ? d.label : d.status === "ABSENT" ? <span className="text-red-500">Absent</span> : ""}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2">
                  {a?.checkInSelfie && <SelfieThumb k={a.checkInSelfie} size={26} />}
                  {a?.checkInLat != null && <a href={mapsLink(a.checkInLat, a.checkInLng!)} target="_blank" rel="noreferrer" className="text-muted hover:text-brand-500" aria-label="Check-in location"><MapPin size={15} /></a>}{a?.checkInLocNote && a.checkInLat == null && <span title={`No location: ${a.checkInLocNote}`} className="text-amber-500"><MapPinOff size={15} aria-label={`No location: ${a.checkInLocNote}`} /></span>}
                  <span className="w-20 whitespace-nowrap text-right text-sm font-semibold">{a ? (a.checkOutAt ? fmtDuration(a.workMinutes) : a.status === "ABSENT" ? "0h" : "In") : "—"}</span>
                  {a && <Status s={a.status} />}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      <p className="text-xs text-muted">The shaded band is your shift. Location is shown for reference only. Missed a punch? <Link href="/attendance/regularization?new=1" className="text-brand-600 underline underline-offset-2">Request regularization</Link>.</p>
    </div>
  );
}
