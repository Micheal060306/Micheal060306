"use client";
import { useState } from "react";
import { Check as CheckIcon } from "lucide-react";
import type { LeavePolicy } from "@/lib/policy";
import { saveLeavePolicy } from "@/app/actions/ops";
import { ActionForm, Submit } from "./action-form";
import { Check, Field, Row } from "./fields";
import { cx } from "./ui";

type O = { id: string; name: string };
export type WizardType = { id?: string; name: string; code: string; color: string; unit: string; description: string; validFrom: string; validTo: string; paid: boolean; quarterlyCredit: number; halfYearlyCredit: number; maxBalance: number; carryForward: boolean; isCompOff: boolean; restrictedOnly: boolean; active: boolean };
const STEPS = ["Details", "Entitlement", "Applicability", "Restrictions"];

function Multi({ name, options, selected, hint }: { name: string; options: O[]; selected: string[]; hint: string }) {
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.id} className="cursor-pointer">
            <input type="checkbox" name={name} value={o.id} defaultChecked={selected.includes(o.id)} className="peer sr-only" />
            <span className="inline-block rounded-full border border-line px-3 py-1 text-sm peer-checked:border-brand-400 peer-checked:bg-brand-50 peer-checked:font-semibold peer-checked:text-brand-700 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300">{o.name}</span>
          </label>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
}

/** The 4-step leave policy wizard: every step stays in one form so “Save” sends them all. */
export function PolicyWizard({ t, p, depts, people }: { t: WizardType; p: LeavePolicy; depts: O[]; people: O[] }) {
  const [step, setStep] = useState(0);
  const show = (i: number) => cx("space-y-4", step !== i && "hidden");
  return (
    <ActionForm action={saveLeavePolicy} className="card p-5 sm:p-6">
      {t.id && <input type="hidden" name="id" value={t.id} />}
      <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" onClick={() => setStep(i)} aria-current={step === i ? "step" : undefined} className="flex w-full flex-col items-center gap-1.5 text-xs font-semibold sm:flex-row sm:text-sm">
              <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2", step === i ? "border-brand-500 bg-brand-500 text-onbrand" : i < step ? "border-brand-500 text-brand-600" : "border-line text-muted")}>{i < step ? <CheckIcon size={14} /> : i + 1}</span>
              <span className={step === i ? "text-ink" : "text-muted"}>{s}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className={show(0)}>
        <Row><Field label="Leave type name"><input name="name" className="input" required defaultValue={t.name} /></Field><Field label="Code"><input name="code" className="input uppercase" required maxLength={6} defaultValue={t.code} /></Field></Row>
        <Field label="Type"><select name="paid" className="input" defaultValue={t.paid ? "PAID" : "UNPAID"}><option value="PAID">Paid</option><option value="UNPAID">Unpaid (loss of pay)</option></select></Field>
        <Row><Field label="Valid from (optional)"><input type="date" name="validFrom" className="input" defaultValue={t.validFrom} /></Field><Field label="Valid to (optional)"><input type="date" name="validTo" className="input" defaultValue={t.validTo} /></Field></Row>
        <Row><Field label="Colour"><input type="color" name="color" className="input h-11 p-1" defaultValue={t.color} /></Field>
          <Field label="Status"><select name="active" className="input" defaultValue={t.active ? "on" : "off"}><option value="on">Active</option><option value="off">Inactive</option></select></Field></Row>
        <Field label="Description"><textarea name="description" rows={2} className="input" defaultValue={t.description} /></Field>
        <Field label="Kind of leave" hint="Restricted holiday: can only be taken on a date marked “Restricted” in Holidays, one full day at a time.">
          <select name="kind" className="input" defaultValue={t.restrictedOnly ? "RESTRICTED" : t.isCompOff ? "COMP_OFF" : p.eventBased ? "EVENT" : "STANDARD"}>
            <option value="STANDARD">Standard leave</option><option value="EVENT">Per occasion (e.g. marriage, bereavement): days per occasion, no balance</option><option value="COMP_OFF">Comp-off (balance comes from approved comp-off requests)</option><option value="RESTRICTED">Restricted holiday (optional holidays)</option>
          </select>
        </Field>
      </div>

      <div className={show(1)}>
        <Row><Field label="Entitlement per year (days)" hint="Split equally across the credit periods."><input type="number" step="0.5" min="0" name="perYear" className="input" defaultValue={t.halfYearlyCredit > 0 ? t.halfYearlyCredit * 2 : t.quarterlyCredit * 4} /></Field>
          <Field label="Credited"><select name="frequency" className="input" defaultValue={t.halfYearlyCredit > 0 ? "HALF_YEARLY" : "QUARTERLY"}>
            <option value="QUARTERLY">Every quarter (1 Jan, 1 Apr, 1 Jul, 1 Oct)</option><option value="HALF_YEARLY">Every half-year (1 Jan, 1 Jul)</option></select></Field></Row>
        <Row><Field label="Effective after (months from joining)"><input type="number" min="0" name="effectiveAfterMonths" className="input" defaultValue={p.effectiveAfterMonths} /></Field>
          <Field label="Credits start from (optional)" hint="For a policy that starts on a set date. No credits before it."><input type="date" name="creditFrom" className="input" defaultValue={p.creditFrom} /></Field></Row>
        <Row><Field label="Maximum balance (0 = no cap)"><input type="number" step="0.5" min="0" name="maxBalance" className="input" defaultValue={t.maxBalance} /></Field>
          <Field label="Carry forward at most (days, 0 = no extra cap)"><input type="number" min="0" name="resetCarryMax" className="input" defaultValue={p.resetCarryMax} /></Field></Row>
        <div className="flex flex-wrap gap-5">
          <Check name="carryForward" label="Carry forward unused balance to next year" defaultChecked={t.carryForward} />
          <Check name="prorate" label="Pro rata for the joining quarter (by days left in the quarter)" defaultChecked={p.prorate} />
          <span className="w-full" />
          <Row><Field label="Per-occasion leave: how many times (0 = no limit)"><input type="number" min="0" name="eventLimit" className="input" defaultValue={p.eventLimit} /></Field>
            <Field label="Counted"><select name="eventScope" className="input" defaultValue={p.eventScope}><option value="SERVICE">During the whole employment</option><option value="YEAR">Per calendar year</option></select></Field></Row>
          <Check name="halfCarry" label="Restricted holidays: unused Jan–Jun days carry into Jul–Dec (otherwise they lapse on 30 June)" defaultChecked={p.halfCarry} />
        </div>
      </div>

      <div className={show(2)}>
        <div><span className="label">Departments</span><Multi name="departments" options={depts} selected={p.departments} hint="None selected = every department." /></div>
        <div><span className="label">Employment types</span><Multi name="employmentTypes" options={[{ id: "PERMANENT", name: "Permanent" }, { id: "INTERN", name: "Intern" }, { id: "CONTRACT", name: "Contract" }]} selected={p.employmentTypes} hint="None selected = everyone." /></div>
        <div><span className="label">Gender</span><Multi name="genders" options={[{ id: "Female", name: "Female" }, { id: "Male", name: "Male" }, { id: "Other", name: "Other" }]} selected={p.genders} hint="None selected = everyone (e.g. pick Female for maternity leave)." /></div>
        <Field label="Exceptions (these employees don't get this leave)" hint="Hold Ctrl / ⌘ to pick several.">
          <select name="exceptUserIds" multiple defaultValue={p.exceptUserIds} className="input h-32">{people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        </Field>
      </div>

      <div className={show(3)}>
        <Row><Field label="When the balance runs out"><select name="exceed" className="input" defaultValue={p.exceed}><option value="BLOCK">Don&apos;t allow the request</option><option value="ALLOW">Allow (balance goes negative / LOP)</option></select></Field>
          <Field label="Notice: apply at least (days ahead)"><input type="number" min="0" name="noticeDays" className="input" defaultValue={p.noticeDays} /></Field></Row>
        <Row><Field label="Past dates allowed up to (days, −1 = any)"><input type="number" min="-1" name="pastDays" className="input" defaultValue={p.pastDays} /></Field>
          <Field label="Future dates allowed up to (days, −1 = any)"><input type="number" min="-1" name="futureDays" className="input" defaultValue={p.futureDays} /></Field></Row>
        <Row><Field label="Minimum per request (days)"><input type="number" step="0.5" min="0" name="minPerRequest" className="input" defaultValue={p.minPerRequest} /></Field>
          <Field label="Maximum per request (days, 0 = no limit)" hint="For per-occasion leave this is the days allowed each time."><input type="number" step="0.5" min="0" name="maxPerRequest" className="input" defaultValue={p.maxPerRequest} /></Field></Row>
        <div className="flex flex-col gap-3">
          <Check name="allowHalfDay" label="Allow half-day requests" defaultChecked={p.allowHalfDay} />
          <Check name="sandwich" label="Sandwich rule: count weekly offs and holidays inside the leave" defaultChecked={p.sandwich} />
          <Check name="adminOnly" label="Only HR can apply this leave (on the employee's behalf)" defaultChecked={p.adminOnly} />
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-2 border-t border-line pt-4">
        <button type="button" className="btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        <div className="flex gap-2">
          {step < STEPS.length - 1 && <button type="button" className="btn-ghost" onClick={() => setStep(step + 1)}>Next</button>}
          <Submit>Save policy</Submit>
        </div>
      </div>
    </ActionForm>
  );
}
