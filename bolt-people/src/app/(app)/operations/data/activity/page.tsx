import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui";

const PER = 50;
export default async function Audit({ searchParams }: { searchParams: Promise<{ entity?: string; page?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = sp.entity ? { entity: sp.entity } : {};
  const [rows, count, entities] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ["entity"], select: { entity: true }, orderBy: { entity: "asc" } }),
  ]);
  const fmt = (d: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(d);
  const href = (p: number) => `?${new URLSearchParams({ ...(sp.entity ? { entity: sp.entity } : {}), page: String(p) })}`;
  return (
    <div>
      <PageHeader title="Activity log" subtitle={`Who changed what, and when · ${count} entries`}
        actions={<form className="flex gap-2"><select name="entity" defaultValue={sp.entity ?? ""} className="input w-52" aria-label="Record type"><option value="">All records</option>{entities.map((e) => <option key={e.entity}>{e.entity}</option>)}</select><button className="btn-ghost">Filter</button></form>} />
      <Card pad={false}>
        <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Details</th></tr></thead><tbody>
          {rows.map((r) => <tr key={r.id}><td className="whitespace-nowrap text-muted">{fmt(r.createdAt)}</td><td>{r.actorName || "System"}</td><td className="font-medium">{r.action}</td><td>{r.entity}</td><td className="max-w-md truncate text-muted">{r.details}</td></tr>)}
          {rows.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-muted">No entries.</td></tr>}
        </tbody></table></div>
      </Card>
      {count > PER && <div className="mt-4 flex justify-end gap-2">{page > 1 && <a href={href(page - 1)} className="btn-ghost btn-sm">Previous</a>}<span className="px-2 py-1.5 text-xs text-muted">Page {page} of {Math.ceil(count / PER)}</span>{page * PER < count && <a href={href(page + 1)} className="btn-ghost btn-sm">Next</a>}</div>}
    </div>
  );
}
