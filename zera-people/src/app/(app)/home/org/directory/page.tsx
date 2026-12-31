import { Building2, Mail } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PeopleGrid } from "@/components/people-grid";
import { Card, PageHeader } from "@/components/ui";

export default async function Directory({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  await requireUser();
  const sel = (await searchParams).d;
  const depts = await db.department.findMany({ include: { _count: { select: { users: { where: { active: true } } } } }, orderBy: { name: "asc" } });
  const heads = await db.user.findMany({ where: { id: { in: depts.map((d) => d.headId).filter(Boolean) as string[] } }, select: { id: true, name: true } });
  const roots = depts.filter((d) => !d.parentId || !depts.some((x) => x.id === d.parentId));
  const current = depts.find((d) => d.id === sel) ?? depts[0];
  const members = current ? await db.user.findMany({ where: { active: true, departmentId: current.id }, include: { location: true }, orderBy: { name: "asc" } }) : [];
  const Item = ({ d, depth }: { d: (typeof depts)[number]; depth: number }) => (
    <>
      <a href={`?d=${d.id}`} style={{ paddingLeft: 12 + depth * 16 }} className={`flex items-center gap-2 rounded-lg py-2 pr-3 text-sm ${current?.id === d.id ? "bg-brand-50 font-semibold text-brand-600" : "text-ink/80 hover:bg-canvas"}`}>
        <Building2 size={14} /> <span className="flex-1">{d.name}</span><span className="text-xs text-muted">{d._count.users}</span>
      </a>
      {depts.filter((c) => c.parentId === d.id).map((c) => <Item key={c.id} d={c} depth={depth + 1} />)}
    </>
  );
  return (
    <div>
      <PageHeader title="Department Directory" subtitle="Browse departments and the people in them." />
      <div className="grid gap-5 md:grid-cols-[260px_1fr]">
        <Card pad={false}><nav className="p-2" aria-label="Departments">{roots.map((d) => <Item key={d.id} d={d} depth={0} />)}</nav></Card>
        <div className="space-y-4">
          {current && (
            <div className="card flex flex-wrap items-center gap-4 p-5">
              <div className="flex-1"><div className="font-display text-lg font-bold">{current.name}</div>
                <div className="text-sm text-muted">Head: {heads.find((h) => h.id === current.headId)?.name ?? "—"} · {current._count.users} members</div></div>
              {current.email && <a href={`mailto:${current.email}`} className="btn-ghost btn-sm"><Mail size={14} />{current.email}</a>}
            </div>
          )}
          <PeopleGrid people={members.map((m) => ({ ...m, location: m.location?.name }))} />
        </div>
      </div>
    </div>
  );
}
