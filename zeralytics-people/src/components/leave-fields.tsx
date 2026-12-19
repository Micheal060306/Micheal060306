"use client";
import { useState } from "react";
import { Field, Row } from "./fields";

export function LeaveFields({ types, today }: { types: { id: string; name: string; available: number }[]; today: string }) {
  const [session, setSession] = useState("FULL");
  const [from, setFrom] = useState(today);
  return (
    <>
      <Field label="Leave type">
        <select name="leaveTypeId" className="input" required>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}{Number.isFinite(t.available) ? ` — ${t.available} day(s) available` : ""}</option>)}
        </select>
      </Field>
      <Row>
        <Field label="From"><input type="date" name="fromDate" className="input" required value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        {session === "FULL" ? <Field label="To"><input type="date" name="toDate" className="input" required defaultValue={today} min={from} /></Field> : <div />}
      </Row>
      <div role="radiogroup" aria-label="Session">
        <span className="label">Session</span>
        <div className="flex flex-wrap gap-2">
          {[["FULL", "Full day(s)"], ["FIRST_HALF", "First half"], ["SECOND_HALF", "Second half"]].map(([v, l]) => (
            <label key={v} className={`cursor-pointer rounded-xl border px-3 py-2 text-sm ${session === v ? "border-brand-400 bg-brand-50 font-semibold text-brand-700" : "border-line"}`}>
              <input type="radio" name="session" value={v} checked={session === v} onChange={() => setSession(v)} className="sr-only" />{l}
            </label>
          ))}
        </div>
      </div>
      <Field label="Reason"><textarea name="reason" className="input" required maxLength={500} /></Field>
      <p className="text-xs text-muted">Weekly offs and holidays inside the range aren&apos;t counted. A half-day Saturday counts as 0.5.</p>
    </>
  );
}
