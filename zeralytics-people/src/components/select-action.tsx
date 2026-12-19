"use client";
import { useTransition } from "react";

/** A select that runs a bound server action with the chosen value. */
export function SelectAction({ action, value, options, label, className = "input py-1.5 text-sm" }: {
  action: (v: string) => Promise<unknown>; value: string; options: [string, string][]; label: string; className?: string;
}) {
  const [p, start] = useTransition();
  return (
    <select aria-label={label} disabled={p} defaultValue={value} className={className} onChange={(e) => { const v = e.target.value; start(async () => { await action(v); }); }}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
