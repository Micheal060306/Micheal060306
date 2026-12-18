import { dateKey } from "@/lib/time";
import { Check, Field, Row } from "./fields";

type O = { id: string; name: string };
export type Emp = { id: string; empCode: string; name: string; email: string; role: string; designation: string; phone: string; joinDate: Date; employeeType: string; dob: string | null; gender: string; departmentId: string | null; locationId: string | null; shiftId: string | null; managerId: string | null; active: boolean };

export function EmployeeFields({ e, depts, locations, shifts, managers, canSuper }: { e?: Emp; depts: O[]; locations: O[]; shifts: O[]; managers: O[]; canSuper: boolean }) {
  const sel = (name: string, opts: O[], v: string | null | undefined, empty = "—") => (
    <select name={name} className="input" defaultValue={v ?? ""}><option value="">{empty}</option>{opts.filter((o) => o.id !== e?.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
  );
  return (
    <>
      {e && <input type="hidden" name="id" value={e.id} />}
      <Row><Field label="Employee ID"><input name="empCode" className="input" required defaultValue={e?.empCode} /></Field><Field label="Full name"><input name="name" className="input" required defaultValue={e?.name} /></Field></Row>
      <Row><Field label="Work email"><input type="email" name="email" className="input" required defaultValue={e?.email} /></Field><Field label="Mobile"><input name="phone" className="input" defaultValue={e?.phone} /></Field></Row>
      <Row><Field label="Designation"><input name="designation" className="input" defaultValue={e?.designation} /></Field>
        <Field label="Role"><select name="role" className="input" defaultValue={e?.role ?? "EMPLOYEE"}><option value="EMPLOYEE">Employee</option><option value="MANAGER">Manager</option><option value="ADMIN">HR admin</option>{canSuper && <option value="SUPER_ADMIN">Super admin</option>}</select></Field></Row>
      <Row><Field label="Department">{sel("departmentId", depts, e?.departmentId)}</Field><Field label="Reporting manager">{sel("managerId", managers, e?.managerId)}</Field></Row>
      <Row><Field label="Work location">{sel("locationId", locations, e?.locationId)}</Field><Field label="Shift">{sel("shiftId", shifts, e?.shiftId, "Default (General)")}</Field></Row>
      <Row><Field label="Date of joining"><input type="date" name="joinDate" className="input" required defaultValue={e ? dateKey(e.joinDate) : dateKey()} /></Field>
        <Field label="Employee type"><select name="employeeType" className="input" defaultValue={e?.employeeType ?? "PERMANENT"}><option value="PERMANENT">Permanent</option><option value="INTERN">Intern</option><option value="CONTRACT">Contract</option></select></Field></Row>
      <Row><Field label="Date of birth"><input type="date" name="dob" className="input" defaultValue={e?.dob ?? ""} /></Field>
        <Field label="Gender"><select name="gender" className="input" defaultValue={e?.gender ?? ""}><option value="">—</option><option>Female</option><option>Male</option><option>Other</option></select></Field></Row>
      <Field label={e ? "Reset password (optional)" : "Initial password"} hint="At least 8 characters. Share it privately; ask them to change it."><input type="password" name="password" className="input" autoComplete="new-password" minLength={e ? undefined : 8} required={!e} /></Field>
      {e && <Check name="active" label="Active (can sign in)" defaultChecked={e.active} />}
    </>
  );
}
