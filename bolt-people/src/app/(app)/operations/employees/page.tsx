import Link from "next/link";
import { Pencil, UserPlus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { upsertEmployee } from "@/app/actions/admin";
import { importEmployees } from "@/app/actions/ops";
import { DataTable } from "@/components/data-table";
import { EmployeeFields } from "@/components/employee-fields";
import { ImportButton } from "@/components/import-form";
import { FormModal } from "@/components/request-bits";
import { Avatar, Badge, PageHeader, Segmented } from "@/components/ui";

const VIEWS = { active: "Active", inactive: "Exited", invited: "Invited", all: "All" } as const;

export default async function Employees({ searchParams }: { searchParams: Promise<{ view?: string; new?: string }> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const view = (sp.view && sp.view in VIEWS ? sp.view : "active") as keyof typeof VIEWS;
  const where = view === "inactive" ? { active: false } : view === "invited" ? { loginStatus: "INVITED" } : view === "all" ? {} : { active: true };
  const [users, depts, locations, shifts, all, designations] = await Promise.all([
    db.user.findMany({ where, include: { department: true, manager: true, location: true, shift: true }, orderBy: { empCode: "asc" } }),
    db.department.findMany({ orderBy: { name: "asc" } }), db.location.findMany({ orderBy: { name: "asc" } }), db.shift.findMany({ orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.designation.findMany({ orderBy: [{ level: "asc" }, { name: "asc" }] }),
  ]);
  const opts = { depts, locations, shifts, managers: all, designations, canSuper: me.role === "SUPER_ADMIN" };
  const rows = users.map((u) => ({
    id: u.id,
    values: {
      empCode: u.empCode, name: u.name, email: u.email, designation: u.designation, department: u.department?.name ?? "", manager: u.manager?.name ?? "",
      location: u.location?.name ?? "", shift: u.shift?.name ?? "General", joined: dateKey(u.joinDate), type: u.employeeType, role: u.role,
      phone: u.phone, status: u.active ? "Active" : "Exited", login: u.loginStatus, onboarding: u.onboardingStatus,
    },
    cells: {
      name: <Link href={`/operations/employees/${u.id}`} className="flex items-center gap-3"><Avatar name={u.name} photo={u.photo} size={32} /><div><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.designation}</div></div></Link>,
      joined: fmtDate(dateKey(u.joinDate)),
      role: <Badge tone={u.role.includes("ADMIN") ? "brand" : u.role === "MANAGER" ? "blue" : "gray"}>{u.role.replace("_", " ").toLowerCase()}</Badge>,
      status: <Badge tone={u.active ? "green" : "red"}>{u.active ? "Active" : "Exited"}</Badge>,
      login: <Badge tone={u.loginStatus === "ENABLED" ? "green" : u.loginStatus === "INVITED" ? "sun" : "red"}>{u.loginStatus.toLowerCase()}</Badge>,
      onboarding: u.onboardingStatus === "COMPLETED" ? "Completed" : <Badge tone="sun">{u.onboardingStatus.replace("_", " ").toLowerCase()}</Badge>,
      actions: <Link href={`/operations/employees/${u.id}`} className="btn-ghost btn-sm" aria-label={`Edit ${u.name}`}><Pencil size={13} /></Link>,
    },
  }));
  return (
    <div>
      <PageHeader title="Employees" subtitle={`${users.length} ${VIEWS[view].toLowerCase()} record(s)`}
        actions={<Segmented active={VIEWS[view]} items={Object.entries(VIEWS).map(([k, l]) => ({ label: l, href: `?view=${k}` }))} />} />
      <DataTable id="ops-employees" exportName="employees" logged rows={rows}
        columns={[
          { key: "empCode", label: "Employee ID" }, { key: "name", label: "Name" }, { key: "email", label: "Email", hidden: true }, { key: "department", label: "Department" },
          { key: "manager", label: "Reporting to" }, { key: "location", label: "Location", hidden: true }, { key: "shift", label: "Shift", hidden: true },
          { key: "joined", label: "Joined" }, { key: "type", label: "Type", hidden: true }, { key: "phone", label: "Mobile", hidden: true },
          { key: "role", label: "Role" }, { key: "status", label: "Status" }, { key: "login", label: "Sign-in", hidden: true }, { key: "onboarding", label: "Onboarding", hidden: true },
          { key: "actions", label: "" },
        ]}
        toolbar={<>
          <ImportButton title="Import employees" action={importEmployees}
            columns={["Employee ID", "First Name", "Last Name", "Email", "Designation", "Department", "Role", "Employment Type", "Date of Joining", "Reporting Manager Email", "Mobile", "Gender", "Date of Birth"]}
            sample="BOLT-100,Ravi,Kumar,ravi@boltacademy.in,Developer,Engineering,EMPLOYEE,PERMANENT,2026-01-05,manager@boltacademy.in,9876543210,Male,1998-04-12" />
          <FormModal label="Add employee" title="Add employee" action={upsertEmployee} className="btn-primary btn-sm" icon={<UserPlus size={14} />} initiallyOpen={sp.new === "1"} submitLabel="Save" wide>
            <EmployeeFields {...opts} />
          </FormModal>
        </>} />
    </div>
  );
}
