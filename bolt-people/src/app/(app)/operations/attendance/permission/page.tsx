import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { dateKey, fmtDate, fmtDuration } from "@/lib/time";
import { DataTable } from "@/components/data-table";
import { DecideButtons } from "@/components/decide-buttons";
import { QueueFilter, queueParams } from "@/components/queue-filter";
import { PageHeader, Status } from "@/components/ui";

export default async function PermissionQueue({ searchParams }: { searchParams: Promise<{ month?: string; status?: string }> }) {
  await requireAdmin();
  const { month, status, where } = queueParams(await searchParams, dateKey());
  const [list, s, used] = await Promise.all([
    db.hourlyPermission.findMany({ where: { ...where, date: { startsWith: month } }, include: { user: true }, orderBy: { date: "desc" } }),
    getSettings(),
    db.hourlyPermission.groupBy({ by: ["userId"], where: { status: "APPROVED", date: { startsWith: month } }, _sum: { minutes: true } }),
  ]);
  const limit = Number(s.permissionLimitMinutes);
  const usedBy = (id: string) => used.find((u) => u.userId === id)?._sum.minutes ?? 0;
  return (
    <div>
      <PageHeader title="Hourly permission" subtitle={`Short time-off within a working day. Monthly limit: ${limit ? fmtDuration(limit) : "none"} (Settings → Attendance).`} />
      <QueueFilter month={month} status={status} />
      <DataTable id="ops-permission" exportName={`permission-${month}`} logged empty="No permission requests match."
        columns={[{ key: "name", label: "Employee" }, { key: "date", label: "Date" }, { key: "time", label: "Time" }, { key: "minutes", label: "Duration", align: "right" }, { key: "used", label: "Used this month", align: "right" }, { key: "reason", label: "Reason" }, { key: "status", label: "Status" }, { key: "actions", label: "" }]}
        rows={list.map((r) => ({
          id: r.id,
          values: { name: r.user.name, date: r.date, time: `${r.fromTime}–${r.toTime}`, minutes: r.minutes, used: usedBy(r.userId), reason: r.reason, status: r.status },
          cells: { name: <span className="font-medium">{r.user.name}</span>, date: fmtDate(r.date), minutes: fmtDuration(r.minutes),
            used: <span className={limit && usedBy(r.userId) >= limit ? "font-semibold text-red-600" : ""}>{fmtDuration(usedBy(r.userId))}</span>,
            status: <Status s={r.status} />, actions: r.status === "PENDING" ? <DecideButtons kind="PERMISSION" id={r.id} /> : null },
        }))} />
    </div>
  );
}
