import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, dateKey, fmtDate, fmtDuration, hmToMin } from "@/lib/time";
import { Card, PageHeader, Stat } from "@/components/ui";
import { TimesheetEditor } from "@/components/timesheet-editor";

export default async function TimesheetsPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = dateKey();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") && sp.date! <= today ? sp.date! : today;
  const weekStart = addDays(date, -6);
  const [entries, projects, week] = await Promise.all([
    db.timesheetEntry.findMany({ where: { userId: user.id, date }, include: { project: true }, orderBy: { startTime: "asc" } }),
    db.project.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.timesheetEntry.findMany({ where: { userId: user.id, date: { gte: weekStart, lte: date } }, include: { project: true } }),
  ]);
  const mins = (e: { startTime: string; endTime: string }) => hmToMin(e.endTime) - hmToMin(e.startTime);
  const dayMin = entries.reduce((a, e) => a + mins(e), 0);
  const done = entries.filter((e) => e.status === "DONE").length;
  const byProject = new Map<string, { name: string; color: string; min: number }>();
  for (const e of week) {
    const k = e.project?.id ?? "none";
    const cur = byProject.get(k) ?? { name: e.project?.name ?? "No project", color: e.project?.color ?? "#A9A2BC", min: 0 };
    cur.min += mins(e); byProject.set(k, cur);
  }
  const weekTotal = [...byProject.values()].reduce((a, p) => a + p.min, 0);

  return (
    <div>
      <PageHeader title="Timesheets" subtitle="Your day plan from check-in, plus anything you log by hand."
        actions={
          <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1">
            <Link href={`?date=${addDays(date, -1)}`} className="rounded-lg p-2 hover:bg-canvas" aria-label="Previous day"><ChevronLeft size={16} /></Link>
            <span className="min-w-40 text-center text-sm font-semibold">{date === today ? "Today" : fmtDate(date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
            {date < today ? <Link href={`?date=${addDays(date, 1)}`} className="rounded-lg p-2 hover:bg-canvas" aria-label="Next day"><ChevronRight size={16} /></Link> : <span className="p-2 text-line"><ChevronRight size={16} /></span>}
          </div>
        } />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Logged today" value={fmtDuration(dayMin)} />
        <Stat label="Tasks" value={entries.length} accent="blue" />
        <Stat label="Completed" value={`${done}/${entries.length}`} accent="green" />
        <Stat label="Last 7 days" value={fmtDuration(weekTotal)} accent="sun" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TimesheetEditor
            date={date}
            projects={projects.map((p) => ({ id: p.id, name: p.name, color: p.color }))}
            entries={entries.map((e) => ({ id: e.id, startTime: e.startTime, endTime: e.endTime, projectId: e.projectId, project: e.project?.name ?? null, color: e.project?.color ?? null, task: e.task, status: e.status, remark: e.remark }))}
          />
        </div>
        <Card title="Last 7 days by project">
          {weekTotal === 0 ? <p className="text-sm text-muted">Nothing logged yet.</p> : (
            <div className="space-y-4">
              <div className="flex h-3 overflow-hidden rounded-full">
                {[...byProject.values()].map((p) => <div key={p.name} style={{ width: `${(p.min / weekTotal) * 100}%`, background: p.color }} />)}
              </div>
              {[...byProject.values()].sort((a, b) => b.min - a.min).map((p) => (
                <div key={p.name} className="flex items-center gap-3 text-sm">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
                  <span className="flex-1">{p.name}</span>
                  <span className="font-semibold tabular-nums">{fmtDuration(p.min)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
