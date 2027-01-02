import Link from "next/link";
import { redirect } from "next/navigation";
import { userCountOrProblem } from "@/lib/db";
import { AuthFrame } from "@/components/auth-frame";
import { LoginForm } from "./form";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const db0 = await userCountOrProblem();
  if ("problem" in db0) return (
    <AuthFrame title="Sign-in unavailable" subtitle="The app isn't fully configured yet"
      aside={{ heading: "Bolt People", text: "HR, attendance, timesheets and leave in one place." }}>
      <p role="alert" className="rounded-xl bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-800">{db0.problem}</p>
    </AuthFrame>
  );
  if (!db0.count) redirect("/setup");
  return (
    <AuthFrame title="Sign in" subtitle="to access Bolt People"
      aside={{ heading: "Your workday, in one place", text: "Check in with a selfie, plan your day, apply leave and see approvals, from your phone or your desk." }}>
      <LoginForm expired={(await searchParams).expired === "1"} />
      <p className="mt-8 text-sm text-muted">HR or admin? <Link href="/admin" className="font-semibold text-brand-600 hover:underline">Sign in to the admin panel</Link></p>
    </AuthFrame>
  );
}
