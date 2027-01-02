"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, ChevronLeft, ChevronRight, Loader2, RefreshCw, X, ClipboardList } from "lucide-react";
import { checkIn, checkOut } from "@/app/actions/attendance";
import { OUTCOMES, type Outcome, type PlanItem } from "@/lib/work-plan";
import { FAIL_NOTE, LocationStep, useGeo } from "./location-step";
import { CheckoutReview, PlanBuilder, initialOutcomes, type Meta, type Dept, type SavedItem } from "./work-plan";
import { cx } from "./ui";

type Office = { name: string; lat: number | null; lng: number | null } | null;

/** What still blocks check-out: an item with no outcome, a missing note, or a missing time. */
function reviewProblem(items: SavedItem[], outcomes: Outcome[]) {
  for (const it of items) {
    const o = outcomes.find((x) => x.id === it.id);
    const def = OUTCOMES.find((x) => x.id === o?.status);
    if (!o || !def) return `Mark how “${it.task}” went.`;
    if (def.note && !o.remark.trim()) return `Add a note for “${it.task}”.`;
    if (def.id !== "NOT_DONE" && def.id !== "DROPPED" && !(o.minutes >= 5)) return `Enter the time spent on “${it.task}”.`;
  }
  return "";
}

/** Location → selfie → work plan (check-in) or review (check-out). People with the work plan switched off finish at the selfie. */
export function PunchFlow({ mode, office, departments, meta, planRequired, items, onClose, onSuccess }: {
  mode: "in" | "out"; office: Office; departments: Dept[]; meta: Meta; planRequired: boolean; items: SavedItem[]; onClose: () => void; onSuccess?: (mode: "in" | "out") => void;
}) {
  const router = useRouter();
  // Items already on today's plan (e.g. the switch was turned off during the day) are still reviewed at check-out.
  const workStep = planRequired || (mode === "out" && items.length > 0);
  const steps = ["Location", "Selfie", ...(workStep ? [mode === "in" ? "Plan your day" : "Close your day"] : [])];
  const lastStep = steps.length - 1;
  const [step, setStep] = useState(0);
  const geo = useGeo();
  const [selfie, setSelfie] = useState("");
  const [plan, setPlan] = useState<PlanItem[]>([]);
  const [outcomes, setOutcomes] = useState<Outcome[]>(() => initialOutcomes(items));
  const [extra, setExtra] = useState<PlanItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const problem = mode === "out" ? reviewProblem(items, outcomes) : plan.length || !planRequired ? "" : "Add at least one work item.";

  async function submit() {
    if (!selfie || !geo.loc) return;
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    const loc = geo.loc, locNote = loc ? undefined : FAIL_NOTE[geo.fail ?? "skipped"];
    const res = mode === "in" ? await checkIn({ selfie, loc, locNote, plan }) : await checkOut({ selfie, loc, locNote, note, outcomes, extra });
    setBusy(false);
    if ("error" in res && res.error) { setError(res.error); return; }
    router.refresh();
    onClose();
    onSuccess?.(mode);
  }

  // Location is mandatory: the next step opens only once a location has been captured.
  const canNext = step === 0 ? !!geo.loc : step === 1 ? !!selfie : true;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={mode === "in" ? "Check in" : "Check out"}>
      <div className="fade-up flex max-h-[96vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-surface text-ink shadow-pop sm:rounded-3xl">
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
          {step === 0 && <LocationStep geo={geo} mode={mode} office={office} />}

          {step === 1 && <SelfieCapture value={selfie} onChange={setSelfie} />}

          {step === 2 && mode === "in" && <PlanBuilder meta={meta} departments={departments} items={plan} onChange={(p) => { setPlan(p); setError(""); }} />}

          {step === 2 && mode === "out" && (
            <CheckoutReview meta={meta} departments={departments} items={items} outcomes={outcomes} onOutcomes={(o) => { setOutcomes(o); setError(""); }} extra={extra} onExtra={setExtra} />
          )}
          {mode === "out" && step === lastStep && (
            <label className="mt-4 block"><span className="label">Notes for check-out (optional)</span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="input" placeholder="Anything HR or your manager should know about today" /></label>
          )}
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line bg-canvas/60 px-6 py-4">
          <button onClick={() => (step ? setStep(step - 1) : onClose())} className="btn-ghost"><ChevronLeft size={16} />{step ? "Back" : "Cancel"}</button>
          {step < lastStep ? (
            <button onClick={() => setStep(step + 1)} disabled={!canNext} className="btn-primary">Continue <ChevronRight size={16} /></button>
          ) : (
            <button onClick={submit} disabled={busy || !canNext} title={problem || undefined} className={mode === "in" ? "btn-primary" : "btn-sun"}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {mode === "in" ? workStep ? "Check in & save plan" : "Check in" : "Check out"}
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
