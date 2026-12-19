"use client";
import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { decide, type Kind } from "@/app/actions/approvals";

/** Inline approve / reject for one request in a queue table. Reject asks for a reason. */
export function DecideButtons({ kind, id }: { kind: Kind; id: string }) {
  const [p, start] = useTransition();
  const [err, setErr] = useState("");
  const go = (d: "APPROVED" | "REJECTED") => {
    const remark = d === "REJECTED" ? prompt("Reason for rejecting (optional)") : "";
    if (remark === null) return;
    start(async () => { const r = await decide(kind, id, d, remark ?? ""); if (r.error) setErr(r.error); });
  };
  return (
    <div className="flex items-center justify-end gap-1">
      {err && <span className="mr-1 max-w-40 text-xs text-red-600">{err}</span>}
      <button disabled={p} onClick={() => go("REJECTED")} className="btn-ghost btn-sm text-red-600" aria-label="Reject"><X size={14} /></button>
      <button disabled={p} onClick={() => go("APPROVED")} className="btn-primary btn-sm" aria-label="Approve"><Check size={14} /></button>
    </div>
  );
}
