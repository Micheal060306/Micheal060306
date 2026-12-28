"use client";
import { useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { acknowledgeAnnouncement, acknowledgeFile } from "@/app/actions/workspace";

export function AckButton({ kind, id, done }: { kind: "file" | "announcement"; id: string; done: boolean }) {
  const [p, start] = useTransition();
  if (done) return <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><CheckCircle2 size={14} />Acknowledged</span>;
  return (
    <button disabled={p} className="btn-primary btn-sm" onClick={() => start(async () => { if (kind === "file") await acknowledgeFile(id); else await acknowledgeAnnouncement(id); })}>
      {p ? "…" : "Acknowledge"}
    </button>
  );
}
