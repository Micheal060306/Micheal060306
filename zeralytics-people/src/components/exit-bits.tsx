"use client";
import { useTransition } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { toggleExitItem } from "@/app/actions/admin";

export function ExitChecklist({ id, items, readOnly }: { id: string; items: { item: string; done: boolean }[]; readOnly?: boolean }) {
  const [p, start] = useTransition();
  return (
    <ul className="space-y-1.5">
      {items.map((c, i) => (
        <li key={i}>
          <button disabled={p || readOnly} onClick={() => start(async () => { await toggleExitItem(id, i); })} className="flex items-center gap-2 text-left text-sm disabled:cursor-default">
            {c.done ? <CheckCircle2 size={16} className="text-emerald-500" /> : <Circle size={16} className="text-muted" />}<span className={c.done ? "text-muted line-through" : ""}>{c.item}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
