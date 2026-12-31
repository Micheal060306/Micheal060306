"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, CalendarDays, Clock, Layers, Pencil, Plus, Target, Trash2, X } from "lucide-react";
import { deletePlanItem, savePlanItem } from "@/app/actions/attendance";
import {
  DURATIONS, GENERAL, OUTCOMES, PRIORITIES, WORK_TYPES, durLabel, priorityLabel, statusLabel, workTypeLabel,
  type Outcome, type PlanItem,
} from "@/lib/work-plan";
import { cx } from "./ui";

export type Dept = { id: string; name: string; color: string };
export type Meta = { departmentId: string; role: string; date: string; target: number };
export type SavedItem = PlanItem & { id: string; status: string; remark: string; actual: number; planned?: boolean };

const PRIO_TONE: Record<string, string> = {
  LOW: "border-sky-200 bg-sky-50 text-sky-700", MEDIUM: "border-amber-200 bg-amber-50 text-amber-700",
  HIGH: "border-red-200 bg-red-50 text-red-600", NA: "border-line bg-canvas text-muted",
};
const STATUS_TONE: Record<string, string> = {
  PLANNED: "bg-canvas text-ink", DONE: "bg-emerald-50 text-emerald-700", IN_PROGRESS: "bg-amber-50 text-amber-700", PARTIAL: "bg-amber-50 text-amber-700",
  NOT_DONE: "bg-red-50 text-red-600", DROPPED: "bg-gray-100 text-gray-600",
};
const OUTCOME_ON: Record<string, string> = {
  DONE: "border-emerald-500 bg-emerald-500 text-white", IN_PROGRESS: "border-amber-400 bg-amber-400 text-ink",
  NOT_DONE: "border-red-500 bg-red-500 text-white", DROPPED: "border-gray-500 bg-gray-500 text-white",
};
const fmtDay = (d: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z")).toUpperCase();
const deptName = (departments: Dept[], id: string | null) => (id && id !== GENERAL ? departments.find((p) => p.id === id)?.name ?? "Department" : "General");
export const blankItem = (meta: Meta): PlanItem => ({ departmentId: meta.departmentId, category: "CORE", task: "", description: "", priority: "MEDIUM", minutes: 60 });

/** Date, item count, planned vs target and a progress bar. */
export function PlanSummary({ meta, planned, count, label = "planned" }: { meta: Meta; planned: number; count: number; label?: string }) {
  const pct = meta.target ? Math.min(100, Math.round((planned / meta.target) * 100)) : 0;
  const left = Math.max(0, meta.target - planned);
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-muted"><CalendarDays size={14} className="text-brand-500" />{fmtDay(meta.date)}</div>
          <div className="mt-2 font-display text-lg font-bold">{count} work item{count === 1 ? "" : "s"} {label}</div>
        </div>
        <div className="flex gap-2">
          <div className="rounded-xl border border-line px-3 py-2">
            <div className="flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-wider text-muted">Planned <Target size={13} className="text-brand-500" /></div>
            <div className="font-display text-lg font-bold">{durLabel(planned) || "0m"}</div>
            <div className="text-[11px] text-muted">of {durLabel(meta.target)} target</div>
          </div>
          <div className="rounded-xl border border-line px-3 py-2">
            <div className="flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-wider text-muted">Work items <Layers size={13} className="text-brand-500" /></div>
            <div className="font-display text-lg font-bold">{count}</div>
            <div className="text-[11px] text-muted">{label}</div>
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-between text-xs font-semibold text-muted">
        <span>{pct}% of daily target planned</span><span>{left ? `${durLabel(left)} remaining` : planned > meta.target ? `${durLabel(planned - meta.target)} over target` : "Target covered"}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Daily target planned">
        <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** One work item as a card. */
export function WorkItemCard({ item, departments, status, actual, remark, unplanned, onEdit, onDelete, children }: {
  item: PlanItem; departments: Dept[]; status?: string; actual?: number; remark?: string; unplanned?: boolean; onEdit?: () => void; onDelete?: () => void; children?: React.ReactNode;
}) {
  const p = departments.find((x) => x.id === item.departmentId);
  return (
    <div className="rounded-2xl border border-line border-l-4 bg-surface p-4" style={{ borderLeftColor: p?.color ?? "#ffb266" }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display font-bold">{deptName(departments, item.departmentId)}</span>
            {item.category && <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">{workTypeLabel(item.category)}</span>}
            {unplanned && <span className="rounded-full bg-sun-400/25 px-2.5 py-0.5 text-xs font-semibold text-ink">Unplanned</span>}
          </div>
          <div className="mt-1 text-sm">{item.task}</div>
          {item.description && <div className="mt-0.5 text-xs text-muted">{item.description}</div>}
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
            <span className={cx("rounded-full border px-2.5 py-0.5 font-semibold", PRIO_TONE[item.priority] ?? PRIO_TONE.NA)}>{priorityLabel(item.priority)}</span>
            {status && <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold", STATUS_TONE[status] ?? STATUS_TONE.PLANNED)}><span className="h-1.5 w-1.5 rounded-full bg-current" />{statusLabel(status)}</span>}
            {!unplanned && <span className="inline-flex items-center gap-1 text-muted"><Clock size={12} /> Planned {durLabel(item.minutes)}</span>}
            {actual != null && status && status !== "PLANNED" && <span className="text-muted">· Spent {actual ? durLabel(actual) : "0m"}</span>}
          </div>
          {remark && <div className="mt-2 rounded-lg bg-canvas px-2.5 py-1.5 text-xs text-muted">{remark}</div>}
        </div>
        {(onEdit || onDelete) && (
          <div className="flex shrink-0 gap-1">
            {onEdit && <button type="button" onClick={onEdit} className="rounded-lg p-2 text-brand-500 hover:bg-brand-50" aria-label={`Edit ${item.task}`}><Pencil size={16} /></button>}
            {onDelete && <button type="button" onClick={onDelete} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-500" aria-label={`Delete ${item.task}`}><Trash2 size={16} /></button>}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

function Chips<T extends string | number>({ value, options, onChange, label, tone }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string; tone?: (id: T) => string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={String(o.id)} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={cx("rounded-full border px-3.5 py-1.5 text-sm font-semibold transition", value === o.id ? (tone?.(o.id) ?? "border-brand-500 bg-brand-50 text-brand-700") : "border-line text-muted hover:border-brand-200")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Duration chips (15 min to 2 h) plus a custom value for longer work. */
function DurationPicker({ value, onChange, label }: { value: number; onChange: (m: number) => void; label: string }) {
  const custom = !DURATIONS.includes(value);
  return (
    <div>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {DURATIONS.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={value === m} onClick={() => onChange(m)}
            className={cx("rounded-full border px-3.5 py-1.5 text-sm font-semibold", value === m ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line text-muted hover:border-brand-200")}>{durLabel(m)}</button>
        ))}
        <label className={cx("flex items-center gap-1 rounded-full border px-3 py-1 text-sm font-semibold", custom ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line text-muted")}>
          Other
          <input type="number" min={0.25} max={12} step={0.25} aria-label="Other duration in hours" value={custom ? +(value / 60).toFixed(2) : ""} placeholder="h"
            onChange={(e) => onChange(Math.round(Number(e.target.value) * 60))} className="w-14 bg-transparent text-right outline-none" />
          <span>h</span>
        </label>
      </div>
      <p className="mt-1.5 text-xs text-muted">Selected: {value > 0 ? durLabel(value) : "none"}</p>
    </div>
  );
}

/** Add / edit one work item (department, type, task, priority, duration, description). */
export function WorkItemForm({ meta, departments, initial, onSave, onCancel, title = "Add work", busy, error }: {
  meta: Meta; departments: Dept[]; initial: PlanItem; onSave: (i: PlanItem) => void; onCancel: () => void; title?: string; busy?: boolean; error?: string;
}) {
  const [it, setIt] = useState<PlanItem>({ ...initial, departmentId: initial.departmentId === null ? GENERAL : initial.departmentId });
  const [err, setErr] = useState("");
  const set = (k: keyof PlanItem) => (v: string | number) => setIt({ ...it, [k]: v });
  function save() {
    if (!it.departmentId) return setErr("Choose a department.");
    if (!it.task.trim()) return setErr("Describe the task.");
    if (!it.minutes || it.minutes < 5 || it.minutes > 720) return setErr("Choose the planned duration.");
    setErr(""); onSave({ ...it, departmentId: it.departmentId === GENERAL ? null : it.departmentId, task: it.task.trim(), description: it.description.trim() });
  }
  return (
    <div className="rounded-2xl border border-brand-200 bg-surface shadow-card">
      <div className="flex items-start justify-between border-b border-line px-4 py-3">
        <div><div className="text-[10px] font-bold uppercase tracking-wider text-muted">Work item</div><div className="font-display font-bold">{title}</div></div>
        <button type="button" onClick={onCancel} className="rounded-lg p-1.5 text-muted hover:bg-canvas" aria-label="Close"><X size={18} /></button>
      </div>
      <div className="space-y-4 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><div className="text-xs text-muted">Role</div><div className="font-semibold">{meta.role || "—"}</div></div>
          <label className="block"><span className="label">Department <span className="text-red-500">*</span></span>
            <select value={it.departmentId ?? ""} onChange={(e) => set("departmentId")(e.target.value)} className="input" required aria-label="Department">
              <option value="">Select a department</option>
              {departments.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value={GENERAL}>General (no department)</option>
            </select></label>
        </div>
        <div><span className="label">Work type</span><Chips value={it.category} options={WORK_TYPES.map((w) => ({ id: w.id as string, label: w.label }))} onChange={set("category")} label="Work type" /></div>
        <label className="block"><span className="label">Task <span className="text-red-500">*</span></span>
          <input value={it.task} onChange={(e) => set("task")(e.target.value)} maxLength={200} className="input" aria-label="Task" placeholder="e.g. Daily nurturing report" /></label>
        <div><span className="label">Priority</span><Chips value={it.priority} options={PRIORITIES.map((p) => ({ id: p.id as string, label: p.label }))} onChange={set("priority")} label="Priority" tone={(id) => cx("font-bold", PRIO_TONE[id])} /></div>
        <div><span className="label">Estimated / planned duration <span className="text-red-500">*</span></span><DurationPicker value={it.minutes} onChange={set("minutes")} label="Planned duration" /></div>
        <label className="block"><span className="label">Task description <span className="font-normal text-muted">(optional)</span></span>
          <textarea value={it.description} onChange={(e) => set("description")(e.target.value)} rows={3} maxLength={1000} className="input" placeholder="What do you expect to complete or deliver?" /></label>
        {(err || error) && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{err || error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
          <button type="button" onClick={save} disabled={busy} className="btn-primary">{busy ? "Saving…" : title === "Add work" ? "Add work" : "Save"}</button>
        </div>
      </div>
    </div>
  );
}

/** Check-in step: build the plan in the browser; it's saved with the check-in. */
export function PlanBuilder({ meta, departments, items, onChange }: { meta: Meta; departments: Dept[]; items: PlanItem[]; onChange: (i: PlanItem[]) => void }) {
  const [editing, setEditing] = useState<number | "new" | null>(items.length ? null : "new");
  const planned = items.reduce((a, i) => a + i.minutes, 0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">Declare what you plan to accomplish today. You&apos;ll confirm each item when you check out.</p>
        {editing === null && <button type="button" onClick={() => setEditing("new")} className="btn-primary btn-sm"><Plus size={14} /> Add work</button>}
      </div>
      <PlanSummary meta={meta} planned={planned} count={items.length} />
      {editing === "new" && <WorkItemForm meta={meta} departments={departments} initial={blankItem(meta)} onCancel={() => setEditing(null)} onSave={(i) => { onChange([...items, i]); setEditing(null); }} />}
      {items.map((it, n) => editing === n
        ? <WorkItemForm key={n} meta={meta} departments={departments} initial={it} title="Edit work" onCancel={() => setEditing(null)} onSave={(i) => { onChange(items.map((x, j) => (j === n ? i : x))); setEditing(null); }} />
        : <WorkItemCard key={n} item={it} departments={departments} status="PLANNED" onEdit={() => setEditing(n)} onDelete={() => onChange(items.filter((_, j) => j !== n))} />)}
      {!items.length && editing === null && <div className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">Add at least one work item to check in.</div>}
    </div>
  );
}

/** Home: today's saved plan, editable until check-out; read-only with outcomes afterwards. */
export function TodayPlan({ meta, departments, items, editable, checkedOut }: { meta: Meta; departments: Dept[]; items: SavedItem[]; editable: boolean; checkedOut: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string } | { ok: boolean }>) => start(async () => {
    const r = await fn();
    if ("error" in r && r.error) { setErr(r.error); return; }
    setErr(""); setEditing(null); router.refresh();
  });
  const plan = items.filter((i) => i.planned !== false);
  const planned = plan.reduce((a, i) => a + i.minutes, 0);
  const done = plan.filter((i) => i.status === "DONE").length, extra = items.length - plan.length;
  return (
    <section aria-labelledby="plan-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><CalendarCheck size={20} /></span>
          <div><h2 id="plan-title" className="font-display text-lg font-bold">Today&apos;s work plan</h2>
            <p className="text-sm text-muted">{checkedOut ? `Day closed: ${done} of ${plan.length} done${extra ? `, plus ${extra} unplanned` : ""}.` : "Declared at check-in. Update it as the day changes."}</p></div>
        </div>
        <div className="flex items-center gap-2">
          {items.length > 0 && <span className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold", checkedOut ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand-700")}><span className="h-1.5 w-1.5 rounded-full bg-current" />{checkedOut ? "Day reviewed" : "Plan submitted"}</span>}
          {editable && editing === null && <button type="button" onClick={() => setEditing("new")} className="btn-primary btn-sm"><Plus size={14} /> Add work</button>}
        </div>
      </div>
      {plan.length > 0 && <PlanSummary meta={meta} planned={planned} count={plan.length} />}
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{err}</p>}
      {editing === "new" && <WorkItemForm meta={meta} departments={departments} initial={blankItem(meta)} busy={pending} onCancel={() => setEditing(null)} onSave={(i) => run(() => savePlanItem(null, i))} />}
      {items.length === 0 && editing === null && <div className="card p-6 text-center text-sm text-muted">Your work plan is created when you check in.</div>}
      {items.map((it) => editing === it.id
        ? <WorkItemForm key={it.id} meta={meta} departments={departments} initial={it} title="Edit work" busy={pending} onCancel={() => setEditing(null)} onSave={(i) => run(() => savePlanItem(it.id, i))} />
        : <WorkItemCard key={it.id} item={it} departments={departments} status={it.status} actual={it.actual} remark={it.remark} unplanned={it.planned === false}
            onEdit={editable && it.status === "PLANNED" ? () => setEditing(it.id) : undefined}
            onDelete={editable && it.status === "PLANNED" ? () => confirm(`Remove “${it.task}” from today's plan?`) && run(() => deletePlanItem(it.id)) : undefined} />)}
    </section>
  );
}

/** Check-out step: outcome, time spent and a note for each item, plus work that wasn't planned. */
export function CheckoutReview({ meta, departments, items, outcomes, onOutcomes, extra, onExtra }: {
  meta: Meta; departments: Dept[]; items: SavedItem[]; outcomes: Outcome[]; onOutcomes: (o: Outcome[]) => void; extra: PlanItem[]; onExtra: (e: PlanItem[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const upd = (id: string, patch: Partial<Outcome>) => onOutcomes(outcomes.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  const spent = outcomes.reduce((a, o) => a + (o.status === "NOT_DONE" || o.status === "DROPPED" ? 0 : o.minutes || 0), 0) + extra.reduce((a, e) => a + e.minutes, 0);
  const count = (s: string) => outcomes.filter((o) => o.status === s).length;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Confirm how each planned item went. Anything not done needs a short note.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[["Done", count("DONE"), "text-emerald-700"], ["In progress", count("IN_PROGRESS"), "text-amber-600"], ["Not done", count("NOT_DONE"), "text-red-600"], ["Dropped", count("DROPPED"), "text-gray-600"], ["Time spent", durLabel(spent) || "0m", "text-brand-600"]].map(([l, v, c]) => (
          <div key={String(l)} className="rounded-xl border border-line bg-surface px-3 py-2"><div className="text-[10px] font-bold uppercase tracking-wider text-muted">{l}</div><div className={cx("font-display text-lg font-bold", String(c))}>{v}</div></div>
        ))}
      </div>
      {items.length === 0 && <div className="rounded-xl bg-canvas p-4 text-sm text-muted">Nothing was planned today.</div>}
      {items.map((it) => {
        const o = outcomes.find((x) => x.id === it.id)!;
        const def = OUTCOMES.find((x) => x.id === o.status);
        const zero = o.status === "NOT_DONE" || o.status === "DROPPED";
        return (
          <WorkItemCard key={it.id} item={it} departments={departments}>
            <div className="mt-3 border-t border-line pt-3">
              <div role="radiogroup" aria-label={`Outcome of ${it.task}`} className="flex flex-wrap gap-1.5">
                {OUTCOMES.map((x) => (
                  <button key={x.id} type="button" role="radio" aria-checked={o.status === x.id} onClick={() => upd(it.id, { status: x.id, minutes: x.id === "DONE" && !o.minutes ? it.minutes : o.minutes })}
                    className={cx("rounded-full border px-3 py-1 text-xs font-bold", o.status === x.id ? OUTCOME_ON[x.id] : "border-line text-muted hover:bg-canvas")}>{x.label}</button>
                ))}
              </div>
              {o.status && !zero && (
                <label className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-muted">Time spent</span>
                  <input type="number" min={0.25} max={16} step={0.25} value={o.minutes ? +(o.minutes / 60).toFixed(2) : ""} onChange={(e) => upd(it.id, { minutes: Math.round(Number(e.target.value) * 60) })}
                    className="input w-24 py-1.5" aria-label={`Hours spent on ${it.task}`} /> <span className="text-muted">hours</span></label>
              )}
              {def?.note && (
                <input value={o.remark} onChange={(e) => upd(it.id, { remark: e.target.value })} maxLength={500} placeholder={def.note} aria-label={def.note} className="input mt-3 py-2 text-sm" />
              )}
            </div>
          </WorkItemCard>
        );
      })}
      <div className="pt-1">
        <div className="mb-2 text-sm font-semibold">Work you did that wasn&apos;t planned</div>
        {extra.map((e, n) => <div key={n} className="mb-2"><WorkItemCard item={e} departments={departments} status="DONE" actual={e.minutes} unplanned onDelete={() => onExtra(extra.filter((_, j) => j !== n))} /></div>)}
        {adding
          ? <WorkItemForm meta={meta} departments={departments} initial={{ ...blankItem(meta), minutes: 30 }} title="Add unplanned work" onCancel={() => setAdding(false)} onSave={(i) => { onExtra([...extra, i]); setAdding(false); }} />
          : <button type="button" onClick={() => setAdding(true)} className="btn-ghost btn-sm"><Plus size={14} /> Add unplanned work</button>}
      </div>
    </div>
  );
}

export const initialOutcomes = (items: SavedItem[]): Outcome[] =>
  items.map((i) => ({ id: i.id, status: i.status === "PLANNED" ? "" : i.status === "PARTIAL" ? "IN_PROGRESS" : i.status, remark: i.remark, minutes: i.actual || i.minutes }));
