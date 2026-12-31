"use client";
import { useEffect } from "react";

const CONFETTI = ["#FFC93C", "#8B3DFF", "#C9A6FF", "#FFE08A", "#ffffff"];

/**
 * Full-screen moment with the Zeralytics logo and Zera the mascot.
 * "in": the logo spins in, Zera jumps and cheers under falling confetti.
 * "out": Zera droops, sheds a tear and waves goodbye.
 * Closes itself after a few seconds, or on any click or key press.
 */
export function ZeraMoment({ mode, name, detail, onDone }: { mode: "in" | "out"; name: string; detail?: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, mode === "in" ? 4800 : 5600);
    const key = () => onDone();
    window.addEventListener("keydown", key);
    return () => { clearTimeout(t); window.removeEventListener("keydown", key); };
  }, [mode, onDone]);

  const first = name.split(" ")[0];
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div role="status" aria-live="polite" onClick={onDone}
      className={`zera-backdrop fixed inset-0 z-[80] flex cursor-pointer items-center justify-center overflow-hidden ${mode === "in" ? "bg-night/80" : "bg-[#0d0a1c]/85"} backdrop-blur-sm`}>
      {mode === "in" && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {Array.from({ length: 36 }, (_, i) => (
            <span key={i} className="zera-confetti absolute top-[-20px] block"
              style={{ left: `${(i * 37) % 100}%`, width: 6 + (i % 4) * 2, height: 10 + (i % 3) * 4, background: CONFETTI[i % CONFETTI.length],
                borderRadius: i % 3 === 0 ? 999 : 2, animationDelay: `${0.5 + (i % 12) * 0.12}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />
          ))}
        </div>
      )}
      {mode === "out" && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {Array.from({ length: 24 }, (_, i) => (
            <span key={i} className="zera-rain absolute top-[-40px] block w-[2px] rounded-full bg-[#C9A6FF]/40"
              style={{ left: `${(i * 41) % 100}%`, height: 28 + (i % 3) * 10, animationDelay: `${(i % 8) * 0.18}s`, animationDuration: `${1 + (i % 4) * 0.2}s` }} />
          ))}
        </div>
      )}

      <div className="relative flex flex-col items-center px-6 text-center">
        <div className={`relative h-[300px] w-[240px] sm:h-[360px] sm:w-[280px] ${mode === "in" ? "zera-cheer" : "zera-sad"}`}>
          <img src="/logo.webp" alt="" className={`absolute left-1/2 top-[38%] w-40 -translate-x-1/2 -translate-y-1/2 ${mode === "in" ? "zera-logo-in" : "zera-logo-out"}`} />
          <img src="/zera.webp" alt="Zera, the Zeralytics mascot" className="zera-body relative h-full w-full object-contain drop-shadow-[0_20px_30px_rgba(0,0,0,.45)]" />
          {mode === "out" && <>
            <span aria-hidden className="zera-tear absolute left-[48%] top-[39%] block h-4 w-3 rounded-[50%_50%_50%_50%/60%_60%_40%_40%] bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,.8)]" />
            <span aria-hidden className="zera-tear absolute left-[73%] top-[39%] block h-4 w-3 rounded-[50%_50%_50%_50%/60%_60%_40%_40%] bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,.8)] [animation-delay:2s]" />
          </>}
          {mode === "out" && <span aria-hidden className="zera-wave absolute -right-2 top-[30%] text-4xl">👋</span>}
          {mode === "in" && <span aria-hidden className="zera-spark absolute -left-3 top-[18%] text-3xl">✨</span>}
          {mode === "in" && <span aria-hidden className="zera-spark absolute -right-1 top-[8%] text-2xl [animation-delay:.4s]">⭐</span>}
        </div>
        <div className="zera-bubble mt-4 max-w-sm rounded-3xl bg-surface px-6 py-4 shadow-2xl">
          <p className="font-display text-xl font-bold text-ink">
            {mode === "in" ? `${hello}, ${first}! 🎉` : `Aww, bye ${first}… 🥺`}
          </p>
          <p className="mt-1 text-sm text-muted">
            {mode === "in" ? (detail || "You're checked in. Let's make today count!") : (detail || "You're checked out. Rest well, see you tomorrow!")}
          </p>
        </div>
        <p className="mt-4 text-xs text-white/50">Tap anywhere to continue</p>
      </div>
    </div>
  );
}
