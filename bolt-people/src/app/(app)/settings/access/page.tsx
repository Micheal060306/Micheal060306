import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { changeRole } from "@/app/actions/ops";
import { Field } from "@/components/fields";
import { FormModal } from "@/components/request-bits";
import { Badge, Card, PageHeader } from "@/components/ui";

const ROLES = [["SUPER_ADMIN", "Super admin"], ["ADMIN", "HR admin"], ["MANAGER", "Manager"], ["EMPLOYEE", "Employee"]] as const;
type P = "full" | "edit" | "view" | "team" | "own" | "none";
const MATRIX: [string, P, P, P, P][] = [
  ["Operations console & Settings", "full", "full", "none", "none"],
  ["Employee records (add, edit, import)", "full", "full", "view", "own"],
  ["Identity & bank details (Aadhaar, PAN, UAN, bank)", "full", "edit", "none", "own"],
  ["Approve leave, attendance, timesheets", "full", "full", "team", "none"],
  ["Approve HR letters & resignations", "full", "full", "none", "none"],
  ["Attendance log, selfies & location", "full", "full", "team", "own"],
  ["Leave policies, balances & holidays", "full", "full", "view", "view"],
  ["Reports", "full", "full", "team", "own"],
  ["Grant super admin", "full", "none", "none", "none"],
];
const LABEL: Record<P, [string, "green" | "brand" | "blue" | "gray" | "sun"]> = { full: ["Full", "green"], edit: ["View & edit", "brand"], view: ["View", "blue"], team: ["Their team", "sun"], own: ["Own only", "gray"], none: ["—", "gray"] };

export default async function AccessControl() {
  const me = await requireAdmin();
  const users = await db.user.findMany({ where: { active: true }, select: { id: true, name: true, empCode: true, role: true }, orderBy: { name: "asc" } });
  const count = (r: string) => users.filter((u) => u.role === r).length;
  return (
    <div className="space-y-5">
      <PageHeader title="Roles & permissions" subtitle="Four built-in roles. Change a person's role below; the matrix shows what each role can do."
        actions={<FormModal label="Change a role" title="Change role" action={changeRole} submitLabel="Save">
          <Field label="Employee"><select name="userId" className="input" required><option value="">Choose…</option>{users.filter((u) => u.id !== me.id).map((u) => <option key={u.id} value={u.id}>{u.name} ({u.empCode}) — {u.role.replace("_", " ").toLowerCase()}</option>)}</select></Field>
          <Field label="New role"><select name="role" className="input">{ROLES.filter(([r]) => r !== "SUPER_ADMIN" || me.role === "SUPER_ADMIN").map(([r, l]) => <option key={r} value={r}>{l}</option>)}</select></Field>
        </FormModal>} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {ROLES.map(([r, l]) => <Card key={r}><div className="text-xs font-semibold uppercase tracking-wide text-muted">{l}</div><div className="mt-1 font-display text-2xl font-bold">{count(r)}</div>
          <div className="mt-2 flex flex-wrap gap-1">{users.filter((u) => u.role === r).slice(0, 4).map((u) => <span key={u.id} className="rounded-md bg-canvas px-1.5 py-0.5 text-[11px]">{u.name.split(" ")[0]}</span>)}</div></Card>)}
      </div>
      <Card title="Permission matrix" pad={false}>
        <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Area</th>{ROLES.map(([, l]) => <th key={l}>{l}</th>)}</tr></thead><tbody>
          {MATRIX.map(([area, ...p]) => <tr key={area}><td className="font-medium">{area}</td>{p.map((x, i) => <td key={i}><Badge tone={LABEL[x][1]}>{LABEL[x][0]}</Badge></td>)}</tr>)}
        </tbody></table></div>
        <p className="px-5 py-3 text-xs text-muted">These rules are enforced by the server on every action. Custom roles and per-field permission editing are not available in this version.</p>
      </Card>
    </div>
  );
}
