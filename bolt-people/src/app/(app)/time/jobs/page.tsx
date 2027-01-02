import { Pencil } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/roles";
import { fmtDate, fmtDuration } from "@/lib/time";
import { upsertJob } from "@/app/actions/admin";
import { Field, Row } from "@/components/fields";
import { FormModal } from "@/components/request-bits";
import { Badge, Card, PageHeader } from "@/components/ui";

type J = { id?: string; name?: string; departmentId?: string; assigneeIds?: string; hours?: number; ratePerHour?: number; status?: string; startDate?: string | null; endDate?: string | null };
function JobFields({ j = {}, departments, users }: { j?: J; departments: { id: string; name: string }[]; users: { id: string; name: string }[] }) {
  const sel = (j.assigneeIds ?? "").split(",").filter(Boolean);
  return (
    <>
      {j.id && <input type="hidden" name="id" value={j.id} />}
      <Row>
        <Field label="Job name"><input name="name" className="input" required defaultValue={j.name} /></Field>
        <Field label="Department"><select name="departmentId" className="input" required defaultValue={j.departmentId}>{departments.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
      </Row>
      <Row>
        <Field label="Start date"><input type="date" name="startDate" className="input" defaultValue={j.startDate ?? ""} /></Field>
        <Field label="End date"><input type="date" name="endDate" className="input" defaultValue={j.endDate ?? ""} /></Field>
      </Row>
      <Row>
        <Field label="Budget hours"><input type="number" step="0.5" min="0" name="hours" className="input" defaultValue={j.hours ?? 0} /></Field>
        <Field label="Rate per hour (₹)"><input type="number" step="1" min="0" name="ratePerHour" className="input" defaultValue={j.ratePerHour ?? 0} /></Field>
      </Row>
      <Field label="Status"><select name="status" className="input" defaultValue={j.status ?? "IN_PROGRESS"}><option value="NOT_STARTED">Not started</option><option value="IN_PROGRESS">In progress</option><option value="COMPLETED">Completed</option></select></Field>
      <Field label="Assignees" hint="Leave empty to let everyone log time on this job. Ctrl/⌘-click to pick several.">
        <select name="assigneeIds" multiple className="input h-32" defaultValue={sel}>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
      </Field>
    </>
  );
}

export default async function Jobs() {
  const me = await requireUser();
  const admin = isAdmin(me);
  const [jobs, departments, users, sums] = await Promise.all([
    db.job.findMany({ include: { department: true }, orderBy: [{ status: "asc" }, { name: "asc" }] }),
    db.department.findMany({ orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.timeLog.groupBy({ by: ["jobId"], _sum: { minutes: true }, where: { timerStartedAt: null, jobId: { not: null } } }),
  ]);
  const visible = admin ? jobs : jobs.filter((j) => !j.assigneeIds || j.assigneeIds.split(",").includes(me.id));
  const name = (id: string) => users.find((u) => u.id === id)?.name ?? "";
  return (
    <div>
      <PageHeader title="Jobs" subtitle={admin ? "All jobs across departments." : "Jobs you are assigned to."}
        actions={admin && departments.length > 0 && <FormModal label="Add job" title="Add a job" action={upsertJob} submitLabel="Save"><JobFields departments={departments} users={users} /></FormModal>} />
      <Card pad={false}>
        {visible.length === 0 ? <p className="p-8 text-center text-sm text-muted">No jobs yet.</p> : (
          <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Job</th><th>Department</th><th>Schedule</th><th>Assignees</th><th>Logged / budget</th><th>Status</th>{admin && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>
            {visible.map((j) => {
              const logged = sums.find((s) => s.jobId === j.id)?._sum.minutes ?? 0;
              const pct = j.hours ? Math.min(100, (logged / 60 / j.hours) * 100) : 0;
              return (
                <tr key={j.id}>
                  <td className="font-medium">{j.name}</td>
                  <td><span style={{ color: j.department.color }}>● </span>{j.department.name}</td>
                  <td className="text-muted">{j.startDate ? fmtDate(j.startDate, { day: "numeric", month: "short" }) : "—"} – {j.endDate ? fmtDate(j.endDate, { day: "numeric", month: "short" }) : "—"}</td>
                  <td className="max-w-48 truncate text-muted">{j.assigneeIds ? j.assigneeIds.split(",").map(name).join(", ") : "Everyone"}</td>
                  <td className="w-44"><div className="text-xs">{fmtDuration(logged)}{j.hours ? ` / ${j.hours} h` : ""}</div>{j.hours > 0 && <div className="mt-1 h-1.5 rounded-full bg-line"><div className={`h-full rounded-full ${pct >= 100 ? "bg-red-500" : "bg-brand-500"}`} style={{ width: `${pct}%` }} /></div>}</td>
                  <td><Badge tone={j.status === "COMPLETED" ? "gray" : j.status === "IN_PROGRESS" ? "green" : "sun"}>{j.status.replace("_", " ").toLowerCase()}</Badge></td>
                  {admin && <td><FormModal label="" title={`Edit ${j.name}`} action={upsertJob} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><JobFields j={j} departments={departments} users={users} /></FormModal></td>}
                </tr>
              );
            })}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
