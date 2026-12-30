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
  const [{ projects, jobs }, logs, running] = await Promise.all([
    timeOptions(me.id),
    db.timeLog.findMany({ where: { userId: me.id, date: { gte: start, lte: end }, timerStartedAt: null }, include: { project: true, job: true, timesheet: true }, orderBy: [{ date: "desc" }, { startTime: "asc" }] }),
    db.timeLog.findFirst({ where: { userId: me.id, timerStartedAt: { not: null } }, include: { project: true } }),
  ]);
  const total = logs.reduce((a, l) => a + l.minutes, 0), billable = logs.filter((l) => l.billable).reduce((a, l) => a + l.minutes, 0);
  const days = eachDay(start, end).reverse().filter((d) => d <= today);
  return (
    <div className="space-y-5">
      <PageHeader title="Time Logs" subtitle={`${fmtDate(start, { day: "numeric", month: "short" })} – ${fmtDate(end)} · ${fmtDuration(total)} logged · ${fmtDuration(billable)} billable`}
        actions={<div className="flex flex-wrap gap-2">
          <Link href={`?week=${addDays(start, -7)}`} className="btn-ghost btn-sm">‹ Prev</Link><Link href="?" className="btn-ghost btn-sm">This week</Link><Link href={`?week=${addDays(start, 7)}`} className="btn-ghost btn-sm">Next ›</Link>
          <LogTimeButton projects={projects} jobs={jobs} today={today} initiallyOpen={sp.log === "1"} />
        </div>} />
      <TimerBar projects={projects} jobs={jobs} running={running ? { task: running.task, project: running.project?.name ?? null, startedAt: running.timerStartedAt!.toISOString() } : null} />
      {days.map((d) => {
        const items = logs.filter((l) => l.date === d);
        if (!items.length && d !== today) return null;
        return (
          <Card key={d} title={<span>{fmtDate(d, { weekday: "long", day: "numeric", month: "short" })}{d === today && <span className="ml-2 text-xs text-brand-600">Today</span>}</span>} action={<span className="text-sm font-semibold">{fmtDuration(items.reduce((a, l) => a + l.minutes, 0))}</span>} pad={false}>
            {items.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Nothing logged yet.</p> : (
              <table className="table"><tbody>
                {items.map((l) => (
                  <tr key={l.id}>
                    <td className="w-32 whitespace-nowrap text-muted">{l.startTime ? `${l.startTime}–${l.endTime}` : "—"}</td>
                    <td><div className="font-medium">{l.task}</div><div className="text-xs text-muted">{l.project ? <span style={{ color: l.project.color }}>● </span> : null}{l.project?.name ?? "No project"}{l.job ? ` › ${l.job.name}` : ""}{l.category ? ` · ${workTypeLabel(l.category)}` : ""}{l.remark ? ` · ${l.remark}` : ""}</div></td>
                    <td className="w-24"><Badge tone={ST[l.status]?.[0] ?? "gray"}>{ST[l.status]?.[1] ?? l.status}</Badge></td>
                    <td className="w-28 whitespace-nowrap text-xs">{l.billable ? <span className="text-emerald-600">Billable</span> : <span className="text-muted">Non-billable</span>}</td>
                    <td className="w-24 whitespace-nowrap text-right font-semibold">{fmtDuration(l.minutes)}{l.planned && l.plannedMinutes > 0 && <div className="text-[11px] font-normal text-muted">planned {fmtDuration(l.plannedMinutes)}</div>}</td>
                    <td className="w-28">{l.timesheetId ? <span className="text-xs text-muted">In timesheet</span> : <LogRowActions log={{ ...l }} projects={projects} jobs={jobs} today={today} />}</td>
                  </tr>
                ))}
              </tbody></table>
            )}
          </Card>
        );
      })}
    </div>
  );
}
