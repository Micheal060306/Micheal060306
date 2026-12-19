import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, dateKey } from "@/lib/time";
import { Card, PageHeader, Stat } from "@/components/ui";

function Bars({ data }: { data: [string, number][] }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  return (
    <ul className="space-y-2.5">
      {data.map(([k, v]) => (
        <li key={k} className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3 text-sm">
          <span className="truncate text-muted">{k}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-canvas"><span className="block h-full rounded-full bg-brand-500" style={{ width: `${(v / max) * 100}%` }} /></span>
          <span className="text-right font-semibold tabular-nums">{v}</span>
        </li>
      ))}
      {!data.length && <li className="text-sm text-muted">No data yet.</li>}
    </ul>
  );
}
const count = <T,>(xs: T[], f: (x: T) => string) => Object.entries(xs.reduce<Record<string, number>>((a, x) => { const k = f(x) || "Not set"; a[k] = (a[k] ?? 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]);

export default async function Insights() {
  await requireAdmin();
  const today = dateKey();
  const yearAgo = new Date(addDays(today, -365) + "T00:00:00Z");
  const [active, exited] = await Promise.all([
    db.user.findMany({ where: { active: true }, include: { department: true, location: true } }),
    db.user.count({ where: { active: false, exitDate: { gte: yearAgo } } }),
  ]);
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 11 + i); return d.toISOString().slice(0, 7); });
  const joiners = months.map((m) => [new Date(m + "-01").toLocaleString("en-IN", { month: "short", year: "2-digit" }), active.filter((u) => dateKey(u.joinDate).startsWith(m)).length] as [string, number]);
  const tenure = active.length ? active.reduce((a, u) => a + (Date.now() - u.joinDate.getTime()), 0) / active.length / (365.25 * 86400000) : 0;
  const newHires = active.filter((u) => u.joinDate >= yearAgo).length;
  // exits ÷ average headcount (start of period ≈ today − new hires + exits)
  const avgHead = (active.length + (active.length - newHires + exited)) / 2;
  const attrition = avgHead > 0 ? (exited / avgHead) * 100 : 0;
  return (
    <div>
      <PageHeader title="Insights" subtitle="Workforce at a glance." />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Headcount" value={active.length} />
        <Stat label="New hires (12 months)" value={newHires} accent="green" />
        <Stat label="Attrition (12 months)" value={`${attrition.toFixed(1)}%`} accent="red" hint={`${exited} exit(s)`} />
        <Stat label="Average tenure" value={`${tenure.toFixed(1)} yrs`} accent="sun" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Joiners by month"><Bars data={joiners} /></Card>
        <Card title="By department"><Bars data={count(active, (u) => u.department?.name ?? "")} /></Card>
        <Card title="By employment type"><Bars data={count(active, (u) => u.employeeType.toLowerCase().replace(/^\w/, (c) => c.toUpperCase()))} /></Card>
        <Card title="By location"><Bars data={count(active, (u) => u.location?.name ?? "")} /></Card>
        <Card title="By gender"><Bars data={count(active, (u) => u.gender)} /></Card>
        <Card title="By role"><Bars data={count(active, (u) => u.role.replace("_", " ").toLowerCase())} /></Card>
      </div>
    </div>
  );
}
