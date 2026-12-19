import { Link2, Trash2, UserPlus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/time";
import { addCandidate, convertCandidate, deleteCandidate } from "@/app/actions/ops";
import { CopyLink } from "@/components/copy-link";
import { DataTable } from "@/components/data-table";
import { Field, Row } from "@/components/fields";
import { ActionButton, FormModal } from "@/components/request-bits";
import { Badge, PageHeader } from "@/components/ui";

export default async function Candidates() {
  await requireAdmin();
  const [list, depts, managers, designations, last] = await Promise.all([
    db.candidate.findMany({ orderBy: { createdAt: "desc" } }),
    db.department.findMany({ orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true, role: { not: "EMPLOYEE" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.designation.findMany({ orderBy: { name: "asc" } }),
    db.user.findFirst({ orderBy: { empCode: "desc" }, select: { empCode: true } }),
  ]);
  const nextCode = last?.empCode.replace(/\d+$/, (n) => String(Number(n) + 1).padStart(n.length, "0")) ?? "";
  const dname = (id: string | null) => depts.find((d) => d.id === id)?.name ?? "";
  return (
    <div>
      <PageHeader title="Candidates" subtitle="Pre-onboarding: send a portal link, the candidate fills their details, then convert them to an employee." />
      <DataTable id="ops-candidates" exportName="candidates" logged empty="No candidates yet."
        columns={[{ key: "name", label: "Candidate" }, { key: "email", label: "Email" }, { key: "designation", label: "Designation" }, { key: "department", label: "Department" }, { key: "joinDate", label: "Joining" }, { key: "status", label: "Status" }, { key: "actions", label: "" }]}
        rows={list.map((c) => ({
          id: c.id,
          values: { name: `${c.firstName} ${c.lastName}`, email: c.email, designation: c.designation, department: dname(c.departmentId), joinDate: c.joinDate, status: c.status },
          cells: {
            name: <span className="font-medium">{c.firstName} {c.lastName}</span>, joinDate: c.joinDate ? fmtDate(c.joinDate) : "—",
            status: <Badge tone={c.status === "CONVERTED" ? "green" : c.status === "SUBMITTED" ? "brand" : "sun"}>{c.status.toLowerCase()}</Badge>,
            actions: <div className="flex justify-end gap-1">
              {c.status !== "CONVERTED" && <CopyLink path={`/candidate/${c.token}`} label="Portal link" icon={<Link2 size={13} />} />}
              {c.status === "SUBMITTED" && <FormModal label="Convert" title={`Convert ${c.firstName} to employee`} action={convertCandidate} className="btn-primary btn-sm" submitLabel="Convert">
                <input type="hidden" name="id" value={c.id} />
                <Row><Field label="Employee ID"><input name="empCode" className="input" required defaultValue={nextCode} /></Field>
                  <Field label="Reporting manager"><select name="managerId" className="input"><option value="">—</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field></Row>
                <Field label="Initial password" hint="At least 8 characters. Share it privately."><input type="password" name="password" className="input" required minLength={8} autoComplete="new-password" /></Field>
                <p className="text-xs text-muted">Their identity and bank details move to the employee profile, encrypted. Onboarding starts automatically.</p>
              </FormModal>}
              {c.status !== "CONVERTED" && <ActionButton action={deleteCandidate.bind(null, c.id)} label="" icon={<Trash2 size={13} />} confirmText={`Delete ${c.firstName}'s candidate record?`} />}
            </div>,
          },
        }))}
        toolbar={<FormModal label="Add candidate" title="Add candidate" action={addCandidate} className="btn-primary btn-sm" icon={<UserPlus size={14} />} submitLabel="Add">
          <Row><Field label="First name"><input name="firstName" className="input" required /></Field><Field label="Last name"><input name="lastName" className="input" /></Field></Row>
          <Row><Field label="Personal email"><input type="email" name="email" className="input" required /></Field><Field label="Official email (after joining)"><input type="email" name="officialEmail" className="input" /></Field></Row>
          <Row><Field label="Department"><select name="departmentId" className="input"><option value="">—</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
            <Field label="Designation"><input name="designation" list="cand-designations" className="input" /><datalist id="cand-designations">{designations.map((d) => <option key={d.id} value={d.name} />)}</datalist></Field></Row>
          <Field label="Joining date"><input type="date" name="joinDate" className="input" /></Field>
        </FormModal>} />
    </div>
  );
}
