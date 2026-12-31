"use client";
import { useEffect, useState } from "react";
import { Download, MonitorDown, Share, Smartphone, X } from "lucide-react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global { interface Window { __zpInstall?: BIP | null; __zpWarned?: boolean } }

/** Registers the service worker and keeps Chrome's install prompt for later. Mounted once in the root layout. */
export function PwaRegister() {
  useEffect(() => {
    // Self-XSS warning for anyone told to paste something into the browser console.
    if (!window.__zpWarned) {
      window.__zpWarned = true;
      console.log("%cStop!", "color:#8B3DFF;font-size:42px;font-weight:800");
      console.log("%cThis is a browser feature for developers. If someone asked you to copy or paste something here, it is a scam that could give them access to your Zera People account.", "font-size:15px");
    }
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      navigator.serviceWorker?.register("/sw.js", { scope: "/" }).catch(() => {});
    }
    const keep = (e: Event) => { e.preventDefault(); window.__zpInstall = e as BIP; window.dispatchEvent(new Event("zp-install-ready")); };
    const done = () => { window.__zpInstall = null; window.dispatchEvent(new Event("zp-install-ready")); };
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", keep); window.removeEventListener("appinstalled", done); };
  }, []);
  return null;
}

function useInstall() {
  const [ready, setReady] = useState(false);
  const [standalone, setStandalone] = useState(true);
  const [platform, setPlatform] = useState<"ios" | "android" | "desktop">("desktop");
  useEffect(() => {
    const ua = navigator.userAgent;
    setPlatform(/iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : "desktop");
    setStandalone(window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    const sync = () => setReady(!!window.__zpInstall);
    sync();
    window.addEventListener("zp-install-ready", sync);
    return () => window.removeEventListener("zp-install-ready", sync);
  }, []);
  async function install() {
    const p = window.__zpInstall;
    if (!p) return false;
    await p.prompt();
    const { outcome } = await p.userChoice;
    window.__zpInstall = null; setReady(false);
    return outcome === "accepted";
  }
  return { ready, standalone, platform, install };
}

function HowTo({ platform, onClose }: { platform: string; onClose: () => void }) {
  const steps: Record<string, { icon: React.ReactNode; title: string; list: string[] }[]> = {
    desktop: [
      { icon: <MonitorDown size={18} />, title: "Chrome or Edge on a computer", list: ["Click the install icon at the right end of the address bar, or", "Open the ⋮ menu → Cast, save and share → Install page as app…", "To add a desktop shortcut only: ⋮ → Cast, save and share → Create shortcut… and tick “Open as window”."] },
    ],
    android: [
      { icon: <Smartphone size={18} />, title: "Chrome on Android", list: ["Tap the ⋮ menu (top right).", "Tap Install app (or Add to Home screen).", "Zera People opens full-screen from your home screen."] },
    ],
    ios: [
      { icon: <Share size={18} />, title: "Safari on iPhone or iPad", list: ["Tap the Share button (square with an arrow).", "Scroll and tap Add to Home Screen.", "Tap Add. Open it from your home screen like any app."] },
    ],
  };
  const all = [...steps[platform], ...Object.entries(steps).filter(([k]) => k !== platform).flatMap(([, v]) => v)];
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/50 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Install Zera People" className="fade-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface p-6 text-ink shadow-pop sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-lg font-bold">Install Zera People</h2><button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-canvas" aria-label="Close"><X size={18} /></button></div>
        <p className="mb-4 text-sm text-muted">Installed, it opens in its own window with an icon on your desktop, dock or home screen, and starts faster.</p>
        <div className="space-y-3">{all.map((s) => (
          <div key={s.title} className="rounded-2xl border border-line p-4">
            <div className="mb-2 flex items-center gap-2 font-semibold"><span className="text-brand-500">{s.icon}</span>{s.title}</div>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-ink/80">{s.list.map((l) => <li key={l}>{l}</li>)}</ol>
          </div>
        ))}</div>
      </div>
    </div>
  );
}

/** "Install app" entry for the account menu. Hidden once installed. */
export function InstallMenuItem({ onDone }: { onDone?: () => void }) {
  const { ready, standalone, platform, install } = useInstall();
  const [help, setHelp] = useState(false);
  if (standalone) return null;
  return (
    <>
      <button onClick={async () => { if (!(ready && (await install()))) setHelp(!ready); if (ready) onDone?.(); }}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-50">
        <Download size={15} /> Install app / create shortcut
      </button>
      {help && <HowTo platform={platform} onClose={() => { setHelp(false); onDone?.(); }} />}
    </>
  );
}

/** Dismissible banner for the home page. */
export function InstallBanner() {
  const { ready, standalone, platform, install } = useInstall();
  const [hidden, setHidden] = useState(true);
  const [help, setHelp] = useState(false);
  useEffect(() => { try { setHidden(localStorage.getItem("zp-install-dismissed") === "1"); } catch { setHidden(false); } }, []);
  if (standalone || hidden || (platform === "desktop" && !ready)) return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem("zp-install-dismissed", "1"); } catch { /* ignore */ } };
  return (
    <div className="card mb-5 flex flex-wrap items-center gap-3 bg-gradient-to-r from-brand-50 to-sun-100/60 p-4">
      <img src="/icons/icon-192.png" alt="" className="h-11 w-11 rounded-xl" />
      <div className="min-w-0 flex-1"><div className="font-semibold">Install Zera People</div><div className="text-sm text-muted">Check in from your home screen in one tap.</div></div>
      <button onClick={async () => { if (ready) await install(); else setHelp(true); }} className="btn-primary btn-sm"><Download size={14} /> Install</button>
      <button onClick={dismiss} className="rounded-lg p-1.5 text-muted hover:bg-surface" aria-label="Dismiss"><X size={16} /></button>
      {help && <HowTo platform={platform} onClose={() => setHelp(false)} />}
    </div>
  );
}

/** A plain button that installs the app (or shows the how-to), for guides. */
export function InstallButton({ className = "btn-ghost btn-sm" }: { className?: string }) {
  const { ready, standalone, platform, install } = useInstall();
  const [help, setHelp] = useState(false);
  if (standalone) return <span className="text-sm font-semibold text-emerald-700">Installed</span>;
  return (
    <>
      <button type="button" onClick={async () => { if (!(ready && (await install()))) setHelp(true); }} className={className}><Download size={15} /> Install app</button>
      {help && <HowTo platform={platform} onClose={() => setHelp(false)} />}
    </>
  );
}
