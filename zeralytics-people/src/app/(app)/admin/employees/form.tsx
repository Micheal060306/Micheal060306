"use client";
import { useRouter } from "next/navigation";
import { upsertEmployee } from "@/app/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";

type E = { id: string; empCode: string; name: string; email: string; role: string; designation: string; phone: string; joinDate: string; departmentId: string | null; officeId: string | null; managerId: string | null; allowRemote: boolean; active: boolean };
type Opt = { id: string; name: string };

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="label">{label}</span>{children}</label>;
}

export function EmployeeForm({ e, departments, offices, managers }: { e: E | null; departments: Opt[]; offices: Opt[]; managers: Opt[] }) {
  const router = useRouter();
  return (
    <ActionForm action={upsertEmployee} onSuccess={() => !e && router.push("/admin/employees")} className="space-y-4">
      {e && <input type="hidden" name="id" value={e.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <F label="Full name"><input name="name" required defaultValue={e?.name} className="input" /></F>
        <F label="Employee ID"><input name="empCode" required defaultValue={e?.empCode} className="input" placeholder="ZER-012" /></F>
        <F label="Work email"><input name="email" type="email" required defaultValue={e?.email} className="input" /></F>
        <F label="Phone"><input name="phone" defaultValue={e?.phone} className="input" /></F>
        <F label="Designation"><input name="designation" defaultValue={e?.designation} className="input" /></F>
        <F label="Department">
          <select name="departmentId" defaultValue={e?.departmentId ?? ""} className="input"><option value="">—</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        </F>
        <F label="Reports to">
          <select name="managerId" defaultValue={e?.managerId ?? ""} className="input"><option value="">—</option>{managers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        </F>
        <F label="Office / geofence">
          <select name="officeId" defaultValue={e?.officeId ?? ""} className="input"><option value="">No office</option>{offices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        </F>
        <F label="Date of joining"><input name="joinDate" type="date" required defaultValue={e?.joinDate} className="input" /></F>
        <F label="Role">
          <select name="role" defaultValue={e?.role ?? "EMPLOYEE"} className="input"><option value="EMPLOYEE">Employee</option><option value="MANAGER">Manager</option><option value="ADMIN">Admin / HR</option></select>
        </F>
        <F label={e ? "Reset password (optional)" : "Initial password"}><input name="password" type="password" minLength={e ? undefined : 8} required={!e} className="input" autoComplete="new-password" /></F>
      </div>
      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="allowRemote" defaultChecked={e?.allowRemote} className="h-4 w-4 accent-brand-500" /> Allow check-in outside geofence (field / remote staff)</label>
        {e && <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={e.active} className="h-4 w-4 accent-brand-500" /> Active</label>}
      </div>
      <Submit>{e ? "Save changes" : "Add employee"}</Submit>
    </ActionForm>
  );
}
