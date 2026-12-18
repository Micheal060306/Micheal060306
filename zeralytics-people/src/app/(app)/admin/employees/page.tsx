import Link from "next/link";
import { Pencil, UserPlus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { upsertEmployee } from "@/app/actions/admin";
import { EmployeeFields } from "@/components/employee-fields";
import { FormModal } from "@/components/request-bits";
import { Avatar, Badge, Card, PageHeader } from "@/components/ui";

export default async function Employees({ searchParams }: { searchParams: Promise<{ q?: string; dept?: string; status?: string; new?: string }> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = sp.q?.trim();
  const [users, depts, locations, shifts, all] = await Promise.all([
    db.user.findMany({
      where: { ...(sp.status === "inactive" ? { active: false } : sp.status === "all" ? {} : { active: true }), ...(sp.dept ? { departmentId: sp.dept } : {}), ...(q ? { OR: [{ name: { contains: q } }, { empCode: { contains: q } }, { email: { contains: q } }] } : {}) },
      include: { department: true, manager: true, location: true, shift: true }, orderBy: { empCode: "asc" },
    }),
    db.department.findMany({ orderBy: { name: "asc" } }), db.location.findMany({ orderBy: { name: "asc" } }), db.shift.findMany({ orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const opts = { depts, locations, shifts, managers: all, canSuper: me.role === "SUPER_ADMIN" };
  return (
    <div>
      <PageHeader title="Employees" subtitle={`${users.length} shown`}
        actions={<FormModal label="Add employee" title="Add employee" action={upsertEmployee} icon={<UserPlus size={16} />} initiallyOpen={sp.new === "1"} submitLabel="Save" wide><EmployeeFields {...opts} /></FormModal>} />
      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <label className="flex-1"><span className="label">Search</span><input name="q" defaultValue={q} className="input" placeholder="Name, ID or email" /></label>
        <label><span className="label">Department</span><select name="dept" defaultValue={sp.dept ?? ""} className="input w-48"><option value="">All</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label><span className="label">Status</span><select name="status" defaultValue={sp.status ?? ""} className="input w-36"><option value="">Active</option><option value="inactive">Inactive</option><option value="all">All</option></select></label>
        <button className="btn-primary">Filter</button>
      </form>
      <Card pad={false}>
        <div className="overflow-x-auto"><table className="table"><thead><tr><th>Employee</th><th>Department</th><th>Manager</th><th>Location / shift</th><th>Joined</th><th>Role</th><th /></tr></thead><tbody>
          {users.map((u) => (
            <tr key={u.id} className={u.active ? "" : "opacity-60"}>
              <td><Link href={`/profile?id=${u.id}`} className="flex items-center gap-3"><Avatar name={u.name} photo={u.photo} size={32} /><div><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.empCode} · {u.designation}</div></div></Link></td>
              <td>{u.department?.name ?? "—"}</td><td className="text-muted">{u.manager?.name ?? "—"}</td>
              <td className="text-muted">{u.location?.name ?? "—"}<div className="text-xs">{u.shift?.name ?? "General"}</div></td>
              <td className="text-muted">{fmtDate(dateKey(u.joinDate))}</td>
              <td><Badge tone={u.role.includes("ADMIN") ? "brand" : u.role === "MANAGER" ? "blue" : "gray"}>{u.role.replace("_", " ").toLowerCase()}</Badge>{!u.active && <Badge tone="red">inactive</Badge>}</td>
              <td><FormModal label="" title={`Edit ${u.name}`} action={upsertEmployee} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save" wide><EmployeeFields e={u} {...opts} /></FormModal></td>
            </tr>
          ))}
        </tbody></table></div>
      </Card>
    </div>
  );
}
