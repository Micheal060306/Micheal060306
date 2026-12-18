"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { runQuarterCredit, upsertLeaveType } from "@/app/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";

type T = { id: string; name: string; code: string; color: string; quarterlyCredit: number; maxBalance: number; carryForward: boolean; paid: boolean; active: boolean };

export function LeaveTypeForm({ t }: { t: T | null }) {
  const [open, setOpen] = useState(false);
  if (!open) return t
    ? <button onClick={() => setOpen(true)} className="btn-ghost btn-sm">Edit</button>
    : <button onClick={() => setOpen(true)} className="btn-ghost btn-sm"><Plus size={14} /> Add leave type</button>;
  const body = (
    <ActionForm action={upsertLeaveType} onSuccess={() => setOpen(false)} className="space-y-3">
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <label><span className="label">Name</span><input name="name" required defaultValue={t?.name} className="input" /></label>
        <label><span className="label">Code</span><input name="code" required defaultValue={t?.code} className="input" maxLength={6} /></label>
        <label><span className="label">Colour</span><input name="color" type="color" defaultValue={t?.color ?? "#8B3DFF"} className="input h-[42px] p-1" /></label>
        <label><span className="label">Days credited per quarter</span><input name="quarterlyCredit" type="number" step="0.5" min="0" defaultValue={t?.quarterlyCredit ?? 3} className="input" /></label>
        <label><span className="label">Max balance (0 = none)</span><input name="maxBalance" type="number" step="0.5" min="0" defaultValue={t?.maxBalance ?? 0} className="input" /></label>
      </div>
      <div className="flex flex-wrap gap-5 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="carryForward" defaultChecked={t?.carryForward ?? true} className="h-4 w-4 accent-brand-500" /> Carry forward to next year</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="paid" defaultChecked={t?.paid ?? true} className="h-4 w-4 accent-brand-500" /> Paid leave (uses balance)</label>
        {t && <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={t.active} className="h-4 w-4 accent-brand-500" /> Active</label>}
      </div>
      <div className="flex gap-2"><Submit>Save</Submit><button type="button" onClick={() => setOpen(false)} className="btn-ghost">Cancel</button></div>
    </ActionForm>
  );
  return t ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-pop"><h3 className="mb-4 font-display text-lg font-bold">Edit {t.name}</h3>{body}</div>
    </div>
  ) : body;
}

export function QuarterCreditForm({ year, quarter }: { year: number; quarter: number }) {
  return (
    <ActionForm action={runQuarterCredit} className="mt-5 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label><span className="label">Year</span><input name="year" type="number" defaultValue={year} className="input" /></label>
        <label><span className="label">Quarter</span>
          <select name="quarter" defaultValue={quarter} className="input">{[1, 2, 3, 4].map((q) => <option key={q} value={q}>Q{q}</option>)}</select>
        </label>
      </div>
      <Submit className="w-full">Run quarterly credit</Submit>
    </ActionForm>
  );
}
