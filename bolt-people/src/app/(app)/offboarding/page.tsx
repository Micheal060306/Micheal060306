import { CheckCircle2, Circle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, dateKey, fmtDate } from "@/lib/time";
import { submitResignation } from "@/app/actions/workspace";
import { Field } from "@/components/fields";
import { FormModal, WithdrawButton } from "@/components/request-bits";
import { Card, Empty, PageHeader, Status } from "@/components/ui";

const REASONS = ["Better opportunity", "Higher studies", "Relocation", "Personal reasons", "Health", "Career change", "Others"];

export default async function Offboarding() {
  const me = await requireUser();
  const today = dateKey();
  const rows = await db.exitRequest.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" } });
  const active = rows.find((r) => ["PENDING", "APPROVED", "COMPLETED"].includes(r.status));
  const checklist = active ? (JSON.parse(active.checklist) as { item: string; done: boolean }[]) : [];
  const steps = active ? [
    { label: "Resignation submitted", done: true, note: fmtDate(dateKey(active.createdAt)) },
    { label: "HR review", done: active.status !== "PENDING", note: active.status === "PENDING" ? "Waiting for HR" : active.remark || "Reviewed" },
    { label: "Last working day confirmed", done: !!active.approvedLwd, note: active.approvedLwd ? fmtDate(active.approvedLwd) : `Requested ${fmtDate(active.requestedLwd)}` },
    { label: "Exit clearance", done: checklist.length > 0 && checklist.every((c) => c.done), note: checklist.length ? `${checklist.filter((c) => c.done).length}/${checklist.length} items cleared` : "Starts after approval" },
    { label: "Relieved", done: active.status === "COMPLETED", note: active.status === "COMPLETED" ? "Experience letter available in HR Letters" : "" },
  ] : [];
  return (
    <div className="space-y-5">
      <PageHeader title="Exit Request" subtitle="Resign, track your exit clearance and last working day."
        actions={!active && <FormModal label="Submit resignation" title="Resignation" action={submitResignation} submitLabel="Submit">
          <Field label="Reason for leaving"><select name="reason" className="input" required defaultValue=""><option value="" disabled>Choose…</option>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Proposed last working day" hint="Your notice period is reviewed by HR."><input type="date" name="requestedLwd" className="input" min={today} defaultValue={addDays(today, 30)} required /></Field>
          <Field label="Comments"><textarea name="comments" className="input" /></Field>
        </FormModal>} />
      {!active ? <Card><Empty title="No active exit request" hint="If you decide to resign, submit it here. HR will confirm your last working day." /></Card> : (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <Card title="Progress">
            <ol className="relative space-y-6 border-l-2 border-line pl-6">
              {steps.map((s) => (
                <li key={s.label} className="relative">
                  <span className="absolute -left-[35px] top-0 bg-surface">{s.done ? <CheckCircle2 size={20} className="text-emerald-500" /> : <Circle size={20} className="text-line" />}</span>
                  <div className={`font-semibold ${s.done ? "" : "text-muted"}`}>{s.label}</div>{s.note && <div className="text-sm text-muted">{s.note}</div>}
                </li>
              ))}
            </ol>
          </Card>
          <div className="space-y-5">
            <Card title="Request">
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between"><dt className="text-muted">Status</dt><dd><Status s={active.status} /></dd></div>
                <div className="flex justify-between"><dt className="text-muted">Reason</dt><dd>{active.reason}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">Requested LWD</dt><dd>{fmtDate(active.requestedLwd)}</dd></div>
                {active.approvedLwd && <div className="flex justify-between"><dt className="text-muted">Approved LWD</dt><dd className="font-semibold">{fmtDate(active.approvedLwd)}</dd></div>}
              </dl>
              {active.status === "PENDING" && <div className="mt-4"><WithdrawButton kind="EXIT" id={active.id} /></div>}
            </Card>
            {checklist.length > 0 && <Card title="Clearance checklist">
              <ul className="space-y-2 text-sm">{checklist.map((c, i) => <li key={i} className="flex items-center gap-2">{c.done ? <CheckCircle2 size={15} className="text-emerald-500" /> : <Circle size={15} className="text-muted" />}{c.item}</li>)}</ul>
            </Card>}
          </div>
        </div>
      )}
      {rows.filter((r) => r !== active).length > 0 && <Card title="History" pad={false}><div className="relative overflow-x-auto"><table className="table"><tbody>
        {rows.filter((r) => r !== active).map((r) => <tr key={r.id}><td>{fmtDate(dateKey(r.createdAt))}</td><td>{r.reason}</td><td><Status s={r.status} /></td></tr>)}
      </tbody></table></div></Card>}
    </div>
  );
}
