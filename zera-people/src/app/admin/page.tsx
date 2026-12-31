import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { AuthFrame } from "@/components/auth-frame";
import { LoginForm } from "../login/form";

export const metadata = { title: "Admin panel · Zera People" };

/** Separate sign-in for HR and admins. It lands on the Operations console. */
export const dynamic = "force-dynamic";

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (!(await db.user.count())) redirect("/setup");
  return (
    <AuthFrame title="Sign in" subtitle="to access the admin panel" badge="Admin"
      aside={{ heading: "Run the whole team from one place", text: "Employees, approvals, attendance, leave policies and settings, for HR and administrators." }}>
      <LoginForm panel="admin" expired={(await searchParams).expired === "1"} />
      <p className="mt-8 text-sm text-muted">Not HR? <Link href="/login" className="font-semibold text-brand-600 hover:underline">Go to the employee sign-in</Link></p>
    </AuthFrame>
  );
}
