import Link from "next/link";
import { CalendarPlus, Clock3, DoorOpen, Pencil, Rocket, Scale } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { balancesFor } from "@/lib/leave";
import { dateKey, fmtDate } from "@/lib/time";
import { applyLeave } from "@/app/actions/leave";
import { adjustBalance, hrAddExit, mapShift, startOnboardingFor } from "@/app/actions/ops";
import { Check, Field, Row } from "@/components/fields";
import { LeaveFields } from "@/components/leave-fields";
import { upcomingRestricted } from "@/lib/rh-dates";
import { ActionButton, FormModal } from "@/components/request-bits";
import { Avatar, Card, Empty, PageHeader, Status } from "@/components/ui";

export default async function UserOps({ searchParams }: { searchParams: Promise<{ u?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const people = await db.user.findMany({ where: { active: true }, select: { id: true, name: true, empCode: true }, orderBy: { name: "asc" } });
  const u = sp.u ? await db.user.findUnique({ where: { id: sp.u }, include: { department: true, manager: true, shift: true, onboarding: true } }) : null;
  const today = dateKey();
  const year = Number(today.slice(0, 4));
  const [balances, shifts, recent, exit] = u ? await Promise.all([
    balancesFor(u.id, year), db.shift.findMany({ orderBy: { name: "asc" } }),
    db.attendance.findMany({ where: { userId: u.id }, orderBy: { date: "desc" }, take: 7 }),
    db.exitRequest.findFirst({ where: { userId: u.id, status: { in: ["PENDING", "APPROVED"] } } }),
  ]) : [[], [], [], null];
  return (
    <div>
      <PageHeader title="User-specific operations" subtitle="Pick an employee to act on their behalf: leave, balances, shift, onboarding and exit." />
      <form className="card mb-5 flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-[240px] flex-1"><span className="label">Employee</span>
          <select name="u" defaultValue={u?.id ?? ""} className="input" required><option value="">Choose an employee…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.empCode})</option>)}</select>
        </label>
        <button className="btn-primary">Open</button>
      </form>
      {!u ? <Card><Empty title="No employee selected" hint="Choose someone above to see their actions." /></Card> : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-1">
            <div className="flex items-center gap-3"><Avatar name={u.name} photo={u.photo} size={52} />
              <div><div className="font-display text-lg font-bold">{u.name}</div><div className="text-sm text-muted">{u.empCode} · {u.designation}</div></div></div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="label">Department</dt><dd>{u.department?.name ?? "—"}</dd></div>
              <div><dt className="label">Reports to</dt><dd>{u.manager?.name ?? "—"}</dd></div>
              <div><dt className="label">Shift</dt><dd>{u.shift?.name ?? "General"}</dd></div>
              <div><dt className="label">Joined</dt><dd>{fmtDate(dateKey(u.joinDate))}</dd></div>
            </dl>
            <Link href={`/operations/employees/${u.id}`} className="btn-ghost btn-sm mt-4 w-full justify-center"><Pencil size={13} /> Edit full profile</Link>
          </Card>

          <Card title="Actions" className="lg:col-span-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <FormModal label="Apply leave on behalf" title={`Apply leave for ${u.name}`} action={applyLeave} className="btn-ghost justify-start" icon={<CalendarPlus size={16} />}>
                <input type="hidden" name="userId" value={u.id} />
                <LeaveFields today={today} rhDates={await upcomingRestricted(today, u.locationId)} types={balances.map((b) => ({ id: b.type.id, name: b.type.name, available: "event" in b && b.event ? Infinity : b.available - b.pending, restricted: b.type.restrictedOnly, note: "event" in b && b.event ? `up to ${b.event.perOccasion} day(s) per occasion` : "half" in b ? b.half : undefined }))} />
                <Check name="approveNow" label="Approve immediately" defaultChecked />
              </FormModal>
              <FormModal label="Adjust leave balance" title={`Adjust balance — ${u.name}`} action={adjustBalance} className="btn-ghost justify-start" icon={<Scale size={16} />} submitLabel="Adjust">
                <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="year" value={year} />
                <Row><Field label="Leave type"><select name="leaveTypeId" className="input">{balances.filter((b) => !b.type.isCompOff).map((b) => <option key={b.type.id} value={b.type.id}>{b.type.name}</option>)}</select></Field>
                  <Field label="Days (+ to add, − to deduct)"><input type="number" step="0.25" name="days" className="input" required /></Field></Row>
                <Field label="Reason"><input name="reason" className="input" required /></Field>
              </FormModal>
              <FormModal label="Change shift" title={`Change shift — ${u.name}`} action={mapShift} className="btn-ghost justify-start" icon={<Clock3 size={16} />}>
                <input type="hidden" name="userIds" value={u.id} />
                <Field label="Shift"><select name="shiftId" className="input" defaultValue={u.shiftId ?? ""}><option value="">General (default)</option>{shifts.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.start}–{s.end}</option>)}</select></Field>
              </FormModal>
              {u.onboarding ? <Link href={`/operations/onboarding/${u.onboarding.id}`} className="btn-ghost justify-start"><Rocket size={16} /> Onboarding · {u.onboarding.status.toLowerCase().replace("_", " ")}</Link>
                : <ActionButton action={startOnboardingFor.bind(null, u.id)} label="Start onboarding" className="btn-ghost justify-start" icon={<Rocket size={16} />} />}
              {exit ? <Link href="/operations/offboarding" className="btn-ghost justify-start"><DoorOpen size={16} /> Exit in progress · {exit.status.toLowerCase()}</Link> : (
                <FormModal label="Record resignation / termination" title={`Exit — ${u.name}`} action={hrAddExit} className="btn-ghost justify-start" icon={<DoorOpen size={16} />} submitLabel="Record">
                  <input type="hidden" name="userId" value={u.id} />
                  <Row><Field label="Exit type"><select name="exitType" className="input"><option value="RESIGNATION">Resignation</option><option value="TERMINATION">Termination</option></select></Field>
                    <Field label="Last working day"><input type="date" name="lastWorkingDate" className="input" required /></Field></Row>
                  <Field label="Reason"><input name="reason" className="input" required /></Field>
                  <Field label="Comments"><textarea name="comments" className="input" /></Field>
                  <Check name="approveNow" label="Approve now (terminations are always approved)" defaultChecked />
                </FormModal>
              )}
            </div>
          </Card>

          <Card title={`Leave balance ${year}`} className="lg:col-span-2" pad={false}>
            <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Type</th><th className="text-right">Credited</th><th className="text-right">Used</th><th className="text-right">Pending</th><th className="text-right">Available</th></tr></thead><tbody>
              {balances.map((b) => <tr key={b.type.id}><td><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: b.type.color }} />{b.type.name}</td><td className="text-right">{b.credited}</td><td className="text-right">{b.used}</td><td className="text-right">{b.pending}</td><td className="text-right font-semibold">{b.available}</td></tr>)}
            </tbody></table></div>
          </Card>
          <Card title="Last 7 attendance days" pad={false}>
            <ul className="divide-y divide-line">{recent.map((a) => <li key={a.id} className="flex items-center justify-between px-5 py-2.5 text-sm"><span>{fmtDate(a.date, { day: "numeric", month: "short", weekday: "short" })}</span><Status s={a.status} /></li>)}
              {!recent.length && <li className="px-5 py-4 text-sm text-muted">No attendance yet.</li>}</ul>
          </Card>
        </div>
      )}
    </div>
  );
}
