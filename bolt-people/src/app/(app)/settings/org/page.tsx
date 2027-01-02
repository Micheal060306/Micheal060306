import Link from "next/link";
import { Pencil } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { letterName } from "@/lib/approvals";
import { getSettings } from "@/lib/settings";
import { saveLetterTemplate, upsertLocation } from "@/app/actions/admin";
import { saveSettingKeys } from "@/app/actions/ops";
import { ActionForm, Submit } from "@/components/action-form";
import { Field, Row } from "@/components/fields";
import { LocationFields } from "@/components/org-fields";
import { FormModal } from "@/components/request-bits";
import { Card, PageHeader } from "@/components/ui";

const TABS = [["org", "Organization details"], ["locations", "Locations"], ["letters", "Letter templates"], ["more", "Other setup"]] as const;

export default async function OrgSetup({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const tab = (await searchParams).tab ?? "org";
  const [s, locations, templates, headcount] = await Promise.all([
    getSettings(),
    db.location.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } }),
    db.letterTemplate.findMany({ orderBy: { type: "asc" } }),
    db.user.count({ where: { active: true } }),
  ]);
  return (
    <div>
      <PageHeader title="Organization setup" subtitle="Company profile, work locations and letter templates." />
      <div className="mb-5 flex flex-wrap gap-2">{TABS.map(([k, l]) => <Link key={k} href={`?tab=${k}`} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ring-inset ${tab === k ? "bg-ink text-white ring-ink" : "bg-surface text-muted ring-line hover:text-ink"}`}>{l}</Link>)}</div>

      {tab === "org" && <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Organization details" className="lg:col-span-2">
          <ActionForm action={saveSettingKeys} className="space-y-4">
            <Row><Field label="Organization name"><input name="orgName" className="input" required defaultValue={s.orgName} /></Field>
              <Field label="Organization type"><select name="orgType" className="input" defaultValue={s.orgType}>{["Private Limited", "LLP", "Partnership", "Proprietorship", "Public Limited", "Trust / NGO", "Educational institution"].map((t) => <option key={t}>{t}</option>)}</select></Field></Row>
            <Row><Field label="Website"><input name="website" className="input" defaultValue={s.website} /></Field><Field label="Contact person"><input name="contactPerson" className="input" defaultValue={s.contactPerson} /></Field></Row>
            <Row><Field label="Contact phone"><input name="contactPhone" className="input" defaultValue={s.contactPhone} /></Field><Field label="Contact email"><input type="email" name="contactEmail" className="input" defaultValue={s.contactEmail} /></Field></Row>
            <Field label="Registered address"><textarea name="orgAddress" rows={3} className="input" defaultValue={s.orgAddress} /></Field>
            <Field label="Quick links (dashboard)" hint="One per line: Label|https://url"><textarea name="quickLinks" className="input min-h-24 font-mono text-xs" defaultValue={s.quickLinks} /></Field>
            <Submit>Save organization</Submit>
          </ActionForm>
        </Card>
        <Card title="Licences">
          <ActionForm action={saveSettingKeys} className="space-y-3">
            <Field label="Licensed users"><input type="number" min="1" name="licenceCount" className="input" defaultValue={s.licenceCount} /></Field>
            <div className="h-2 overflow-hidden rounded-full bg-canvas"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, (headcount / Math.max(1, Number(s.licenceCount))) * 100)}%` }} /></div>
            <p className="text-sm text-muted">{headcount} of {s.licenceCount} used by active employees.</p>
            <Submit>Save</Submit>
          </ActionForm>
        </Card>
      </div>}

      {tab === "locations" && <Card title="Locations" action={<FormModal label="Add location" title="Add location" action={upsertLocation} className="btn-primary btn-sm" submitLabel="Save"><LocationFields /></FormModal>} pad={false}>
        <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Location</th><th>Address</th><th>Coordinates</th><th>Employees</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
          {locations.map((l) => <tr key={l.id}><td className="font-medium">{l.name}<div className="text-xs text-muted">{l.state}</div></td><td className="max-w-72 text-muted">{l.address}</td><td className="text-xs text-muted">{l.lat != null ? `${l.lat}, ${l.lng}` : "—"}</td><td>{l._count.users}</td>
            <td><FormModal label="" title={`Edit ${l.name}`} action={upsertLocation} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><LocationFields l={l} /></FormModal></td></tr>)}
        </tbody></table></div>
        {locations.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted"><b className="block text-ink">No locations yet</b>Add your offices so employees and holidays can be assigned to them. Coordinates are optional and only used for reference.</p>}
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
        {[["Departments", "/operations/employees/departments", "Departments, heads and hierarchy."], ["Designations", "/operations/employees/designations", "Job titles and levels."],
          ["Shifts", "/operations/shift", "Shift timings, grace and weekly offs."], ["Holidays", "/operations/leave/holidays", "Holidays and restricted holidays per location."],
          ["Leave types & policies", "/operations/leave/policy", "Entitlement, applicability and restrictions."], ["Announcements", "/home/org/announcements", "Post news with optional acknowledgement."],
          ["Policies & files", "/home/org/policies", "Upload policies and organization files."], ["Jobs", "/time/jobs", "Jobs and budgets per department, for time tracking."], ["Checklists", "/tasks/checklists", "Onboarding and other task checklists."]].map(([t, h, d]) => (
          <Link key={h} href={h}><Card className="h-full transition hover:shadow-pop"><div className="font-semibold">{t}</div><p className="mt-1 text-sm text-muted">{d}</p></Card></Link>
        ))}
      </div>}
    </div>
  );
}
