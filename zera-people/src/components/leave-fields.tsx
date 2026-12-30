"use client";
import { useState } from "react";
import { Field, Row } from "./fields";

type T = { id: string; name: string; available: number; restricted?: boolean; note?: string };
export type RhDate = { date: string; name: string; label: string };

export function LeaveFields({ types, today, rhDates = [], initialRh, minDate, maxDate }: { types: T[]; today: string; rhDates?: RhDate[]; initialRh?: string; minDate?: string; maxDate?: string }) {
  const [session, setSession] = useState("FULL");
  const [from, setFrom] = useState(today);
  const [typeId, setTypeId] = useState((initialRh && types.find((t) => t.restricted)?.id) || types[0]?.id || "");
  const type = types.find((t) => t.id === typeId);
  const restricted = !!type?.restricted;
  return (
    <>
      <Field label="Leave type">
        <select name="leaveTypeId" className="input" required value={typeId} onChange={(e) => setTypeId(e.target.value)}>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}{Number.isFinite(t.available) ? ` — ${t.available} ${t.restricted ? "left" : "day(s) available"}${t.note ? ` (${t.note})` : ""}` : t.note ? ` — ${t.note}` : ""}</option>)}
        </select>
      </Field>
      {restricted ? (
        <>
          <Field label="Restricted holiday">
            {rhDates.length ? (
              <select name="fromDate" className="input" required defaultValue={rhDates.some((d) => d.date === initialRh) ? initialRh : ""}>
                <option value="" disabled>Choose a holiday</option>
                {rhDates.map((d) => <option key={d.date + d.name} value={d.date}>{d.label} · {d.name}</option>)}
              </select>
            ) : <p className="rounded-xl bg-canvas px-3 py-2.5 text-sm text-muted">No upcoming restricted holidays in the calendar.</p>}
          </Field>
          <input type="hidden" name="session" value="FULL" />
          <p className="text-xs text-muted">Restricted holidays are optional days off. You get 2 for January–June and 2 for July–December; unused ones lapse at the end of each half.</p>
        </>
      ) : (
        <>
          <Row>
            <Field label="From"><input type="date" name="fromDate" className="input" required value={from} min={minDate} max={maxDate} onChange={(e) => setFrom(e.target.value)} /></Field>
            {session === "FULL" ? <Field label="To"><input type="date" name="toDate" className="input" required defaultValue={today} min={from} max={maxDate} /></Field> : <div />}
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
        </>
      )}
      <Field label="Reason"><textarea name="reason" className="input" required maxLength={500} /></Field>
      {!restricted && <p className="text-xs text-muted">Weekly offs and holidays inside the range aren&apos;t counted. A half-day Saturday counts as 0.5. Leave for a later quarter can use the leave that will be credited by then.</p>}
    </>
  );
}
