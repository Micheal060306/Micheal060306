import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { balancesFor, ensureQuartersCredited } from "@/lib/leave";
import { dateKey, fmtDate } from "@/lib/time";
import { Card, PageHeader, Status } from "@/components/ui";
import { ApplyLeaveForm, CancelLeaveButton } from "./client";

export default async function LeavePage() {
  const user = await requireUser();
  await ensureQuartersCredited();
  const year = Number(dateKey().slice(0, 4));
  const [balances, requests, credits] = await Promise.all([
    balancesFor(user.id, year),
    db.leaveRequest.findMany({ where: { userId: user.id }, include: { leaveType: true, approver: true }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.leaveCredit.findMany({ where: { userId: user.id, year }, include: { leaveType: true }, orderBy: [{ quarter: "asc" }] }),
  ]);
  const quarters = [1, 2, 3, 4].map((q) => ({ q, items: credits.filter((c) => c.quarter === q) }));

  return (
    <div>
      <PageHeader title="Leave" subtitle={`Balances for ${year}. Leave is credited at the start of every quarter.`} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {balances.map((b) => {
          const pct = b.credited ? Math.min(100, (b.used / b.credited) * 100) : 0;
          return (
            <div key={b.type.id} className="card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">{b.type.name}</span>
                <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: b.type.color }}>{b.type.code}</span>
              </div>
              <div className="mt-3 font-display text-3xl font-bold">{b.type.paid ? b.available : "—"}<span className="ml-1 text-sm font-medium text-muted">{b.type.paid ? "available" : "unpaid"}</span></div>
              {b.type.paid && (
                <>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: b.type.color }} /></div>
                  <div className="mt-2 flex justify-between text-xs text-muted"><span>{b.used} used of {b.credited}</span>{b.pending > 0 && <span className="text-amber-700">{b.pending} pending</span>}</div>
                </>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Apply for leave">
          <ApplyLeaveForm types={balances.map((b) => ({ id: b.type.id, name: b.type.name, available: b.type.paid ? b.available - b.pending : null }))} />
        </Card>
        <Card className="lg:col-span-2" title="My requests" pad={false}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td><span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: r.leaveType.color }} />{r.leaveType.name}</span></td>
                    <td className="whitespace-nowrap">{fmtDate(r.fromDate, { day: "numeric", month: "short" })}{r.toDate !== r.fromDate && ` – ${fmtDate(r.toDate, { day: "numeric", month: "short" })}`}</td>
                    <td>{r.days}{r.halfDay && " (½)"}</td>
                    <td className="max-w-56 truncate text-muted" title={r.reason}>{r.reason}{r.remark && <div className="text-xs">↳ {r.approver?.name}: {r.remark}</div>}</td>
                    <td><Status s={r.status} /></td>
                    <td>{(r.status === "PENDING" || (r.status === "APPROVED" && r.fromDate > dateKey())) && <CancelLeaveButton id={r.id} />}</td>
                  </tr>
                ))}
                {requests.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-muted">No leave requests yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="mt-6" title={`Quarterly credits · ${year}`}>
        <div className="grid gap-4 sm:grid-cols-4">
          {quarters.map(({ q, items }) => (
            <div key={q} className="rounded-2xl border border-line p-4">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold">Q{q}</span>
                <span className="text-xs text-muted">{["Jan–Mar", "Apr–Jun", "Jul–Sep", "Oct–Dec"][q - 1]}</span>
              </div>
              {items.length === 0 ? <div className="mt-2 text-sm text-muted">Not credited yet</div> : items.map((c) => (
                <div key={c.id} className="mt-2 flex justify-between text-sm"><span>{c.leaveType.name}</span><span className="font-semibold text-emerald-600">+{c.amount}</span></div>
              ))}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
