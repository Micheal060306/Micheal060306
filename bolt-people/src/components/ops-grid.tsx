"use client";
import Link from "next/link";
import { useState } from "react";
import { Search } from "lucide-react";
import { MODULES } from "@/lib/nav";
import { MODULE_ICONS } from "./shell";

/** The Operations "services" grid: one tile per module, searchable, with a count badge where useful. */
export function OpsGrid({ counts }: { counts: Record<string, number> }) {
  const [q, setQ] = useState("");
  const tiles = MODULES.filter((m) => m.ops && (m.label + " " + m.desc + " " + m.tabs[0].subs.map((s) => s.label).join(" ")).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <label className="relative mb-5 block max-w-md">
        <span className="sr-only">Search services</span>
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services" className="input !pl-9" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map((m) => (
          <Link key={m.key} href={m.tabs[0].subs[0].href} className="card group flex gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-pop">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 transition group-hover:bg-brand-500 group-hover:text-onbrand">{MODULE_ICONS[m.icon]}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-display font-bold">{m.label}
                {!!counts[m.key] && <span className="rounded-full bg-sun-100 px-2 py-0.5 text-[11px] font-bold text-sun-600">{counts[m.key]}</span>}
              </div>
              <p className="mt-1 text-sm text-muted">{m.desc}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {m.tabs[0].subs.slice(0, 4).map((s) => <span key={s.href} className="rounded-md bg-canvas px-2 py-0.5 text-[11px] text-muted">{s.label}</span>)}
              </div>
            </div>
          </Link>
        ))}
        {!tiles.length && <p className="text-sm text-muted">No service matches “{q}”.</p>}
      </div>
    </>
  );
}
