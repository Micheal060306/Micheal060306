import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Sparkles } from "lucide-react";
import type { GuideState } from "@/lib/setup-guide";
import { markGuideStep, setGuideHidden } from "@/app/actions/guide";
import { ActionButton } from "./request-bits";
import { cx } from "./ui";

/** First-time setup checklist for admins (Operations home). */
export function SetupGuide({ g, orgName }: { g: GuideState; orgName: string }) {
  if (g.hidden) return null;
  const pct = Math.round((g.done / g.total) * 100);
  const next = g.steps.find((s) => !s.done);
  return (
    <section className="card mb-6 overflow-hidden" aria-labelledby="guide-title">
      <div className="relative bg-night px-5 py-5 text-white sm:px-6">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand-500/40 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sun-400 text-ink"><Sparkles size={20} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="guide-title" className="font-display text-lg font-bold">{next ? `Set up ${orgName}` : `${orgName} is ready`}</h2>
            <p className="text-sm text-white/65">{next ? `${g.done} of ${g.total} done. Finish these once and your team can start checking in.` : "Every setup step is done. You can hide this guide."}</p>
          </div>
          <ActionButton action={setGuideHidden.bind(null, true)} label="Hide guide" className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white/70 hover:bg-white/10 hover:text-white" />
        </div>
        <div className="relative mt-4 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Setup progress">
          <div className="h-full rounded-full bg-sun-400 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <ol className="divide-y divide-line">
        {g.steps.map((s, i) => (
          <li key={s.key} className={cx("flex items-start gap-3 px-5 py-3.5 sm:px-6", s === next && "bg-brand-50/50")}>
            <span className="mt-0.5 shrink-0">{s.done ? <CheckCircle2 size={20} className="text-emerald-500" /> : <Circle size={20} className="text-brand-200" />}</span>
            <div className="min-w-0 flex-1">
              <div className={cx("text-sm font-semibold", s.done && "text-muted line-through decoration-1")}><span className="mr-1.5 text-muted">{i + 1}.</span>{s.title}</div>
              {!s.done && <p className="mt-0.5 text-sm text-muted">{s.hint}</p>}
            </div>
            {!s.done && (
              <div className="flex shrink-0 flex-wrap justify-end gap-1">
                {s.manual && <ActionButton action={markGuideStep.bind(null, s.key)} label="Mark done" className="btn-ghost btn-sm" />}
                <Link href={s.href} className={cx("btn-sm", s === next ? "btn-primary" : "btn-ghost")}>{s.key === "app" ? "How" : "Open"}<ArrowRight size={14} /></Link>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Compact reminder on the admin's home page. */
export function SetupReminder({ g, orgName }: { g: GuideState; orgName: string }) {
  if (g.hidden || g.done === g.total) return null;
  return (
    <Link href="/operations" className="card mb-5 flex items-center gap-3 p-4 transition hover:shadow-pop">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sun-100 text-amber-600"><Sparkles size={18} /></span>
      <div className="min-w-0 flex-1"><div className="text-sm font-semibold">Finish setting up {orgName}</div><div className="text-xs text-muted">{g.done} of {g.total} steps done</div></div>
      <span className="btn-primary btn-sm">Continue<ArrowRight size={14} /></span>
    </Link>
  );
}
