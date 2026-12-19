import { DoorOpen } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { hrAddExit } from "@/app/actions/ops";
import { DataTable } from "@/components/data-table";
import { DecideButtons } from "@/components/decide-buttons";
import { Check, Field, Row } from "@/components/fields";
import { FormModal } from "@/components/request-bits";
import { Badge, PageHeader, Status } from "@/components/ui";

export default async function ManageExitRequests() {
  await requireAdmin();
  const [list, people] = await Promise.all([
    db.exitRequest.findMany({ include: { user: true }, orderBy: { createdAt: "desc" } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true, empCode: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div>
      <PageHeader title="Manage exit requests" subtitle="Resignations from employees and exits HR records directly. Approving sets the last working day and starts clearances." />
      <DataTable id="ops-exit-requests" exportName="exit-requests" logged empty="No exit requests."
        columns={[{ key: "name", label: "Employee" }, { key: "type", label: "Type" }, { key: "submitted", label: "Submitted" }, { key: "lwd", label: "Requested LWD" }, { key: "approved", label: "Approved LWD" }, { key: "reason", label: "Reason" }, { key: "status", label: "Status" }, { key: "actions", label: "" }]}
        rows={list.map((r) => ({
          id: r.id,
          values: { name: r.user.name, type: r.exitType, submitted: dateKey(r.createdAt), lwd: r.requestedLwd, approved: r.approvedLwd ?? "", reason: r.reason, status: r.status },
          cells: { name: <span className="font-medium">{r.user.name}</span>, type: <Badge tone={r.exitType === "TERMINATION" ? "red" : "gray"}>{r.exitType.toLowerCase()}</Badge>,
            submitted: fmtDate(dateKey(r.createdAt)), lwd: fmtDate(r.requestedLwd), approved: r.approvedLwd ? fmtDate(r.approvedLwd) : "—",
            reason: <span className="line-clamp-1 max-w-56 text-muted">{r.reason}</span>, status: <Status s={r.status} />,
            actions: r.status === "PENDING" ? <DecideButtons kind="EXIT" id={r.id} /> : null },
        }))}
        toolbar={<FormModal label="Add request" title="Record an exit" action={hrAddExit} className="btn-primary btn-sm" icon={<DoorOpen size={14} />} submitLabel="Record">
          <Field label="Employee"><select name="userId" className="input" required><option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.empCode})</option>)}</select></Field>
          <Row><Field label="Exit type"><select name="exitType" className="input"><option value="RESIGNATION">Resignation</option><option value="TERMINATION">Termination</option></select></Field>
            <Field label="Last working day"><input type="date" name="lastWorkingDate" className="input" required /></Field></Row>
          <Field label="Reason"><input name="reason" className="input" required /></Field>
          <Field label="Comments"><textarea name="comments" className="input" /></Field>
          <Check name="approveNow" label="Approve now (terminations are always approved)" defaultChecked />
        </FormModal>} />
    </div>
  );
}
