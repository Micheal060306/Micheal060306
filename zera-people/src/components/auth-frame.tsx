import Image from "next/image";
import type { ReactNode } from "react";
import { ThemeToggle } from "./theme";

/** The sign-in screen: one clean card, form on the left, a short message on the right (desktop only). */
export function AuthFrame({ title, subtitle, children, aside, badge }: {
  title: string; subtitle: string; children: ReactNode; badge?: string;
  aside: { heading: string; text: string };
}) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-surface sm:bg-canvas">
      {/* soft angled shapes in the background */}
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block">
        <div className="absolute -left-[10%] -top-[30%] h-[80%] w-[55%] rotate-[25deg] bg-surface/60" />
        <div className="absolute -bottom-[35%] -right-[10%] h-[80%] w-[55%] -rotate-[25deg] bg-surface/50" />
        <div className="absolute left-1/2 top-[55%] h-[60%] w-[40%] rotate-[50deg] bg-brand-50/40" />
      </div>

      <main className="relative flex flex-1 items-start justify-center pt-4 sm:items-center sm:p-8">
        <div className="grid w-full max-w-[1110px] bg-surface sm:rounded-2xl sm:border sm:border-line sm:shadow-card md:grid-cols-2">
          <div className="flex flex-col px-6 py-10 sm:px-14 sm:py-14">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Image src="/logo.webp" alt="" width={38} height={38} className="rounded-lg" priority />
                <span className="font-display text-lg font-bold">Zera People</span>
                {badge && <span className="rounded bg-ink px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sun-400">{badge}</span>}
              </div>
              <ThemeToggle />
            </div>
            <h1 className="mt-10 font-display text-[28px] font-semibold leading-tight">{title}</h1>
            <p className="mt-1.5 text-[15px] text-muted">{subtitle}</p>
            {children}
          </div>

          <div className="hidden flex-col items-center justify-center border-l border-line px-12 py-14 text-center md:flex">
            <div className="relative flex h-60 w-60 items-center justify-center">
              <div aria-hidden className="absolute inset-4 rounded-full bg-brand-50" />
              <div aria-hidden className="absolute bottom-6 right-6 h-16 w-16 rounded-full bg-sun-100" />
              <Image src="/zera.webp" alt="Zera, the Zeralytics mascot" width={150} height={204} className="zera-float relative drop-shadow-[0_18px_22px_rgba(17,12,34,.25)]" />
            </div>
            <h2 className="mt-8 font-display text-lg font-semibold">{aside.heading}</h2>
            <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{aside.text}</p>
          </div>
        </div>
      </main>

      <footer className="relative pb-6 pt-2 text-center text-xs text-muted">© {new Date().getFullYear()} Zeralytics. All rights reserved.</footer>
    </div>
  );
}
