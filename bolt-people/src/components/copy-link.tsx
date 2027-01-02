"use client";
import { useState, type ReactNode } from "react";

/** Copies an absolute link to an app path (invites, candidate portal). */
export function CopyLink({ path, label, icon }: { path: string; label: string; icon?: ReactNode }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn-ghost btn-sm" onClick={async () => {
      const url = location.origin + path;
      try { await navigator.clipboard.writeText(url); } catch { prompt("Copy this link", url); }
      setDone(true); setTimeout(() => setDone(false), 1500);
    }}>{icon}{done ? "Copied" : label}</button>
  );
}
