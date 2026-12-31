import { ThemeToggle } from "@/components/theme";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { ShieldCheck, Users, Inbox, Settings } from "lucide-react";
import { LoginForm } from "../login/form";

export const metadata = { title: "Admin panel · Zera People" };

/** Separate sign-in for HR and admins. It lands on the Operations console. */
export const dynamic = "force-dynamic";

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (!(await db.user.count())) redirect("/setup");
  const points = [
    { icon: <Users size={18} />, t: "Employees & onboarding", d: "Records, candidates, documents and exits." },
    { icon: <Inbox size={18} />, t: "Approvals", d: "Leave, attendance, letters: approve in bulk." },
    { icon: <Settings size={18} />, t: "Settings", d: "Users, policies, shifts, approval routes, workflows." },
  ];
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <ThemeToggle className="absolute right-4 top-4 z-10" />
      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3">
            <Image src="/logo.webp" alt="" width={40} height={40} className="rounded-xl" />
            <div>
              <div className="font-display text-lg font-bold leading-tight">Zera People</div>
              <span className="rounded bg-ink px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sun-400">Admin panel</span>
            </div>
          </div>
          <h1 className="font-display text-2xl font-bold">Admin sign-in</h1>
          <p className="mt-1 text-sm text-muted">For HR and administrators only.</p>
          <LoginForm panel="admin" expired={(await searchParams).expired === "1"} />
          <p className="mt-6 text-center text-sm text-muted">Not HR? <Link href="/login" className="font-semibold text-brand-600 hover:underline">Go to the employee sign-in</Link></p>
        </div>
      </main>
      <div className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-32 -top-32 h-[520px] w-[520px] rounded-full bg-sun-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 left-0 h-[420px] w-[420px] rounded-full bg-brand-500/30 blur-3xl" />
        <div className="relative flex items-center gap-2 text-sun-400"><ShieldCheck size={20} /><span className="text-sm font-bold uppercase tracking-widest">HR console</span></div>
        <div className="relative mt-auto max-w-md">
          <h2 className="font-display text-4xl font-bold leading-tight">Run the whole <span className="text-sun-400">team</span> from one place.</h2>
          <div className="mt-10 space-y-3">
            {points.map((p) => (
              <div key={p.t} className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sun-400 text-ink">{p.icon}</div>
                <div><div className="font-semibold">{p.t}</div><div className="mt-0.5 text-xs text-white/55">{p.d}</div></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
