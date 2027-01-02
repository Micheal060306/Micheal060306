import { CalendarDays } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { balancesFor, ensureQuartersCredited } from "@/lib/leave";
import { addDays, dateKey, fmtDate } from "@/lib/time";
import { getSettings } from "@/lib/settings";
import { applyLeave } from "@/app/actions/leave";
import { LeaveFields } from "@/components/leave-fields";
import { YearNav } from "@/components/year-nav";
import { pickYear } from "@/lib/year";
import { upcomingRestricted } from "@/lib/rh-dates";
import { FormModal, WithdrawButton } from "@/components/request-bits";
import { Card, PageHeader, Status, onColor } from "@/components/ui";

const SESSION: Record<string, string> = { FULL: "", FIRST_HALF: " · First half", SECOND_HALF: " · Second half" };

export default async function LeaveSummary({ searchParams }: { searchParams: Promise<{ year?: string; apply?: string; rh?: string }> }) {
  const me = await requireUser();
  await ensureQuartersCredited();
  const sp = await searchParams;
  const today = dateKey();
  const cfg = await getSettings();
  const win = { minDate: Number(cfg.requestPastDays) ? addDays(today, -Number(cfg.requestPastDays)) : undefined, maxDate: Number(cfg.requestFutureDays) ? addDays(today, Number(cfg.requestFutureDays)) : undefined };
  const thisYear = Number(today.slice(0, 4));
  const year = pickYear(sp.year);
  const [balances, requests, ahead, holidays, credits, rhDates] = await Promise.all([
    balancesFor(me.id, year),
    db.leaveRequest.findMany({ where: { userId: me.id, fromDate: { startsWith: String(year) } }, include: { leaveType: true }, orderBy: { fromDate: "desc" } }),
    // Upcoming leave across the year end too (in late December, January leave is "upcoming").
    year === thisYear ? db.leaveRequest.findMany({ where: { userId: me.id, toDate: { gte: today }, status: { in: ["PENDING", "APPROVED"] } }, include: { leaveType: true }, orderBy: { fromDate: "asc" } }) : Promise.resolve(null),
    db.holiday.findMany({ where: { date: year === thisYear ? { gte: today } : { gte: today, startsWith: String(year) }, classification: { not: "WORKING" }, OR: [{ locationId: null }, { locationId: me.locationId }] }, orderBy: { date: "asc" }, take: 6 }),
    db.leaveCredit.findMany({ where: { userId: me.id, year }, include: { leaveType: true }, orderBy: { quarter: "asc" } }),
    upcomingRestricted(today, me.locationId),
  ]);
  const upcoming = ahead ?? requests.filter((r) => r.toDate >= today && ["PENDING", "APPROVED"].includes(r.status)).reverse();
  const past = requests.filter((r) => !upcoming.some((u) => u.id === r.id));
  const booked = balances.reduce((a, b) => a + b.used, 0);
  const canApply = year === thisYear || year === thisYear + 1; // next year's view too (late December)

  return (
    <div className="space-y-5">
      <PageHeader title="Leave Summary" subtitle={`Booked ${booked} day(s) in ${year}. Leave is credited at the start of each quarter.`}
        actions={<div className="flex items-center gap-2">
          <YearNav year={year} />
          {canApply && <FormModal label="Apply Leave" title="Apply leave" action={applyLeave} initiallyOpen={sp.apply === "1"}>
            <LeaveFields {...win} today={today} rhDates={win.maxDate ? rhDates.filter((r) => r.date <= win.maxDate!) : rhDates} initialRh={sp.rh} types={balances.map((b) => ({ id: b.type.id, name: b.type.name, available: "event" in b && b.event ? Infinity : b.available - b.pending, restricted: b.type.restrictedOnly, note: "event" in b && b.event ? `up to ${b.event.perOccasion} day(s) per occasion` : "half" in b ? b.half : undefined }))} />
          </FormModal>}
        </div>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {balances.filter((b): boolean => !("event" in b && b.event)).map((b) => (
          <div key={b.type.id} className="card overflow-hidden">
            <div className="h-1.5" style={{ background: b.type.color }} />
            <div className="p-5">
              <div className="flex items-center justify-between"><span className="text-sm font-semibold">{b.type.name}{"half" in b && b.half && <span className="ml-1.5 text-xs font-normal text-muted">{b.half}</span>}</span><span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold" style={{ background: b.type.color, color: onColor(b.type.color) }}>{b.type.code}</span></div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div><div className="text-xs text-muted">Available</div><div className="font-display text-2xl font-bold">{"event" in b && b.event ? (b.event.left ? b.event.perOccasion : 0) : b.type.paid ? b.available : "∞"}</div></div>
                <div><div className="text-xs text-muted">Booked</div><div className="font-display text-2xl font-bold text-muted">{b.used}</div></div>
              </div>
              <div className="mt-3 flex gap-3 text-[11px] text-muted">
                {"event" in b && b.event ? <span>Up to {b.event.perOccasion} day(s) per occasion{b.event.limit ? ` · ${b.event.limit === 1 ? "once" : `${b.event.limit} times`} ${b.event.scope === "YEAR" ? "a year" : "in service"}` : ""}{!b.event.left ? " · used" : ""}</span>
                  : b.type.paid && <span>Credited {b.credited}</span>}{b.pending > 0 && <span className="text-amber-700">Pending {b.pending}</span>}{b.lapsed > 0 && <span className="text-red-600">Lapsed {b.lapsed}</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
      {/* Per-occasion leave (marriage, bereavement) has no running balance, so it is a line of text, not a box. */}
      {balances.some((b) => "event" in b && b.event) && (
        <p className="-mt-1 text-sm text-muted">
          Also available when needed:{" "}
          {balances.flatMap((b) => "event" in b && b.event ? [b] : []).map((b, i) => (
            <span key={b.type.id}>{i > 0 && " · "}<b className="font-semibold text-ink">{b.type.name}</b>: up to {b.event!.perOccasion} day(s) per occasion{b.event!.limit ? `, ${b.event!.limit === 1 ? "once" : `${b.event!.limit} times`} ${b.event!.scope === "YEAR" ? "a year" : "in service"}` : ""}{!b.event!.left ? " (already used)" : ""}{b.used > 0 ? `, ${b.used} booked` : ""}{b.pending > 0 ? `, ${b.pending} pending` : ""}</span>
          ))}. Apply through Apply Leave.
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Card title="Upcoming leave and holidays" pad={false}>
            {upcoming.length + holidays.length === 0 ? <p className="p-5 text-sm text-muted">Nothing coming up.</p> : (
              <ul className="divide-y divide-line">
                {[...upcoming.map((r) => ({ d: r.fromDate, r })), ...holidays.map((h) => ({ d: h.date, h }))].sort((a, b) => a.d.localeCompare(b.d)).map((x) => "r" in x ? (
                  <li key={x.r.id} className="flex items-center gap-4 px-5 py-3">
                    <span className="h-9 w-1 rounded-full" style={{ background: x.r.leaveType.color }} />
                    <div className="flex-1 text-sm"><div className="font-medium">{x.r.leaveType.name} · {x.r.days} day(s){SESSION[x.r.session]}</div><div className="text-xs text-muted">{fmtDate(x.r.fromDate)}{x.r.toDate !== x.r.fromDate && ` – ${fmtDate(x.r.toDate)}`}</div></div>
                    <Status s={x.r.status} />{(x.r.status === "PENDING" || x.r.fromDate > today) && <WithdrawButton kind="LEAVE" id={x.r.id} />}
                  </li>
                ) : (
                  <li key={x.h!.id} className="flex items-center gap-4 px-5 py-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sun-100 text-amber-700"><CalendarDays size={16} /></span>
                    <div className="flex-1 text-sm"><div className="font-medium">{x.h!.name}</div><div className="text-xs text-muted">{fmtDate(x.h!.date, { weekday: "short", day: "numeric", month: "short" })}</div></div>
                    <span className="text-xs text-muted">{x.h!.classification === "RESTRICTED" ? "Restricted" : "Company"}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Past leave" pad={false}>
            {past.length === 0 ? <p className="p-5 text-sm text-muted">No past leave in {year}.</p> : (
              <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th></tr></thead><tbody>
                {past.map((r) => <tr key={r.id}><td>{r.leaveType.name}</td><td>{fmtDate(r.fromDate)}{r.toDate !== r.fromDate && ` – ${fmtDate(r.toDate)}`}</td><td>{r.days}</td><td className="max-w-64 truncate text-muted">{r.reason}</td><td><Status s={r.status} /></td></tr>)}
              </tbody></table></div>
            )}
          </Card>
        </div>
        <Card title={`Quarterly credits · ${year}`}>
          {[1, 2, 3, 4].map((q) => {
            const items = credits.filter((c) => c.quarter === q);
            return (
              <div key={q} className="mb-3 rounded-xl border border-line p-3 last:mb-0">
                <div className="text-xs font-semibold text-muted">Q{q} · {["Jan–Mar", "Apr–Jun", "Jul–Sep", "Oct–Dec"][q - 1]}</div>
                {items.length ? <div className="mt-1 flex flex-wrap gap-2">{items.map((c) => <span key={c.id} className="text-sm"><b>+{c.amount}</b> {c.leaveType.code}</span>)}</div> : <div className="mt-1 text-sm text-muted">Not credited yet</div>}
              </div>
            );
          })}
        </Card>
      </div>
    </div>
  );
}
