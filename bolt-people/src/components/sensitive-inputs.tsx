"use client";
import { useState, useTransition } from "react";
import { Eye } from "lucide-react";
import { revealSensitive } from "@/app/actions/ops";
import { Field } from "./fields";


/**
 * Identity & bank inputs on an existing employee (ZP-27): masked by default. "Show and edit" asks the server for the
 * values (HR only, recorded in the activity log) and only then turns the fields into editable inputs. Until then the
 * masked boxes carry no name, so nothing is submitted and the stored values stay exactly as they are.
 */
export function SensitiveInputs({ userId, fields, masked }: { userId: string; fields: readonly (readonly [string, string])[]; masked: Record<string, string> }) {
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [err, setErr] = useState("");
  const [busy, start] = useTransition();
  if (values) return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map(([k, label]) => (
        <Field key={k} label={label}><input name={k} className="input font-mono" autoComplete="off" defaultValue={values[k] ?? ""} /></Field>
      ))}
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(([k, label]) => (
          <Field key={k} label={label}><input className="input font-mono" readOnly value={masked[k] ?? ""} aria-label={`${label} (hidden)`} /></Field>
        ))}
      </div>
      <button type="button" className="btn-ghost btn-sm" disabled={busy}
        onClick={() => start(async () => { const r = await revealSensitive(userId); if ("error" in r) setErr(r.error); else { setErr(""); setValues(r.values); } })}>
        <Eye size={14} /> Show and edit
      </button>
      {err && <p className="text-xs font-semibold text-red-600">{err}</p>}
    </div>
  );
}
