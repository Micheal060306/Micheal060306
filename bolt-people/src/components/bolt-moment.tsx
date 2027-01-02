"use client";
import { useEffect } from "react";
import { LOGO, ORANGE } from "./bolt-logo";

const CONFETTI = ["#FF7F00", "#FFFFFF", "#FFB266", "#FF9A3D", "#FFD2A3"];

/**
 * Full-screen moment made from the Bolt Academy logo itself (animated vector shapes, see .bm-* in globals.css).
 * "in": the lightning strikes, the letters spring up, the graduation cap drops on and ACADEMY pops in, under confetti.
 * "out": the finished logo tosses its graduation cap and catches it while the tassel swings.
 * Shows right after check-in / check-out for 4 seconds, then closes by itself (a click or key closes it sooner).
 */
export function BoltMoment({ mode, name, detail, onDone }: { mode: "in" | "out"; name: string; detail?: string; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 4000); return () => clearTimeout(t); }, [onDone]);
  useEffect(() => {
    const key = () => onDone();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onDone]);

  const first = name.split(" ")[0];
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div role="status" aria-live="polite" onClick={onDone}
      className="bolt-backdrop fixed inset-0 z-[80] flex cursor-pointer items-center justify-center overflow-hidden bg-[#0a0a0a]/95 backdrop-blur-md">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[620px] w-[620px] -translate-x-1/2 -translate-y-[60%] rounded-full bg-[radial-gradient(circle,rgba(255,127,0,.38),rgba(255,127,0,.12)_45%,transparent_70%)] blur-3xl" />
      {mode === "in" && <div aria-hidden className="bm-flash pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#fff,rgba(255,178,102,.7)_35%,transparent_75%)]" />}

      <div aria-hidden className="pointer-events-none absolute inset-0">
        {mode === "in" ? Array.from({ length: 36 }, (_, i) => (
          <span key={i} className="bolt-confetti absolute top-[-20px] block"
            style={{ left: `${(i * 37) % 100}%`, width: 6 + (i % 4) * 2, height: 10 + (i % 3) * 4, background: CONFETTI[i % CONFETTI.length],
              borderRadius: i % 3 === 0 ? 999 : 2, animationDelay: `${0.9 + (i % 12) * 0.12}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />
        )) : Array.from({ length: 18 }, (_, i) => (
          <span key={i} className="bolt-rise absolute bottom-[-24px] block rounded-full"
            style={{ left: `${(i * 43 + 7) % 100}%`, width: 6 + (i % 3) * 4, height: 6 + (i % 3) * 4, background: i % 3 === 0 ? "#FFFFFF" : "#FF7F00",
              opacity: 0.7, animationDelay: `${(i % 9) * 0.25}s`, animationDuration: `${3.2 + (i % 4) * 0.6}s` }} />
        ))}
      </div>

      <div className="relative flex flex-col items-center px-6 text-center">
        <svg viewBox={LOGO.view} fillRule="evenodd" role="img" aria-label="Bolt Academy" className={`bm bm-${mode} w-[min(80vw,440px)] overflow-visible`}>
          <g fill="#fff">
            {[LOGO.b, LOGO.o, LOGO.l, LOGO.t].map((d, i) => <path key={d} className="bm-letter" style={{ "--i": i } as React.CSSProperties} d={d} />)}
          </g>
          <g fill={ORANGE}>
            <path className="bm-bolt" d={LOGO.bolt} />
            <g className="bm-cap"><path d={LOGO.cap} /><path className="bm-tassel" d={LOGO.tassel} /></g>
            {LOGO.academy.map((d, i) => <path key={d} className="bm-academy" style={{ "--i": i } as React.CSSProperties} d={d} />)}
          </g>
        </svg>
        <div className="bolt-bubble mt-10 max-w-sm rounded-3xl border border-line bg-surface px-6 py-4 shadow-pop">
          <p className="font-display text-xl font-bold text-ink">
            {mode === "in" ? `${hello}, ${first}! ⚡` : `See you tomorrow, ${first}! 👋`}
          </p>
          <p className="mt-1 text-sm text-muted">
            {detail || (mode === "in" ? "You're checked in. Let's make today count!" : "You're checked out. Rest well, see you tomorrow!")}
          </p>
        </div>
        <p className="mt-4 text-xs text-white/60">Tap anywhere to continue</p>
      </div>
    </div>
  );
}
