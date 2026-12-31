"use client";
import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import type { Kind } from "@/app/actions/approvals";
import { bulkDecide } from "@/app/actions/ops";
import { Avatar, Badge, Empty, onColor } from "./ui";
import type { Item } from "./approvals";

/** Approvals inbox with checkboxes: approve or reject many at once, with one comment. */
export function BulkApprovals({ items }: { items: Item[] }) {
  const [sel, setSel] = useState<string[]>([]);
  const [remark, setRemark] = useState("");
  const [msg, setMsg] = useState("");
  const [p, start] = useTransition();
  const key = (i: Item) => `${i.kind}:${i.id}`;
  const all = items.length > 0 && sel.length === items.length;
  if (!items.length) return <>{msg && <p role="status" className="border-b border-line px-4 py-3 text-sm text-emerald-700">{msg}</p>}<Empty title="All caught up" hint="No pending requests." icon={<Check size={20} />} /></>;
  const run = (d: "APPROVED" | "REJECTED") => start(async () => {
    const picked = items.filter((i) => sel.includes(key(i))).map((i) => ({ kind: i.kind as Kind, id: i.id }));
    const r = await bulkDecide(picked, d, remark);
    setMsg(`${r.ok} ${d === "APPROVED" ? "approved" : "rejected"}${r.errors.length ? ` · ${r.errors.length} failed: ${r.errors[0]}` : ""}`);
    setSel([]); setRemark("");
  });
  return (
    <div>
      <div className="sticky top-16 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur">
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={all} onChange={() => setSel(all ? [] : items.map(key))} className="h-4 w-4 accent-brand-500" />Select all ({items.length})</label>
        <input value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Comment for the selected (optional)" className="input min-w-[180px] flex-1 py-1.5 text-sm" />
        <button disabled={p || !sel.length} onClick={() => run("REJECTED")} className="btn-danger btn-sm"><X size={14} /> Reject {sel.length || ""}</button>
        <button disabled={p || !sel.length} onClick={() => run("APPROVED")} className="btn-primary btn-sm"><Check size={14} /> Approve {sel.length || ""}</button>
        {msg && <span role="status" className="w-full text-xs text-emerald-700">{msg}</span>}
      </div>
      <ul className="divide-y divide-line">
        {items.map((r) => (
          <li key={key(r)} className="flex items-start gap-3 px-4 py-3.5">
            <input type="checkbox" aria-label={`Select ${r.name} ${r.kindLabel}`} checked={sel.includes(key(r))} onChange={() => setSel(sel.includes(key(r)) ? sel.filter((x) => x !== key(r)) : [...sel, key(r)])} className="mt-2.5 h-4 w-4 accent-brand-500" />
            <Avatar name={r.name} photo={r.photo} size={34} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{r.name}</span><span className="text-xs text-muted">{r.empCode}</span><Badge tone="brand">{r.kindLabel}</Badge>
                {r.color && <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ background: r.color, color: onColor(r.color) }}>{r.title}</span>}</div>
              <div className="mt-0.5 text-sm">{r.detail}</div>
              {r.reason && <p className="text-sm text-muted">“{r.reason}”</p>}
              <div className="text-xs text-muted">Requested {r.when}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
