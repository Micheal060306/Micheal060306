"use client";
import { useState, useTransition } from "react";
import { applyLeave, cancelLeave } from "@/app/actions/leave";
import { ActionForm, Submit } from "@/components/action-form";

export function ApplyLeaveForm({ types }: { types: { id: string; name: string; available: number | null }[] }) {
  const [half, setHalf] = useState(false);
  const [from, setFrom] = useState("");
  return (
    <ActionForm action={applyLeave} resetOnSuccess className="space-y-4">
      <div>
        <label className="label" htmlFor="lt">Leave type</label>
        <select id="lt" name="leaveTypeId" required className="input">
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}{t.available !== null ? ` · ${t.available} available` : ""}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="fd">From</label><input id="fd" name="fromDate" type="date" required className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label className="label" htmlFor="td">To</label><input id="td" name="toDate" type="date" required={!half} disabled={half} min={from} className="input" /></div>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="halfDay" checked={half} onChange={(e) => setHalf(e.target.checked)} className="h-4 w-4 accent-brand-500" /> Half day</label>
      {half && <input type="hidden" name="toDate" value={from} />}
      <div><label className="label" htmlFor="rs">Reason</label><textarea id="rs" name="reason" required rows={3} className="input" placeholder="Brief reason for your manager" /></div>
      <Submit className="w-full">Submit request</Submit>
    </ActionForm>
  );
}

export function CancelLeaveButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} onClick={() => confirm("Cancel this leave request?") && start(async () => { await cancelLeave(id); })} className="btn-ghost btn-sm">
      Cancel
    </button>
  );
}
