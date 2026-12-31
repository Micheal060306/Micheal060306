import { requireUser } from "@/lib/auth";
import { hoursBalance } from "@/lib/attendance";
import { dateKey, fmtDate } from "@/lib/time";
import { Card, PageHeader } from "@/components/ui";

const h = (m: number) => `${m < 0 ? "−" : ""}${Math.floor(Math.abs(m) / 60)}:${String(Math.abs(m) % 60).padStart(2, "0")}`;

export default async function Hours({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const me = await requireUser();
  const thisYear = Number(dateKey().slice(0, 4));
  const year = Number((await searchParams).year) || thisYear;
  const joined = dateKey(me.joinDate);
  const rows = (await hoursBalance(me, year)).filter((r) => r.to >= joined); // nothing to show before the joining month
  const last = rows.at(-1);
  return (
    <div>
      <PageHeader title="Expected vs Worked Hours" subtitle="Payable hours = worked + approved leave + approved hourly permission. The balance carries over month to month."
        actions={<div className="inline-flex rounded-xl border border-line bg-surface p-1">{[thisYear - 1, thisYear].map((y) => <a key={y} href={`?year=${y}`} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${y === year ? "bg-brand-500 text-onbrand" : "text-muted"}`}>{y}</a>)}</div>} />
      {last && <div className={`card mb-5 p-5 ${last.balance < 0 ? "ring-1 ring-red-200" : "ring-1 ring-emerald-200"}`}>
        <div className="text-xs text-muted">Current balance</div><div className={`font-display text-3xl font-bold ${last.balance < 0 ? "text-red-600" : "text-emerald-700"}`}>{h(last.balance)} h</div></div>}
      <Card pad={false}>
        <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Period</th><th>Previous balance</th><th>Expected</th><th>Worked</th><th>Leave</th><th>Permission</th><th>Payable</th><th>Balance</th></tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r.from}><td className="font-medium">{fmtDate(r.from, { day: "numeric", month: "short" })} – {fmtDate(r.to, { day: "numeric", month: "short" })}</td>
              <td>{h(r.previous)}</td><td>{h(r.expected)}</td><td>{h(r.worked)}</td><td>{h(r.leave)}</td><td>{h(r.permission)}</td><td className="font-semibold">{h(r.payable)}</td>
              <td className={`font-semibold ${r.balance < 0 ? "text-red-600" : "text-emerald-700"}`}>{h(r.balance)}</td></tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-muted">No data for {year}.</td></tr>}
        </tbody></table></div>
      </Card>
    </div>
  );
}
