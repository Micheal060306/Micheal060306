import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { addDays, dateKey, fmtDate, isDate, minToHm } from "@/lib/time";
import { requestPermission } from "@/app/actions/attendance";
import { Field, Row } from "@/components/fields";
import { FormModal, WithdrawButton } from "@/components/request-bits";
import { Card, PageHeader, Status } from "@/components/ui";

export default async function Permission({ searchParams }: { searchParams: Promise<{ new?: string; date?: string }> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const today = dateKey(), month = today.slice(0, 7);
  const [rows, s] = await Promise.all([db.hourlyPermission.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" } }), getSettings()]);
  const limit = Number(s.permissionLimitMinutes);
  const used = rows.filter((r) => r.date.startsWith(month) && ["PENDING", "APPROVED"].includes(r.status)).reduce((a, r) => a + r.minutes, 0);
  return (
    <div>
      <PageHeader title="Hourly Permission" subtitle={`${limit ? `Monthly limit ${minToHm(limit)} h · used ${minToHm(used)} h this month · ${minToHm(Math.max(0, limit - used))} h left` : "Short leave by the hour."}${Number(s.permissionMaxMinutes) ? ` · up to ${minToHm(Number(s.permissionMaxMinutes))} h at a time` : ""}. Covers a short day so it isn't counted as leave.`}
        actions={<FormModal label="Request permission" title="Hourly permission" action={requestPermission} initiallyOpen={sp.new === "1"}>
          <Field label="Date"><input type="date" name="date" className="input" required defaultValue={isDate(sp.date) ? sp.date : today}
            min={Number(s.requestPastDays) ? addDays(today, -Number(s.requestPastDays)) : undefined} max={Number(s.requestFutureDays) ? addDays(today, Number(s.requestFutureDays)) : undefined} /></Field>
          <Row>
            <Field label="From"><input type="time" name="fromTime" className="input" required /></Field>
            <Field label="To"><input type="time" name="toTime" className="input" required /></Field>
          </Row>
          <Field label="Reason"><textarea name="reason" className="input" required /></Field>
        </FormModal>} />
      {limit > 0 && <div className="card mb-5 p-5"><div className="mb-2 flex justify-between text-sm"><span>This month</span><b>{minToHm(used)} / {minToHm(limit)} h</b></div>
        <div className="h-2 rounded-full bg-line"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} /></div></div>}
      <Card pad={false}>
        {rows.length === 0 ? <p className="p-8 text-center text-sm text-muted">No permission requests.</p> : (
          <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Time</th><th>Duration</th><th>Reason</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
            {rows.map((r) => <tr key={r.id}><td className="font-medium">{fmtDate(r.date)}</td><td>{r.fromTime} – {r.toTime}</td><td>{minToHm(r.minutes)} h</td><td className="max-w-60 truncate text-muted">{r.reason}</td><td><Status s={r.status} /></td><td>{r.status === "PENDING" && <WithdrawButton kind="PERMISSION" id={r.id} />}</td></tr>)}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
