"use client";
import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type Theme = "system" | "light" | "dark";
const KEY = "zp-theme";

/** Runs in <head> before the first paint, so a dark page never flashes white. Kept tiny and dependency-free. */
export const themeScript = `(function(){try{var t=localStorage.getItem('${KEY}')||'system';var d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);var e=document.documentElement;e.classList.toggle('dark',d);e.dataset.theme=t}catch(_){}})()`;

const isDark = (t: Theme) => t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);

function paint(dark: boolean, theme: Theme) {
  const e = document.documentElement;
  e.classList.toggle("dark", dark);
  e.dataset.theme = theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#0a0a0a" : "#FF7F00"));
}

/** Applies a theme with the night-falls effect: the new colours spread in a circle from (x, y). */
function apply(theme: Theme, x?: number, y?: number) {
  try { localStorage.setItem(KEY, theme); } catch {}
  const dark = isDark(theme);
  if (document.documentElement.classList.contains("dark") === dark) return paint(dark, theme);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!doc.startViewTransition || reduce || x === undefined || y === undefined) {
    const e = document.documentElement;
    if (!reduce) { e.classList.add("theme-fade"); setTimeout(() => e.classList.remove("theme-fade"), 350); }
    return paint(dark, theme);
  }
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  doc.startViewTransition(() => paint(dark, theme)).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 550, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
    );
  }).catch(() => {});
}

function useTheme() {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    const read = () => setTheme(((document.documentElement.dataset.theme as Theme) || "system"));
    read();
    // Follow the device when on "System", and keep other open tabs in step.
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onSys = () => { if ((localStorage.getItem(KEY) || "system") === "system") paint(mq.matches, "system"); };
    const onStore = (e: StorageEvent) => { if (e.key === KEY) { const t = (e.newValue as Theme) || "system"; paint(isDark(t), t); setTheme(t); } };
    mq.addEventListener("change", onSys);
    addEventListener("storage", onStore);
    return () => { mq.removeEventListener("change", onSys); removeEventListener("storage", onStore); };
  }, []);
  const choose = (t: Theme, ev?: React.MouseEvent) => { setTheme(t); apply(t, ev?.clientX, ev?.clientY); };
  return { theme, choose };
}

const OPTIONS: { v: Theme; label: string; icon: React.ReactNode }[] = [
  { v: "light", label: "Light", icon: <Sun size={14} aria-hidden /> },
  { v: "dark", label: "Dark", icon: <Moon size={14} aria-hidden /> },
  { v: "system", label: "System", icon: <Monitor size={14} aria-hidden /> },
];

/** Light / Dark / System segmented switch (account menu). */
export function ThemeSwitch() {
  const { theme, choose } = useTheme();
  return (
    <div className="px-3 py-2">
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted" id="theme-label">Appearance</div>
      <div role="radiogroup" aria-labelledby="theme-label" className="grid grid-cols-3 gap-1 rounded-xl bg-canvas p-1">
        {OPTIONS.map((o) => (
          <button key={o.v} type="button" role="radio" aria-checked={theme === o.v} onClick={(e) => choose(o.v, e)}
            className={`flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition ${theme === o.v ? "bg-surface text-brand-600 shadow-card" : "text-muted hover:text-ink"}`}>
            {o.icon}{o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Round sun/moon button for screens without the account menu (sign-in pages). */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, choose } = useTheme();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const o = new MutationObserver(() => setDark(document.documentElement.classList.contains("dark")));
    setDark(document.documentElement.classList.contains("dark"));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => o.disconnect();
  }, [theme]);
  return (
    <div className={className}><button type="button" onClick={(e) => choose(dark ? "light" : "dark", e)} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-card transition hover:border-brand-300">
      {dark ? <Sun size={18} aria-hidden className="text-sun-400" /> : <Moon size={18} aria-hidden />}
      {!dark && <><span className="zp-star absolute right-1.5 top-1.5 h-1 w-1 rounded-full bg-sun-400" /><span className="zp-star absolute bottom-2 left-1.5 h-0.5 w-0.5 rounded-full bg-brand-400 [animation-delay:.8s]" /></>}
    </button></div>
  );
}
