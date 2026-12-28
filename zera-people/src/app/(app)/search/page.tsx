import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { MODULES } from "@/lib/nav";
import { isAdmin } from "@/lib/roles";
import { Avatar, Card, PageHeader } from "@/components/ui";

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireUser();
  const q = ((await searchParams).q ?? "").trim();
  const like = { contains: q };
  const [people, files, anns] = q ? await Promise.all([
    db.user.findMany({ where: { active: true, OR: [{ name: like }, { empCode: like }, { email: like }, { designation: like }] }, include: { department: true }, take: 20 }),
    db.fileDoc.findMany({ where: { OR: [{ title: like }, { fileName: like }], ...(isAdmin(me) ? {} : { AND: [{ OR: [{ scope: "ORG" }, { departmentId: me.departmentId ?? "__none__" }] }] }) }, take: 10 }),
    db.announcement.findMany({ where: { OR: [{ title: like }, { body: like }] }, take: 10 }),
  ]) : [[], [], []];
  const pages = q ? MODULES.filter((m) => !m.adminOnly || isAdmin(me)).flatMap((m) => m.tabs.flatMap((t) => t.subs.map((s) => ({ ...s, module: m.label })))).filter((s) => `${s.module} ${s.label}`.toLowerCase().includes(q.toLowerCase())) : [];
  const none = q && !people.length && !files.length && !anns.length && !pages.length;
  return (
    <div className="space-y-5">
      <PageHeader title={q ? `Results for “${q}”` : "Search"} subtitle="Search people, files, announcements and pages." />
      <form className="card flex gap-2 p-3"><input name="q" defaultValue={q} className="input" placeholder="Name, employee ID, file, page…" autoFocus /><button className="btn-primary">Search</button></form>
      {none && <p className="text-sm text-muted">Nothing matched.</p>}
      {pages.length > 0 && <Card title="Pages"><div className="flex flex-wrap gap-2">{pages.map((p) => <Link key={p.href} href={p.href} className="btn-ghost btn-sm">{p.module} › {p.label}</Link>)}</div></Card>}
      {people.length > 0 && <Card title="People" pad={false}><ul className="divide-y divide-line">{people.map((u) => (
        <li key={u.id}><Link href={`/profile?id=${u.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas"><Avatar name={u.name} photo={u.photo} size={34} /><div className="text-sm"><div className="font-medium">{u.name} <span className="text-muted">· {u.empCode}</span></div><div className="text-xs text-muted">{u.designation}{u.department ? ` · ${u.department.name}` : ""}</div></div></Link></li>
      ))}</ul></Card>}
      {files.length > 0 && <Card title="Files" pad={false}><ul className="divide-y divide-line">{files.map((f) => <li key={f.id}><a href={`/api/files/${f.key}`} target="_blank" rel="noreferrer" className="block px-5 py-3 text-sm hover:bg-canvas">{f.title} <span className="text-muted">· {f.folder}</span></a></li>)}</ul></Card>}
      {anns.length > 0 && <Card title="Announcements" pad={false}><ul className="divide-y divide-line">{anns.map((a) => <li key={a.id}><Link href="/home/org/announcements" className="block px-5 py-3 text-sm hover:bg-canvas">{a.title}</Link></li>)}</ul></Card>}
    </div>
  );
}
