import Link from "next/link";
import { Pencil } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { letterName } from "@/lib/approvals";
import { getSettings } from "@/lib/settings";
import { addDepartment, saveLetterTemplate, saveOrgSettings, upsertLocation, upsertShift } from "@/app/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";
import { Check, Field, Row } from "@/components/fields";
import { FormModal } from "@/components/request-bits";
import { Card, PageHeader } from "@/components/ui";

const TABS = [["org", "Organization"], ["shifts", "Shifts"], ["locations", "Locations"], ["departments", "Departments"], ["letters", "Letter templates"], ["more", "Other settings"]] as const;
const SAT: Record<string, string> = { FULL: "Working day", HALF: "0.5 weekend (half day)", OFF: "Off", ALT: "2nd & 4th Saturday off" };

type Sh = { id?: string; name?: string; start?: string; end?: string; graceMinutes?: number; halfDayMinutes?: number; saturday?: string; sundayOff?: boolean };
function ShiftFields({ s = {} }: { s?: Sh }) {
  return (
    <>
      {s.id && <input type="hidden" name="id" value={s.id} />}
      <Field label="Shift name"><input name="name" className="input" required defaultValue={s.name} /></Field>
      <Row><Field label="Start"><input type="time" name="start" className="input" required defaultValue={s.start ?? "10:00"} /></Field><Field label="End"><input type="time" name="end" className="input" required defaultValue={s.end ?? "18:30"} /></Field></Row>
      <Row><Field label="Late after (grace minutes)"><input type="number" min="0" name="graceMinutes" className="input" defaultValue={s.graceMinutes ?? 15} /></Field>
        <Field label="Half day below (minutes worked)"><input type="number" min="0" name="halfDayMinutes" className="input" defaultValue={s.halfDayMinutes ?? 270} /></Field></Row>
      <Field label="Saturday"><select name="saturday" className="input" defaultValue={s.saturday ?? "HALF"}>{Object.entries(SAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Check name="sundayOff" label="Sunday is a weekly off" defaultChecked={s.sundayOff ?? true} />
    </>
  );
}
type Lo = { id?: string; name?: string; state?: string; address?: string; lat?: number | null; lng?: number | null };
function LocationFields({ l = {} }: { l?: Lo }) {
  return (
    <>
      {l.id && <input type="hidden" name="id" value={l.id} />}
      <Row><Field label="Location name"><input name="name" className="input" required defaultValue={l.name} /></Field><Field label="State"><input name="state" className="input" defaultValue={l.state ?? "Tamil Nadu"} /></Field></Row>
      <Field label="Address"><textarea name="address" className="input" defaultValue={l.address} /></Field>
      <Row><Field label="Latitude (optional)"><input name="lat" className="input" defaultValue={l.lat ?? ""} /></Field><Field label="Longitude (optional)"><input name="lng" className="input" defaultValue={l.lng ?? ""} /></Field></Row>
      <p className="text-xs text-muted">Coordinates only show distance on check-ins for reference. Nothing is blocked or flagged.</p>
    </>
  );
}
type De = { id?: string; name?: string; email?: string; headId?: string | null; parentId?: string | null };
function DeptFields({ d = {}, users, depts }: { d?: De; users: { id: string; name: string }[]; depts: { id: string; name: string }[] }) {
  return (
    <>
      {d.id && <input type="hidden" name="id" value={d.id} />}
      <Row><Field label="Department name"><input name="name" className="input" required defaultValue={d.name} /></Field><Field label="Mail alias"><input type="email" name="email" className="input" defaultValue={d.email} /></Field></Row>
      <Row>
        <Field label="Department head"><select name="headId" className="input" defaultValue={d.headId ?? ""}><option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
        <Field label="Parent department"><select name="parentId" className="input" defaultValue={d.parentId ?? ""}><option value="">—</option>{depts.filter((x) => x.id !== d.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      </Row>
    </>
  );
}

export default async function Settings({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const tab = (await searchParams).tab ?? "org";
  const [s, shifts, locations, depts, users, templates] = await Promise.all([
    getSettings(),
    db.shift.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } }),
    db.location.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } }),
    db.department.findMany({ include: { _count: { select: { users: true } }, parent: true }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.letterTemplate.findMany({ orderBy: { type: "asc" } }),
  ]);
  const uname = (id: string | null) => users.find((u) => u.id === id)?.name ?? "—";
  return (
    <div>
      <PageHeader title="Settings" subtitle="Organization-wide configuration." />
      <div className="mb-5 flex flex-wrap gap-2">{TABS.map(([k, l]) => <Link key={k} href={`?tab=${k}`} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ring-inset ${tab === k ? "bg-ink text-white ring-ink" : "bg-white text-muted ring-line hover:text-ink"}`}>{l}</Link>)}</div>

      {tab === "org" && <Card title="Organization">
        <ActionForm action={saveOrgSettings} className="max-w-2xl space-y-4">
          <Row><Field label="Organization name"><input name="orgName" className="input" defaultValue={s.orgName} /></Field><Field label="Website"><input name="website" className="input" defaultValue={s.website} /></Field></Row>
          <Row><Field label="Hourly permission per month (minutes)" hint="0 = no limit"><input type="number" min="0" name="permissionLimitMinutes" className="input" defaultValue={s.permissionLimitMinutes} /></Field>
            <Field label="Day-plan slot length (minutes)"><select name="slotMinutes" className="input" defaultValue={s.slotMinutes}>{["30", "45", "60", "90"].map((v) => <option key={v}>{v}</option>)}</select></Field></Row>
          <Field label="Forgot to check out" hint="Applies once the day is over. The employee is notified and can raise a regularization to restore the day.">
            <select name="absentOnMissedCheckout" className="input" defaultValue={s.absentOnMissedCheckout}><option value="1">Mark the day as absent</option><option value="0">Leave it open (no change)</option></select>
          </Field>
          <Field label="Quick links (dashboard)" hint="One per line: Label|https://url"><textarea name="quickLinks" className="input min-h-28 font-mono text-xs" defaultValue={s.quickLinks} /></Field>
          <Submit>Save settings</Submit>
        </ActionForm>
      </Card>}

      {tab === "shifts" && <Card title="Shifts" action={<FormModal label="Add shift" title="Add shift" action={upsertShift} className="btn-primary btn-sm" submitLabel="Save"><ShiftFields /></FormModal>} pad={false}>
        <table className="table"><thead><tr><th>Shift</th><th>Timing</th><th>Grace</th><th>Half day below</th><th>Saturday</th><th>Sunday</th><th>Employees</th><th /></tr></thead><tbody>
          {shifts.map((x) => <tr key={x.id}><td className="font-medium">{x.name}</td><td>{x.start} – {x.end}</td><td>{x.graceMinutes} min</td><td>{Math.floor(x.halfDayMinutes / 60)}h {x.halfDayMinutes % 60}m</td><td>{SAT[x.saturday]}</td><td>{x.sundayOff ? "Off" : "Working"}</td><td>{x._count.users}</td>
            <td><FormModal label="" title={`Edit ${x.name}`} action={upsertShift} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><ShiftFields s={x} /></FormModal></td></tr>)}
        </tbody></table>
        <p className="px-5 py-3 text-xs text-muted">Employees without a shift use the General shift (10:00–18:30, Saturday 0.5 weekend).</p>
      </Card>}

      {tab === "locations" && <Card title="Locations" action={<FormModal label="Add location" title="Add location" action={upsertLocation} className="btn-primary btn-sm" submitLabel="Save"><LocationFields /></FormModal>} pad={false}>
        <table className="table"><thead><tr><th>Location</th><th>Address</th><th>Coordinates</th><th>Employees</th><th /></tr></thead><tbody>
          {locations.map((l) => <tr key={l.id}><td className="font-medium">{l.name}<div className="text-xs text-muted">{l.state}</div></td><td className="max-w-72 text-muted">{l.address}</td><td className="text-xs text-muted">{l.lat != null ? `${l.lat}, ${l.lng}` : "—"}</td><td>{l._count.users}</td>
            <td><FormModal label="" title={`Edit ${l.name}`} action={upsertLocation} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><LocationFields l={l} /></FormModal></td></tr>)}
        </tbody></table>
      </Card>}

      {tab === "departments" && <Card title="Departments" action={<FormModal label="Add department" title="Add department" action={addDepartment} className="btn-primary btn-sm" submitLabel="Save"><DeptFields users={users} depts={depts} /></FormModal>} pad={false}>
        <table className="table"><thead><tr><th>Department</th><th>Mail alias</th><th>Head</th><th>Parent</th><th>Employees</th><th /></tr></thead><tbody>
          {depts.map((d) => <tr key={d.id}><td className="font-medium">{d.name}</td><td className="text-muted">{d.email || "—"}</td><td>{uname(d.headId)}</td><td className="text-muted">{d.parent?.name ?? "—"}</td><td>{d._count.users}</td>
            <td><FormModal label="" title={`Edit ${d.name}`} action={addDepartment} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><DeptFields d={d} users={users} depts={depts} /></FormModal></td></tr>)}
        </tbody></table>
      </Card>}

      {tab === "letters" && <div className="space-y-4">
        <p className="text-sm text-muted">Merge fields: {"{{name}} {{empCode}} {{designation}} {{department}} {{joinDate}} {{today}} {{address}} {{purpose}} {{lastWorkingDate}} {{orgName}} {{title}}"}</p>
        {["ADDRESS_PROOF", "BONAFIDE", "EXPERIENCE"].map((type) => {
          const t = templates.find((x) => x.type === type);
          return (
            <Card key={type} title={letterName(type)}>
              <ActionForm action={saveLetterTemplate} className="space-y-3">
                <input type="hidden" name="type" value={type} />
                <Row><Field label="Heading"><input name="title" className="input" defaultValue={t?.title ?? letterName(type)} /></Field><Field label="Signatory"><input name="signatory" className="input" defaultValue={t?.signatory ?? "HR Manager"} /></Field></Row>
                <Field label="Body"><textarea name="body" className="input min-h-40 font-mono text-xs" defaultValue={t?.body} /></Field>
                <Submit>Save template</Submit>
              </ActionForm>
            </Card>
          );
        })}
      </div>}

      {tab === "more" && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[["Holidays", "/leave/holidays", "Add holidays and restricted holidays per location."], ["Leave types & credits", "/admin/leave", "Quarterly credits, carry forward, comp-off."], ["Announcements", "/home/org/announcements", "Post news with optional acknowledgement."],
          ["Policies & files", "/home/org/policies", "Upload policies and organization files."], ["Projects & jobs", "/time/projects", "Projects, jobs and budgets for time tracking."], ["Checklists", "/tasks/checklists", "Onboarding and other task checklists."]].map(([t, h, d]) => (
          <Link key={h} href={h}><Card className="h-full transition hover:shadow-pop"><div className="font-semibold">{t}</div><p className="mt-1 text-sm text-muted">{d}</p></Card></Link>
        ))}
      </div>}
    </div>
  );
}
