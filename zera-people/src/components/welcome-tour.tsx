"use client";
import { useState, useTransition, type ReactNode } from "react";
import { ArrowLeftRight, CalendarDays, Camera, ClipboardList, Smartphone, X } from "lucide-react";
import { finishWelcome } from "@/app/actions/guide";
import { InstallButton } from "./install-app";
import { cx } from "./ui";

type Slide = { icon: ReactNode; title: string; body: string; extra?: ReactNode };

/** Shown once, on a person's first sign-in. */
export function WelcomeTour({ firstName, orgName, admin, shift }: { firstName: string; orgName: string; admin: boolean; shift: string }) {
  const [open, setOpen] = useState(true);
  const [i, setI] = useState(0);
  const [, start] = useTransition();
  const slides: Slide[] = [
    { icon: <img src="/zera.webp" alt="" className="h-24 w-auto drop-shadow-xl" />, title: `Welcome to ${orgName}, ${firstName}!`,
      body: "Zera People is where you check in, plan your day, track time and manage leave. Here's a quick tour. It takes 30 seconds." },
    ...(admin ? [{ icon: <ArrowLeftRight size={30} />, title: "Your admin panel",
      body: "You have two panels. The employee panel is your own workday. The admin panel runs the organization: employees, approvals, policies and settings. Switch from the left menu. A setup checklist there walks you through the first steps." }] : []),
    { icon: <Camera size={30} />, title: "Check in with a selfie",
      body: `Tap Check-in on Home and take a quick selfie. Your location is saved for reference only. Your shift is ${shift}. Remember to check out: a day with no check-out is marked absent.` },
    { icon: <ClipboardList size={30} />, title: "Plan your day",
      body: "When you check in, list the work you plan to do today with a project, priority and planned time. At check-out, mark each item done, in progress, not done or dropped. The time you confirm becomes your timesheet." },
    { icon: <CalendarDays size={30} />, title: "Leave and requests",
      body: "Apply for leave, regularize a missed punch, ask for hourly permission or request an HR letter. Leave is credited every quarter, and you're notified when a request is decided." },
    { icon: <Smartphone size={30} />, title: "Put it on your phone",
      body: "Install Zera People like an app. It opens full-screen from your home screen, with shortcuts for check-in, leave and approvals.",
      extra: <InstallButton className="btn-ghost" /> },
  ];
  if (!open) return null;
  const last = i === slides.length - 1;
  const s = slides[i];
  const done = () => { setOpen(false); start(() => finishWelcome()); };
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="tour-title" className="fade-up relative w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-pop sm:rounded-3xl">
        <button onClick={done} className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Skip the tour"><X size={18} /></button>
        <div className="relative flex h-44 items-center justify-center bg-night text-sun-400">
          <div className="pointer-events-none absolute -left-10 -top-16 h-48 w-48 rounded-full bg-brand-500/40 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 right-0 h-40 w-40 rounded-full bg-sun-400/20 blur-3xl" />
          <div className={cx("relative flex items-center justify-center", i > 0 && "h-20 w-20 rounded-3xl bg-white/10 ring-1 ring-white/15")}>{s.icon}</div>
        </div>
        <div className="p-6">
          <h2 id="tour-title" className="font-display text-xl font-bold">{s.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
          {s.extra && <div className="mt-4">{s.extra}</div>}
          <div className="mt-6 flex items-center justify-between gap-3">
            <div className="flex gap-1.5" aria-label={`Step ${i + 1} of ${slides.length}`}>
              {slides.map((_, k) => <button key={k} onClick={() => setI(k)} aria-label={`Go to step ${k + 1}`} className={cx("h-2 rounded-full transition-all", k === i ? "w-6 bg-brand-500" : "w-2 bg-line hover:bg-brand-200")} />)}
            </div>
            <div className="flex gap-2">
              {i > 0 ? <button onClick={() => setI(i - 1)} className="btn-ghost btn-sm">Back</button> : <button onClick={done} className="btn-ghost btn-sm">Skip</button>}
              <button onClick={() => (last ? done() : setI(i + 1))} className="btn-primary btn-sm">{last ? "Get started" : "Next"}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
