"use client";
import { useEffect, useState, useTransition } from "react";
import { Pencil, Play, Square, Trash2 } from "lucide-react";
import { deleteTimeLog, saveTimeLog, startTimer, stopTimer } from "@/app/actions/attendance";
import { ModalButton } from "./request-bits";

export type Opt = { id: string; name: string; color?: string; departmentId?: string; billable?: boolean };
type Running = { task: string; department: string | null; startedAt: string } | null;

function DepartmentJob({ departments, jobs, departmentId, setDepartmentId, jobId, setJobId }: { departments: Opt[]; jobs: Opt[]; departmentId: string; setDepartmentId: (s: string) => void; jobId: string; setJobId: (s: string) => void }) {
  return (
    <>
      <select value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setJobId(""); }} className="input" aria-label="Department">
        <option value="">No department</option>{departments.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <select value={jobId} onChange={(e) => setJobId(e.target.value)} className="input" aria-label="Job" disabled={!departmentId}>
        <option value="">No job</option>{jobs.filter((j) => j.departmentId === departmentId).map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
      </select>
    </>
  );
}

export function TimerBar({ departments, jobs, running }: { departments: Opt[]; jobs: Opt[]; running: Running }) {
  const [task, setTask] = useState(""), [departmentId, setDepartmentId] = useState(""), [jobId, setJobId] = useState(""), [billable, setBillable] = useState(true);
  const [err, setErr] = useState(""), [p, start] = useTransition();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!running) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [running]);
  if (running) {
    const s = Math.max(0, Math.floor((now - new Date(running.startedAt).getTime()) / 1000));
    const hms = [s / 3600, (s % 3600) / 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");
    return (
      <div className="card flex flex-wrap items-center gap-4 p-4 ring-2 ring-emerald-200">
        <span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" /></span>
        <div className="flex-1"><div className="font-semibold">{running.task}</div><div className="text-xs text-muted">{running.department ?? "No department"}</div></div>
        <span className="font-display text-2xl font-bold tabular-nums">{hms}</span>
        <button disabled={p} onClick={() => start(async () => { await stopTimer(); })} className="btn bg-red-500 text-white hover:bg-red-600"><Square size={14} />Stop</button>
      </div>
    );
  }
  return (
    <div className="card p-4">
      <div className="grid gap-2 md:grid-cols-[1fr_180px_180px_auto_auto]">
        <input value={task} onChange={(e) => setTask(e.target.value)} className="input" placeholder="What are you working on?" aria-label="Task" />
        <DepartmentJob {...{ departments, jobs, departmentId, setDepartmentId, jobId, setJobId }} />
        <label className="flex items-center gap-2 px-2 text-sm"><input type="checkbox" checked={billable} onChange={(e) => setBillable(e.target.checked)} className="h-4 w-4 accent-brand-500" />Billable</label>
        <button disabled={p} className="btn bg-emerald-700 text-white hover:bg-emerald-800"
          onClick={() => start(async () => { const r = await startTimer({ task, departmentId: departmentId || null, jobId: jobId || null, billable }); setErr(r.error ?? ""); if (!r.error) setTask(""); })}>
          <Play size={14} />Start timer
        </button>
      </div>
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
    </div>
  );
}

export type LogInit = { id?: string; date: string; startTime: string; endTime: string; minutes: number; departmentId: string | null; jobId: string | null; task: string; billable: boolean; status?: string; remark?: string };

function LogForm({ init, departments, jobs, today, close }: { init: LogInit; departments: Opt[]; jobs: Opt[]; today: string; close: () => void }) {
  const [mode, setMode] = useState(init.startTime ? "range" : "hours");
  const [departmentId, setDepartmentId] = useState(init.departmentId ?? ""), [jobId, setJobId] = useState(init.jobId ?? "");
  const [err, setErr] = useState(""), [p, start] = useTransition();
  function submit(fd: FormData) {
    start(async () => {
      const r = await saveTimeLog({
        id: init.id, date: String(fd.get("date")), task: String(fd.get("task")), billable: fd.get("billable") === "on", departmentId: departmentId || null, jobId: jobId || null,
        startTime: mode === "range" ? String(fd.get("startTime")) : "", endTime: mode === "range" ? String(fd.get("endTime")) : "", hours: Number(fd.get("hours")),
        status: init.status === "PLANNED" ? String(fd.get("status") || "DONE") : init.status, remark: String(fd.get("remark") ?? ""),
      });
      if (r.error) setErr(r.error); else close();
    });
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label><span className="label">Date</span><input type="date" name="date" className="input" defaultValue={init.date} max={today} required /></label>
        <div><span className="label">Enter</span><div className="flex gap-2">{[["range", "Start – end"], ["hours", "Hours"]].map(([v, l]) => <button type="button" key={v} onClick={() => setMode(v)} className={`flex-1 rounded-xl border px-3 py-2 text-sm ${mode === v ? "border-brand-400 bg-brand-50 font-semibold text-brand-700" : "border-line"}`}>{l}</button>)}</div></div>
      </div>
      {mode === "range" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <label><span className="label">Start</span><input type="time" name="startTime" className="input" defaultValue={init.startTime || "10:00"} required /></label>
          <label><span className="label">End</span><input type="time" name="endTime" className="input" defaultValue={init.endTime || "11:00"} required /></label>
        </div>
      ) : <label className="block"><span className="label">Hours</span><input type="number" step="0.25" min="0.25" max="24" name="hours" className="input" defaultValue={init.minutes ? init.minutes / 60 : 1} required /></label>}
      <div className="grid gap-4 sm:grid-cols-2"><DepartmentJob {...{ departments, jobs, departmentId, setDepartmentId, jobId, setJobId }} /></div>
      <label className="block"><span className="label">Work item</span><textarea name="task" className="input" defaultValue={init.task} required /></label>
      {init.status === "PLANNED" && <label className="block"><span className="label">Status</span><select name="status" className="input" defaultValue="DONE"><option value="DONE">Done</option><option value="IN_PROGRESS">In progress</option><option value="NOT_DONE">Not done</option><option value="DROPPED">Dropped</option></select></label>}
      <label className="block"><span className="label">Remark</span><input name="remark" className="input" defaultValue={init.remark} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="billable" defaultChecked={init.billable} className="h-4 w-4 accent-brand-500" />Billable</label>
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{err}</p>}
      <div className="flex justify-end gap-2"><button type="button" onClick={close} className="btn-ghost">Cancel</button><button type="submit" disabled={p} className="btn-primary">{p ? "Saving…" : "Save"}</button></div>
    </form>
  );
}

export function LogTimeButton({ departments, jobs, today, initiallyOpen }: { departments: Opt[]; jobs: Opt[]; today: string; initiallyOpen?: boolean }) {
  return (
    <ModalButton label="Log Time" title="Log time" initiallyOpen={initiallyOpen}>
      {(close) => <LogForm init={{ date: today, startTime: "", endTime: "", minutes: 60, departmentId: null, jobId: null, task: "", billable: true }} {...{ departments, jobs, today, close }} />}
    </ModalButton>
  );
}

export function LogRowActions({ log, departments, jobs, today }: { log: LogInit; departments: Opt[]; jobs: Opt[]; today: string }) {
  const [p, start] = useTransition();
  return (
    <div className="flex justify-end gap-1">
      <ModalButton label="" title="Edit time log" icon={<Pencil size={14} />} className="btn-ghost btn-sm">
        {(close) => <LogForm init={log} {...{ departments, jobs, today, close }} />}
      </ModalButton>
      <button disabled={p} className="btn-ghost btn-sm" aria-label="Delete log" onClick={() => confirm("Delete this time log?") && start(async () => { await deleteTimeLog(log.id!); })}><Trash2 size={14} /></button>
    </div>
  );
}
