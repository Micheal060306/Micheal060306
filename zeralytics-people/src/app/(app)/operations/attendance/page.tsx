import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { DataTable } from "@/components/data-table";
import { DecideButtons } from "@/components/decide-buttons";
import { QueueFilter, queueParams } from "@/components/queue-filter";
import { PageHeader, Status } from "@/components/ui";

export default async function RegularizationQueue({ searchParams }: { searchParams: Promise<{ month?: string; status?: string }> }) {
  await requireAdmin();
  const { month, status, where } = queueParams(await searchParams, dateKey());
  const list = await db.regularization.findMany({ where: { ...where, date: { startsWith: month } }, include: { user: { include: { department: true } } }, orderBy: { date: "desc" } });
  return (
    <div>
      <PageHeader title="Regularization" subtitle="Corrections to check-in and check-out times, including days marked absent for a missed check-out." />
      <QueueFilter month={month} status={status} />
      <DataTable id="ops-regularization" exportName={`regularization-${month}`} logged empty="No regularization requests match."
        columns={[{ key: "name", label: "Employee" }, { key: "department", label: "Department", hidden: true }, { key: "date", label: "Date" }, { key: "time", label: "Requested time" }, { key: "reason", label: "Reason" }, { key: "status", label: "Status" }, { key: "remark", label: "Remark", hidden: true }, { key: "actions", label: "" }]}
        rows={list.map((r) => ({
          id: r.id,
          values: { name: r.user.name, department: r.user.department?.name ?? "", date: r.date, time: `${r.inTime}–${r.outTime}`, reason: r.reason, status: r.status, remark: r.remark },
          cells: { name: <span className="font-medium">{r.user.name}</span>, date: fmtDate(r.date, { weekday: "short", day: "numeric", month: "short" }), reason: <span className="line-clamp-1 max-w-64 text-muted">{r.reason}</span>,
            status: <Status s={r.status} />, actions: r.status === "PENDING" ? <DecideButtons kind="REGULARIZATION" id={r.id} /> : null },
        }))} />
    </div>
  );
}
