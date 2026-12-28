import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { shiftFor } from "@/lib/shift";
import { dateKey, fmtDate, fmtTime } from "@/lib/time";
import { requestRegularization } from "@/app/actions/attendance";
import { Field, Row } from "@/components/fields";
import { FormModal, WithdrawButton } from "@/components/request-bits";
import { Card, PageHeader, Status } from "@/components/ui";

export default async function Regularization({ searchParams }: { searchParams: Promise<{ new?: string; date?: string }> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const shift = await shiftFor(me);
  const today = dateKey();
  const rows = await db.regularization.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" } });
  const atts = await db.attendance.findMany({ where: { userId: me.id, date: { in: rows.map((r) => r.date) } } });
  return (
    <div>
      <PageHeader title="Regularization" subtitle="Forgot to check in or out? Request a correction; it updates your attendance once approved."
        actions={<FormModal label="Request regularization" title="Attendance regularization" action={requestRegularization} initiallyOpen={sp.new === "1"}>
          <Field label="Date"><input type="date" name="date" className="input" max={today} required defaultValue={sp.date ?? today} /></Field>
          <Row>
            <Field label="Check-in"><input type="time" name="inTime" className="input" required defaultValue={shift.start} /></Field>
            <Field label="Check-out"><input type="time" name="outTime" className="input" required defaultValue={shift.end} /></Field>
          </Row>
          <Field label="Reason"><textarea name="reason" className="input" required placeholder="e.g. Forgot to check out, client visit" /></Field>
        </FormModal>} />
      <Card pad={false}>
        {rows.length === 0 ? <p className="p-8 text-center text-sm text-muted">No regularization requests.</p> : (
          <div className="overflow-x-auto"><table className="table"><thead><tr><th>Date</th><th>Recorded</th><th>Requested</th><th>Reason</th><th>Status</th><th /></tr></thead><tbody>
            {rows.map((r) => {
              const a = atts.find((x) => x.date === r.date);
              return (
                <tr key={r.id}><td className="font-medium">{fmtDate(r.date)}</td>
                  <td className="text-muted">{a ? `${fmtTime(a.checkInAt)} – ${a.checkOutAt ? fmtTime(a.checkOutAt) : "—"}` : "No record"}</td>
                  <td>{r.inTime} – {r.outTime}</td><td className="max-w-60 truncate text-muted">{r.reason}{r.remark && <div className="text-xs">Note: {r.remark}</div>}</td>
                  <td><Status s={r.status} /></td><td>{r.status === "PENDING" && <WithdrawButton kind="REGULARIZATION" id={r.id} />}</td></tr>
              );
            })}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
