import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { dayWeight, holidaysBetween, shiftFor } from "@/lib/shift";
import { addDays, dateKey, fmtDate, fmtTime } from "@/lib/time";
import { requestCompOff } from "@/app/actions/leave";
import { getSettings } from "@/lib/settings";
import { Field, Row } from "@/components/fields";
import { FormModal, WithdrawButton } from "@/components/request-bits";
import { Card, PageHeader, Status } from "@/components/ui";

export default async function CompOffPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const today = dateKey(), from = addDays(today, -60);
  const shift = await shiftFor(me);
  const [rows, att, hol, cfg] = await Promise.all([
    db.compOff.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" } }),
    db.attendance.findMany({ where: { userId: me.id, date: { gte: from, lte: today } }, orderBy: { date: "desc" } }),
    holidaysBetween(from, today, me.locationId),
    getSettings(),
  ]);
  const holSet = new Set(hol.map((h) => h.date));
  const eligible = att.filter((a) => a.status !== "ABSENT").filter((a) => holSet.has(a.date) || dayWeight(a.date, shift) < 1);
  return (
    <div>
      <PageHeader title="Compensatory Request" subtitle="Worked on a holiday or weekly off? Request a comp-off credit. Unused credits lapse on their expiry date."
        actions={<FormModal label="Request comp-off" title="Compensatory off request" action={requestCompOff} initiallyOpen={sp.new === "1"}>
          <Row>
            <Field label="Worked date"><input type="date" name="workedDate" className="input" max={today} required defaultValue={eligible[0]?.date} /></Field>
            <Field label="Duration"><select name="duration" className="input"><option value="1">Full day</option><option value="0.5">Half day</option></select></Field>
          </Row>
          <Row>
            <Field label="From"><input type="time" name="fromTime" className="input" defaultValue={shift.start} /></Field>
            <Field label="To"><input type="time" name="toTime" className="input" defaultValue={shift.end} /></Field>
          </Row>
          <p className="text-xs text-muted">Once approved, it can be used within {cfg.compOffExpiryDays} days of the day you worked.</p>
          <Field label="Reason"><textarea name="reason" className="input" required /></Field>
        </FormModal>} />
      <div className="grid gap-5 lg:grid-cols-[1fr_300px] [&>*]:min-w-0">
        <Card pad={false}>
          {rows.length === 0 ? <p className="p-8 text-center text-sm text-muted">No comp-off requests yet.</p> : (
            <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Worked on</th><th>Duration</th><th>Time</th><th>Expires</th><th>Reason</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
              {rows.map((r) => (
                <tr key={r.id}><td>{fmtDate(r.workedDate)}</td><td>{r.duration === 1 ? "Full day" : "Half day"}</td><td className="text-muted">{r.fromTime}–{r.toTime}</td>
                  <td className={r.expiryDate < today ? "text-red-600" : ""}>{fmtDate(r.expiryDate)}</td><td className="max-w-48 truncate text-muted">{r.reason}</td><td><Status s={r.status} /></td>
                  <td>{r.status === "PENDING" && <WithdrawButton kind="COMPOFF" id={r.id} />}</td></tr>
              ))}
            </tbody></table></div>
          )}
        </Card>
        <Card title="Eligible days worked (last 60 days)" pad={false}>
          {eligible.length === 0 ? <p className="p-5 text-sm text-muted">No holiday or weekly-off attendance found.</p> : (
            <ul className="divide-y divide-line">{eligible.map((a) => (
              <li key={a.id} className="px-5 py-3 text-sm"><div className="font-medium">{fmtDate(a.date, { weekday: "short", day: "numeric", month: "short" })}</div>
                <div className="text-xs text-muted">{holSet.has(a.date) ? hol.find((h) => h.date === a.date)!.name : "Weekly off"} · {fmtTime(a.checkInAt)} – {a.checkOutAt ? fmtTime(a.checkOutAt) : "—"}</div></li>
            ))}</ul>
          )}
        </Card>
      </div>
    </div>
  );
}
