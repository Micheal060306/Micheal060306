"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, MapPin, RefreshCw } from "lucide-react";
import { cx } from "./ui";

export type Loc = { lat: number; lng: number; accuracy: number };
type Fail = "denied" | "unavailable" | "timeout" | "unsupported" | "insecure" | "skipped";
/** blocked: "site" = this site is blocked in the browser; "app" = the browser app has no location permission from the
 *  phone (the browser refuses at once even though the site isn't blocked). detail = the browser's own error text. */
export type GeoState = { loc: Loc | null; busy: boolean; refining: boolean; fail: Fail | null; blocked?: "site" | "app"; detail?: string };

const GOOD_ENOUGH_M = 30; // stop refining once the fix is this precise
const REFINE_MS = 15000; // keep improving a fix for up to this long
const GIVE_UP_MS = 25000; // no fix at all after this → timeout

export const FAIL_NOTE: Record<Fail, string> = {
  denied: "Location permission denied",
  unavailable: "Location unavailable (GPS off or no signal)",
  timeout: "Location timed out",
  unsupported: "Browser does not support location",
  insecure: "Opened without https, so the browser blocked location",
  skipped: "Skipped by employee",
};

/**
 * Gets the device location (required to check in or out). Strategy:
 * 1. If this site is already blocked in the browser, say so at once (no 25-second wait).
 * 2. watchPosition with high accuracy, accepting a fix up to 30 s old: the first fix is usable immediately,
 *    later fixes replace it while they are more precise, for up to 15 s or until ±30 m.
 * 3. If GPS fails or times out, fall back to a quick low-accuracy fix (Wi-Fi / network), which laptops support.
 */
export function useGeo(): GeoState & { locate: () => void; skip: () => void } {
  const [st, setSt] = useState<GeoState>({ loc: null, busy: true, refining: false, fail: null });
  const watch = useRef<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const run = useRef(0);

  const stop = useCallback(() => {
    if (watch.current != null) navigator.geolocation?.clearWatch(watch.current);
    watch.current = null;
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const locate = useCallback(async () => {
    stop();
    const id = ++run.current;
    const live = () => id === run.current;
    if (typeof window !== "undefined" && !window.isSecureContext) return setSt({ loc: null, busy: false, refining: false, fail: "insecure" });
    if (!("geolocation" in navigator)) return setSt({ loc: null, busy: false, refining: false, fail: "unsupported" });
    setSt({ loc: null, busy: true, refining: false, fail: null });

    try {
      const perm = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
      if (perm?.state === "denied") return live() && setSt({ loc: null, busy: false, refining: false, fail: "denied", blocked: "site" });
    } catch { /* Safari < 16 has no permissions API: just ask */ }
    if (!live()) return;

    let best: Loc | null = null;
    let fellBack = false;
    let detail = "";
    const finish = (fail: Fail | null) => {
      if (!live()) return;
      stop();
      if (best || fail !== "denied") return setSt({ loc: best, busy: false, refining: false, fail: best ? null : fail, detail: best ? undefined : detail || undefined });
      // Refused: work out whether the site is blocked or the browser app itself has no location permission.
      const done = (state?: string) => live() && setSt({ loc: null, busy: false, refining: false, fail: "denied", blocked: state === "denied" ? "site" : state ? "app" : undefined, detail: detail || undefined });
      (navigator.permissions?.query({ name: "geolocation" as PermissionName }) ?? Promise.reject()).then((p) => done(p.state), () => done());
    };
    const note = (e: GeolocationPositionError) => { if (e.message) detail = e.message.slice(0, 160); };
    const take = (p: GeolocationPosition) => {
      if (!live()) return;
      const l = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) };
      if (!best || l.accuracy < best.accuracy) best = l;
      if (best.accuracy <= GOOD_ENOUGH_M) return finish(null);
      setSt({ loc: best, busy: false, refining: true, fail: null });
    };
    const fallback = (why: Fail) => {
      if (fellBack || best) return finish(why);
      fellBack = true;
      navigator.geolocation.getCurrentPosition(
        (p) => { take(p); finish(null); },
        (e) => { note(e); finish(e.code === 1 ? "denied" : why); },
        { enableHighAccuracy: false, maximumAge: 5 * 60_000, timeout: 12000 },
      );
    };

    watch.current = navigator.geolocation.watchPosition(
      take,
      (e) => {
        note(e);
        if (e.code === 1) return finish("denied");
        if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
        watch.current = null;
        fallback(e.code === 3 ? "timeout" : "unavailable");
      },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15000 },
    );
    timers.current.push(setTimeout(() => { if (best) finish(null); }, REFINE_MS));
    timers.current.push(setTimeout(() => { if (!best) { if (watch.current != null) navigator.geolocation.clearWatch(watch.current); watch.current = null; fallback("timeout"); } }, GIVE_UP_MS - 12000));
    // Last resort: if the browser never answers at all, stop the spinner so the employee can retry.
    timers.current.push(setTimeout(() => { if (!best) finish("timeout"); }, GIVE_UP_MS + 1000));
  }, [stop]);

  const skip = useCallback(() => {
    run.current++;
    stop();
    setSt((s) => ({ loc: s.loc, busy: false, refining: false, fail: s.loc ? null : "skipped" }));
  }, [stop]);

  useEffect(() => { locate(); return () => { run.current++; stop(); }; }, [locate, stop]);

  // When the person allows location (site permission or phone setting) and comes back, fetch it again automatically.
  const failRef = useRef<Fail | null>(null);
  failRef.current = st.fail;
  useEffect(() => {
    const again = () => { const f = failRef.current; if (f && f !== "skipped" && f !== "insecure" && f !== "unsupported") locate(); };
    let perm: PermissionStatus | undefined;
    const onPerm = () => { if (perm?.state !== "denied") again(); };
    navigator.permissions?.query({ name: "geolocation" as PermissionName }).then((p) => { perm = p; p.addEventListener("change", onPerm); }).catch(() => {});
    const onVisible = () => { if (document.visibilityState === "visible") again(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => { perm?.removeEventListener("change", onPerm); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible); };
  }, [locate]);
  return { ...st, locate, skip };
}

function device() {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent;
  const installed = typeof window !== "undefined" && window.matchMedia?.("(display-mode: standalone)").matches;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return installed ? "ios-app" : "ios";
  if (/Android/i.test(ua)) return installed ? "android-app" : "android";
  return "desktop";
}

const HELP: Record<string, string[]> = {
  ios: ["Open Settings → Privacy & Security → Location Services and turn it on.", "In the same list, tap Safari Websites → choose \u201cWhile Using the App\u201d.", "Back here, tap \u201caA\u201d in the address bar → Website Settings → Location → Allow, then Retry."],
  "ios-app": ["Open Settings → Privacy & Security → Location Services and turn it on.", "Tap Safari Websites → \u201cWhile Using the App\u201d (the installed app uses Safari's setting).", "Close Bolt People fully, open it again and tap Retry."],
  android: ["Tap the icon at the left of the address bar (next to people.boltacademy.in) → Permissions → Location → Allow. Turning on phone location alone is not enough if this site was blocked.", "Also swipe down from the top and make sure Location is on.", "Come back here: location is fetched automatically, or tap Retry."],
  // The browser app itself needs Android's location permission, even when phone location is on and the site is allowed.
  "android-browser": ["Open Android Settings → Apps → your browser (for example Chrome) → Permissions → Location → choose \u201cAllow only while using the app\u201d.", "Make sure \u201cUse precise location\u201d is on, and that phone Location is on (swipe down from the top).", "Come back here and tap Retry."],
  "android-app": ["Swipe down from the top and turn on Location.", "Long-press the Bolt People icon → App info → Permissions → Location → Allow.", "Open the app again and tap Retry."],
  desktop: ["Click the icon at the left of the address bar → Site settings → Location → Allow.", "On Windows: Settings → Privacy & security → Location → turn on location for your browser. On Mac: System Settings → Privacy & Security → Location Services → your browser.", "Reload the page and check in again."],
};

/** Step 1 of check-in/out. A location must be captured before the employee can continue. */
export function LocationStep({ geo }: {
  geo: ReturnType<typeof useGeo>; mode: "in" | "out"; office: { name: string; lat: number | null; lng: number | null } | null;
}) {
  const { loc, busy, refining, fail } = geo;
  const fmt = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);
  const dev = device();
  const steps = HELP[geo.blocked === "app" && dev === "android" ? "android-browser" : dev];

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-4 rounded-2xl border border-line p-4">
        <span className={cx("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl",
          loc ? "bg-emerald-50 text-emerald-700" : fail ? "bg-amber-50 text-amber-600" : "bg-brand-50 text-brand-500")}>
          {busy ? <Loader2 className="animate-spin" size={22} /> : fail ? <AlertTriangle size={22} /> : <MapPin size={22} />}
        </span>
        <div className="min-w-0 flex-1" aria-live="polite">
          {busy && <div className="font-semibold">Getting your location…</div>}
          {loc && (
            <>
              <div className="flex items-center gap-2 font-semibold">
                Location captured
                {refining && <span className="inline-flex items-center gap-1 text-xs font-medium text-muted"><Loader2 size={12} className="animate-spin" /> improving accuracy</span>}
              </div>
              <div className="mt-0.5 text-sm text-muted">{loc.lat.toFixed(5)}, {loc.lng.toFixed(5)} · accurate to about {fmt(loc.accuracy)}</div>
              <a className="mt-1 inline-block text-sm font-semibold text-brand-500 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`}>View on map</a>
            </>
          )}
          {!busy && !loc && fail && (
            <>
              <div className="font-semibold">{FAIL_NOTE[fail]}</div>
              {fail === "denied" && geo.blocked && (
                <div className="mt-0.5 text-sm font-medium text-amber-700">
                  {geo.blocked === "site" ? "Location is blocked for this site in your browser settings." : "Your browser app isn't allowed to use location on this phone, even if Location is on."}
                </div>
              )}
            </>
          )}
        </div>
        {!busy && <button onClick={geo.locate} className="btn-ghost btn-sm"><RefreshCw size={14} /> Retry</button>}
      </div>

      {!busy && !loc && (fail === "denied" || fail === "unavailable" || fail === "timeout") && (
        <div className="rounded-2xl bg-canvas p-4 text-sm">
          <div className="mb-2 font-semibold">To turn location on</div>
          <ol className="list-decimal space-y-1 pl-5 text-muted">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
        </div>
      )}
      {!busy && !loc && fail === "insecure" && (
        <p className="rounded-2xl bg-canvas p-4 text-sm text-muted">Open Bolt People with <b className="text-ink">https://</b> at the start of the address: browsers only share location on secure pages.</p>
      )}
    </div>
  );
}
