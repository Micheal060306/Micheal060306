"use client";
import { useEffect, useState, useTransition } from "react";
import { Copy, MessageCircle, Share2 } from "lucide-react";
import { sendInvite, setAccountStatus } from "@/app/actions/ops";

/** Enable / disable sign-in and (re)send invitations: Settings → Users and the employee's page. */
/** `current`: the invitation link that is still valid, so HR can copy it again without making a new one. */
export function AccountActions({ id, status, self, current = "" }: { id: string; status: string; self: boolean; current?: string }) {
  const [p, start] = useTransition();
  const [link, setLink] = useState(current);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState("");
  const [err, setErr] = useState("");
  const [canShare, setCanShare] = useState(false); // known only in the browser
  useEffect(() => setCanShare("share" in navigator), []);
  if (self) return <span className="text-xs text-muted">You</span>;
  const invite = () => start(async () => {
    const r = await sendInvite(id);
    if ("error" in r && r.error) { setErr(r.error); return; }
    if (!("link" in r) || !r.link) return;
    setErr("");
    const url = r.link.startsWith("http") ? r.link : location.origin + r.link;
    setLink(url);
    let copied = false;
    try { await navigator.clipboard.writeText(url); copied = true; } catch { /* the Copy button below works */ }
    setSent(r.emailed ? `Emailed to ${r.email}.` : "");
    setNote(copied ? `Copied: ${url}` : "Share this link with the employee.");
  });
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setNote(`Copied: ${link}`); }
    catch { window.prompt("Copy this invitation link:", link); }
  };
  const share = async () => {
    try { await navigator.share({ title: "Bolt People invitation", text: "Set your Bolt People password with this link (valid 7 days):", url: link }); } catch { /* cancelled */ }
  };
  const msg = encodeURIComponent(`Set your Bolt People password with this link (valid 7 days): ${link}`);
  const toggle = (s: "ENABLED" | "DISABLED") => start(async () => { const r = await setAccountStatus(id, s); setErr(r.error ?? ""); });
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1">
        {status !== "ENABLED" && <button disabled={p} onClick={() => toggle("ENABLED")} className="btn-ghost btn-sm">Enable</button>}
        {status !== "DISABLED" && <button disabled={p} onClick={() => confirm("Disable sign-in for this user? Their records stay.") && toggle("DISABLED")} className="btn-ghost btn-sm text-red-600">Disable</button>}
        <button disabled={p} onClick={invite} className="btn-ghost btn-sm">{status === "INVITED" ? "Resend invite" : "Send invite"}</button>
      </div>
      {link && (
        <div className="w-full max-w-80 rounded-xl border border-line bg-surface p-2 text-left">
          <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invitation link" className="input h-8 w-full text-xs" />
          <div className="mt-1.5 flex flex-wrap gap-1">
            <button type="button" onClick={copy} className="btn-ghost btn-sm"><Copy size={13} /> Copy</button>
            <a href={`https://wa.me/?text=${msg}`} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-sm"><MessageCircle size={13} /> WhatsApp</a>
            {canShare && <button type="button" onClick={share} className="btn-ghost btn-sm"><Share2 size={13} /> Share</button>}
          </div>
          {sent && <p className="mt-1 text-[11px] text-emerald-700">{sent}</p>}
          {note && <p className="mt-1 break-all text-[11px] text-emerald-700">{note}</p>}
        </div>
      )}
      {err && <span className="text-xs text-red-600">{err}</span>}
    </div>
  );
}
