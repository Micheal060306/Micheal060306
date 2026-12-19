import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { DataTable } from "@/components/data-table";
import { DecideButtons } from "@/components/decide-buttons";
import { QueueFilter, queueParams } from "@/components/queue-filter";
import { PageHeader, Status } from "@/components/ui";

export default async function CompOffOps({ searchParams }: { searchParams: Promise<{ month?: string; status?: string }> }) {
  await requireAdmin();
  const { month, status, where } = queueParams(await searchParams, dateKey());
  const list = await db.compOff.findMany({ where: { ...where, workedDate: { startsWith: month } }, include: { user: true }, orderBy: { workedDate: "desc" } });
  return (
    <div>
      <PageHeader title="Compensatory requests" subtitle="Extra days worked that become comp-off balance once approved." />
      <QueueFilter month={month} status={status} />
      <DataTable id="ops-compoff" exportName={`comp-off-${month}`} logged empty="No comp-off requests match."
        columns={[{ key: "name", label: "Employee" }, { key: "worked", label: "Worked on" }, { key: "time", label: "Time" }, { key: "duration", label: "Credit" }, { key: "expiry", label: "Expires" }, { key: "reason", label: "Reason" }, { key: "status", label: "Status" }, { key: "actions", label: "" }]}
        rows={list.map((r) => ({
          id: r.id,
          values: { name: r.user.name, worked: r.workedDate, time: `${r.fromTime}–${r.toTime}`, duration: r.duration, expiry: r.expiryDate, reason: r.reason, status: r.status },
          cells: { name: <span className="font-medium">{r.user.name}</span>, worked: fmtDate(r.workedDate), duration: r.duration === 1 ? "Full day" : "Half day", expiry: fmtDate(r.expiryDate),
            status: <Status s={r.status} />, actions: r.status === "PENDING" ? <DecideButtons kind="COMPOFF" id={r.id} /> : null },
        }))} />
    </div>
  );
}
