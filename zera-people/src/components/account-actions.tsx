"use client";
import { useState, useTransition } from "react";
import { sendInvite, setAccountStatus } from "@/app/actions/ops";

/** Enable / disable sign-in and (re)send invitations from Settings → Users. */
export function AccountActions({ id, status, self }: { id: string; status: string; self: boolean }) {
  const [p, start] = useTransition();
  const [link, setLink] = useState("");
  const [err, setErr] = useState("");
  if (self) return <span className="text-xs text-muted">You</span>;
  const invite = () => start(async () => {
    const r = await sendInvite(id);
    if ("error" in r && r.error) { setErr(r.error); return; }
    if (!("link" in r) || !r.link) return;
    setErr("");
    const url = location.origin + r.link;
    setLink(url);
    try { await navigator.clipboard.writeText(url); } catch { /* shown below */ }
  });
  const toggle = (s: "ENABLED" | "DISABLED") => start(async () => { const r = await setAccountStatus(id, s); setErr(r.error ?? ""); });
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1">
        {status !== "ENABLED" && <button disabled={p} onClick={() => toggle("ENABLED")} className="btn-ghost btn-sm">Enable</button>}
        {status !== "DISABLED" && <button disabled={p} onClick={() => confirm("Disable sign-in for this user? Their records stay.") && toggle("DISABLED")} className="btn-ghost btn-sm text-red-600">Disable</button>}
        <button disabled={p} onClick={invite} className="btn-ghost btn-sm">{status === "INVITED" ? "Resend invite" : "Send invite"}</button>
      </div>
      {link && <span className="max-w-72 break-all text-right text-[11px] text-emerald-700">Copied: {link}</span>}
      {err && <span className="text-xs text-red-600">{err}</span>}
    </div>
  );
}
