"use client";
import { useState, useTransition } from "react";
import { setWorkPlan } from "@/app/actions/ops";
import { cx } from "./ui";

/** Settings → Users: does this person add work at check-in? (super admin) */
export function WorkPlanSwitch({ id, name, on }: { id: string; name: string; on: boolean }) {
  const [p, start] = useTransition();
  const [err, setErr] = useState("");
  const toggle = () => start(async () => { const r = await setWorkPlan(id, !on); setErr(r.error ?? ""); });
  return (
    <div>
      <button type="button" role="switch" aria-checked={on} aria-label={`${name} asks for work at check-in`} disabled={p} onClick={toggle}
        className="inline-flex min-h-8 items-center gap-2 text-xs font-semibold disabled:opacity-60">
        <span className={cx("relative h-5 w-9 shrink-0 rounded-full transition-colors", on ? "bg-brand-500" : "bg-muted/50")} aria-hidden>
          <span className={cx("absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform", on && "translate-x-4")} />
        </span>
        {on ? "On" : "Off"}
      </button>
      {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
    </div>
  );
}

/** Turn the work plan on or off for every active person, after a confirmation. */
export function WorkPlanAll({ on, total }: { on: number; total: number }) {
  const [p, start] = useTransition();
  const [err, setErr] = useState("");
  const all = (v: boolean) => {
    if (!confirm(v ? `Ask all ${total} people to add work at check-in?` : `Stop asking all ${total} people for work? They will check in and out with only location and selfie.`)) return;
    start(async () => { const r = await setWorkPlan(null, v); setErr(r.error ?? ""); });
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={p || on === total} onClick={() => all(true)} className="btn-ghost btn-sm">Turn on for everyone</button>
        <button type="button" disabled={p || on === 0} onClick={() => all(false)} className="btn-ghost btn-sm">Turn off for everyone</button>
      </div>
      {err && <p role="alert" className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  );
}
