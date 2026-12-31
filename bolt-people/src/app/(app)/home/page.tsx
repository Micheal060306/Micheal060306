import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { ensureQuartersCredited } from "@/lib/leave";
import { dayStatuses } from "@/lib/attendance";
import { endOn, requiredMinutes, shiftFor } from "@/lib/shift";
import { checkInClosedReason } from "@/lib/day-rule";
import { wallPosts } from "@/lib/wall";
import { mapsLink } from "@/lib/geo";
import { addDays, dateKey, fmtDate, fmtDuration, fmtHm, fmtTime, hmToMin, minutesOfDay, weekday } from "@/lib/time";
import { PunchCard, ShiftCountdown } from "@/components/punch-card";
import { Wall } from "@/components/wall";
import { BirthdayBanner } from "@/components/birthday-banner";
import { birthdaysOn } from "@/lib/birthdays";
import { TodayPlan } from "@/components/work-plan";
import { needsWorkPlan } from "@/lib/work-plan";
import { InstallBanner } from "@/components/install-app";
import { SetupReminder } from "@/components/setup-guide";
import { setupGuide } from "@/lib/setup-guide";
import { isAdmin } from "@/lib/roles";
import { Avatar, Card, Empty, Status, cx } from "@/components/ui";

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function Overview({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const tab = (await searchParams).tab === "feeds" ? "feeds" : "activities";
  const today = dateKey();
  await ensureQuartersCredited();
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  const [s, shift, att, logs, departments, week, manager, deptMembers] = await Promise.all([
    getSettings(), shiftFor(user),
    db.attendance.findUnique({ where: { userId_date: { userId: user.id, date: today } } }),
    db.timeLog.findMany({ where: { userId: user.id, date: today }, include: { department: true }, orderBy: { createdAt: "asc" } }),
    db.department.findMany({ orderBy: { name: "asc" } }),
    dayStatuses(user, monday, addDays(monday, 6)),
    user.managerId ? db.user.findUnique({ where: { id: user.managerId }, include: { attendance: { where: { date: today } } } }) : null,
    user.departmentId ? db.user.findMany({ where: { departmentId: user.departmentId, active: true, id: { not: user.id } }, include: { attendance: { where: { date: today } } }, orderBy: { name: "asc" } }) : [],
  ]);
  const posts = tab === "feeds" ? await wallPosts(user.id, { feed: user.departmentId }) : [];
  const hour = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const status = (a?: { checkOutAt: Date | null }[]) => (!a?.length ? "Yet to check-in" : a[0].checkOutAt ? "Checked out" : "In");
  const planned = logs.filter((l) => l.planned);
  // Daily target: the hours that must be worked today (9 h on weekdays, Saturday's shorter shift on Saturdays).
  const planRequired = needsWorkPlan(user.department?.name);
  const meta = { departmentId: user.departmentId ?? "", role: user.designation, date: today, target: requiredMinutes(today, shift) };
  const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
  const closedNote = !att ? await checkInClosedReason(user, today)
    : att && !att.checkOutAt && att.status === "ABSENT" ? `Check-out closed${HM.test(s.checkOutCutoff) ? ` at ${fmtHm(s.checkOutCutoff)}` : ""}. Today counts as leave; raise a regularization if you worked.` : "";
  const deptOpts = departments.map((p) => ({ id: p.id, name: p.name, color: p.color }));
  const toItem = (e: (typeof logs)[number]) => ({ id: e.id, departmentId: e.departmentId, category: e.category, task: e.task, description: e.description, priority: e.priority,
    minutes: e.planned ? e.plannedMinutes : e.minutes, status: e.status, remark: e.remark, actual: e.minutes, planned: e.planned });
  const guide = isAdmin(user) ? await setupGuide() : null;

  return (
    <>
    <h1 className="sr-only">Home</h1>
    {guide && <SetupReminder g={guide} orgName={s.orgName} />}
    <InstallBanner />
    <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
      <div className="space-y-5">
        <PunchCard
          user={{ name: user.name, empCode: user.empCode, designation: user.designation, photo: user.photo }}
          state={!att ? "none" : att.checkOutAt ? "out" : "in"}
          closedNote={closedNote}
          checkInAt={att?.checkInAt.toISOString()}
          checkOutLabel={fmtTime(att?.checkOutAt)}
          mapUrl={att?.checkInLat != null ? mapsLink(att.checkInLat, att.checkInLng!) : undefined}
          flow={{
            office: user.location ? { name: user.location.name, lat: user.location.lat, lng: user.location.lng } : null,
            departments: deptOpts, meta, planRequired, items: planned.map(toItem),
          }}
        />
        {manager && (
          <Card title="Reporting Manager">
            <div className="flex items-center gap-3">
              <Avatar name={manager.name} photo={manager.photo} size={40} />
              <div className="min-w-0 flex-1"><div className="text-xs text-muted">{manager.empCode}</div><div className="font-semibold">{manager.name}</div></div>
              <StatusDot s={status(manager.attendance)} />
            </div>
          </Card>
        )}
        <Card title={`Department Members${user.department ? ` · ${user.department.name}` : ""}`} pad={false}>
          {deptMembers.length === 0 ? <p className="p-5 text-sm text-muted">{user.departmentId ? "You're the only one in your department so far." : "You haven't been added to a department yet."}</p> : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {deptMembers.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-2.5">
                  <Avatar name={m.name} photo={m.photo} size={32} />
                  <div className="min-w-0 flex-1 text-sm"><div className="truncate font-medium">{m.name}</div><div className="text-xs text-muted">{m.empCode}</div></div>
                  <StatusDot s={status(m.attendance)} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="min-w-0 space-y-5">
        <div className="flex gap-1 border-b border-line">
          {(["activities", "feeds"] as const).map((t) => (
            <Link key={t} href={t === "activities" ? "/home" : "/home?tab=feeds"} className={cx("relative px-4 py-2.5 text-sm font-semibold capitalize", tab === t ? "text-brand-600" : "text-muted hover:text-ink")}>
              {t}{tab === t && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand-500" />}
            </Link>
          ))}
          <Link href="/profile" className="px-4 py-2.5 text-sm font-semibold text-muted hover:text-ink">Profile</Link>
        </div>

        {tab === "feeds" ? <div className="space-y-4"><BirthdayBanner meId={user.id} departmentId={null} people={await birthdaysOn(today)} /><Wall posts={posts} departmentId={null} placeholder="Post to the organization wall…" /></div> : (
          <>
            <div className="card flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-brand-50 to-surface p-5">
              <div>
                <div className="font-display text-xl font-bold">{greet}, {user.name.split(" ")[0]}</div>
                <div className="mt-1 text-sm text-muted">
                  {att && !att.checkOutAt ? <ShiftCountdown shiftEnd={endOn(today, shift)} checkedIn /> : att ? `You worked ${fmtDuration(att.workMinutes)} today.` : `Have a productive day! Your shift is ${shift.name} [${shift.start} – ${endOn(today, shift)}].`}
                </div>
              </div>
              {att && <div className="text-right text-sm"><div className="text-muted">Total hours today</div><div className="font-display text-2xl font-bold">{fmtDuration(att.checkOutAt ? att.workMinutes : Math.round((Date.now() - att.checkInAt.getTime()) / 60000))}</div></div>}
            </div>

            <Card title="Work Schedule" action={<span className="text-xs text-muted">{fmtDate(monday, { day: "numeric", month: "short" })} – {fmtDate(addDays(monday, 6), { day: "numeric", month: "short", year: "numeric" })}</span>}>
              <div className="mb-3 text-sm"><span className="font-semibold">{shift.name}</span> <span className="text-muted">[{shift.start} – {shift.end}{shift.satEnd ? `, Sat till ${shift.satEnd}` : ""}]</span></div>
              <div className="grid grid-cols-7 gap-2">
                {week.map((d) => (
                  <div key={d.date} className={cx("rounded-xl border p-2 text-center", d.date === today ? "border-brand-400 bg-brand-50" : "border-line")}>
                    <div className="text-[11px] font-semibold uppercase text-muted">{DAY[weekday(d.date)]}</div>
                    <div className="font-display text-lg font-bold">{Number(d.date.slice(8))}</div>
                    <div className="mt-1 truncate text-[10px] font-semibold">
                      {d.att?.status === "ABSENT" ? <span className="text-red-500" title="No check-out">Absent</span> : d.att ? <span className="text-emerald-700">{fmtDuration(d.att.workMinutes || 0) === "0h" && !d.att.checkOutAt ? "In" : fmtDuration(d.att.workMinutes)}</span>
                        : d.status === "WEEKOFF" ? <span className="text-muted">Weekend</span>
                        : d.status === "HOLIDAY" ? <span className="text-amber-700">Holiday</span>
                        : d.status === "LEAVE" ? <span className="text-brand-600">Leave</span>
                        : d.status === "ABSENT" ? <span className="text-red-500">Absent</span> : <span className="text-muted">{d.weight === 0.5 ? "0.5 Weekend" : "—"}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {(planRequired || logs.length > 0) && <>
            <TodayPlan meta={meta} departments={deptOpts} items={logs.filter((l) => l.planned || (att?.checkOutAt && l.createdAt >= att.checkInAt)).map(toItem)} editable={!!att && !att.checkOutAt} checkedOut={!!att?.checkOutAt} />
            <div className="text-right"><Link href="/time" className="text-sm font-semibold text-brand-500 hover:underline">All time logs →</Link></div>
            </>}
          </>
        )}
      </div>
    </div>
    </>
  );
}

function StatusDot({ s }: { s: string }) {
  const tone = s === "In" ? "text-emerald-700" : s === "Checked out" ? "text-muted" : "text-amber-700";
  return <span className={cx("flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold", tone)}><span className={cx("h-1.5 w-1.5 rounded-full", s === "In" ? "bg-emerald-500" : s === "Checked out" ? "bg-gray-400" : "bg-sun-400")} />{s}</span>;
}
