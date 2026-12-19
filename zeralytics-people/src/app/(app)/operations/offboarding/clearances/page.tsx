import { CheckCircle2, Circle } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseClearances } from "@/lib/exit";
import { fmtDate } from "@/lib/time";
import { toggleClearance } from "@/app/actions/ops";
import { ActionButton } from "@/components/request-bits";
import { Avatar, Card, Empty, PageHeader } from "@/components/ui";

export default async function Clearances() {
  await requireAdmin();
  const exits = await db.exitRequest.findMany({ where: { status: "APPROVED" }, include: { user: true }, orderBy: { approvedLwd: "asc" } });
  return (
    <div>
      <PageHeader title="Clearances" subtitle="Each department confirms nothing is outstanding (assets returned, dues settled) before the exit can be completed." />
      {!exits.length ? <Card><Empty title="No exits awaiting clearance" /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">
          {exits.map((r) => {
            const list = parseClearances(r.clearances);
            return (
              <Card key={r.id}>
                <div className="mb-3 flex items-center gap-3"><Avatar name={r.user.name} photo={r.user.photo} size={36} />
                  <div className="flex-1"><div className="font-semibold">{r.user.name}</div><div className="text-xs text-muted">Last day {fmtDate(r.approvedLwd || r.requestedLwd)}</div></div>
                  <span className="text-sm font-semibold">{list.filter((c) => c.done).length}/{list.length}</span></div>
                <ul className="space-y-1">{list.map((c, i) => (
                  <li key={c.dept}><ActionButton action={toggleClearance.bind(null, r.id, i)} label={c.dept}
                    icon={c.done ? <CheckCircle2 size={18} className="text-emerald-500" /> : <Circle size={18} className="text-muted" />}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm hover:bg-canvas" />
                    {c.done && <span className="ml-9 block text-xs text-muted">Cleared by {c.by} on {fmtDate(c.at)}</span>}</li>
                ))}</ul>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
