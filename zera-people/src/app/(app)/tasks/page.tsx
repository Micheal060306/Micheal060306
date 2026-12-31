import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveTask } from "@/app/actions/workspace";
import { FormModal } from "@/components/request-bits";
import { TaskFields } from "@/components/task-fields";
import { TaskTable } from "@/components/task-table";
import { Card, PageHeader, Segmented } from "@/components/ui";

export default async function MyTasks({ searchParams }: { searchParams: Promise<{ new?: string; show?: string }> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const show = sp.show === "done" ? "done" : sp.show === "all" ? "all" : "open";
  const [tasks, users] = await Promise.all([
    db.task.findMany({ where: { assigneeId: me.id, ...(show === "open" ? { status: { not: "COMPLETED" } } : show === "done" ? { status: "COMPLETED" } : {}) }, include: { createdBy: true, checklist: true }, orderBy: [{ status: "asc" }, { dueDate: "asc" }] }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div>
      <PageHeader title="My Tasks" subtitle="Tasks assigned to you, including onboarding checklists."
        actions={<div className="flex gap-2">
          <Segmented active={{ open: "Open", done: "Completed", all: "All" }[show]} items={[{ label: "Open", href: "?show=open" }, { label: "Completed", href: "?show=done" }, { label: "All", href: "?show=all" }]} />
          <FormModal label="Add task" title="New task" action={saveTask} initiallyOpen={sp.new === "1"} submitLabel="Save"><TaskFields users={users} meId={me.id} /></FormModal>
        </div>} />
      <Card pad={false}><TaskTable tasks={tasks.map((t) => ({ ...t, other: t.createdBy }))} otherLabel="Assigned by" canDelete={false} /></Card>
    </div>
  );
}
