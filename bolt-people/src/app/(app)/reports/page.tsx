import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { REPORTS } from "@/lib/reports";
import { isAdmin } from "@/lib/roles";
import { Card, PageHeader } from "@/components/ui";

export default async function Reports() {
  const me = await requireUser();
  const list = REPORTS.filter((r) => !r.adminOnly || isAdmin(me));
  const groups = [...new Set(list.map((r) => r.group))];
  const scope = isAdmin(me) ? "the whole organization" : me.role === "MANAGER" ? "you and your direct reports" : "your own records";
  return (
    <div className="space-y-6">
      <PageHeader title="Reports" subtitle={`Reports cover ${scope}. Every report can be exported to CSV.`} />
      {groups.map((g) => (
        <div key={g}>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">{g}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.filter((r) => r.group === g).map((r) => (
              <Link key={r.key} href={`/reports/${r.key}`}><Card className="h-full transition hover:-translate-y-0.5 hover:shadow-pop">
                <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-500"><BarChart3 size={18} /></span>
                  <div><div className="font-semibold">{r.title}</div><p className="mt-1 text-sm text-muted">{r.description}</p></div></div>
              </Card></Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
