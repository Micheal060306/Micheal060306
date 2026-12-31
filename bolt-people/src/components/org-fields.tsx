import { Check, Field, Row } from "./fields";

export const SAT: Record<string, string> = { FULL: "Working day", HALF: "0.5 weekend (half day)", OFF: "Off", ALT: "2nd & 4th Saturday off" };

type Sh = { id?: string; name?: string; start?: string; end?: string; graceMinutes?: number; halfDayMinutes?: number; saturday?: string; satEnd?: string; sundayOff?: boolean };
export function ShiftFields({ s = {} }: { s?: Sh }) {
  return (
    <>
      {s.id && <input type="hidden" name="id" value={s.id} />}
      <Field label="Shift name"><input name="name" className="input" required defaultValue={s.name} /></Field>
      <Row><Field label="Start"><input type="time" name="start" className="input" required defaultValue={s.start ?? "10:00"} /></Field><Field label="End"><input type="time" name="end" className="input" required defaultValue={s.end ?? "19:00"} /></Field></Row>
      <Row><Field label="Late after (grace minutes)"><input type="number" min="0" name="graceMinutes" className="input" defaultValue={s.graceMinutes ?? 15} /></Field>
        <Field label="Half day below (minutes worked)" hint="Used only when “strict working hours” is off in Settings → Attendance."><input type="number" min="0" name="halfDayMinutes" className="input" defaultValue={s.halfDayMinutes ?? 270} /></Field></Row>
      <Row><Field label="Saturday"><select name="saturday" className="input" defaultValue={s.saturday ?? "FULL"}>{Object.entries(SAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Saturday ends at (optional)" hint="For shorter Saturdays, e.g. 15:00. Empty = same as weekdays."><input type="time" name="satEnd" className="input" defaultValue={s.satEnd ?? (s.id ? "" : "15:00")} /></Field></Row>
      <Check name="sundayOff" label="Sunday is a weekly off" defaultChecked={s.sundayOff ?? true} />
    </>
  );
}
type Lo = { id?: string; name?: string; state?: string; address?: string; lat?: number | null; lng?: number | null };
export function LocationFields({ l = {} }: { l?: Lo }) {
  return (
    <>
      {l.id && <input type="hidden" name="id" value={l.id} />}
      <Row><Field label="Location name"><input name="name" className="input" required defaultValue={l.name} /></Field><Field label="State"><input name="state" className="input" defaultValue={l.state ?? "Tamil Nadu"} /></Field></Row>
      <Field label="Address"><textarea name="address" className="input" defaultValue={l.address} /></Field>
      <Row><Field label="Latitude (optional)"><input name="lat" className="input" defaultValue={l.lat ?? ""} /></Field><Field label="Longitude (optional)"><input name="lng" className="input" defaultValue={l.lng ?? ""} /></Field></Row>
      <p className="text-xs text-muted">Coordinates only show distance on check-ins for reference. Nothing is blocked or flagged.</p>
    </>
  );
}
type De = { id?: string; name?: string; email?: string; headId?: string | null; parentId?: string | null; color?: string };
const DEPT_COLORS = ["#FF7F00", "#0EA5E9", "#10B981", "#EC4899", "#EAB308", "#6366F1", "#EF4444", "#14B8A6"];
export function DeptFields({ d = {}, users, depts }: { d?: De; users: { id: string; name: string }[]; depts: { id: string; name: string }[] }) {
  return (
    <>
      {d.id && <input type="hidden" name="id" value={d.id} />}
      <Row><Field label="Department name"><input name="name" className="input" required defaultValue={d.name} /></Field><Field label="Mail alias"><input type="email" name="email" className="input" defaultValue={d.email} /></Field></Row>
      <Row>
        <Field label="Department head"><select name="headId" className="input" defaultValue={d.headId ?? ""}><option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
        <Field label="Parent department"><select name="parentId" className="input" defaultValue={d.parentId ?? ""}><option value="">—</option>{depts.filter((x) => x.id !== d.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      </Row>
      <Field label="Colour" hint="Shown on work items and time logs. Employees in a Sales department check in without adding work."><input type="color" name="color" className="input h-11 p-1" defaultValue={d.color ?? DEPT_COLORS[depts.length % DEPT_COLORS.length]} /></Field>
    </>
  );
}

