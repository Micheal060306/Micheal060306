import { Pencil } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDepartment } from "@/app/actions/admin";
import { DataTable } from "@/components/data-table";
import { DeptFields } from "@/components/org-fields";
import { FormModal } from "@/components/request-bits";
import { PageHeader } from "@/components/ui";

export default async function Departments() {
  await requireAdmin();
  const [depts, users] = await Promise.all([
    db.department.findMany({ include: { _count: { select: { users: { where: { active: true } } } }, parent: true }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const uname = (id: string | null) => users.find((u) => u.id === id)?.name ?? "";
  return (
    <div>
      <PageHeader title="Departments" subtitle="Departments, their heads and hierarchy. Employees choose from these when they add work." />
      <DataTable id="ops-depts" exportName="departments" logged empty="No departments yet. Add your first one, for example Sales, Operations or Design."
        columns={[{ key: "name", label: "Department" }, { key: "email", label: "Mail alias" }, { key: "head", label: "Head" }, { key: "parent", label: "Parent" }, { key: "count", label: "Employees", align: "right" }, { key: "actions", label: "" }]}
        rows={depts.map((d) => ({
          id: d.id, values: { name: d.name, email: d.email, head: uname(d.headId), parent: d.parent?.name ?? "", count: d._count.users },
          cells: { name: <span className="font-medium">{d.name}</span>, actions: <FormModal label="" title={`Edit ${d.name}`} action={addDepartment} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><DeptFields d={d} users={users} depts={depts} /></FormModal> },
        }))}
        toolbar={<FormModal label="Add department" title="Add department" action={addDepartment} className="btn-primary btn-sm" submitLabel="Save"><DeptFields users={users} depts={depts} /></FormModal>} />
    </div>
  );
}
