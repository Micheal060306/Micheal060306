import { ThemeToggle } from "@/components/theme";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { Camera, MapPin, ClipboardList, CalendarDays } from "lucide-react";
import { LoginForm } from "./form";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (!(await db.user.count())) redirect("/setup");
  const features = [
    { icon: <Camera size={18} />, t: "Selfie check-in", d: "Verified attendance with a photo on every check-in and check-out." },
    { icon: <MapPin size={18} />, t: "Location", d: "Your location is saved with every check-in for reference." },
    { icon: <ClipboardList size={18} />, t: "Plan your day", d: "Declare your work items at check-in and confirm each one at check-out." },
    { icon: <CalendarDays size={18} />, t: "Quarterly leave", d: "Balances credited every quarter, approvals in one tap." },
  ];
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <ThemeToggle className="absolute right-4 top-4 z-10" />
      <div className="relative hidden overflow-hidden bg-night p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -left-32 -top-32 h-[520px] w-[520px] rounded-full bg-brand-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 right-0 h-[420px] w-[420px] rounded-full bg-sun-400/15 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <Image src="/logo.webp" alt="" width={44} height={44} className="rounded-xl" />
          <div>
            <div className="font-display text-lg font-bold">Zera</div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-300">People</div>
          </div>
        </div>
        <Image src="/zera.webp" alt="Zera, the Zeralytics mascot" width={150} height={204} priority className="zera-float pointer-events-none absolute right-10 top-14 hidden drop-shadow-[0_24px_30px_rgba(0,0,0,.45)] xl:block" />
        <div className="relative mt-auto max-w-md">
          <h2 className="font-display text-4xl font-bold leading-tight">
            Your workday, <span className="text-sun-400">verified</span> and <span className="text-brand-300">planned</span>.
          </h2>
          <p className="mt-4 text-white/60">Attendance, leave, time tracking and HR services for the Zeralytics team, all in one place.</p>
          <div className="mt-10 grid grid-cols-2 gap-4">
            {features.map((f) => (
              <div key={f.t} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-sun-400 text-ink">{f.icon}</div>
                <div className="font-semibold">{f.t}</div>
                <div className="mt-1 text-xs leading-relaxed text-white/55">{f.d}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Image src="/logo.webp" alt="" width={40} height={40} className="rounded-xl" />
            <span className="font-display text-lg font-bold">Zera People</span>
          </div>
          <h1 className="font-display text-2xl font-bold">Welcome back</h1>
          <p className="mt-1 text-sm text-muted">Employee panel · sign in with your work email.</p>
          <LoginForm expired={(await searchParams).expired === "1"} />
          <p className="mt-6 text-center text-sm text-muted">HR or admin? <Link href="/admin" className="font-semibold text-brand-600 hover:underline">Sign in to the admin panel</Link></p>
        </div>
      </main>
    </div>
  );
}
