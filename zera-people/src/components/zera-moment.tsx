"use client";
import { useEffect, useState } from "react";

const CONFETTI = ["#FFC93C", "#8B3DFF", "#C9A6FF", "#FFE08A", "#7429E6"];
const STILL = { in: "/zera/checkin-still.webp", out: "/zera/checkout-still.webp" } as const;

/** Transparent WebM video (small) where the browser supports see-through video; Safari and every iPhone
 *  browser (WebKit) can't, so they get the same animation as an animated WebP image. */
function format(): "webm" | "webp" {
  const ua = navigator.userAgent;
  const webkitOnly = /iP(hone|ad|od)/.test(ua) || (/Safari/.test(ua) && !/Chrome|Chromium|Edg|Android/.test(ua));
  const vp9 = typeof document !== "undefined" && document.createElement("video").canPlayType('video/webm; codecs="vp9"') !== "";
  return !webkitOnly && vp9 ? "webm" : "webp";
}
const url = (mode: "in" | "out", f: "webm" | "webp") => `/zera/${mode === "in" ? "checkin" : "checkout"}.${f}`;

// The animations are fetched once and replayed from memory, so each check-in starts from the first frame.
const cache: Partial<Record<"in" | "out", Promise<Blob | null>>> = {};
function load(mode: "in" | "out") {
  return (cache[mode] ??= fetch(url(mode, format())).then((r) => (r.ok ? r.blob() : null)).catch(() => null));
}
/** Call when the punch card appears, so the animation is ready the moment someone checks in or out. */
export function preloadZeraMoments() { void load("in"); void load("out"); }

/**
 * Full-screen moment with Zera the mascot, cut out from the animation videos (transparent background,
 * so it sits cleanly on the light or dark backdrop).
 * "in": Zera jumps and cheers under falling confetti. "out": Zera waves goodbye.
 * Shows right after check-in / check-out for 4 seconds, then closes by itself (a click or key closes it sooner).
 */
export function ZeraMoment({ mode, name, detail, onDone }: { mode: "in" | "out"; name: string; detail?: string; onDone: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [kind, setKind] = useState<"webm" | "webp" | "still">("webp");
  const [shown, setShown] = useState(false); // the 4 seconds start when Zera is actually on screen

  useEffect(() => {
    let blobUrl = "";
    let alive = true;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) { setKind("still"); setSrc(STILL[mode]); }
    else load(mode).then((b) => {
      if (!alive) return;
      setKind(format());
      // A fresh blob: URL makes the browser play the animation from the start every time.
      if (b) { blobUrl = URL.createObjectURL(b); setSrc(blobUrl); } else setSrc(`${url(mode, format())}?t=${Date.now()}`);
    });
    return () => { alive = false; if (blobUrl) URL.revokeObjectURL(blobUrl); };
  }, [mode]);

  // Shown for 4 seconds (the length of the animation), then it closes by itself.
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(onDone, 4000);
    return () => clearTimeout(t);
  }, [shown, onDone]);
  // If the animation can't load quickly (slow network), start the 4 seconds anyway.
  useEffect(() => { const t = setTimeout(() => setShown(true), 1500); return () => clearTimeout(t); }, []);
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
      className="zera-backdrop fixed inset-0 z-[80] flex cursor-pointer items-center justify-center overflow-hidden bg-canvas/85 backdrop-blur-md">
      {/* soft glow behind Zera */}
      <div aria-hidden className={`pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-[62%] rounded-full blur-3xl ${mode === "in" ? "bg-[radial-gradient(circle,rgba(255,201,60,.35),rgba(139,61,255,.22)_45%,transparent_70%)]" : "bg-[radial-gradient(circle,rgba(139,61,255,.30),rgba(201,166,255,.18)_45%,transparent_70%)]"}`} />

      {mode === "in" && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {Array.from({ length: 36 }, (_, i) => (
            <span key={i} className="zera-confetti absolute top-[-20px] block"
              style={{ left: `${(i * 37) % 100}%`, width: 6 + (i % 4) * 2, height: 10 + (i % 3) * 4, background: CONFETTI[i % CONFETTI.length],
                borderRadius: i % 3 === 0 ? 999 : 2, animationDelay: `${0.3 + (i % 12) * 0.12}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />
          ))}
        </div>
      )}
      {mode === "out" && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {Array.from({ length: 18 }, (_, i) => (
            <span key={i} className="zera-rise absolute bottom-[-24px] block rounded-full"
              style={{ left: `${(i * 43 + 7) % 100}%`, width: 6 + (i % 3) * 4, height: 6 + (i % 3) * 4, background: i % 3 === 0 ? "#FFC93C" : "#C9A6FF",
                opacity: 0.7, animationDelay: `${(i % 9) * 0.25}s`, animationDuration: `${3.2 + (i % 4) * 0.6}s` }} />
          ))}
        </div>
      )}

      <div className="relative flex flex-col items-center px-6 text-center">
        <div className={`relative h-[330px] w-[220px] sm:h-[400px] sm:w-[266px] ${mode === "in" ? "zera-cheer" : "zera-bye"}`}>
          {/* floor shadow (the cut-out has none) */}
          <span aria-hidden className="absolute bottom-1 left-1/2 h-5 w-[62%] -translate-x-1/2 rounded-[50%] bg-ink/25 blur-md dark:bg-black/60" />
          {src && kind === "webm" && (
            // Plays once (no loop) and holds the last pose; no sound.
            <video src={src} autoPlay muted playsInline disablePictureInPicture preload="auto" width={400} height={600}
              onPlaying={() => setShown(true)} onError={() => setShown(true)} aria-label={mode === "in" ? "Zera cheering" : "Zera waving goodbye"}
              className="zera-enter relative h-full w-full object-contain drop-shadow-[0_14px_22px_rgba(17,12,34,.22)]" />
          )}
          {src && kind !== "webm" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} onLoad={() => setShown(true)} onError={() => setShown(true)} alt={mode === "in" ? "Zera cheering" : "Zera waving goodbye"} width={400} height={600}
              className="zera-enter relative h-full w-full object-contain drop-shadow-[0_14px_22px_rgba(17,12,34,.22)]" />
          )}
        </div>
        <div className="zera-bubble mt-2 max-w-sm rounded-3xl border border-line bg-surface px-6 py-4 shadow-pop">
          <p className="font-display text-xl font-bold text-ink">
            {mode === "in" ? `${hello}, ${first}! 🎉` : `See you tomorrow, ${first}! 👋`}
          </p>
          <p className="mt-1 text-sm text-muted">
            {mode === "in" ? (detail || "You're checked in. Let's make today count!") : (detail || "You're checked out. Rest well, see you tomorrow!")}
          </p>
        </div>
        <p className="mt-4 text-xs text-muted">Tap anywhere to continue</p>
      </div>
    </div>
  );
}
