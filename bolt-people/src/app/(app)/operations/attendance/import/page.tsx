import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate, fmtDuration, fmtTime } from "@/lib/time";
import { importAttendance } from "@/app/actions/ops";
import { Check } from "@/components/fields";
import { DataTable } from "@/components/data-table";
import { ImportButton } from "@/components/import-form";
import { Card, PageHeader, Status } from "@/components/ui";

const hm = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(d) : "");

export default async function AttendanceImportExport({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : dateKey().slice(0, 7);
  const [rows, jobs] = await Promise.all([
    db.attendance.findMany({ where: { date: { startsWith: month } }, include: { user: true }, orderBy: [{ date: "desc" }] }),
    db.dataJob.findMany({ where: { module: "Attendance" }, orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  return (
    <div>
      <PageHeader title="Check-in / check-out import & export" subtitle="Bring in records from a biometric device or spreadsheet, or export a month. Imported days are marked as source “biometric”."
        actions={<form className="flex gap-2"><input type="month" name="month" placeholder="YYYY-MM" pattern="\d{4}-\d{2}" title="Year and month, e.g. 2027-01" defaultValue={month} className="input w-44" aria-label="Month" /><button className="btn-ghost">View</button></form>} />
      <DataTable id="ops-att-export" exportName={`attendance-${month}`} logged empty="No attendance in this month."
        columns={[{ key: "empCode", label: "Employee ID" }, { key: "name", label: "Employee" }, { key: "date", label: "Date" }, { key: "in", label: "Check-in" }, { key: "out", label: "Check-out" }, { key: "hours", label: "Hours" }, { key: "source", label: "Source" }, { key: "status", label: "Status" }]}
        rows={rows.map((a) => ({
          id: a.id,
          values: { empCode: a.user.empCode, name: a.user.name, date: a.date, in: hm(a.checkInAt), out: hm(a.checkOutAt), hours: a.checkOutAt ? (a.workMinutes / 60).toFixed(2) : "", source: a.source, status: a.status },
          cells: { date: fmtDate(a.date), in: fmtTime(a.checkInAt), out: a.checkOutAt ? fmtTime(a.checkOutAt) : "—", hours: a.checkOutAt ? fmtDuration(a.workMinutes) : "—", source: <span className="text-xs text-muted">{a.source.toLowerCase()}</span>, status: <Status s={a.status} /> },
        }))}
        toolbar={<ImportButton title="Import check-ins" action={importAttendance} label="Import CSV"
          columns={["Employee ID", "Date", "Check-in", "Check-out"]} sample={`BOLT-001,${dateKey()},09:58,18:42`}>
          <Check name="overwrite" label="Replace days that already have attendance (otherwise they are skipped)" />
        </ImportButton>} />
      <Card title="Recent imports" className="mt-5" pad={false}>
        <ul className="divide-y divide-line text-sm">{jobs.map((j) => <li key={j.id} className="flex flex-wrap justify-between gap-2 px-5 py-2.5"><span>{j.fileName}: <b>{j.rows}</b> saved{j.errors ? <span className="text-red-600">, {j.errors} failed</span> : ""}</span><span className="text-xs text-muted">{j.actorName} · {j.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</span></li>)}
          {!jobs.length && <li className="px-5 py-4 text-muted">No imports yet. Use “Employee ID” or the device's Biometric ID in the first column.</li>}</ul>
      </Card>
    </div>
  );
}
