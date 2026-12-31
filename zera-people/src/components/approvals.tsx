"use client";
import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { decide, type Kind } from "@/app/actions/approvals";
import { Avatar, Badge, Empty, Status, onColor } from "./ui";

export type Item = { kind: Kind; kindLabel: string; id: string; name: string; photo: string | null; empCode: string; title: string; detail: string; reason: string; status: string; when: string; color?: string };

export function ApprovalList({ items, readOnly = false }: { items: Item[]; readOnly?: boolean }) {
  if (items.length === 0) return <Empty title="All caught up" hint="No requests here." icon={<Check size={20} />} />;
  return <ul className="divide-y divide-line">{items.map((r) => <Row key={r.kind + r.id} r={r} readOnly={readOnly} />)}</ul>;
}

function Row({ r, readOnly }: { r: Item; readOnly: boolean }) {
  const [remark, setRemark] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const act = (d: "APPROVED" | "REJECTED") => start(async () => { const res = await decide(r.kind, r.id, d, remark); if (res.error) setErr(res.error); });
  return (
    <li className="flex flex-wrap items-start gap-4 px-5 py-4">
      <Avatar name={r.name} photo={r.photo} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{r.name}</span>
          <span className="text-xs text-muted">{r.empCode}</span>
          <Badge tone="brand">{r.kindLabel}</Badge>
          {r.color ? <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ background: r.color, color: onColor(r.color) }}>{r.title}</span> : r.title !== r.kindLabel && <span className="text-sm font-medium">{r.title}</span>}
        </div>
        <div className="mt-1 text-sm">{r.detail}</div>
        {r.reason && <p className="mt-0.5 text-sm text-muted">“{r.reason}”</p>}
        <div className="mt-1 text-xs text-muted">Requested {r.when}</div>
        {!readOnly && <input value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Add a comment (optional)" className="input mt-2 max-w-md py-1.5 text-sm" />}
        {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
      </div>
      {readOnly ? <Status s={r.status} /> : (
        <div className="flex gap-2">
          <button disabled={pending} onClick={() => act("REJECTED")} className="btn-danger btn-sm"><X size={14} /> Reject</button>
          <button disabled={pending} onClick={() => act("APPROVED")} className="btn-primary btn-sm"><Check size={14} /> Approve</button>
        </div>
      )}
    </li>
  );
}
