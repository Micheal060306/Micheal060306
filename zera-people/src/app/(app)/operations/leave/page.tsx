import { CalendarPlus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { applyLeave } from "@/app/actions/leave";
import { DataTable } from "@/components/data-table";
import { DecideButtons } from "@/components/decide-buttons";
import { Check, Field } from "@/components/fields";
import { LeaveFields } from "@/components/leave-fields";
import { upcomingRestricted } from "@/lib/rh-dates";
import { QueueFilter, queueParams } from "@/components/queue-filter";
import { FormModal } from "@/components/request-bits";
import { Avatar, PageHeader, Status, onColor } from "@/components/ui";

export default async function LeaveRequests({ searchParams }: { searchParams: Promise<{ month?: string; status?: string; type?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = dateKey();
  const { month, status, where } = queueParams(sp, today);
  const [list, types, people] = await Promise.all([
    db.leaveRequest.findMany({
      where: { ...where, ...(sp.type ? { leaveTypeId: sp.type } : {}), fromDate: { lte: `${month}-31` }, toDate: { gte: `${month}-01` } },
      include: { user: { include: { department: true } }, leaveType: true }, orderBy: { fromDate: "desc" },
    }),
    db.leaveType.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true, empCode: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div>
      <PageHeader title="Leave requests" subtitle="Everyone's leave. Approve here or add a request on an employee's behalf." />
      <QueueFilter month={month} status={status} extra={
        <label><span className="label">Leave type</span><select name="type" defaultValue={sp.type ?? ""} className="input w-44"><option value="">All</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>} />
      <DataTable id="ops-leave" exportName={`leave-requests-${month}`} logged empty="No leave requests match."
        columns={[{ key: "name", label: "Employee" }, { key: "department", label: "Department", hidden: true }, { key: "type", label: "Leave type" }, { key: "from", label: "From" }, { key: "to", label: "To" }, { key: "days", label: "Days", align: "right" }, { key: "reason", label: "Reason" }, { key: "status", label: "Status" }, { key: "actions", label: "" }]}
        rows={list.map((r) => ({
          id: r.id,
          values: { name: r.user.name, department: r.user.department?.name ?? "", type: r.leaveType.name, from: r.fromDate, to: r.toDate, days: r.days, reason: r.reason, status: r.status },
          cells: {
            name: <div className="flex items-center gap-2.5"><Avatar name={r.user.name} photo={r.user.photo} size={28} /><div><div className="font-medium">{r.user.name}</div><div className="text-xs text-muted">{r.user.empCode}</div></div></div>,
            type: <span className="rounded-md px-1.5 py-0.5 text-[11px] font-bold" style={{ background: r.leaveType.color, color: onColor(r.leaveType.color) }}>{r.leaveType.name}</span>,
            from: fmtDate(r.fromDate), to: fmtDate(r.toDate), reason: <span className="line-clamp-1 max-w-56 text-muted">{r.reason}</span>,
            days: `${r.days}${r.session !== "FULL" ? ` (${r.session === "FIRST_HALF" ? "1st" : "2nd"} half)` : ""}`,
            status: <Status s={r.status} />, actions: r.status === "PENDING" ? <DecideButtons kind="LEAVE" id={r.id} /> : null,
          },
        }))}
        toolbar={<FormModal label="Add request" title="Add leave on behalf" action={applyLeave} className="btn-primary btn-sm" icon={<CalendarPlus size={14} />}>
          <Field label="Employee"><select name="userId" className="input" required><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.empCode})</option>)}</select></Field>
          <LeaveFields today={today} rhDates={await upcomingRestricted(today)} types={types.map((t) => ({ id: t.id, name: t.name, available: NaN, restricted: t.restrictedOnly }))} />
          <Check name="approveNow" label="Approve immediately" defaultChecked />
        </FormModal>} />
    </div>
  );
}
