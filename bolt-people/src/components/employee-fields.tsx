import type { ReactNode } from "react";
import type { User } from "@prisma/client";
import { SENSITIVE_FIELDS, mask, type Sensitive } from "@/lib/crypto";
import { dateKey } from "@/lib/time";
import { Check, Field, Row } from "./fields";
import { SensitiveWatch } from "./sensitive-watch";
import { SensitiveInputs } from "./sensitive-inputs";

type O = { id: string; name: string };
export type Emp = User;

function Section({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group rounded-2xl border border-line p-4 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer items-center justify-between font-display text-sm font-bold">
        {title}<span className="text-muted transition group-open:rotate-90">›</span>
      </summary>
      <div className="mt-4 space-y-4">{children}</div>
    </details>
  );
}

/**
 * The full employee form from the spec: Basic, Work, Personal, Contact, Identity & bank (admins only),
 * Separation. Sensitive values are only rendered on the single-employee edit page, never in a list.
 */
export function EmployeeFields({ e, depts, locations, shifts, managers, designations = [], canSuper, sensitive, showSensitive = true, sensitiveUnreadable = false, sensitiveVersion = "" }: {
  e?: Emp; depts: O[]; locations: O[]; shifts: O[]; managers: O[]; designations?: O[]; canSuper: boolean; sensitive?: Sensitive; showSensitive?: boolean;
  sensitiveUnreadable?: boolean; sensitiveVersion?: string;
}) {
  const sel = (name: string, opts: O[], v: string | null | undefined, empty = "—") => (
    <select name={name} className="input" defaultValue={v ?? ""}><option value="">{empty}</option>{opts.filter((o) => o.id !== e?.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
  );
  const txt = (name: keyof Emp, label: string, extra: Record<string, unknown> = {}) => (
    <Field label={label}><input name={name} className="input" defaultValue={(e?.[name] as string | null) ?? ""} {...extra} /></Field>
  );
  return (
    <div className="space-y-3">
      {e && <input type="hidden" name="id" value={e.id} />}
      <Section title="Basic information">
        <Row>{txt("empCode", "Employee ID", { required: true })}{txt("email", "Work email", { required: true, type: "email" })}</Row>
        <Row>{txt("firstName", "First name", { required: !e?.name })}{txt("lastName", "Last name")}</Row>
        <Row>{txt("name", "Display name", { placeholder: "Defaults to first + last name" })}{txt("preferredName", "Nickname")}</Row>
      </Section>

      <Section title="Work information">
        <Row><Field label="Department">{sel("departmentId", depts, e?.departmentId)}</Field>
          <Field label="Designation"><input name="designation" list="designations" className="input" defaultValue={e?.designation ?? ""} />
            <datalist id="designations">{designations.map((d) => <option key={d.id} value={d.name} />)}</datalist></Field></Row>
        <Row><Field label="Reporting manager">{sel("managerId", managers, e?.managerId)}</Field>
          <Field label="Role"><select name="role" className="input" defaultValue={e?.role ?? "EMPLOYEE"}><option value="EMPLOYEE">Employee</option><option value="MANAGER">Manager</option><option value="ADMIN">HR admin</option>{canSuper && <option value="SUPER_ADMIN">Super admin</option>}</select></Field></Row>
        <Row><Field label="Work location">{sel("locationId", locations, e?.locationId)}</Field><Field label="Shift">{sel("shiftId", shifts, e?.shiftId, "Default (General)")}</Field></Row>
        <Row><Field label="Date of joining"><input type="date" name="joinDate" className="input" required defaultValue={e ? dateKey(e.joinDate) : dateKey()} /></Field>
          <Field label="Employment type"><select name="employeeType" className="input" defaultValue={e?.employeeType ?? "PERMANENT"}><option value="PERMANENT">Permanent</option><option value="INTERN">Intern</option><option value="CONTRACT">Contract</option></select></Field></Row>
        <Row><Field label="Source of hire"><select name="sourceOfHire" className="input" defaultValue={e?.sourceOfHire ?? ""}><option value="">—</option>{["Direct", "Referral", "Job portal", "Campus", "Consultant", "Social media"].map((s) => <option key={s}>{s}</option>)}</select></Field>
          {txt("seatingLocation", "Seating location")}</Row>
        <Row>{txt("biometricId", "Biometric ID")}{txt("tags", "Tags", { placeholder: "comma separated" })}</Row>
        {e && (
          <Row><Field label="Employee status"><select name="status" className="input" defaultValue={e.active ? "ACTIVE" : "EXITED"}><option value="ACTIVE">Active</option><option value="EXITED">Exited (cannot sign in)</option></select></Field>
            <Field label="Date of exit"><input type="date" name="exitDate" className="input" defaultValue={e.exitDate ? dateKey(e.exitDate) : ""} /></Field></Row>
        )}
      </Section>

      <Section title="Personal details" open={!e}>
        <Row><Field label="Date of birth"><input type="date" name="dob" className="input" defaultValue={e?.dob ?? ""} /></Field>
          <Field label="Gender"><select name="gender" className="input" defaultValue={e?.gender ?? ""}><option value="">—</option><option>Female</option><option>Male</option><option>Other</option></select></Field></Row>
        <Row><Field label="Marital status"><select name="maritalStatus" className="input" defaultValue={e?.maritalStatus ?? ""}><option value="">—</option><option>Single</option><option>Married</option><option>Other</option></select></Field>
          {txt("expertise", "Ask me about / expertise")}</Row>
        <Field label="About me"><textarea name="aboutMe" rows={2} className="input" defaultValue={e?.aboutMe ?? ""} /></Field>
      </Section>

      <Section title="Contact details" open={!e}>
        <Row>{txt("phone", "Personal mobile")}{txt("personalEmail", "Personal email", { type: "email" })}</Row>
        <Row>{txt("workPhone", "Work phone")}{txt("extension", "Extension")}</Row>
        <Field label="Present address"><textarea name="address" rows={2} className="input" defaultValue={e?.address ?? ""} /></Field>
        <Field label="Permanent address"><textarea name="permanentAddress" rows={2} className="input" defaultValue={e?.permanentAddress ?? ""} /></Field>
        <Row>{txt("emergencyName", "Emergency contact name")}{txt("emergencyPhone", "Emergency contact phone")}</Row>
      </Section>

      {showSensitive && (
        <Section title="Identity & bank (HR only, stored encrypted)" open={false}>
          {sensitiveUnreadable ? (
            <p className="rounded-xl bg-amber-50 px-3 py-3 text-xs font-semibold text-amber-800">These details are stored but can&apos;t be read with the current encryption key. They are kept unchanged. Ask your administrator to restore the original DATA_KEY.</p>
          ) : <SensitiveWatch />}
          {e && <input type="hidden" name="sensitiveVersion" value={sensitiveVersion} />}
          {/* Saved details are masked until "Show and edit" (ZP-27); a new employee or an empty record has nothing to mask. */}
          {e && !sensitiveUnreadable && sensitive && Object.values(sensitive).some(Boolean) ? (
            <SensitiveInputs userId={e.id} fields={SENSITIVE_FIELDS} masked={Object.fromEntries(SENSITIVE_FIELDS.map(([k]) => [k, mask(sensitive[k])]))} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {SENSITIVE_FIELDS.map(([k, label]) => (
                <Field key={k} label={label}><input name={k} className="input font-mono" autoComplete="off" defaultValue={sensitive?.[k] ?? ""} readOnly={sensitiveUnreadable} /></Field>
              ))}
            </div>
          )}
          <p className="text-xs text-muted">Visible only to HR admins. Every view is recorded in the activity log.</p>
        </Section>
      )}

      <Section title="Sign-in">
        {!e && <Check name="invite" label="Send an invitation link instead of setting a password" />}
        <Field label={e ? "Reset password (optional)" : "Initial password"} hint={e ? "At least 8 characters. They can sign in with it at once and change it later in My profile → Change password." : "At least 8 characters. They sign in with their work email and this password at once, and can change it later in My profile → Change password. Leave empty when sending an invitation."}><input type="password" name="password" className="input" autoComplete="new-password" /></Field>
        {!e && <Check name="startOnboarding" label="Start onboarding (checklist, forms, HR partner)" defaultChecked />}
      </Section>
    </div>
  );
}
