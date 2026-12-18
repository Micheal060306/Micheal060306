"use client";
import { useState, useTransition } from "react";
import { Pencil, Plus, Trash2, Check, X } from "lucide-react";
import { deleteTimesheetEntry, saveTimesheetEntry } from "@/app/actions/attendance";
import { Status, Empty, cx } from "./ui";

type Entry = { id: string; startTime: string; endTime: string; projectId: string | null; project: string | null; color: string | null; task: string; status: string; remark: string };
type Draft = Omit<Entry, "project" | "color" | "id"> & { id?: string };

export function TimesheetEditor({ date, projects, entries }: { date: string; projects: { id: string; name: string; color: string }[]; entries: Entry[] }) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const blank = (): Draft => {
    const last = entries[entries.length - 1]?.endTime ?? "10:00";
    const [h, m] = last.split(":").map(Number);
    return { startTime: last, endTime: `${String(Math.min(h + 1, 23)).padStart(2, "0")}:${String(m).padStart(2, "0")}`, projectId: null, task: "", status: "DONE", remark: "" };
  };
  function save() {
    if (!editing) return;
    setError("");
    start(async () => {
      const r = await saveTimesheetEntry({ ...editing, date });
      if (r.error) setError(r.error); else setEditing(null);
    });
  }
  const form = editing && (
    <div className="space-y-3 rounded-2xl border border-brand-200 bg-brand-50/40 p-4">
      <div className="grid gap-3 sm:grid-cols-[auto_auto_1fr_140px]">
        <input type="time" className="input" value={editing.startTime} onChange={(e) => setEditing({ ...editing, startTime: e.target.value })} aria-label="Start" />
        <input type="time" className="input" value={editing.endTime} onChange={(e) => setEditing({ ...editing, endTime: e.target.value })} aria-label="End" />
        <select className="input" value={editing.projectId ?? ""} onChange={(e) => setEditing({ ...editing, projectId: e.target.value || null })} aria-label="Project">
          <option value="">No project</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="input" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })} aria-label="Status">
          <option value="PLANNED">Planned</option><option value="DONE">Done</option><option value="PARTIAL">Partial</option><option value="NOT_DONE">Not done</option>
        </select>
      </div>
      <input className="input" placeholder="What did you work on?" value={editing.task} onChange={(e) => setEditing({ ...editing, task: e.target.value })} autoFocus />
      <input className="input" placeholder="Remark (optional)" value={editing.remark} onChange={(e) => setEditing({ ...editing, remark: e.target.value })} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button onClick={() => setEditing(null)} className="btn-ghost btn-sm"><X size={14} /> Cancel</button>
        <button onClick={save} disabled={pending} className="btn-primary btn-sm"><Check size={14} /> Save</button>
      </div>
    </div>
  );

  return (
    <div className="card">
      <header className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-[15px] font-semibold">Entries</h2>
        <button onClick={() => setEditing(blank())} className="btn-primary btn-sm"><Plus size={14} /> Add entry</button>
      </header>
      <div className="p-5">
        {editing && !editing.id && <div className="mb-4">{form}</div>}
        {entries.length === 0 && !editing ? (
          <Empty title="No entries for this day" hint="Check in to plan your day, or add entries manually." />
        ) : (
          <ol className="relative space-y-3 border-l-2 border-brand-100 pl-6">
            {entries.map((e) => editing?.id === e.id ? <li key={e.id}>{form}</li> : (
              <li key={e.id} className="group relative">
                <span className={cx("absolute -left-[31px] top-3 h-3 w-3 rounded-full ring-4 ring-white", e.status === "DONE" ? "bg-emerald-500" : e.status === "NOT_DONE" ? "bg-red-500" : e.status === "PARTIAL" ? "bg-sun-400" : "bg-brand-300")} />
                <div className="flex items-start gap-4 rounded-2xl border border-line p-4 transition hover:border-brand-200">
                  <div className="w-24 shrink-0 font-mono text-xs text-muted">{e.startTime}<br />{e.endTime}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{e.task}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      {e.project && <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: e.color ?? undefined }} />{e.project}</span>}
                      {e.remark && <span>· {e.remark}</span>}
                    </div>
                  </div>
                  <Status s={e.status} />
                  <div className="flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                    <button onClick={() => setEditing({ id: e.id, startTime: e.startTime, endTime: e.endTime, projectId: e.projectId, task: e.task, status: e.status, remark: e.remark })} className="rounded-lg p-1.5 text-muted hover:bg-canvas" aria-label="Edit"><Pencil size={14} /></button>
                    <button onClick={() => start(async () => { await deleteTimesheetEntry(e.id); })} className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red-500" aria-label="Delete"><Trash2 size={14} /></button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
