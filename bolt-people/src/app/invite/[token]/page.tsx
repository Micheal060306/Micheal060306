import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { acceptInvite } from "@/app/actions/ops";
import { ActionForm, Submit } from "@/components/action-form";
import { Field } from "@/components/fields";
import { PublicFrame } from "@/components/public-frame";

export const metadata: Metadata = { title: "Accept invitation", robots: { index: false } };

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const u = await db.user.findUnique({ where: { inviteToken: token }, select: { name: true, email: true, inviteExpires: true, active: true } });
  if (!u || !u.active || !u.inviteExpires || u.inviteExpires < new Date())
    return <PublicFrame title="This invitation has expired" subtitle="Ask HR to resend your invitation."><Link href="/login" className="btn-primary">Go to sign in</Link></PublicFrame>;
  return (
    <PublicFrame title={`Hi ${u.name.split(" ")[0]}, set your password`} subtitle={`You'll sign in as ${u.email}.`}>
      <ActionForm action={acceptInvite} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        <Field label="New password" hint="At least 8 characters."><input type="password" name="password" className="input" required minLength={8} autoComplete="new-password" /></Field>
        <Field label="Confirm password"><input type="password" name="confirm" className="input" required minLength={8} autoComplete="new-password" /></Field>
        <Submit className="w-full justify-center">Activate my account</Submit>
      </ActionForm>
      <p className="mt-4 text-center text-sm text-muted">Done? <Link href="/login" className="font-semibold text-brand-600">Sign in</Link></p>
    </PublicFrame>
  );
}
