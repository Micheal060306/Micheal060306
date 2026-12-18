"use client";
import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { decideLeave } from "@/app/actions/leave";
import { Avatar, Empty } from "./ui";

type Req = { id: string; name: string; type: string; color: string; dates: string; days: number; reason: string; balance: string };

export function Approvals({ items }: { items: Req[] }) {
  if (items.length === 0) return <Empty title="All caught up" hint="No leave requests are waiting for approval." icon={<Check size={20} />} />;
  return <ul className="divide-y divide-line">{items.map((r) => <Row key={r.id} r={r} />)}</ul>;
}

function Row({ r }: { r: Req }) {
  const [remark, setRemark] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const act = (d: "APPROVED" | "REJECTED") => start(async () => { const res = await decideLeave(r.id, d, remark); if (res.error) setErr(res.error); });
  return (
    <li className="flex flex-wrap items-start gap-4 px-5 py-4">
      <Avatar name={r.name} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{r.name}</span>
          <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white" style={{ background: r.color }}>{r.type}</span>
          <span className="text-sm text-muted">{r.dates} · {r.days} day(s)</span>
        </div>
        <p className="mt-1 text-sm text-muted">{r.reason}</p>
        <p className="mt-1 text-xs text-muted">Balance: {r.balance}</p>
        <input value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Add a remark (optional)" className="input mt-2 max-w-md py-1.5 text-sm" />
        {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
      </div>
      <div className="flex gap-2">
        <button disabled={pending} onClick={() => act("REJECTED")} className="btn-danger btn-sm"><X size={14} /> Reject</button>
        <button disabled={pending} onClick={() => act("APPROVED")} className="btn-primary btn-sm"><Check size={14} /> Approve</button>
      </div>
    </li>
  );
}
