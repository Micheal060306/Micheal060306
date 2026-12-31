import { Scale } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { balanceFor } from "@/lib/leave";
import { applicable, parsePolicy } from "@/lib/policy";
import { pickYear } from "@/lib/year";
import { dateKey } from "@/lib/time";
import { adjustBalance } from "@/app/actions/ops";
import { DataTable } from "@/components/data-table";
import { Field, Row } from "@/components/fields";
import { FormModal } from "@/components/request-bits";
import { Card, PageHeader } from "@/components/ui";

export default async function CustomizeBalance({ searchParams }: { searchParams: Promise<{ type?: string; year?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const thisYear = Number(dateKey().slice(0, 4));
  const year = pickYear(sp.year);
  const types = await db.leaveType.findMany({ where: { active: true, isCompOff: false }, orderBy: { name: "asc" } });
  const type = types.find((t) => t.id === sp.type) ?? types[0];
  const [users, history] = await Promise.all([
    db.user.findMany({ where: { active: true }, include: { department: true }, orderBy: { name: "asc" } }),
    db.auditLog.findMany({ where: { entity: "LeaveBalance", action: "adjust" }, orderBy: { createdAt: "desc" }, take: 15 }),
  ]);
  const policy = type ? parsePolicy(type.policy) : null;
  const eligible = users.filter((u) => policy && applicable(policy, u));
  // Same figures as each employee's own Leave page (per-occasion and restricted types included).
  const balances = type ? await Promise.all(eligible.map(async (u) => ({ userId: u.id, ...(await balanceFor(u, type, year)) }))) : [];
  return (
    <div>
      <PageHeader title="Customize balance" subtitle="Add or deduct days for one employee. Every change notifies them and is recorded."
        actions={<form className="flex flex-wrap gap-2">
          <select name="type" defaultValue={type?.id} className="input w-48" aria-label="Leave type">{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <input type="number" name="year" min={1900} max={2200} defaultValue={year} className="input w-28" aria-label="Year" />
          <button className="btn-ghost">View</button>
        </form>} />
      {type && <DataTable id="ops-balance" exportName={`balance-${type.code}-${year}`} logged
        columns={[{ key: "name", label: "Employee" }, { key: "department", label: "Department" }, { key: "credited", label: "Credited", align: "right" }, { key: "used", label: "Used", align: "right" }, { key: "available", label: "Available", align: "right" }, { key: "actions", label: "" }]}
        rows={eligible.map((u) => {
          const b = balances.find((x) => x.userId === u.id);
          const credited = b?.credited ?? 0, used = b?.used ?? 0, available = b?.available ?? credited - used;
          return {
            id: u.id,
            values: { name: `${u.name} (${u.empCode})`, department: u.department?.name ?? "", credited, used, available },
            cells: {
              available: <b>{available}</b>,
              actions: <FormModal label="Adjust" title={`Adjust ${type.name} — ${u.name}`} action={adjustBalance} className="btn-ghost btn-sm" icon={<Scale size={13} />} submitLabel="Adjust">
                <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="leaveTypeId" value={type.id} /><input type="hidden" name="year" value={year} />
                <p className="text-sm text-muted">Current: {credited} credited, {used} used, <b>{available}</b> available.</p>
                <Row><Field label="Days (+ add, − deduct)"><input type="number" step="0.25" name="days" className="input" required /></Field><Field label="Reason"><input name="reason" className="input" required /></Field></Row>
              </FormModal>,
            },
          };
        })} />}
      <Card title="Recent adjustments" className="mt-5" pad={false}>
        <ul className="divide-y divide-line text-sm">{history.map((h) => <li key={h.id} className="flex flex-wrap justify-between gap-2 px-5 py-2.5"><span>{h.details}</span><span className="text-xs text-muted">{h.actorName} · {h.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</span></li>)}
          {!history.length && <li className="px-5 py-4 text-muted">No adjustments yet.</li>}</ul>
      </Card>
    </div>
  );
}
