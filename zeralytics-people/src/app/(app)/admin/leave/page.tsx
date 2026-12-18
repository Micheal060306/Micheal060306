import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { pendingApprovals } from "@/lib/approvals";
import { dateKey, fmtDate, quarterOf } from "@/lib/time";
import { Approvals } from "@/components/approvals";
import { Badge, Card, PageHeader, Status } from "@/components/ui";
import { LeaveTypeForm, QuarterCreditForm } from "./forms";

export default async function AdminLeave() {
  await requireAdmin();
  const today = dateKey();
  const year = Number(today.slice(0, 4));
  const [items, types, recent, credits] = await Promise.all([
    pendingApprovals({}),
    db.leaveType.findMany({ orderBy: { name: "asc" } }),
    db.leaveRequest.findMany({ where: { status: { not: "PENDING" } }, include: { user: true, leaveType: true, approver: true }, orderBy: { createdAt: "desc" }, take: 25 }),
    db.leaveCredit.groupBy({ by: ["quarter"], where: { year }, _count: true, _sum: { amount: true } }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Leave management" subtitle="Approvals, leave policies and quarterly accrual." />
      <Card title={`Pending approvals (${items.length})`} pad={false}><Approvals items={items} /></Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Leave types & quarterly policy" pad={false}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Type</th><th>Credit / quarter</th><th>Per year</th><th>Max balance</th><th>Carry forward</th><th>Paid</th><th></th></tr></thead>
              <tbody>
                {types.map((t) => (
                  <tr key={t.id} className={t.active ? "" : "opacity-50"}>
                    <td><span className="flex items-center gap-2"><span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: t.color }}>{t.code}</span>{t.name}</span></td>
                    <td className="font-semibold">{t.quarterlyCredit}</td>
                    <td>{t.quarterlyCredit * 4}</td>
                    <td>{t.maxBalance || "No cap"}</td>
                    <td>{t.carryForward ? "Yes" : "No"}</td>
                    <td>{t.paid ? <Badge tone="green">Paid</Badge> : <Badge>Unpaid</Badge>}</td>
                    <td><LeaveTypeForm t={t} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line p-5"><LeaveTypeForm t={null} /></div>
        </Card>
        <Card title="Quarterly accrual">
          <p className="text-sm text-muted">Balances are credited automatically at the start of each quarter. Use this to run a quarter by hand. It is safe to run twice, because nobody is credited twice.</p>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((q) => {
              const c = credits.find((x) => x.quarter === q);
              return (
                <div key={q} className={`rounded-xl p-3 text-center ring-1 ring-inset ${q === quarterOf(today) ? "bg-brand-50 ring-brand-200" : "ring-line"}`}>
                  <div className="font-display font-bold">Q{q}</div>
                  <div className="text-[11px] text-muted">{c ? `${c._count} credits` : "—"}</div>
                </div>
              );
            })}
          </div>
          <QuarterCreditForm year={year} quarter={quarterOf(today)} />
        </Card>
      </div>

      <Card title="Recent decisions" pad={false}>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Days</th><th>Decided by</th><th>Status</th></tr></thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.id}>
                  <td className="font-medium">{r.user.name}</td>
                  <td>{r.leaveType.name}</td>
                  <td className="whitespace-nowrap">{fmtDate(r.fromDate, { day: "numeric", month: "short" })}{r.toDate !== r.fromDate && ` – ${fmtDate(r.toDate, { day: "numeric", month: "short" })}`}</td>
                  <td>{r.days}</td>
                  <td>{r.approver?.name ?? "—"}{r.remark && <div className="text-xs text-muted">{r.remark}</div>}</td>
                  <td><Status s={r.status} /></td>
                </tr>
              ))}
              {recent.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-muted">No decisions yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
