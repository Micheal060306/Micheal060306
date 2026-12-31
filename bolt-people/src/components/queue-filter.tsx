/** Month + status filter bar used by the request queues in Operations. */
export function QueueFilter({ month, status, extra }: { month: string; status: string; extra?: React.ReactNode }) {
  return (
    <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
      <label><span className="label">Month</span><input type="month" name="month" placeholder="YYYY-MM" pattern="\d{4}-\d{2}" title="Year and month, e.g. 2027-01" defaultValue={month} className="input w-44" /></label>
      <label><span className="label">Status</span><select name="status" defaultValue={status} className="input w-40">
        {[["PENDING", "Pending"], ["APPROVED", "Approved"], ["REJECTED", "Rejected"], ["ALL", "All"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select></label>
      {extra}
      <button className="btn-primary">Apply</button>
    </form>
  );
}
export function queueParams(sp: { month?: string; status?: string }, today: string) {
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const status = ["PENDING", "APPROVED", "REJECTED", "ALL"].includes(sp.status ?? "") ? sp.status! : "PENDING";
  return { month, status, where: status === "ALL" ? {} : { status } };
}
