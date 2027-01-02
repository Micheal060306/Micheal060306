import { dateKey, fmtDate } from "@/lib/time";
import { TaskDelete, TaskStatusSelect } from "./task-bits";
import { Avatar, Badge } from "./ui";

export type TaskRow = { id: string; title: string; description: string; dueDate: string | null; priority: string; status: string; checklist: { name: string } | null; other: { name: string; photo: string | null } };

export function TaskTable({ tasks, otherLabel, canDelete }: { tasks: TaskRow[]; otherLabel: string; canDelete: boolean }) {
  const today = dateKey();
  if (!tasks.length) return <p className="p-8 text-center text-sm text-muted">No tasks here.</p>;
  return (
    <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Task</th><th>{otherLabel}</th><th>Due</th><th>Priority</th><th>Status</th>{canDelete && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>
      {tasks.map((t) => (
        <tr key={t.id} className={t.status === "COMPLETED" ? "bg-canvas/60 [&_td]:text-muted" : ""}>
          <td><div className={`font-medium ${t.status === "COMPLETED" ? "line-through" : ""}`}>{t.title}</div><div className="max-w-md truncate text-xs text-muted">{t.checklist ? `${t.checklist.name} · ` : ""}{t.description}</div></td>
          <td><div className="flex items-center gap-2"><Avatar name={t.other.name} photo={t.other.photo} size={24} /><span className="text-sm">{t.other.name}</span></div></td>
          <td className={t.dueDate && t.dueDate < today && t.status !== "COMPLETED" ? "font-semibold text-red-600" : "text-muted"}>{t.dueDate ? fmtDate(t.dueDate, { day: "numeric", month: "short" }) : "—"}</td>
          <td><Badge tone={t.priority === "HIGH" ? "red" : t.priority === "LOW" ? "gray" : "sun"}>{t.priority.toLowerCase()}</Badge></td>
          <td><TaskStatusSelect id={t.id} status={t.status} /></td>
          {canDelete && <td><TaskDelete id={t.id} /></td>}
        </tr>
      ))}
    </tbody></table></div>
  );
}
