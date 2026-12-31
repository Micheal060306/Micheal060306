"use client";
import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteTask, setTaskStatus } from "@/app/actions/workspace";

export function TaskStatusSelect({ id, status }: { id: string; status: string }) {
  const [p, start] = useTransition();
  return (
    <select disabled={p} defaultValue={status} onChange={(e) => start(async () => { await setTaskStatus(id, e.target.value); })} aria-label="Task status"
      className={`rounded-lg border px-2 py-1 text-xs font-semibold ${status === "COMPLETED" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : status === "IN_PROGRESS" ? "border-sky-200 bg-sky-50 text-sky-700" : "border-line bg-surface"}`}>
      <option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="COMPLETED">Completed</option>
    </select>
  );
}
export function TaskDelete({ id }: { id: string }) {
  const [p, start] = useTransition();
  return <button disabled={p} className="btn-ghost btn-sm" aria-label="Delete task" onClick={() => confirm("Delete this task?") && start(async () => { await deleteTask(id); })}><Trash2 size={13} /></button>;
}
