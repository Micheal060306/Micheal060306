import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Avatar, PageHeader } from "@/components/ui";

type N = { id: string; name: string; designation: string; photo: string | null; managerId: string | null; department: { name: string } | null };

function Node({ n, kids, me }: { n: N; kids: Map<string, N[]>; me: string }) {
  const children = kids.get(n.id) ?? [];
  return (
    <li className="relative">
      <div className={`inline-flex min-w-56 items-center gap-3 rounded-2xl border bg-surface px-4 py-3 shadow-sm ${n.id === me ? "border-brand-400 ring-4 ring-brand-100" : "border-line"}`}>
        <Avatar name={n.name} photo={n.photo} size={38} />
        <div className="text-left"><div className="text-sm font-semibold">{n.name}</div><div className="text-xs text-muted">{n.designation}{n.department ? ` · ${n.department.name}` : ""}</div></div>
        {children.length > 0 && <span className="ml-auto rounded-full bg-canvas px-2 py-0.5 text-[10px] font-semibold text-muted">{children.length}</span>}
      </div>
      {children.length > 0 && (
        <ul className="ml-7 mt-3 space-y-3 border-l-2 border-dashed border-line pl-6">
          {children.map((c) => <Node key={c.id} n={c} kids={kids} me={me} />)}
        </ul>
      )}
    </li>
  );
}

export default async function Tree() {
  const me = await requireUser();
  const users: N[] = await db.user.findMany({ where: { active: true }, select: { id: true, name: true, designation: true, photo: true, managerId: true, department: { select: { name: true } } }, orderBy: { name: "asc" } });
  const ids = new Set(users.map((u) => u.id));
  const kids = new Map<string, N[]>();
  for (const u of users) if (u.managerId && ids.has(u.managerId)) kids.set(u.managerId, [...(kids.get(u.managerId) ?? []), u]);
  const roots = users.filter((u) => !u.managerId || !ids.has(u.managerId));
  return (
    <div>
      <PageHeader title="Employee Tree" subtitle="Reporting lines across the organization. You're highlighted." />
      <div className="card overflow-x-auto p-6"><ul className="space-y-4">{roots.map((r) => <Node key={r.id} n={r} kids={kids} me={me.id} />)}</ul></div>
    </div>
  );
}
