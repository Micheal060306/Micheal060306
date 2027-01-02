import type { Metadata } from "next";
import { db } from "@/lib/db";
import { SENSITIVE_FIELDS } from "@/lib/crypto";
import { fmtDate } from "@/lib/time";
import { submitCandidateForm } from "@/app/actions/ops";
import { ActionForm, Submit } from "@/components/action-form";
import { Field, Row } from "@/components/fields";
import { PublicFrame } from "@/components/public-frame";

export const metadata: Metadata = { title: "Pre-onboarding form", robots: { index: false } };
const REQUIRED = new Set(["pan", "aadhaar", "accountNo", "ifsc"]);

export default async function CandidatePortal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await db.candidate.findUnique({ where: { token } });
  if (!c || c.status === "CONVERTED")
    return <PublicFrame title="This link has expired" subtitle="Your details are already with HR, or the link was replaced. Contact HR if you need help."><span /></PublicFrame>;
  return (
    <PublicFrame title={`Welcome, ${c.firstName}!`} subtitle={`Please fill in your details before Day 1${c.joinDate ? ` (${fmtDate(c.joinDate)})` : ""}. ${c.status === "SUBMITTED" ? "You already submitted once; sending again replaces it." : ""}`}>
      <ActionForm action={submitCandidateForm} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        <Row><Field label="First name"><input name="firstName" className="input" required defaultValue={c.firstName} /></Field><Field label="Last name"><input name="lastName" className="input" defaultValue={c.lastName} /></Field></Row>
        <Field label="Mobile"><input name="phone" type="tel" className="input" required defaultValue={c.phone} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {SENSITIVE_FIELDS.map(([k, label]) => <Field key={k} label={`${label}${REQUIRED.has(k) ? " *" : ""}`}><input name={k} className="input font-mono" autoComplete="off" required={REQUIRED.has(k)} /></Field>)}
        </div>
        <p className="text-xs text-muted">Your identity and bank details are encrypted and only HR can see them.</p>
        <Submit className="w-full justify-center">Submit to HR</Submit>
      </ActionForm>
    </PublicFrame>
  );
}
