import Link from "next/link";
import { redirect } from "next/navigation";
import { userCountOrProblem } from "@/lib/db";
import { AuthFrame } from "@/components/auth-frame";
import { LoginForm } from "../login/form";

export const metadata = { title: "Admin panel · Bolt People" };

/** Separate sign-in for HR and admins. It lands on the Operations console. */
export const dynamic = "force-dynamic";

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const db0 = await userCountOrProblem();
  if ("problem" in db0) return (
    <AuthFrame title="Sign-in unavailable" subtitle="The app isn't fully configured yet" badge="Admin"
      aside={{ heading: "Bolt People", text: "HR, attendance, timesheets and leave in one place." }}>
      <p role="alert" className="rounded-xl bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-800">{db0.problem}</p>
    </AuthFrame>
  );
  if (!db0.count) redirect("/setup");
  return (
    <AuthFrame title="Sign in" subtitle="to access the admin panel" badge="Admin"
      aside={{ heading: "Run the whole team from one place", text: "Employees, approvals, attendance, leave policies and settings, for HR and administrators." }}>
      <LoginForm panel="admin" expired={(await searchParams).expired === "1"} />
      <p className="mt-8 text-sm text-muted">Not HR? <Link href="/login" className="font-semibold text-brand-600 hover:underline">Go to the employee sign-in</Link></p>
    </AuthFrame>
  );
}
