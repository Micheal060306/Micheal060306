import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { Avatar, Badge, Card, PageHeader } from "@/components/ui";
import { EmployeeForm } from "./form";

export default async function Employees({ searchParams }: { searchParams: Promise<{ q?: string; edit?: string; new?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const [users, departments, offices, all] = await Promise.all([
    db.user.findMany({
      where: q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }, { empCode: { contains: q } }] } : {},
      include: { department: true, office: true, manager: true }, orderBy: [{ active: "desc" }, { name: "asc" }],
    }),
    db.department.findMany({ orderBy: { name: "asc" } }),
    db.office.findMany({ orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true, role: { in: ["ADMIN", "MANAGER"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const editing = sp.edit ? users.find((u) => u.id === sp.edit) ?? (await db.user.findUnique({ where: { id: sp.edit } })) : null;
  const showForm = !!editing || sp.new === "1";

  return (
    <div>
      <PageHeader title="Employees" subtitle={`${users.filter((u) => u.active).length} active · ${users.length} total`}
        actions={<Link href="?new=1" className="btn-primary"><Plus size={16} /> Add employee</Link>} />
      {showForm && (
        <Card className="mb-6" title={editing ? `Edit · ${editing.name}` : "New employee"} action={<Link href="/admin/employees" className="text-sm text-muted hover:text-ink">Close</Link>}>
          <EmployeeForm
            key={editing?.id ?? "new"}
            e={editing ? { ...editing, joinDate: dateKey(editing.joinDate) } : null}
            departments={departments} offices={offices.map((o) => ({ id: o.id, name: o.name }))} managers={all.filter((m) => m.id !== editing?.id)}
          />
        </Card>
      )}
      <Card pad={false}>
        <form className="flex items-center gap-2 border-b border-line px-5 py-3">
          <Search size={16} className="text-muted" />
          <input name="q" defaultValue={q} placeholder="Search by name, email or employee ID" className="w-full bg-transparent text-sm outline-none" />
        </form>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Employee</th><th>ID</th><th>Department</th><th>Reports to</th><th>Office</th><th>Joined</th><th>Role</th><th></th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                  <td><div className="flex items-center gap-3"><Avatar name={u.name} size={34} /><div><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.email}</div></div></div></td>
                  <td className="font-mono text-xs">{u.empCode}</td>
                  <td>{u.department?.name ?? "—"}<div className="text-xs text-muted">{u.designation}</div></td>
                  <td>{u.manager?.name ?? "—"}</td>
                  <td>{u.office?.name ?? "—"}{u.allowRemote && <div><Badge tone="sun">Remote OK</Badge></div>}</td>
                  <td className="whitespace-nowrap">{fmtDate(dateKey(u.joinDate))}</td>
                  <td><Badge tone={u.role === "ADMIN" ? "brand" : u.role === "MANAGER" ? "blue" : "gray"}>{u.role}</Badge>{!u.active && <Badge tone="red">Inactive</Badge>}</td>
                  <td><Link href={`?edit=${u.id}`} className="btn-ghost btn-sm">Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
