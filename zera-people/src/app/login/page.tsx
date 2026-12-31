import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { AuthFrame } from "@/components/auth-frame";
import { LoginForm } from "./form";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (!(await db.user.count())) redirect("/setup");
  return (
    <AuthFrame title="Sign in" subtitle="to access Zera People"
      aside={{ heading: "Your workday, in one place", text: "Check in with a selfie, plan your day, apply leave and see approvals, from your phone or your desk." }}>
      <LoginForm expired={(await searchParams).expired === "1"} />
      <p className="mt-8 text-sm text-muted">HR or admin? <Link href="/admin" className="font-semibold text-brand-600 hover:underline">Sign in to the admin panel</Link></p>
    </AuthFrame>
  );
}
