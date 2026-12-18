"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, ChevronLeft, ChevronRight, Loader2, MapPin, Plus, RefreshCw, Trash2, X, ClipboardList, Keyboard, LayoutList } from "lucide-react";
import { checkIn, checkOut, type PlanRow } from "@/app/actions/attendance";
import { distanceM } from "@/lib/geo";
import { cx } from "./ui";

type Office = { name: string; lat: number; lng: number; radiusM: number } | null;
type Project = { id: string; name: string; color: string };
type Entry = { id: string; startTime: string; endTime: string; task: string; project: string | null; status: string; remark: string };
type Loc = { lat: number; lng: number; accuracy: number };

const pad = (n: number) => String(n).padStart(2, "0");
const toMin = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
const toHm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const label12 = (hm: string) => { const [h, m] = hm.split(":").map(Number); return `${((h + 11) % 12) + 1}:${pad(m)}${h >= 12 ? "pm" : "am"}`; };

function buildSlots(start: string, end: string, step: number): PlanRow[] {
  const rows: PlanRow[] = [];
  for (let t = toMin(start); t < toMin(end); t += step) {
    rows.push({ startTime: toHm(t), endTime: toHm(Math.min(t + step, toMin(end))), projectId: null, task: "" });
  }
  return rows;
}

/** "10:00-11:30 Client call" → timed row; bare lines are spread evenly across the shift. */
function parseManual(text: string, start: string, end: string): PlanRow[] {
  const lines = text.split("\n").map((l) => l.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, "").trim()).filter(Boolean);
  const timed: PlanRow[] = [], bare: string[] = [];
  const re = /^(\d{1,2})[:.](\d{2})\s*(?:-|–|to)\s*(\d{1,2})[:.](\d{2})\s*[:\-–]?\s*(.+)$/i;
  for (const l of lines) {
    const m = re.exec(l);
    if (m) timed.push({ startTime: `${pad(+m[1])}:${m[2]}`, endTime: `${pad(+m[3])}:${m[4]}`, projectId: null, task: m[5] });
    else bare.push(l);
  }
  if (bare.length) {
    const latest = timed.reduce((m, t) => Math.max(m, toMin(t.endTime)), toMin(start));
    const s = latest < toMin(end) ? latest : toMin(start), e = toMin(end), each = Math.max(15, Math.floor((e - s) / bare.length / 15) * 15);
    bare.forEach((task, i) => {
      const a = s + i * each, b = i === bare.length - 1 ? e : Math.min(e, a + each);
      if (a < e) timed.push({ startTime: toHm(a), endTime: toHm(b), projectId: null, task });
    });
  }
  return timed.sort((a, b) => a.startTime.localeCompare(b.startTime));
}

async function getLocation(): Promise<Loc> {
  if (!("geolocation" in navigator)) throw new Error("This browser doesn't support location.");
  return new Promise((res, rej) =>
    navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      (e) => rej(new Error(e.code === 1 ? "Location permission was denied. Allow location access in your browser settings and try again." : "Couldn't get your location. Move near a window or turn on GPS and retry.")),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    ),
  );
}

export function PunchFlow({ mode, office, projects, shift, slotMinutes, geofenceMode, allowRemote, entries, onClose }: {
  mode: "in" | "out"; office: Office; projects: Project[]; shift: { start: string; end: string }; slotMinutes: number;
  geofenceMode: string; allowRemote: boolean; entries: Entry[]; onClose: () => void;
}) {
  const router = useRouter();
  const steps = mode === "in" ? ["Location", "Selfie", "Plan your day"] : ["Location", "Selfie", "Close your day"];
  const [step, setStep] = useState(0);
  const [loc, setLoc] = useState<Loc | null>(null);
  const [locErr, setLocErr] = useState("");
  const [locBusy, setLocBusy] = useState(false);
  const [selfie, setSelfie] = useState("");
  const [planMode, setPlanMode] = useState<"slots" | "manual">("slots");
  const [rows, setRows] = useState<PlanRow[]>(() => buildSlots(shift.start, shift.end, slotMinutes));
  const [manual, setManual] = useState("");
  const [updates, setUpdates] = useState(() => entries.map((e) => ({ id: e.id, status: e.status === "PLANNED" ? "DONE" : e.status, remark: e.remark })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fence = useMemo(() => {
    if (!loc || !office) return null;
    const d = Math.round(distanceM(loc.lat, loc.lng, office.lat, office.lng));
    return { d, inside: d - Math.min(loc.accuracy, 100) <= office.radiusM || allowRemote };
  }, [loc, office, allowRemote]);
  const blocked = mode === "in" && geofenceMode === "block" && fence && !fence.inside;

  const locate = useCallback(async () => {
    setLocBusy(true); setLocErr("");
    try { setLoc(await getLocation()); } catch (e) { setLocErr((e as Error).message); }
    setLocBusy(false);
  }, []);
  useEffect(() => { locate(); }, [locate]);

  const plan = planMode === "slots" ? rows.filter((r) => r.task.trim()) : parseManual(manual, shift.start, shift.end);

  async function submit() {
    if (!loc || !selfie) return;
    setBusy(true); setError("");
    const res = mode === "in" ? await checkIn({ selfie, loc, plan }) : await checkOut({ selfie, loc, updates });
    setBusy(false);
    if ("error" in res && res.error) { setError(res.error); return; }
    router.refresh();
    onClose();
  }

  const canNext = step === 0 ? !!loc && !blocked : step === 1 ? !!selfie : mode === "in" ? plan.length > 0 : true;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={mode === "in" ? "Check in" : "Check out"}>
      <div className="fade-up flex max-h-[96vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white text-ink shadow-pop sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-brand-500">{mode === "in" ? "Check in" : "Check out"}</div>
            <div className="font-display text-lg font-bold">{steps[step]}</div>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 text-muted hover:bg-canvas" aria-label="Close"><X size={20} /></button>
        </div>
        <ol className="flex gap-2 px-6 pt-4">
          {steps.map((s, i) => (
            <li key={s} className="flex-1">
              <div className={cx("h-1.5 rounded-full transition", i <= step ? "bg-brand-500" : "bg-line")} />
              <div className={cx("mt-1.5 text-[11px] font-semibold", i === step ? "text-ink" : "text-muted")}>{i + 1}. {s}</div>
            </li>
          ))}
        </ol>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 0 && (
            <div className="space-y-4">
              <div className="flex items-start gap-4 rounded-2xl border border-line p-4">
                <span className={cx("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", loc ? "bg-emerald-50 text-emerald-600" : "bg-brand-50 text-brand-500")}>
                  {locBusy ? <Loader2 className="animate-spin" size={22} /> : <MapPin size={22} />}
                </span>
                <div className="min-w-0 flex-1">
                  {locBusy && <div className="font-semibold">Getting your location…</div>}
                  {!locBusy && loc && (
                    <>
                      <div className="font-semibold">Location captured</div>
                      <div className="mt-0.5 text-sm text-muted">{loc.lat.toFixed(5)}, {loc.lng.toFixed(5)} · accuracy ±{loc.accuracy} m</div>
                      <a className="mt-1 inline-block text-sm font-semibold text-brand-500 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`}>View on map</a>
                    </>
                  )}
                  {!locBusy && locErr && <div className="text-sm text-red-600">{locErr}</div>}
                </div>
                <button onClick={locate} disabled={locBusy} className="btn-ghost btn-sm"><RefreshCw size={14} /> Retry</button>
              </div>
              {fence && office && (
                <div className={cx("rounded-2xl p-4 text-sm", fence.inside ? "bg-emerald-50 text-emerald-800" : blocked ? "bg-red-50 text-red-700" : "bg-sun-100 text-amber-900")}>
                  {fence.inside
                    ? <>You&apos;re at <b>{office.name}</b> ({fence.d} m from the office pin){allowRemote && fence.d > office.radiusM ? " · remote check-in allowed for you" : ""}.</>
                    : blocked
                      ? <>You&apos;re <b>{fence.d} m</b> from {office.name}. Check-in only works within {office.radiusM} m of the office.</>
                      : <>You&apos;re <b>{fence.d} m</b> from {office.name} (allowed radius {office.radiusM} m). You can continue, but this check-in will be flagged for HR.</>}
                </div>
              )}
              {!office && loc && <div className="rounded-2xl bg-canvas p-4 text-sm text-muted">No office is assigned to you, so your location is recorded without a geofence check.</div>}
            </div>
          )}

          {step === 1 && <SelfieCapture value={selfie} onChange={setSelfie} />}

          {step === 2 && mode === "in" && (
            <div>
              <p className="mb-4 text-sm text-muted">
                What will you work on between <b className="text-ink">{label12(shift.start)}</b> and <b className="text-ink">{label12(shift.end)}</b>? Fill in the slots, or type your plan.
              </p>
              <div className="mb-4 inline-flex rounded-xl bg-canvas p-1">
                {([["slots", "Time slots", <LayoutList key="a" size={14} />], ["manual", "Type manually", <Keyboard key="b" size={14} />]] as const).map(([k, t, ic]) => (
                  <button key={k} onClick={() => setPlanMode(k)} className={cx("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold", planMode === k ? "bg-white text-ink shadow-card" : "text-muted")}>{ic}{t}</button>
                ))}
              </div>
              {planMode === "slots" ? (
                <div className="space-y-2">
                  {rows.map((r, i) => (
                    <div key={i} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:grid-cols-[auto_150px_1fr_auto]">
                      <div className="flex items-center gap-1 text-xs">
                        <input type="time" value={r.startTime} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, startTime: e.target.value } : x))} className="input w-[112px] px-2 py-2 text-xs" aria-label="Start time" />
                        <span className="text-muted">–</span>
                        <input type="time" value={r.endTime} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, endTime: e.target.value } : x))} className="input w-[112px] px-2 py-2 text-xs" aria-label="End time" />
                      </div>
                      <select value={r.projectId ?? ""} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, projectId: e.target.value || null } : x))} className="input hidden py-2 text-xs sm:block" aria-label="Project">
                        <option value="">No project</option>
                        {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      <input value={r.task} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, task: e.target.value } : x))} placeholder={i === 0 ? "e.g. Daily stand-up, reply to client mails" : "Task"} className="input py-2 text-sm" aria-label="Task" />
                      <button onClick={() => setRows(rows.filter((_, j) => j !== i))} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-500" aria-label="Remove slot"><Trash2 size={15} /></button>
                    </div>
                  ))}
                  <button onClick={() => { const last = rows[rows.length - 1]?.endTime ?? shift.start; setRows([...rows, { startTime: last, endTime: toHm(Math.min(toMin(last) + 60, 23 * 60 + 59)), projectId: null, task: "" }]); }} className="btn-ghost btn-sm mt-1"><Plus size={14} /> Add slot</button>
                </div>
              ) : (
                <div>
                  <textarea value={manual} onChange={(e) => setManual(e.target.value)} rows={8} className="input font-mono text-[13px]"
                    placeholder={"One task per line. Add times if you like:\n10:00-11:00 Team stand-up & planning\n11:00-13:00 Instagram creatives for client\nSEO audit report\nClient call follow-ups"} />
                  {plan.length > 0 && (
                    <div className="mt-3 rounded-xl bg-canvas p-3">
                      <div className="mb-2 text-xs font-semibold text-muted">Preview · {plan.length} task(s)</div>
                      {plan.map((p, i) => <div key={i} className="flex gap-3 py-0.5 text-sm"><span className="w-28 shrink-0 font-mono text-xs text-muted">{p.startTime}–{p.endTime}</span>{p.task}</div>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 2 && mode === "out" && (
            <div className="space-y-3">
              <p className="text-sm text-muted">Mark how each planned task went before you leave.</p>
              {entries.length === 0 && <div className="rounded-xl bg-canvas p-4 text-sm text-muted">No tasks planned today.</div>}
              {entries.map((e, i) => (
                <div key={e.id} className="rounded-2xl border border-line p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-xs text-muted">{e.startTime}–{e.endTime}{e.project ? ` · ${e.project}` : ""}</div>
                      <div className="font-medium">{e.task}</div>
                    </div>
                    <div className="flex gap-1">
                      {(["DONE", "PARTIAL", "NOT_DONE"] as const).map((s) => (
                        <button key={s} onClick={() => setUpdates(updates.map((u, j) => j === i ? { ...u, status: s } : u))}
                          className={cx("rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", updates[i].status === s
                            ? { DONE: "bg-emerald-500 text-white ring-emerald-500", PARTIAL: "bg-sun-400 text-ink ring-sun-400", NOT_DONE: "bg-red-500 text-white ring-red-500" }[s]
                            : "ring-line text-muted hover:bg-canvas")}>
                          {{ DONE: "Done", PARTIAL: "Partial", NOT_DONE: "Not done" }[s]}
                        </button>
                      ))}
                    </div>
                  </div>
                  {updates[i].status !== "DONE" && (
                    <input value={updates[i].remark} onChange={(ev) => setUpdates(updates.map((u, j) => j === i ? { ...u, remark: ev.target.value } : u))} placeholder="What's pending / blocked?" className="input mt-3 py-2 text-sm" />
                  )}
                </div>
              ))}
            </div>
          )}
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line bg-canvas/60 px-6 py-4">
          <button onClick={() => (step ? setStep(step - 1) : onClose())} className="btn-ghost"><ChevronLeft size={16} />{step ? "Back" : "Cancel"}</button>
          {step < 2 ? (
            <button onClick={() => setStep(step + 1)} disabled={!canNext} className="btn-primary">Continue <ChevronRight size={16} /></button>
          ) : (
            <button onClick={submit} disabled={!canNext || busy} className={mode === "in" ? "btn-primary" : "btn-sun"}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {mode === "in" ? "Check in & save plan" : "Check out"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SelfieCapture({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(false);

  const stop = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setReady(false); };
  const start = useCallback(async () => {
    setErr("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } }, audio: false });
      streamRef.current = s;
      if (video.current) { video.current.srcObject = s; await video.current.play(); setReady(true); }
    } catch {
      setErr("Camera not available or permission denied. You can upload a photo taken with your phone camera instead.");
    }
  }, []);
  useEffect(() => { if (!value) start(); return stop; }, [value, start]);

  function snap() {
    const v = video.current; if (!v) return;
    const size = Math.min(v.videoWidth, v.videoHeight), out = 480;
    const c = document.createElement("canvas"); c.width = out; c.height = out;
    const ctx = c.getContext("2d")!;
    ctx.translate(out, 0); ctx.scale(-1, 1); // mirror like the preview
    ctx.drawImage(v, (v.videoWidth - size) / 2, (v.videoHeight - size) / 2, size, size, 0, 0, out, out);
    onChange(c.toDataURL("image/jpeg", 0.82));
    stop();
  }
  function fromFile(f: File) {
    const img = new Image();
    img.onload = () => {
      const size = Math.min(img.width, img.height), out = 480;
      const c = document.createElement("canvas"); c.width = out; c.height = out;
      c.getContext("2d")!.drawImage(img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, out, out);
      onChange(c.toDataURL("image/jpeg", 0.82));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(f);
  }

  return (
    <div className="flex flex-col items-center">
      <div className="relative aspect-square w-full max-w-[320px] overflow-hidden rounded-[28px] bg-night">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="Your selfie" className="h-full w-full object-cover" />
        ) : (
          <>
            <video ref={video} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
            {!ready && !err && <div className="absolute inset-0 flex items-center justify-center text-white/60"><Loader2 className="animate-spin" /></div>}
            <div className="pointer-events-none absolute inset-8 rounded-full border-2 border-dashed border-white/40" />
          </>
        )}
      </div>
      {err && <p className="mt-3 max-w-sm text-center text-sm text-amber-700">{err}</p>}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {value ? (
          <button onClick={() => onChange("")} className="btn-ghost"><RefreshCw size={16} /> Retake</button>
        ) : (
          <>
            {ready && <button onClick={snap} className="btn-primary pulse-ring"><Camera size={16} /> Take selfie</button>}
            <label className="btn-ghost cursor-pointer">
              <ClipboardList size={16} /> Use phone camera
              <input type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => e.target.files?.[0] && fromFile(e.target.files[0])} />
            </label>
          </>
        )}
      </div>
      <p className="mt-3 text-center text-xs text-muted">Keep your face inside the circle, in good light.</p>
    </div>
  );
}
