import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate, fmtDuration } from "@/lib/time";
import { DataTable } from "@/components/data-table";
import { DecideButtons } from "@/components/decide-buttons";
import { Card, PageHeader, Stat, Status } from "@/components/ui";

export default async function TimesheetOps({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : dateKey().slice(0, 7);
  const [logs, sheets] = await Promise.all([
    // Confirmed time only: plan items count once check-out records the time actually spent.
    db.timeLog.findMany({ where: { date: { startsWith: month }, timerStartedAt: null, minutes: { gt: 0 } }, include: { user: true, department: true } }),
    db.timesheet.findMany({ where: { OR: [{ fromDate: { startsWith: month } }, { toDate: { startsWith: month } }] }, include: { user: true }, orderBy: { createdAt: "desc" } }),
  ]);
  const total = logs.reduce((a, l) => a + l.minutes, 0), billable = logs.filter((l) => l.billable).reduce((a, l) => a + l.minutes, 0);
  const byUser = Object.values(logs.reduce<Record<string, { name: string; code: string; min: number; bill: number; days: Set<string> }>>((a, l) => {
    const k = l.userId; a[k] ??= { name: l.user.name, code: l.user.empCode, min: 0, bill: 0, days: new Set() };
    a[k].min += l.minutes; if (l.billable) a[k].bill += l.minutes; a[k].days.add(l.date); return a;
  }, {}));
  const byDepartment = Object.entries(logs.reduce<Record<string, number>>((a, l) => { const k = l.department?.name ?? "No department"; a[k] = (a[k] ?? 0) + l.minutes; return a; }, {})).sort((a, b) => b[1] - a[1]);
  return (
    <div>
      <PageHeader title="Timesheet overview" subtitle="Hours logged across the organization."
        actions={<form className="flex gap-2"><input type="month" name="month" placeholder="YYYY-MM" pattern="\d{4}-\d{2}" title="Year and month, e.g. 2027-01" defaultValue={month} className="input w-44" aria-label="Month" /><button className="btn-ghost">View</button></form>} />
      <div className="mb-5 grid grid-cols-3 gap-3 sm:gap-4">
        <Stat label="Logged" value={fmtDuration(total)} /><Stat label="Billable" value={fmtDuration(billable)} accent="green" hint={total ? `${Math.round((billable / total) * 100)}%` : ""} />
        <Stat label="Timesheets pending" value={sheets.filter((s) => s.status === "PENDING").length} accent="sun" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="lg:col-span-2">
          <DataTable id="ops-ts-users" exportName={`hours-${month}`} logged empty="No time logged this month."
            columns={[{ key: "name", label: "Employee" }, { key: "days", label: "Days", align: "right" }, { key: "hours", label: "Hours", align: "right" }, { key: "billable", label: "Billable", align: "right" }]}
            rows={byUser.map((u) => ({ id: u.code, values: { name: `${u.name} (${u.code})`, days: u.days.size, hours: +(u.min / 60).toFixed(2), billable: +(u.bill / 60).toFixed(2) }, cells: { hours: fmtDuration(u.min), billable: fmtDuration(u.bill) } }))} />
        </div>
        <Card title="By department">
          <ul className="space-y-2 text-sm">{byDepartment.map(([k, v]) => <li key={k} className="flex justify-between"><span className="truncate">{k}</span><b>{fmtDuration(v)}</b></li>)}{!byDepartment.length && <li className="text-muted">Nothing yet.</li>}</ul>
        </Card>
      </div>
      <h2 className="mb-3 mt-6 font-display text-lg font-bold">Submitted timesheets</h2>
      <DataTable id="ops-ts-sheets" exportName={`timesheets-${month}`} logged empty="No timesheets submitted for this month."
        columns={[{ key: "name", label: "Employee" }, { key: "sheet", label: "Timesheet" }, { key: "period", label: "Period" }, { key: "hours", label: "Hours", align: "right" }, { key: "status", label: "Status" }, { key: "actions", label: "" }]}
        rows={sheets.map((s) => ({ id: s.id, values: { name: s.user.name, sheet: s.name, period: `${s.fromDate} – ${s.toDate}`, hours: +(s.minutes / 60).toFixed(2), status: s.status },
          cells: { period: `${fmtDate(s.fromDate, { day: "numeric", month: "short" })} – ${fmtDate(s.toDate)}`, hours: fmtDuration(s.minutes), status: <Status s={s.status} />, actions: s.status === "PENDING" ? <DecideButtons kind="TIMESHEET" id={s.id} /> : null } }))} />
    </div>
  );
}
