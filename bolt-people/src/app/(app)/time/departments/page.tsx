import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/roles";
import { fmtDuration } from "@/lib/time";
import { Card, PageHeader } from "@/components/ui";

/** Hours logged against each department. Departments themselves are managed in Operations → Employee Information. */
export default async function DepartmentHours() {
  const me = await requireUser();
  const admin = isAdmin(me);
  const [departments, sums, mine] = await Promise.all([
    db.department.findMany({ include: { _count: { select: { jobs: true } } }, orderBy: { name: "asc" } }),
    db.timeLog.groupBy({ by: ["departmentId"], _sum: { minutes: true }, where: { timerStartedAt: null } }),
    db.timeLog.groupBy({ by: ["departmentId"], _sum: { minutes: true }, where: { userId: me.id, timerStartedAt: null } }),
  ]);
  const sum = (arr: typeof sums, id: string) => arr.find((s) => s.departmentId === id)?._sum.minutes ?? 0;
  return (
    <div>
      <PageHeader title="Department Hours" subtitle="Time logged for each department."
        actions={admin && <Link href="/operations/employees/departments" className="btn-primary">Manage departments</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {departments.map((d) => (
          <Card key={d.id}>
            <div className="flex items-start gap-3">
              <span className="mt-1 h-3 w-3 rounded-full" style={{ background: d.color }} />
              <div className="flex-1"><div className="font-semibold">{d.name}</div><div className="text-xs text-muted">{d._count.jobs} job(s)</div></div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><div className="text-xs text-muted">My hours</div><div className="font-semibold">{fmtDuration(sum(mine, d.id))}</div></div>
              {admin && <div><div className="text-xs text-muted">Team hours</div><div className="font-semibold">{fmtDuration(sum(sums, d.id))}</div></div>}
            </div>
          </Card>
        ))}
        {departments.length === 0 && <p className="text-sm text-muted">No departments yet.</p>}
      </div>
    </div>
  );
}
