"use client";
import { useEffect, useState } from "react";

/** Signs the tab out when the 6-hour session ends (also after the computer wakes from sleep), with a 5-minute warning. */
export function SessionTimer({ endsAt }: { endsAt: number }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const ms = endsAt - Date.now();
      if (ms <= 0) { window.location.href = "/login?expired=1"; return; }
      setLeft(ms);
    };
    tick();
    const t = setInterval(tick, 15_000);
    const wake = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", wake); window.removeEventListener("focus", tick); };
  }, [endsAt]);
  if (left === null || left > 5 * 60_000) return null;
  const min = Math.max(1, Math.ceil(left / 60_000));
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[60] flex justify-center p-2">
      <div className="rounded-full bg-night px-4 py-2 text-xs font-semibold text-white shadow-card">
        For your security you'll be signed out in {min} minute{min === 1 ? "" : "s"} (6-hour limit). Save your work, then sign in again.
      </div>
    </div>
  );
}
