"use client";
import { useCallback, useEffect, useState, type ComponentProps } from "react";
import { Fingerprint, LogOut, CheckCircle2, MapPin } from "lucide-react";
import { PunchFlow } from "./punch-flow";
import { Avatar, cx } from "./ui";
import { ZeraMoment, preloadZeraMoments } from "./zera-moment";

type FlowProps = Omit<ComponentProps<typeof PunchFlow>, "mode" | "onClose" | "onSuccess">;
const pad = (n: number) => String(n).padStart(2, "0");

/** Profile card with live status, running timer since check-in and the Check-in / Check-out button. */
export function PunchCard({ user, state, checkInAt, checkOutLabel, mapUrl, flow, closedNote }: {
  user: { name: string; empCode: string; designation: string; photo: string | null };
  state: "none" | "in" | "out"; checkInAt?: string; checkOutLabel?: string; mapUrl?: string; flow: FlowProps; closedNote?: string;
}) {
  const [now, setNow] = useState<number | null>(null);
  const [open, setOpen] = useState<null | "in" | "out">(null);
  const [moment, setMoment] = useState<null | { mode: "in" | "out"; detail: string }>(null);
  const endMoment = useCallback(() => setMoment(null), []);
  const onPunched = (mode: "in" | "out") => {
    if (mode === "in") return setMoment({ mode, detail: "You're checked in. Your plan for today is saved. Let's make it count!" });
    const mins = checkInAt ? Math.max(0, Math.round((Date.now() - new Date(checkInAt).getTime()) / 60000)) : 0;
    setMoment({ mode, detail: `You worked ${Math.floor(mins / 60)}h ${mins % 60}m today. Rest well, see you tomorrow!` });
  };
  useEffect(() => { preloadZeraMoments(); }, []);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const secs = state === "in" && checkInAt && now ? Math.max(0, Math.floor((now - new Date(checkInAt).getTime()) / 1000)) : 0;
  const timer = `${pad(Math.floor(secs / 3600))}:${pad(Math.floor(secs / 60) % 60)}:${pad(secs % 60)}`;
  const inLabel = checkInAt ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(checkInAt)) : "";

  return (
    <div className="card overflow-hidden">
      <div className="relative h-24 bg-night">
        <div className="absolute inset-0 bg-[radial-gradient(90%_120%_at_10%_0%,rgba(139,61,255,0.7),transparent_60%),radial-gradient(60%_100%_at_100%_100%,rgba(255,201,60,0.35),transparent_60%)]" />
      </div>
      <div className="relative z-10 -mt-12 flex flex-col items-center px-5 pb-5 text-center">
        <div className="rounded-full bg-surface p-1 shadow-card"><Avatar name={user.name} photo={user.photo} size={88} /></div>
        <div className="mt-3 text-xs font-semibold text-muted">{user.empCode}</div>
        <div className="font-display text-lg font-bold">{user.name}</div>
        <div className="text-sm text-muted">{user.designation}</div>
        <div className={cx("mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold",
          state === "in" ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-600")}>
          <span className={cx("h-2 w-2 rounded-full", state === "in" ? "bg-emerald-500" : "bg-gray-400")} />{state === "in" ? "In" : "Out"}
        </div>
        <div className="mt-3 font-display text-3xl font-bold tabular-nums tracking-tight">{state === "in" ? timer : state === "out" ? "Day done" : "00:00:00"}</div>
        {state !== "none" && <div className="mt-1 text-xs text-muted">In {inLabel}{state === "out" && ` · Out ${checkOutLabel}`}</div>}
        {mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-500 hover:underline"><MapPin size={12} /> Check-in location</a>}
        <div className="mt-4 w-full">
          {closedNote && state !== "out" && <div className="rounded-xl bg-amber-50 px-3 py-3 text-left text-xs font-semibold text-amber-800">{closedNote}
            <div className="mt-2 flex gap-2"><a href="/leave?apply=1" className="btn-ghost btn-sm">Apply leave</a><a href={`/attendance/regularization?new=1`} className="btn-ghost btn-sm">Regularize</a></div></div>}
          {!closedNote && state === "none" && <button onClick={() => setOpen("in")} className="pulse-ring flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 font-semibold text-white hover:bg-emerald-800"><Fingerprint size={18} /> Check-in</button>}
          {!closedNote && state === "in" && <button onClick={() => setOpen("out")} className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-500 py-3 font-semibold text-white hover:bg-red-600"><LogOut size={18} /> Check-out</button>}
          {state === "out" && <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 py-3 text-sm font-semibold text-emerald-700"><CheckCircle2 size={18} /> Checked out</div>}
        </div>
      </div>
      {open && <PunchFlow mode={open} onClose={() => setOpen(null)} onSuccess={onPunched} {...flow} />}
      {moment && <ZeraMoment mode={moment.mode} name={user.name} detail={moment.detail} onDone={endMoment} />}
    </div>
  );
}

/** "Your shift ends in HH:MM Hrs" ticker */
export function ShiftCountdown({ shiftEnd, checkedIn }: { shiftEnd: string; checkedIn: boolean }) {
  const [txt, setTxt] = useState("");
  useEffect(() => {
    const tick = () => {
      const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).split(":").map(Number);
      const [h, m] = shiftEnd.split(":").map(Number);
      const left = h * 60 + m - (p[0] * 60 + p[1]);
      setTxt(left > 0 ? `${pad(Math.floor(left / 60))}:${pad(left % 60)} Hrs` : "");
    };
    tick(); const t = setInterval(tick, 30000); return () => clearInterval(t);
  }, [shiftEnd]);
  if (!checkedIn || !txt) return null;
  return <span>Your shift ends in <b className="text-ink">{txt}</b></span>;
}
