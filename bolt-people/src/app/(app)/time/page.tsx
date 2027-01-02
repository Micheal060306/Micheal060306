import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { timeOptions } from "@/lib/timeopts";
import { addDays, dateKey, eachDay, fmtDate, fmtDuration, weekday } from "@/lib/time";
import { LogRowActions, LogTimeButton, TimerBar } from "@/components/time-tracker";
import { Badge, Card, PageHeader } from "@/components/ui";
import { workTypeLabel } from "@/lib/work-plan";

const ST: Record<string, ["green" | "sun" | "red" | "gray" | "brand", string]> = { DONE: ["green", "Done"], IN_PROGRESS: ["sun", "In progress"], PARTIAL: ["sun", "In progress"], NOT_DONE: ["red", "Not done"], DROPPED: ["gray", "Dropped"], PLANNED: ["brand", "Awaiting check-out"] };

export default async function TimeLogs({ searchParams }: { searchParams: Promise<{ week?: string; log?: string }> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const today = dateKey();
  const base = sp.week ?? today;
  const start = addDays(base, -((weekday(base) + 6) % 7)), end = addDays(start, 6);
  const [{ departments, jobs }, logs, running] = await Promise.all([
    timeOptions(me.id),
    db.timeLog.findMany({ where: { userId: me.id, date: { gte: start, lte: end }, timerStartedAt: null }, include: { department: true, job: true, timesheet: true }, orderBy: [{ date: "desc" }, { startTime: "asc" }] }),
    db.timeLog.findFirst({ where: { userId: me.id, timerStartedAt: { not: null } }, include: { department: true } }),
  ]);
  // Until check-out, today's plan items are edited in Today's plan on Home (the check-out review records how they went).
  const todayAtt = await db.attendance.findUnique({ where: { userId_date: { userId: me.id, date: today } }, select: { checkOutAt: true } });
  const planOpen = !!todayAtt && !todayAtt.checkOutAt;
  const total = logs.reduce((a, l) => a + l.minutes, 0), billable = logs.filter((l) => l.billable).reduce((a, l) => a + l.minutes, 0);
  const days = eachDay(start, end).reverse().filter((d) => d <= today);
  return (
    <div className="space-y-5">
      <PageHeader title="Time Logs" subtitle={`${fmtDate(start, { day: "numeric", month: "short" })} – ${fmtDate(end)} · ${fmtDuration(total)} logged · ${fmtDuration(billable)} billable`}
        actions={<div className="flex flex-wrap gap-2">
          <Link href={`?week=${addDays(start, -7)}`} className="btn-ghost btn-sm">‹ Prev</Link><Link href="?" className="btn-ghost btn-sm">This week</Link><Link href={`?week=${addDays(start, 7)}`} className="btn-ghost btn-sm">Next ›</Link>
          <LogTimeButton departments={departments} jobs={jobs} today={today} initiallyOpen={sp.log === "1"} />
        </div>} />
      <TimerBar departments={departments} jobs={jobs} running={running ? { task: running.task, department: running.department?.name ?? null, startedAt: running.timerStartedAt!.toISOString() } : null} />
      {days.map((d) => {
        const items = logs.filter((l) => l.date === d);
        if (!items.length && d !== today) return null;
        return (
          <Card key={d} title={<span>{fmtDate(d, { weekday: "long", day: "numeric", month: "short" })}{d === today && <span className="ml-2 text-xs text-brand-600">Today</span>}</span>} action={<span className="text-sm font-semibold">{fmtDuration(items.reduce((a, l) => a + l.minutes, 0))}</span>} pad={false}>
            {items.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Nothing logged yet.</p> : (
              <div className="relative overflow-x-auto"><table className="table"><tbody>
                {items.map((l) => (
                  <tr key={l.id} className="max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-1 max-sm:border-t max-sm:border-line max-sm:px-4 max-sm:py-3 max-sm:first:border-t-0">
                    <td className="w-32 whitespace-nowrap text-muted max-sm:order-4 max-sm:w-auto max-sm:border-0 max-sm:p-0 max-sm:text-xs">{l.startTime ? `${l.startTime}–${l.endTime}` : "—"}</td>
                    <td className="max-sm:order-1 max-sm:min-w-0 max-sm:grow max-sm:basis-[calc(100%-7rem)] max-sm:border-0 max-sm:p-0"><div className="font-medium">{l.task}</div><div className="text-xs text-muted">{l.department ? <span style={{ color: l.department.color }}>● </span> : null}{l.department?.name ?? "No department"}{l.job ? ` › ${l.job.name}` : ""}{l.category ? ` · ${workTypeLabel(l.category)}` : ""}{l.remark ? ` · ${l.remark}` : ""}</div></td>
                    <td className="w-24 max-sm:order-5 max-sm:w-auto max-sm:border-0 max-sm:p-0"><Badge tone={ST[l.status]?.[0] ?? "gray"}>{ST[l.status]?.[1] ?? l.status}</Badge></td>
                    <td className="w-28 whitespace-nowrap text-xs max-sm:order-6 max-sm:w-auto max-sm:border-0 max-sm:p-0">{l.billable ? <span className="text-emerald-700">Billable</span> : <span className="text-muted">Non-billable</span>}</td>
                    <td className="w-24 whitespace-nowrap text-right font-semibold max-sm:order-3 max-sm:w-auto max-sm:border-0 max-sm:p-0 max-sm:text-left max-sm:text-xs">{fmtDuration(l.minutes)}{l.planned && l.plannedMinutes > 0 && <div className="text-[11px] font-normal text-muted">planned {fmtDuration(l.plannedMinutes)}</div>}</td>
                    <td className="w-28 max-sm:order-2 max-sm:ml-auto max-sm:w-auto max-sm:border-0 max-sm:p-0 max-sm:text-right">{l.timesheetId ? <span className="text-xs text-muted">In timesheet</span> : l.planned && l.date === today && planOpen ? <Link href="/home" className="text-xs text-muted hover:underline">In today&apos;s plan</Link> : <LogRowActions log={{ ...l }} departments={departments} jobs={jobs} today={today} />}</td>
                  </tr>
                ))}
              </tbody></table></div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
