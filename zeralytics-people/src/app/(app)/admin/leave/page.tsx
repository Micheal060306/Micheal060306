import { Pencil } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, quarterOf } from "@/lib/time";
import { runQuarterCredit, upsertLeaveType } from "@/app/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";
import { Check, Field, Row } from "@/components/fields";
import { FormModal } from "@/components/request-bits";
import { Badge, Card, PageHeader } from "@/components/ui";

type T = { id?: string; name?: string; code?: string; color?: string; quarterlyCredit?: number; maxBalance?: number; carryForward?: boolean; paid?: boolean; isCompOff?: boolean; active?: boolean };
function TypeFields({ t = {} }: { t?: T }) {
  return (
    <>
      {t.id && <input type="hidden" name="id" value={t.id} />}
      <Row><Field label="Name"><input name="name" className="input" required defaultValue={t.name} /></Field><Field label="Code"><input name="code" className="input uppercase" required maxLength={6} defaultValue={t.code} /></Field></Row>
      <Row><Field label="Credit per quarter (days)"><input type="number" step="0.5" min="0" name="quarterlyCredit" className="input" defaultValue={t.quarterlyCredit ?? 0} /></Field>
        <Field label="Max balance (0 = no cap)"><input type="number" step="0.5" min="0" name="maxBalance" className="input" defaultValue={t.maxBalance ?? 0} /></Field></Row>
      <Field label="Colour"><input type="color" name="color" className="input h-11 p-1" defaultValue={t.color ?? "#8B3DFF"} /></Field>
      <div className="flex flex-wrap gap-5">
        <Check name="paid" label="Paid" defaultChecked={t.paid ?? true} />
        <Check name="carryForward" label="Carry forward to next year" defaultChecked={t.carryForward ?? true} />
        <Check name="isCompOff" label="Comp-off type (balance from approved comp-off)" defaultChecked={t.isCompOff} />
        {t.id && <Check name="active" label="Active" defaultChecked={t.active} />}
      </div>
    </>
  );
}

export default async function LeaveSettings() {
  await requireAdmin();
  const today = dateKey();
  const year = Number(today.slice(0, 4)), q = quarterOf(today);
  const [types, credits] = await Promise.all([
    db.leaveType.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] }),
    db.leaveCredit.groupBy({ by: ["year", "quarter"], _count: true, _sum: { amount: true }, orderBy: [{ year: "desc" }, { quarter: "desc" }], take: 8 }),
  ]);
  return (
    <div className="space-y-5">
      <PageHeader title="Leave Settings" subtitle="Leave types and quarterly credits. Credits run automatically at the start of each quarter; you can also run them here."
        actions={<FormModal label="Add leave type" title="Add leave type" action={upsertLeaveType} submitLabel="Save"><TypeFields /></FormModal>} />
      <Card pad={false}>
        <table className="table"><thead><tr><th>Leave type</th><th>Per quarter</th><th>Per year</th><th>Max balance</th><th>Rules</th><th /></tr></thead><tbody>
          {types.map((t) => (
            <tr key={t.id} className={t.active ? "" : "opacity-50"}>
              <td><span className="mr-2 rounded px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: t.color }}>{t.code}</span>{t.name}</td>
              <td>{t.isCompOff ? "—" : t.quarterlyCredit}</td><td>{t.isCompOff ? "On approval" : t.quarterlyCredit * 4}</td><td>{t.maxBalance || "No cap"}</td>
              <td className="space-x-1">{t.paid ? <Badge tone="green">paid</Badge> : <Badge tone="red">unpaid</Badge>}{t.carryForward && <Badge>carry forward</Badge>}{t.isCompOff && <Badge tone="blue">comp-off</Badge>}{!t.active && <Badge tone="gray">inactive</Badge>}</td>
              <td><FormModal label="" title={`Edit ${t.name}`} action={upsertLeaveType} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><TypeFields t={t} /></FormModal></td>
            </tr>
          ))}
        </tbody></table>
      </Card>
      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Run quarterly credit">
          <ActionForm action={runQuarterCredit} className="flex flex-wrap items-end gap-3">
            <label><span className="label">Year</span><input type="number" name="year" defaultValue={year} className="input w-28" /></label>
            <label><span className="label">Quarter</span><select name="quarter" defaultValue={q} className="input w-28">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>Q{n}</option>)}</select></label>
            <Submit>Credit now</Submit>
          </ActionForm>
          <p className="mt-3 text-xs text-muted">Safe to run twice — each employee gets each quarter&apos;s credit only once. New joiners get the current quarter.</p>
        </Card>
        <Card title="Credit history" pad={false}>
          {credits.length === 0 ? <p className="p-5 text-sm text-muted">No credits yet.</p> : <table className="table"><tbody>{credits.map((c) => <tr key={`${c.year}-${c.quarter}`}><td className="font-medium">Q{c.quarter} {c.year}</td><td>{c._count} credit(s)</td><td>{c._sum.amount} days total</td></tr>)}</tbody></table>}
        </Card>
      </div>
    </div>
  );
}
