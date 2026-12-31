import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { WithdrawButton } from "@/components/request-bits";
import { Card, PageHeader, Status } from "@/components/ui";

const PER = 15;

export default async function LeaveRequests({ searchParams }: { searchParams: Promise<{ status?: string; type?: string; page?: string }> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = { userId: me.id, ...(sp.status ? { status: sp.status } : {}), ...(sp.type ? { leaveTypeId: sp.type } : {}) };
  const [types, rows, count] = await Promise.all([
    db.leaveType.findMany({ orderBy: { name: "asc" } }),
    db.leaveRequest.findMany({ where, include: { leaveType: true }, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER }),
    db.leaveRequest.count({ where }),
  ]);
  const today = dateKey();
  const q = (p: Record<string, string | number | undefined>) => "?" + new URLSearchParams(Object.entries({ status: sp.status, type: sp.type, ...p }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader title="Leave Requests" subtitle={`${count} request(s)`} />
      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <label><span className="label">Status</span><select name="status" defaultValue={sp.status ?? ""} className="input w-44"><option value="">All</option>{["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}</select></label>
        <label><span className="label">Leave type</span><select name="type" defaultValue={sp.type ?? ""} className="input w-52"><option value="">All</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <button className="btn-primary">Filter</button>{(sp.status || sp.type) && <a href="?" className="btn-ghost">Clear</a>}
      </form>
      <Card pad={false}>
        {rows.length === 0 ? <p className="p-8 text-center text-sm text-muted">No leave requests match.</p> : (
          <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Leave type</th><th>From</th><th>To</th><th>Days</th><th>Reason</th><th>Applied on</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: r.leaveType.color }} />{r.leaveType.name}</td>
                <td>{fmtDate(r.fromDate)}</td><td>{fmtDate(r.toDate)}</td><td>{r.days}{r.session !== "FULL" && <span className="text-xs text-muted"> ({r.session === "FIRST_HALF" ? "1st" : "2nd"} half)</span>}</td>
                <td className="max-w-60 truncate text-muted" title={r.reason}>{r.reason}{r.remark && <div className="text-xs">Note: {r.remark}</div>}</td>
                <td className="text-muted">{fmtDate(dateKey(r.createdAt))}</td><td><Status s={r.status} /></td>
                <td>{(r.status === "PENDING" || (r.status === "APPROVED" && r.fromDate > today)) && <WithdrawButton kind="LEAVE" id={r.id} />}</td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </Card>
      {count > PER && <div className="mt-4 flex justify-end gap-2">
        {page > 1 && <a href={q({ page: page - 1 })} className="btn-ghost btn-sm">Previous</a>}
        <span className="px-2 py-1.5 text-xs text-muted">Page {page} of {Math.ceil(count / PER)}</span>
        {page * PER < count && <a href={q({ page: page + 1 })} className="btn-ghost btn-sm">Next</a>}
      </div>}
    </div>
  );
}
