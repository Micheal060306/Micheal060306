import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveTask } from "@/app/actions/workspace";
import { FormModal } from "@/components/request-bits";
import { TaskFields } from "@/components/task-fields";
import { TaskTable } from "@/components/task-table";
import { Card, PageHeader } from "@/components/ui";

export default async function TrackTasks() {
  const me = await requireUser();
  const [tasks, users] = await Promise.all([
    db.task.findMany({ where: { createdById: me.id, assigneeId: { not: me.id } }, include: { assignee: true, checklist: true }, orderBy: [{ status: "asc" }, { dueDate: "asc" }] }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const done = tasks.filter((t) => t.status === "COMPLETED").length;
  return (
    <div>
      <PageHeader title="Track Tasks" subtitle={`Tasks you assigned to others · ${done}/${tasks.length} completed`}
        actions={<FormModal label="Assign task" title="Assign a task" action={saveTask} submitLabel="Assign"><TaskFields users={users} meId={me.id} /></FormModal>} />
      <Card pad={false}><TaskTable tasks={tasks.map((t) => ({ ...t, other: t.assignee }))} otherLabel="Assignee" canDelete /></Card>
    </div>
  );
}
