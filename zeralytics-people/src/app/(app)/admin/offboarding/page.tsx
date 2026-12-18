import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { completeExit, retainEmployee } from "@/app/actions/admin";
import { ExitChecklist } from "@/components/exit-bits";
import { Field } from "@/components/fields";
import { ActionButton, FormModal } from "@/components/request-bits";
import { Avatar, Card, Empty, PageHeader, Status } from "@/components/ui";

export default async function AdminOffboarding() {
  await requireAdmin();
  const rows = await db.exitRequest.findMany({ include: { user: { include: { department: true } } }, orderBy: { createdAt: "desc" } });
  const active = rows.filter((r) => ["PENDING", "APPROVED"].includes(r.status));
  const closed = rows.filter((r) => !active.includes(r));
  return (
    <div className="space-y-5">
      <PageHeader title="Offboarding" subtitle="Approve resignations in Approvals, then work through each exit's clearance checklist here." />
      {active.length === 0 ? <Card><Empty title="No active exits" /></Card> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {active.map((r) => {
            const items = JSON.parse(r.checklist) as { item: string; done: boolean }[];
            return (
              <Card key={r.id}>
                <div className="flex items-start gap-3">
                  <Avatar name={r.user.name} photo={r.user.photo} size={42} />
                  <div className="flex-1"><div className="font-semibold">{r.user.name}</div><div className="text-xs text-muted">{r.user.empCode} · {r.user.designation} · {r.user.department?.name ?? "—"}</div></div>
                  <Status s={r.status} />
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="label">Reason</dt><dd>{r.reason}</dd></div>
                  <div><dt className="label">Submitted</dt><dd>{fmtDate(dateKey(r.createdAt))}</dd></div>
                  <div><dt className="label">Requested LWD</dt><dd>{fmtDate(r.requestedLwd)}</dd></div>
                  <div><dt className="label">Approved LWD</dt><dd className="font-semibold">{r.approvedLwd ? fmtDate(r.approvedLwd) : "—"}</dd></div>
                </dl>
                {r.comments && <p className="mt-3 rounded-xl bg-canvas p-3 text-sm text-ink/80">{r.comments}</p>}
                {r.status === "PENDING" ? <p className="mt-4 text-sm text-muted">Decide this resignation in <a href="/home/approvals?kind=EXIT" className="text-brand-600 hover:underline">Approvals</a>.</p> : (
                  <>
                    <div className="mt-4"><div className="label">Clearance checklist</div><ExitChecklist id={r.id} items={items} /></div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <FormModal label="Complete exit" title={`Complete exit — ${r.user.name}`} action={completeExit} className="btn-primary btn-sm" submitLabel="Complete and deactivate">
                        <input type="hidden" name="id" value={r.id} />
                        <Field label="Exit interview notes"><textarea name="exitInterview" className="input min-h-32" placeholder="Feedback, rehire eligibility, handover status…" /></Field>
                        <p className="text-xs text-muted">This deactivates the employee&apos;s sign-in. Their records stay for reports.</p>
                      </FormModal>
                      <ActionButton action={retainEmployee.bind(null, r.id)} label="Reconsider (retain)" confirmText={`Withdraw ${r.user.name}'s resignation and retain them?`} />
                    </div>
                  </>
                )}
              </Card>
            );
          })}
        </div>
      )}
      {closed.length > 0 && <Card title="Past exits" pad={false}><table className="table"><thead><tr><th>Employee</th><th>Reason</th><th>Last working day</th><th>Status</th><th>Exit interview</th></tr></thead><tbody>
        {closed.map((r) => <tr key={r.id}><td>{r.user.name}</td><td>{r.reason}</td><td>{r.approvedLwd ? fmtDate(r.approvedLwd) : "—"}</td><td><Status s={r.status} /></td><td className="max-w-72 truncate text-muted">{r.exitInterview || "—"}</td></tr>)}
      </tbody></table></Card>}
    </div>
  );
}
