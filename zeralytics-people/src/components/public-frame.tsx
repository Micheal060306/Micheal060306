import Image from "next/image";
import type { ReactNode } from "react";

/** Branded frame for pages people open without signing in (candidate portal, invitations). */
export function PublicFrame({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-night px-4 py-10 text-white">
      <div className="pointer-events-none absolute -left-32 -top-32 h-[480px] w-[480px] rounded-full bg-brand-500/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 right-0 h-[380px] w-[380px] rounded-full bg-sun-400/15 blur-3xl" />
      <div className="relative mx-auto max-w-2xl">
        <div className="mb-6 flex items-center gap-3">
          <Image src="/logo.webp" alt="" width={40} height={40} className="rounded-xl" />
          <div><div className="font-display font-bold">Zeralytics</div><div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-300">People</div></div>
        </div>
        <div className="rounded-3xl bg-white p-6 text-ink shadow-pop sm:p-8">
          <h1 className="font-display text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
