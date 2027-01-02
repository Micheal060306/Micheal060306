import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { saveTask } from "@/app/actions/workspace";
import { DataTable } from "@/components/data-table";
import { FormModal } from "@/components/request-bits";
import { TaskStatusSelect } from "@/components/task-bits";
import { TaskFields } from "@/components/task-fields";
import { Badge, PageHeader, Stat, Status } from "@/components/ui";

export default async function TasksOps() {
  const me = await requireAdmin();
  const today = dateKey();
  const [tasks, users] = await Promise.all([
    db.task.findMany({ include: { assignee: true, createdBy: true, checklist: true }, orderBy: [{ status: "asc" }, { dueDate: "asc" }] }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const open = tasks.filter((t) => t.status !== "COMPLETED");
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today).length;
  return (
    <div>
      <PageHeader title="All tasks" subtitle="Every task across the organization, including onboarding checklists."
        actions={<Link href="/tasks/checklists" className="btn-ghost">Checklists</Link>} />
      <div className="mb-5 grid grid-cols-3 gap-3 sm:gap-4"><Stat label="Open" value={open.length} /><Stat label="Overdue" value={overdue} accent="red" /><Stat label="Completed" value={tasks.length - open.length} accent="green" /></div>
      <DataTable id="ops-tasks" exportName="tasks" logged empty="No tasks yet."
        columns={[{ key: "title", label: "Task" }, { key: "assignee", label: "Assignee" }, { key: "by", label: "Assigned by" }, { key: "due", label: "Due" }, { key: "priority", label: "Priority" }, { key: "checklist", label: "Checklist", hidden: true }, { key: "status", label: "Status" }]}
        rows={tasks.map((t) => ({
          id: t.id,
          values: { title: t.title, assignee: t.assignee.name, by: t.createdBy.name, due: t.dueDate ?? "", priority: t.priority, checklist: t.checklist?.name ?? "", status: t.status },
          cells: { title: <span className="font-medium">{t.title}</span>,
            due: t.dueDate ? <span className={t.status !== "COMPLETED" && t.dueDate < today ? "font-semibold text-red-600" : ""}>{fmtDate(t.dueDate)}</span> : "—",
            priority: <Status s={t.priority} />, checklist: t.checklist ? <Badge>{t.checklist.name}</Badge> : "—",
            status: <TaskStatusSelect id={t.id} status={t.status} /> },
        }))}
        toolbar={<FormModal label="Assign task" title="Assign a task" action={saveTask} className="btn-primary btn-sm" submitLabel="Assign"><TaskFields users={users} meId={me.id} /></FormModal>} />
    </div>
  );
}
