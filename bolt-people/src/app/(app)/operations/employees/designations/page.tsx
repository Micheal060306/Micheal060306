import { Pencil, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { deleteDesignation, upsertDesignation } from "@/app/actions/ops";
import { DataTable } from "@/components/data-table";
import { Field, Row } from "@/components/fields";
import { ActionButton, FormModal } from "@/components/request-bits";
import { PageHeader } from "@/components/ui";

function Fields({ d }: { d?: { id: string; name: string; level: number } }) {
  return (
    <>
      {d && <input type="hidden" name="id" value={d.id} />}
      <Row><Field label="Designation"><input name="name" className="input" required defaultValue={d?.name} /></Field>
        <Field label="Level" hint="1 = most senior"><input type="number" min="1" max="20" name="level" className="input" defaultValue={d?.level ?? 5} /></Field></Row>
    </>
  );
}

export default async function Designations() {
  await requireAdmin();
  const [list, counts] = await Promise.all([
    db.designation.findMany({ orderBy: [{ level: "asc" }, { name: "asc" }] }),
    db.user.groupBy({ by: ["designation"], where: { active: true }, _count: true }),
  ]);
  const n = (name: string) => counts.find((c) => c.designation === name)?._count ?? 0;
  return (
    <div>
      <PageHeader title="Designations" subtitle="Job titles offered in the employee form. Employees can still have a free-text title." />
      <DataTable id="ops-designations" exportName="designations" logged empty="No designations yet. Add the job titles you use, and they appear as choices in the employee form."
        columns={[{ key: "name", label: "Designation" }, { key: "level", label: "Level", align: "right" }, { key: "count", label: "Employees", align: "right" }, { key: "actions", label: "" }]}
        rows={list.map((d) => ({
          id: d.id, values: { name: d.name, level: d.level, count: n(d.name) },
          cells: { name: <span className="font-medium">{d.name}</span>, actions: <div className="flex justify-end gap-1">
            <FormModal label="" title={`Edit ${d.name}`} action={upsertDesignation} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><Fields d={d} /></FormModal>
            <ActionButton action={deleteDesignation.bind(null, d.id)} label="" icon={<Trash2 size={13} />} confirmText={`Delete ${d.name}? Employees keep their title.`} />
          </div> },
        }))}
        toolbar={<FormModal label="Add designation" title="Add designation" action={upsertDesignation} className="btn-primary btn-sm" submitLabel="Save"><Fields /></FormModal>} />
    </div>
  );
}
