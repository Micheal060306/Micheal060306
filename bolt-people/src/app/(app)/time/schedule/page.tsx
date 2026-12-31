import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/roles";
import { dateKey, eachDay } from "@/lib/time";
import { MonthNav, calendarTitle, monthBounds } from "@/components/month-calendar";
import { Card, PageHeader, onColor } from "@/components/ui";

export default async function Schedule({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireUser();
  const m = (await searchParams).month;
  const month = /^\d{4}-\d{2}$/.test(m ?? "") ? m! : dateKey().slice(0, 7);
  const { from, to } = monthBounds(month);
  const days = eachDay(from, to);
  const today = dateKey();
  const jobs = (await db.job.findMany({ where: { startDate: { not: null, lte: to }, OR: [{ endDate: null }, { endDate: { gte: from } }] }, include: { department: true }, orderBy: { startDate: "asc" } }))
    .filter((j) => isAdmin(me) || !j.assigneeIds || j.assigneeIds.split(",").includes(me.id));
  const col = (d: string) => days.indexOf(d < from ? from : d > to ? to : d);
  return (
    <div>
      <PageHeader title={`Job Schedule · ${calendarTitle(month)}`} subtitle="Planned job timelines." actions={<MonthNav month={month} base="/time/schedule" />} />
      <Card pad={false}>
        <div className="relative overflow-x-auto">
          <div className="min-w-[900px]">
            <div className="grid border-b border-line text-center text-[10px] font-semibold text-muted" style={{ gridTemplateColumns: `220px repeat(${days.length}, 1fr)` }}>
              <div className="px-4 py-2 text-left uppercase tracking-wider">Job</div>
              {days.map((d) => <div key={d} className={`py-2 ${d === today ? "bg-brand-50 text-brand-600" : ""}`}>{Number(d.slice(8))}</div>)}
            </div>
            {jobs.length === 0 && <p className="p-8 text-center text-sm text-muted">No scheduled jobs this month.</p>}
            {jobs.map((j) => {
              const s = col(j.startDate!), e = col(j.endDate ?? to);
              return (
                <div key={j.id} className="grid items-center border-b border-line last:border-0" style={{ gridTemplateColumns: `220px repeat(${days.length}, 1fr)` }}>
                  <div className="px-4 py-3 text-sm"><div className="font-medium">{j.name}</div><div className="text-[11px] text-muted">{j.department.name}</div></div>
                  <div className="h-6 rounded-md text-[10px] font-semibold leading-6" style={{ gridColumn: `${s + 2} / ${e + 3}`, background: j.department.color, color: onColor(j.department.color) }}><span className="px-2">{j.status === "COMPLETED" ? "✓ " : ""}{j.hours ? `${j.hours} h` : ""}</span></div>
                </div>
              );
            })}
          </div>
        </div>
      </Card>
    </div>
  );
}
