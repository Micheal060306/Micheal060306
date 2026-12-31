import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, quarterOf } from "@/lib/time";
import { runQuarterCredit } from "@/app/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";

export default async function LeaveSettings() {
  await requireAdmin();
  const today = dateKey();
  const year = Number(today.slice(0, 4)), q = quarterOf(today);
  const [types, holidays, working] = await Promise.all([
    db.leaveType.count({ where: { active: true } }),
    db.holiday.count({ where: { date: { startsWith: String(year) }, classification: { not: "WORKING" } } }),
    db.holiday.count({ where: { date: { startsWith: String(year) }, classification: "WORKING" } }),
  ]);
  const links: [string, string, string][] = [
    ["Leave types & policies", "/operations/leave/policy", `${types} active types · entitlement, applicability, restrictions`],
    ["Holidays", "/operations/leave/holidays", `${holidays} in ${year}`],
    ["Exceptional working days", "/operations/leave/working-days", `${working} in ${year}`],
    ["Customize balance", "/operations/leave/balance", "Add or deduct days per employee"],
  ];
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title="Time off settings" subtitle="Leave is credited every quarter (per-year entitlement ÷ 4). Credits run automatically on the first visit of each quarter." />
      <div className="grid gap-4 sm:grid-cols-2">
        {links.map(([t, h, d]) => <Link key={h} href={h}><Card className="h-full transition hover:shadow-pop"><div className="font-semibold">{t}</div><p className="mt-1 text-sm text-muted">{d}</p></Card></Link>)}
      </div>
      <Card title="Run a quarterly credit now">
        <ActionForm action={runQuarterCredit} className="flex flex-wrap items-end gap-3">
          <label><span className="label">Year</span><input type="number" name="year" defaultValue={year} className="input w-28" /></label>
          <label><span className="label">Quarter</span><select name="quarter" defaultValue={q} className="input w-28">{[1, 2, 3, 4].map((n) => <option key={n} value={n}>Q{n}</option>)}</select></label>
          <Submit>Credit now</Submit>
        </ActionForm>
        <p className="mt-3 text-xs text-muted">Safe to run twice: each employee gets each quarter&apos;s credit only once.</p>
      </Card>
    </div>
  );
}
