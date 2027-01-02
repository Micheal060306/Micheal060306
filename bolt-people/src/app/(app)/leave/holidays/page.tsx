import { Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/roles";
import { dateKey, fmtDate } from "@/lib/time";
import { deleteHoliday } from "@/app/actions/admin";
import { pickYear } from "@/lib/year";
import { YearNav } from "@/components/year-nav";
import { ActionButton } from "@/components/request-bits";
import { Badge, Card, PageHeader } from "@/components/ui";
import Link from "next/link";
import { halfOf, restrictedStatus } from "@/lib/leave";

export default async function Holidays({ searchParams }: { searchParams: Promise<{ year?: string; loc?: string }> }) {
  const me = await requireUser();
  const admin = isAdmin(me);
  const sp = await searchParams;
  const today = dateKey();
  const year = pickYear(sp.year);
  const loc = sp.loc ?? me.locationId ?? "";
  const locations = await db.location.findMany({ orderBy: { name: "asc" } });
  const rhType = await db.leaveType.findFirst({ where: { restrictedOnly: true, active: true } });
  const mine = rhType ? await db.leaveRequest.findMany({ where: { userId: me.id, leaveTypeId: rhType.id, status: { in: ["PENDING", "APPROVED"] }, fromDate: { startsWith: String(year) } } }) : [];
  const halves = rhType ? await Promise.all([`${year}-01-01`, `${year}-07-01`].map((d) => restrictedStatus(me, rhType, d))) : [];
  const list = await db.holiday.findMany({ where: { date: { startsWith: String(year) }, classification: { not: "WORKING" }, ...(loc ? { OR: [{ locationId: null }, { locationId: loc }] } : {}) }, include: { location: true }, orderBy: { date: "asc" } });
  return (
    <div>
      <PageHeader title={`Holidays ${year}`} subtitle="Restricted holidays are optional — apply leave to take one."
        actions={<div className="flex flex-wrap items-center gap-2">
          <YearNav year={year} extra={loc ? { loc } : {}} />
          <form className="flex gap-2">
            <input type="hidden" name="year" value={year} />
            <select name="loc" defaultValue={loc} className="input w-44" aria-label="Location"><option value="">All locations</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
            <button className="btn-ghost">View</button>
          </form>
          {admin && <Link href={`/operations/leave/holidays?year=${year}`} className="btn-primary">Manage holidays</Link>}
        </div>} />
      {rhType && list.some((h) => h.classification === "RESTRICTED") && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          {halves.map((h) => (
            <div key={h.label} className="card flex items-center justify-between p-4">
              <div><div className="text-xs font-semibold uppercase tracking-wider text-muted">Restricted holidays · {h.label}</div>
                <div className="mt-1 text-sm text-muted">{h.used} taken{h.pending ? `, ${h.pending} awaiting approval` : ""}</div></div>
              <div className="font-display text-2xl font-bold">{Math.max(0, h.credited - h.used - h.pending)}<span className="text-sm font-medium text-muted"> / {h.credited} left</span></div>
            </div>
          ))}
        </div>
      )}
      <Card pad={false}>
        {list.length === 0 ? <p className="p-8 text-center text-sm text-muted">No holidays have been added for {year} yet.</p> : (
          <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Day</th><th>Holiday</th><th>Classification</th><th>Location</th><th><span className="sr-only">Actions</span></th>{admin && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>
            {list.map((h) => (
              <tr key={h.id} className={h.date < today ? "bg-canvas/60 [&_td]:text-muted" : ""}>
                <td className="font-medium">{fmtDate(h.date)}</td><td className="text-muted">{fmtDate(h.date, { weekday: "long" })}</td><td>{h.name}</td>
                <td><Badge tone={h.classification === "RESTRICTED" ? "blue" : "sun"}>{h.classification === "RESTRICTED" ? "Restricted" : "Company"}</Badge></td>
                <td className="text-muted">{h.location?.name ?? "All locations"}</td>
                <td className="text-right">{h.classification === "RESTRICTED" && rhType && (() => {
                  const r = mine.find((m) => m.fromDate === h.date);
                  if (r) return <Badge tone={r.status === "APPROVED" ? "green" : "sun"}>{r.status === "APPROVED" ? "Taken" : "Requested"}</Badge>;
                  if (h.date < today) return null;
                  const st = halves[halfOf(h.date).half - 1];
                  return st && st.credited - st.used - st.pending > 0 ? <Link href={`/leave?apply=1&rh=${h.date}`} className="btn-ghost btn-sm">Take this day</Link> : <span className="text-xs text-muted">None left for {st?.label}</span>;
                })()}</td>
                {admin && <td className="text-right"><ActionButton action={deleteHoliday.bind(null, h.id)} label="" icon={<Trash2 size={14} />} confirmText={`Delete ${h.name}?`} /></td>}
              </tr>
            ))}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
