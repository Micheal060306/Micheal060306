import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { REPORTS, runReport } from "@/lib/reports";
import { dateKey } from "@/lib/time";
import { Card, PageHeader } from "@/components/ui";
import { isDate } from "@/lib/time";

const D = { test: (s: string) => isDate(s) }; // strict: real calendar dates only
export default async function ReportView({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ from?: string; to?: string }> }) {
  const me = await requireUser();
  const { key } = await params;
  const sp = await searchParams;
  const to = D.test(sp.to ?? "") ? sp.to! : dateKey();
  const from = D.test(sp.from ?? "") ? sp.from! : `${to.slice(0, 7)}-01`;
  const meta = REPORTS.find((r) => r.key === key);
  const data = await runReport(me, key, from, to);
  if (!meta || !data) notFound();
  const noRange = ["leave-balance", "headcount"].includes(key);
  return (
    <div>
      <PageHeader title={meta.title} subtitle={`${meta.description} ${data.rows.length} row(s).`}
        actions={<a href={`/api/reports/${key}?from=${from}&to=${to}`} className="btn-primary"><Download size={15} />Export CSV</a>} />
      {!noRange && <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <label><span className="label">From</span><input type="date" name="from" defaultValue={from} className="input" /></label>
        <label><span className="label">To</span><input type="date" name="to" defaultValue={to} className="input" /></label>
        <button className="btn-ghost">Apply</button>
      </form>}
      <Card pad={false}>
        <div className="relative max-h-[70vh] overflow-auto" tabIndex={0} role="region" aria-label="Report table">
          <table className="table"><thead className="sticky top-0"><tr>{data.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>
            {data.rows.slice(0, 500).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="whitespace-nowrap">{v}</td>)}</tr>)}
            {data.rows.length === 0 && <tr><td colSpan={data.columns.length} className="py-8 text-center text-muted">No data for this period.</td></tr>}
          </tbody></table>
        </div>
        {data.rows.length > 500 && <p className="border-t border-line px-5 py-3 text-xs text-muted">Showing the first 500 rows. Export CSV for all {data.rows.length}.</p>}
      </Card>
    </div>
  );
}
