import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { parsePolicy } from "@/lib/policy";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, quarterOf } from "@/lib/time";
import { runQuarterCredit } from "@/app/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";
import { Badge, Card, PageHeader, onColor } from "@/components/ui";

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
      <PageHeader title="Customize policy" subtitle="Leave types with their entitlement, applicability and restrictions. Credits run automatically at the start of each quarter."
        actions={<Link href="/operations/leave/policy/new" className="btn-primary"><Plus size={16} /> Add leave type</Link>} />
      <Card pad={false}>
        <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Leave type</th><th>Per quarter</th><th>Per year</th><th>Max balance</th><th>Applies to</th><th>Rules</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
          {types.map((t) => (
            <tr key={t.id} className={t.active ? "" : "opacity-50"}>
              <td><span className="mr-2 rounded px-1.5 py-0.5 text-[10px] font-bold" style={{ background: t.color, color: onColor(t.color) }}>{t.code}</span>{t.name}</td>
              <td>{t.isCompOff ? "—" : t.halfYearlyCredit > 0 ? `${t.halfYearlyCredit} per half-year` : t.quarterlyCredit}</td><td>{t.isCompOff ? "On approval" : t.halfYearlyCredit > 0 ? t.halfYearlyCredit * 2 : t.quarterlyCredit * 4}</td><td>{t.maxBalance || "No cap"}</td>
              <td className="text-xs text-muted">{(() => { const p = parsePolicy(t.policy); const parts = [p.departments.length && `${p.departments.length} dept(s)`, p.employmentTypes.length && p.employmentTypes.join("/").toLowerCase(), p.genders.length && p.genders.join("/")].filter(Boolean); return parts.length ? parts.join(" · ") : "Everyone"; })()}</td>
              <td className="space-x-1">{t.paid ? <Badge tone="green">paid</Badge> : <Badge tone="red">unpaid</Badge>}{t.carryForward && <Badge>carry forward</Badge>}{t.isCompOff && <Badge tone="blue">comp-off</Badge>}{t.restrictedOnly && <Badge tone="blue">restricted holidays</Badge>}{!t.active && <Badge tone="gray">inactive</Badge>}</td>
              <td><Link href={`/operations/leave/policy/${t.id}`} className="btn-ghost btn-sm" aria-label={`Edit ${t.name}`}><Pencil size={13} /></Link></td>
            </tr>
          ))}
        </tbody></table></div>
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
