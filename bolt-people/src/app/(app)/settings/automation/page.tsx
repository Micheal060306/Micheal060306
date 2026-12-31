import { Pencil, Trash2, Zap } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACTIONS, TRIGGERS } from "@/lib/workflows";
import { deleteWorkflow, toggleWorkflow, upsertWorkflow } from "@/app/actions/ops";
import { Field, Row } from "@/components/fields";
import { ActionButton, FormModal } from "@/components/request-bits";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";

type W = { id: string; name: string; trigger: string; action: string; target: string; message: string; active: boolean };
function Fields({ w }: { w?: W }) {
  return (
    <>
      {w && <input type="hidden" name="id" value={w.id} />}
      <Field label="Workflow name"><input name="name" className="input" required defaultValue={w?.name} placeholder="Welcome new joiners" /></Field>
      <Row><Field label="When"><select name="trigger" className="input" defaultValue={w?.trigger}>{Object.entries(TRIGGERS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Then"><select name="action" className="input" defaultValue={w?.action}>{Object.entries(ACTIONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field></Row>
      <Field label="Task title or webhook URL" hint="For “Create a task”: the task title. For “Call a webhook”: a public https URL. Otherwise leave empty."><input name="target" className="input" defaultValue={w?.target} /></Field>
      <Field label="Message" hint="Use {name} for the employee and {details} for details."><textarea name="message" rows={2} className="input" defaultValue={w?.message} placeholder="Welcome {name}! {details}" /></Field>
      <input type="hidden" name="active" value={w && !w.active ? "off" : "on"} />
    </>
  );
}

export default async function Automation() {
  await requireAdmin();
  const flows = await db.workflow.findMany({ include: { runs: { orderBy: { createdAt: "desc" }, take: 5 } }, orderBy: { createdAt: "asc" } });
  const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  return (
    <div className="space-y-5">
      <PageHeader title="Workflows" subtitle="When something happens, do something automatically."
        actions={<FormModal label="New workflow" title="New workflow" action={upsertWorkflow} icon={<Zap size={16} />} submitLabel="Save"><Fields /></FormModal>} />
      {!flows.length ? <Card><Empty title="No workflows yet" hint="Example: when an employee is added, create a task “Submit your documents”." icon={<Zap size={20} />} /></Card> : (
        <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
          {flows.map((w) => (
            <Card key={w.id}>
              <div className="flex items-start gap-3">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${w.active ? "bg-sun-100 text-sun-600" : "bg-canvas text-muted"}`}><Zap size={18} /></span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{w.name}</div>
                  <p className="text-sm text-muted">When <b className="text-ink">{TRIGGERS[w.trigger as keyof typeof TRIGGERS] ?? w.trigger}</b>, then <b className="text-ink">{ACTIONS[w.action as keyof typeof ACTIONS] ?? w.action}</b></p>
                  {w.target && <p className="truncate text-xs text-muted">{w.target}</p>}
                </div>
                <Badge tone={w.active ? "green" : "gray"}>{w.active ? "active" : "paused"}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                <ActionButton action={toggleWorkflow.bind(null, w.id)} label={w.active ? "Pause" : "Activate"} />
                <FormModal label="Edit" title={`Edit ${w.name}`} action={upsertWorkflow} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><Fields w={w} /></FormModal>
                <ActionButton action={deleteWorkflow.bind(null, w.id)} label="" icon={<Trash2 size={13} />} confirmText={`Delete “${w.name}”?`} />
              </div>
              <div className="mt-3 border-t border-line pt-3">
                <div className="label">Recent runs</div>
                <ul className="space-y-1 text-xs">{w.runs.map((r) => <li key={r.id} className="flex gap-2"><Badge tone={r.status === "OK" ? "green" : "red"}>{r.status.toLowerCase()}</Badge><span className="min-w-0 flex-1 truncate text-muted">{r.detail}</span><span className="shrink-0 text-muted">{when(r.createdAt)}</span></li>)}
                  {!w.runs.length && <li className="text-muted">Hasn&apos;t run yet.</li>}</ul>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
