import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, dateKey, fmtDate, fmtDuration, weekday } from "@/lib/time";
import { submitTimesheet } from "@/app/actions/attendance";
import { Field, Row } from "@/components/fields";
import { FormModal, WithdrawButton } from "@/components/request-bits";
import { Card, PageHeader, Status } from "@/components/ui";

export default async function Timesheets() {
  const me = await requireUser();
  const today = dateKey();
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  const [rows, unsubmitted] = await Promise.all([
    db.timesheet.findMany({ where: { userId: me.id }, include: { _count: { select: { logs: true } } }, orderBy: { createdAt: "desc" } }),
    db.timeLog.aggregate({ where: { userId: me.id, timesheetId: null, timerStartedAt: null }, _sum: { minutes: true }, _count: true }),
  ]);
  return (
    <div>
      <PageHeader title="Timesheets" subtitle={`${unsubmitted._count} unsubmitted log(s) · ${fmtDuration(unsubmitted._sum.minutes ?? 0)}. Submit a period's logs to your manager for approval.`}
        actions={<FormModal label="Create timesheet" title="Submit a timesheet" action={submitTimesheet}>
          <Field label="Timesheet name"><input name="name" className="input" placeholder={`Week of ${fmtDate(monday)}`} /></Field>
          <Row>
            <Field label="From"><input type="date" name="fromDate" className="input" required defaultValue={monday} /></Field>
            <Field label="To"><input type="date" name="toDate" className="input" required defaultValue={today} max={today} /></Field>
          </Row>
          <p className="text-xs text-muted">All unsubmitted time logs in this period are included. Logs in a submitted timesheet can&apos;t be edited unless it&apos;s withdrawn or rejected.</p>
        </FormModal>} />
      <Card pad={false}>
        {rows.length === 0 ? <p className="p-8 text-center text-sm text-muted">No timesheets yet.</p> : (
          <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Timesheet</th><th>Period</th><th>Logs</th><th>Total hours</th><th>Submitted</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
            {rows.map((t) => (
              <tr key={t.id}><td className="font-medium">{t.name}{t.remark && <div className="text-xs text-muted">Note: {t.remark}</div>}</td><td>{fmtDate(t.fromDate, { day: "numeric", month: "short" })} – {fmtDate(t.toDate)}</td>
                <td>{t._count.logs}</td><td className="font-semibold">{fmtDuration(t.minutes)}</td><td className="text-muted">{fmtDate(dateKey(t.createdAt))}</td><td><Status s={t.status} /></td>
                <td>{t.status === "PENDING" && <WithdrawButton kind="TIMESHEET" id={t.id} />}</td></tr>
            ))}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
