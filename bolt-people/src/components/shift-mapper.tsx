"use client";
import { useMemo, useState } from "react";
import { mapShift } from "@/app/actions/ops";
import { ActionForm, Submit } from "./action-form";

type P = { id: string; name: string; empCode: string; department: string; shift: string };
/** Pick many employees, choose a shift, apply. */
export function ShiftMapper({ people, shifts }: { people: P[]; shifts: { id: string; label: string }[] }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const list = useMemo(() => people.filter((p) => `${p.name} ${p.empCode} ${p.department} ${p.shift}`.toLowerCase().includes(q.toLowerCase())), [people, q]);
  const allOn = list.length > 0 && list.every((p) => sel.includes(p.id));
  return (
    <ActionForm action={mapShift} onSuccess={() => setSel([])}>
      {sel.map((id) => <input key={id} type="hidden" name="userIds" value={id} />)}
      <div className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-[200px] flex-1"><span className="label">Find employees</span><input value={q} onChange={(e) => setQ(e.target.value)} className="input" placeholder="Name, ID, department or shift" /></label>
        <label><span className="label">Assign shift</span><select name="shiftId" className="input w-56"><option value="">General (default)</option>{shifts.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <Submit>Apply to {sel.length} selected</Submit>
      </div>
      <div className="card relative overflow-x-auto">
        <table className="table"><thead><tr>
          <th className="w-10"><input type="checkbox" aria-label="Select all shown" checked={allOn} onChange={() => setSel(allOn ? sel.filter((id) => !list.some((p) => p.id === id)) : [...new Set([...sel, ...list.map((p) => p.id)])])} className="accent-brand-500" /></th>
          <th>Employee</th><th>Department</th><th>Current shift</th></tr></thead><tbody>
          {list.map((p) => (
            <tr key={p.id} className={sel.includes(p.id) ? "bg-brand-50/50" : ""}>
              <td><input type="checkbox" aria-label={`Select ${p.name}`} checked={sel.includes(p.id)} onChange={() => setSel(sel.includes(p.id) ? sel.filter((x) => x !== p.id) : [...sel, p.id])} className="accent-brand-500" /></td>
              <td><span className="font-medium">{p.name}</span> <span className="text-xs text-muted">{p.empCode}</span></td><td className="text-muted">{p.department || "—"}</td><td>{p.shift}</td>
            </tr>
          ))}
        </tbody></table>
      </div>
    </ActionForm>
  );
}
