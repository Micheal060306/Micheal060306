import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseClearances, parseExitDetails } from "@/lib/exit";
import { dateKey, fmtDate } from "@/lib/time";
import { completeExit, retainEmployee } from "@/app/actions/admin";
import { ExitChecklist } from "@/components/exit-bits";
import { Field } from "@/components/fields";
import { ActionButton, FormModal } from "@/components/request-bits";
import { Avatar, Badge, Card, Empty, PageHeader, Status } from "@/components/ui";

const STATUSES = [["ACTIVE", "Active"], ["PENDING", "Pending approval"], ["APPROVED", "In notice"], ["COMPLETED", "Completed"], ["WITHDRAWN", "Withdrawn / retained"], ["REJECTED", "Rejected"], ["ALL", "All"]];

export default async function TrackOffboarding({ searchParams }: { searchParams: Promise<{ status?: string; type?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = STATUSES.some(([k]) => k === sp.status) ? sp.status! : "ACTIVE";
  const type = sp.type === "RESIGNATION" || sp.type === "TERMINATION" ? sp.type : "";
  const rows = await db.exitRequest.findMany({
    where: { ...(status === "ALL" ? {} : status === "ACTIVE" ? { status: { in: ["PENDING", "APPROVED"] } } : { status }), ...(type ? { exitType: type } : {}) },
    include: { user: { include: { department: true } } }, orderBy: { createdAt: "desc" },
  });
  return (
    <div className="space-y-5">
      <PageHeader title="Track offboarding" subtitle="Exits in progress: checklist, clearances, then complete to close the account." />
      <form className="card flex flex-wrap items-end gap-3 p-4">
        <label><span className="label">Status</span><select name="status" defaultValue={status} className="input w-48">{STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span className="label">Exit type</span><select name="type" defaultValue={type} className="input w-44"><option value="">All</option><option value="RESIGNATION">Resignation</option><option value="TERMINATION">Termination</option></select></label>
        <button className="btn-primary">Apply</button>
      </form>
      {rows.length === 0 ? <Card><Empty title="No exits match" hint="Change the filters, or record one in Manage Requests." /></Card> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((r) => {
            const items = JSON.parse(r.checklist) as { item: string; done: boolean }[];
            const cl = parseClearances(r.clearances);
            const notes = parseExitDetails(r.exitInterview);
            return (
              <Card key={r.id}>
                <div className="flex items-start gap-3">
                  <Avatar name={r.user.name} photo={r.user.photo} size={42} />
                  <div className="min-w-0 flex-1"><div className="font-semibold">{r.user.name}</div><div className="text-xs text-muted">{r.user.empCode} · {r.user.designation} · {r.user.department?.name ?? "—"}</div></div>
                  <div className="flex flex-col items-end gap-1"><Status s={r.status} /><Badge tone={r.exitType === "TERMINATION" ? "red" : "gray"}>{r.exitType.toLowerCase()}</Badge></div>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="label">Reason</dt><dd>{r.reason}</dd></div>
                  <div><dt className="label">Submitted</dt><dd>{fmtDate(dateKey(r.createdAt))}</dd></div>
                  <div><dt className="label">Requested LWD</dt><dd>{fmtDate(r.requestedLwd)}</dd></div>
                  <div><dt className="label">Approved LWD</dt><dd className="font-semibold">{r.approvedLwd ? fmtDate(r.approvedLwd) : "—"}</dd></div>
                </dl>
                {r.comments && <p className="mt-3 rounded-xl bg-canvas p-3 text-sm text-ink/80">{r.comments}</p>}
                {r.status === "PENDING" && <p className="mt-4 text-sm text-muted">Decide this in <Link href="/operations/offboarding/requests" className="text-brand-600 hover:underline">Manage requests</Link>.</p>}
                {r.status === "APPROVED" && (
                  <>
                    <div className="mt-4"><div className="label">Exit checklist</div><ExitChecklist id={r.id} items={items} /></div>
                    <p className="mt-3 text-sm">Clearances: <b>{cl.filter((c) => c.done).length}/{cl.length}</b> · <Link href="/operations/offboarding/clearances" className="text-brand-600 hover:underline">open clearances</Link></p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <FormModal label="Complete exit" title={`Complete exit — ${r.user.name}`} action={completeExit} className="btn-primary btn-sm" submitLabel="Complete and deactivate">
                        <input type="hidden" name="id" value={r.id} />
                        <Field label="Final HR notes"><textarea name="exitInterview" className="input min-h-28" defaultValue={notes.notes ?? ""} placeholder="Rehire eligibility, handover status…" /></Field>
                        <p className="text-xs text-muted">Requires every checklist item and department clearance. This deactivates the sign-in; records stay for reports.</p>
                      </FormModal>
                      <ActionButton action={retainEmployee.bind(null, r.id)} label="Reconsider (retain)" confirmText={`Withdraw ${r.user.name}'s exit and retain them?`} />
                      <Link href="/operations/general" className="btn-ghost btn-sm">Exit details form</Link>
                    </div>
                  </>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
