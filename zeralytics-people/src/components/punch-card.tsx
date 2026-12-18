"use client";
import { useEffect, useState, type ComponentProps } from "react";
import { Fingerprint, LogOut, MapPin, CheckCircle2 } from "lucide-react";
import { PunchFlow } from "./punch-flow";
import { cx } from "./ui";

type FlowProps = Omit<ComponentProps<typeof PunchFlow>, "mode" | "onClose">;

export function PunchCard({ state, checkInLabel, checkOutLabel, inFence, flow, onLeave, holiday }: {
  state: "none" | "in" | "out"; checkInLabel?: string; checkOutLabel?: string; inFence?: boolean;
  flow: FlowProps; onLeave?: string | null; holiday?: string | null;
}) {
  const [now, setNow] = useState<Date | null>(null);
  const [open, setOpen] = useState<null | "in" | "out">(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const time = now ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(now) : "--:--:--";
  const day = now ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" }).format(now) : "";

  return (
    <div className="relative overflow-hidden rounded-3xl bg-night p-6 text-white shadow-pop sm:p-7">
      <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-brand-500/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-10 h-56 w-56 rounded-full bg-sun-400/15 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div>
          <div className="text-sm text-white/60">{day}</div>
          <div className="mt-1 font-display text-4xl font-bold tabular-nums sm:text-5xl">{time}</div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {state === "none" && !onLeave && !holiday && <span className="text-white/70">You haven&apos;t checked in yet. Shift {flow.shift.start} – {flow.shift.end}</span>}
            {onLeave && state === "none" && <span className="rounded-full bg-brand-500/30 px-3 py-1 text-brand-100">On {onLeave} today</span>}
            {holiday && state === "none" && <span className="rounded-full bg-sun-400/20 px-3 py-1 text-sun-300">Holiday · {holiday}</span>}
            {state !== "none" && (
              <>
                <span className="rounded-full bg-white/10 px-3 py-1">In · {checkInLabel}</span>
                {state === "out" && <span className="rounded-full bg-white/10 px-3 py-1">Out · {checkOutLabel}</span>}
                <span className={cx("flex items-center gap-1 rounded-full px-3 py-1", inFence ? "bg-emerald-400/15 text-emerald-300" : "bg-sun-400/20 text-sun-300")}>
                  <MapPin size={13} /> {inFence ? "In office" : "Outside geofence"}
                </span>
              </>
            )}
          </div>
        </div>
        {state === "none" && (
          <button onClick={() => setOpen("in")} className="pulse-ring flex items-center gap-3 rounded-2xl bg-sun-400 px-7 py-4 font-display text-lg font-bold text-ink transition hover:bg-sun-300">
            <Fingerprint size={24} /> Check in
          </button>
        )}
        {state === "in" && (
          <button onClick={() => setOpen("out")} className="flex items-center gap-3 rounded-2xl bg-white px-7 py-4 font-display text-lg font-bold text-ink transition hover:bg-brand-50">
            <LogOut size={22} /> Check out
          </button>
        )}
        {state === "out" && (
          <div className="flex items-center gap-2 rounded-2xl bg-emerald-400/15 px-5 py-3 font-semibold text-emerald-300"><CheckCircle2 size={20} /> Day complete</div>
        )}
      </div>
      {open && <PunchFlow mode={open} onClose={() => setOpen(null)} {...flow} />}
    </div>
  );
}
