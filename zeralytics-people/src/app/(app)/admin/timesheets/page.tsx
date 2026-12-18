import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, dateKey, fmtDate, fmtDuration, hmToMin } from "@/lib/time";
import { Avatar, Card, Empty, PageHeader, Status } from "@/components/ui";

export default async function AdminTimesheets({ searchParams }: { searchParams: Promise<{ date?: string; user?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : dateKey();
  const users = await db.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const entries = await db.timesheetEntry.findMany({
    where: { date, ...(sp.user ? { userId: sp.user } : {}) },
    include: { user: true, project: true }, orderBy: [{ user: { name: "asc" } }, { startTime: "asc" }],
  });
  const groups = new Map<string, typeof entries>();
  for (const e of entries) groups.set(e.userId, [...(groups.get(e.userId) ?? []), e]);
  const q = (d: string) => `?date=${d}${sp.user ? `&user=${sp.user}` : ""}`;

  return (
    <div>
      <PageHeader title="Team timesheets" subtitle="Plans submitted at check-in and their status at check-out."
        actions={
          <>
            <form className="flex">
              <input type="hidden" name="date" value={date} />
              <select name="user" defaultValue={sp.user ?? ""} className="input py-2" aria-label="Employee">
                <option value="">All employees</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
              <button className="btn-ghost ml-2">Filter</button>
            </form>
            <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1">
              <Link href={q(addDays(date, -1))} className="rounded-lg p-2 hover:bg-canvas" aria-label="Previous day"><ChevronLeft size={16} /></Link>
              <span className="min-w-36 text-center text-sm font-semibold">{fmtDate(date, { weekday: "short", day: "numeric", month: "short" })}</span>
              <Link href={q(addDays(date, 1))} className="rounded-lg p-2 hover:bg-canvas" aria-label="Next day"><ChevronRight size={16} /></Link>
            </div>
          </>
        } />
      {groups.size === 0 && <Card><Empty title="No timesheet entries" hint="Nobody logged work for this day yet." /></Card>}
      <div className="grid gap-6 xl:grid-cols-2">
        {[...groups.values()].map((list) => {
          const u = list[0].user;
          const total = list.reduce((a, e) => a + hmToMin(e.endTime) - hmToMin(e.startTime), 0);
          const done = list.filter((e) => e.status === "DONE").length;
          return (
            <Card key={u.id} title={<span className="flex items-center gap-3"><Avatar name={u.name} size={30} />{u.name}</span>}
              action={<span className="text-xs text-muted">{fmtDuration(total)} · {done}/{list.length} done</span>} pad={false}>
              <ul className="divide-y divide-line">
                {list.map((e) => (
                  <li key={e.id} className="flex items-start gap-3 px-5 py-3">
                    <span className="w-24 shrink-0 font-mono text-xs text-muted">{e.startTime}–{e.endTime}</span>
                    <div className="min-w-0 flex-1 text-sm">
                      {e.task}
                      <div className="text-xs text-muted">{e.project?.name}{e.remark && ` · ${e.remark}`}</div>
                    </div>
                    <Status s={e.status} />
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
