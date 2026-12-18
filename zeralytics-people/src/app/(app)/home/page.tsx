import Link from "next/link";
import { CalendarDays, Clock, Megaphone, PartyPopper, ClipboardList, ArrowRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { balancesFor, ensureQuartersCredited } from "@/lib/leave";
import { dateKey, fmtDate, fmtTime, fmtDuration } from "@/lib/time";
import { PunchCard } from "@/components/punch-card";
import { Avatar, Card, Empty, Status } from "@/components/ui";

export default async function HomePage() {
  const user = await requireUser();
  const today = dateKey();
  await ensureQuartersCredited();
  const [s, att, entries, projects, balances, holidays, news, leaveToday, myLeave, todayHoliday, week] = await Promise.all([
    getSettings(),
    db.attendance.findUnique({ where: { userId_date: { userId: user.id, date: today } } }),
    db.timesheetEntry.findMany({ where: { userId: user.id, date: today }, include: { project: true }, orderBy: { startTime: "asc" } }),
    db.project.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    balancesFor(user.id, Number(today.slice(0, 4))),
    db.holiday.findMany({ where: { date: { gte: today } }, orderBy: { date: "asc" }, take: 4 }),
    db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 3 }),
    db.leaveRequest.findMany({ where: { status: "APPROVED", fromDate: { lte: today }, toDate: { gte: today } }, include: { user: true, leaveType: true } }),
    db.leaveRequest.findFirst({ where: { userId: user.id, status: "APPROVED", fromDate: { lte: today }, toDate: { gte: today } }, include: { leaveType: true } }),
    db.holiday.findUnique({ where: { date: today } }),
    db.attendance.findMany({ where: { userId: user.id }, orderBy: { date: "desc" }, take: 7 }),
  ]);

  const hour = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const weekMinutes = week.reduce((a, w) => a + w.workMinutes, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{greet}, {user.name.split(" ")[0]} 👋</h1>
        <p className="mt-1 text-sm text-muted">{user.designation}{user.office ? ` · ${user.office.name}` : ""}</p>
      </div>

      <PunchCard
        state={!att ? "none" : att.checkOutAt ? "out" : "in"}
        checkInLabel={fmtTime(att?.checkInAt)}
        checkOutLabel={fmtTime(att?.checkOutAt)}
        inFence={att?.checkInInFence}
        onLeave={myLeave?.leaveType.name ?? null}
        holiday={todayHoliday?.name ?? null}
        flow={{
          office: user.office ? { name: user.office.name, lat: user.office.lat, lng: user.office.lng, radiusM: user.office.radiusM } : null,
          projects: projects.map((p) => ({ id: p.id, name: p.name, color: p.color })),
          shift: { start: s.shiftStart, end: s.shiftEnd },
          slotMinutes: Number(s.slotMinutes),
          geofenceMode: s.geofenceMode,
          allowRemote: user.allowRemote,
          entries: entries.map((e) => ({ id: e.id, startTime: e.startTime, endTime: e.endTime, task: e.task, project: e.project?.name ?? null, status: e.status, remark: e.remark })),
        }}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title={<span className="flex items-center gap-2"><ClipboardList size={17} className="text-brand-500" /> Today&apos;s plan</span>}
          action={<Link href="/timesheets" className="text-sm font-semibold text-brand-500 hover:underline">Timesheets</Link>} pad={false}>
          {entries.length === 0 ? (
            <Empty icon={<ClipboardList size={20} />} title="No plan yet" hint="Your timesheet opens when you check in. Plan your day from shift start to shift end." />
          ) : (
            <ul className="divide-y divide-line">
              {entries.map((e) => (
                <li key={e.id} className="flex items-center gap-4 px-5 py-3">
                  <span className="w-24 shrink-0 font-mono text-xs text-muted">{e.startTime}–{e.endTime}</span>
                  {e.project && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: e.project.color }} title={e.project.name} />}
                  <span className="flex-1 text-sm">{e.task}{e.project && <span className="ml-2 text-xs text-muted">{e.project.name}</span>}</span>
                  <Status s={e.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={<span className="flex items-center gap-2"><Clock size={17} className="text-brand-500" /> This week</span>}>
          <div className="font-display text-3xl font-bold">{fmtDuration(weekMinutes)}</div>
          <div className="text-xs text-muted">logged over the last {week.length} working day(s)</div>
          <div className="mt-4 flex h-24 items-end gap-2">
            {[...week].reverse().map((w) => (
              <div key={w.id} className="flex h-full flex-1 flex-col items-center gap-1" title={`${fmtDate(w.date)} · ${fmtDuration(w.workMinutes)}`}>
                <div className="flex w-full flex-1 items-end"><div className="w-full rounded-md bg-gradient-to-t from-brand-500 to-brand-300" style={{ height: `${Math.max(6, Math.min(100, (w.workMinutes / 600) * 100))}%` }} /></div>
                <span className="text-[10px] text-muted">{fmtDate(w.date, { weekday: "narrow" })}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">Leave balance</h2>
          <Link href="/leave" className="flex items-center gap-1 text-sm font-semibold text-brand-500 hover:underline">Apply leave <ArrowRight size={14} /></Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {balances.map((b) => (
            <div key={b.type.id} className="card relative overflow-hidden p-5">
              <span className="absolute inset-y-0 left-0 w-1" style={{ background: b.type.color }} />
              <div className="text-xs font-semibold uppercase tracking-wide text-muted">{b.type.name}</div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="font-display text-3xl font-bold">{b.type.paid ? b.available : "∞"}</span>
                {b.type.paid && <span className="text-sm text-muted">/ {b.credited} days</span>}
              </div>
              <div className="mt-1 text-xs text-muted">{b.type.paid ? `${b.used} used${b.pending ? ` · ${b.pending} pending` : ""} · +${b.type.quarterlyCredit}/quarter` : "Unpaid · no balance limit"}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={<span className="flex items-center gap-2"><CalendarDays size={17} className="text-brand-500" /> On leave today</span>} pad={false}>
          {leaveToday.length === 0 ? <Empty title="Everyone's in" hint="No approved leave today." /> : (
            <ul className="divide-y divide-line">
              {leaveToday.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={l.user.name} size={32} />
                  <div className="flex-1 text-sm"><div className="font-medium">{l.user.name}</div><div className="text-xs text-muted">{l.leaveType.name}</div></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={<span className="flex items-center gap-2"><PartyPopper size={17} className="text-brand-500" /> Upcoming holidays</span>} pad={false}>
          {holidays.length === 0 ? <Empty title="No upcoming holidays" /> : (
            <ul className="divide-y divide-line">
              {holidays.map((h) => (
                <li key={h.id} className="flex items-center gap-4 px-5 py-3">
                  <div className="flex h-11 w-11 flex-col items-center justify-center rounded-xl bg-sun-100 text-amber-800">
                    <span className="text-[10px] font-bold uppercase">{fmtDate(h.date, { month: "short" })}</span>
                    <span className="font-display text-base font-bold leading-none">{h.date.slice(8)}</span>
                  </div>
                  <div className="text-sm"><div className="font-medium">{h.name}</div><div className="text-xs text-muted">{fmtDate(h.date, { weekday: "long" })}</div></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={<span className="flex items-center gap-2"><Megaphone size={17} className="text-brand-500" /> Announcements</span>} pad={false}>
          {news.length === 0 ? <Empty title="Nothing new" /> : (
            <ul className="divide-y divide-line">
              {news.map((n) => (
                <li key={n.id} className="px-5 py-3">
                  <div className="text-sm font-semibold">{n.title}</div>
                  <div className="mt-0.5 line-clamp-2 text-sm text-muted">{n.body}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
