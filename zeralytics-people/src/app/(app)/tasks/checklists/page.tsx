import { ListChecks, Pencil } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/roles";
import { assignChecklist, saveChecklist } from "@/app/actions/admin";
import { Check, Field } from "@/components/fields";
import { FormModal } from "@/components/request-bits";
import { Card, PageHeader } from "@/components/ui";

type C = { id?: string; name?: string; items?: string; assignOnJoin?: boolean };
function ChecklistFields({ c = {} }: { c?: C }) {
  return (
    <>
      {c.id && <input type="hidden" name="id" value={c.id} />}
      <Field label="Checklist name"><input name="name" className="input" required defaultValue={c.name} /></Field>
      <Field label="Items" hint="One task per line."><textarea name="items" className="input min-h-40" required defaultValue={c.items} /></Field>
      <Check name="assignOnJoin" label="Assign automatically to new joiners" defaultChecked={c.assignOnJoin} />
    </>
  );
}

export default async function Checklists() {
  const me = await requireUser();
  const admin = isAdmin(me);
  const [lists, users, mine] = await Promise.all([
    db.checklist.findMany({ include: { _count: { select: { tasks: true } } }, orderBy: { name: "asc" } }),
    admin ? db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    db.task.findMany({ where: { assigneeId: me.id, checklistId: { not: null } }, select: { checklistId: true, status: true } }),
  ]);
  return (
    <div>
      <PageHeader title="Checklists" subtitle="Reusable task lists such as onboarding. Assigning one creates a task per item."
        actions={admin && <FormModal label="New checklist" title="New checklist" action={saveChecklist} submitLabel="Save"><ChecklistFields /></FormModal>} />
      <div className="grid gap-4 md:grid-cols-2">
        {lists.map((c) => {
          const items = c.items.split("\n").filter((s) => s.trim());
          const my = mine.filter((t) => t.checklistId === c.id);
          return (
            <Card key={c.id} title={<span className="flex items-center gap-2"><ListChecks size={16} className="text-brand-500" />{c.name}</span>}
              action={c.assignOnJoin && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-600">On joining</span>}>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-ink/80">{items.map((i, n) => <li key={n}>{i}</li>)}</ol>
              {my.length > 0 && <p className="mt-3 text-xs text-muted">Your progress: {my.filter((t) => t.status === "COMPLETED").length}/{my.length}</p>}
              {admin && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <FormModal label="Assign" title={`Assign “${c.name}”`} action={assignChecklist} className="btn-primary btn-sm" submitLabel="Assign">
                    <input type="hidden" name="checklistId" value={c.id} />
                    <Field label="Employee"><select name="userId" className="input" required>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
                  </FormModal>
                  <FormModal label="Edit" title={`Edit ${c.name}`} action={saveChecklist} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><ChecklistFields c={c} /></FormModal>
                  <span className="self-center text-xs text-muted">{c._count.tasks} task(s) created</span>
                </div>
              )}
            </Card>
          );
        })}
        {lists.length === 0 && <p className="text-sm text-muted">No checklists yet.</p>}
      </div>
    </div>
  );
}
