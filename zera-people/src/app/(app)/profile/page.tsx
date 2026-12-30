import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/roles";
import { shiftFor } from "@/lib/shift";
import { dateKey, fmtDate, fmtHm } from "@/lib/time";
import { updateMyProfile } from "@/app/actions/workspace";
import { Field, Row } from "@/components/fields";
import { PhotoUpload } from "@/components/photo-upload";
import { FormModal } from "@/components/request-bits";
import { Avatar, Badge, Card } from "@/components/ui";

const ROLE: Record<string, string> = { SUPER_ADMIN: "Super admin", ADMIN: "HR admin", MANAGER: "Manager", EMPLOYEE: "Employee" };

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const me = await requireUser();
  const id = (await searchParams).id ?? me.id;
  const u = await db.user.findUnique({ where: { id }, include: { department: true, location: true, manager: true, shift: true, _count: { select: { reports: true } } } });
  if (!u) notFound();
  const own = u.id === me.id;
  const seePersonal = own || isAdmin(me) || u.managerId === me.id;
  const shift = await shiftFor(u);
  const yrs = Math.floor((Date.now() - u.joinDate.getTime()) / (365.25 * 864e5));
  const sec = (rows: [string, string | null | undefined][]) => (
    <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">{rows.map(([k, v]) => <div key={k}><dt className="label">{k}</dt><dd className="whitespace-pre-wrap text-sm font-medium">{v || "—"}</dd></div>)}</dl>
  );
  return (
    <div className="space-y-5">
      <div className="card overflow-hidden">
        <div className="h-28 bg-[radial-gradient(circle_at_20%_20%,#8B3DFF_0,#110c22_60%)]" />
        <div className="flex flex-wrap items-end gap-5 px-6 pb-5">
          <div className="-mt-12 rounded-full ring-4 ring-white"><Avatar name={u.name} photo={u.photo} size={96} /></div>
          <div className="flex-1 pt-3">
            <div className="font-display text-xl font-bold">{u.name}</div>
            <div className="text-sm text-muted">{u.empCode} · {u.designation}{u.department ? ` · ${u.department.name}` : ""}</div>
            <div className="mt-2 flex flex-wrap gap-2"><Badge tone="brand">{ROLE[u.role] ?? u.role}</Badge><Badge>{u.employeeType.toLowerCase()}</Badge>{!u.active && <Badge tone="red">Inactive</Badge>}</div>
          </div>
          {own && <div className="flex flex-col items-end gap-1"><PhotoUpload />
            <FormModal label="Edit personal info" title="Edit personal information" action={updateMyProfile} icon={<Pencil size={14} />} className="btn-ghost btn-sm" submitLabel="Save">
              <Row><Field label="Mobile"><input name="phone" className="input" defaultValue={u.phone} /></Field><div /></Row>
              <Field label="Address"><textarea name="address" className="input" defaultValue={u.address} /></Field>
              <Row>
                <Field label="Emergency contact name"><input name="emergencyName" className="input" defaultValue={u.emergencyName} /></Field>
                <Field label="Emergency contact phone"><input name="emergencyPhone" className="input" defaultValue={u.emergencyPhone} /></Field>
              </Row>
              <Field label="Education"><textarea name="education" className="input" defaultValue={u.education} placeholder="Degree, institution, year — one per line" /></Field>
              <Field label="Work experience"><textarea name="experience" className="input" defaultValue={u.experience} placeholder="Company, role, years — one per line" /></Field>
            </FormModal></div>}
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Work information">{sec([
          ["Employee ID", u.empCode], ["Email", u.email], ["Department", u.department?.name], ["Designation", u.designation],
          ["Reporting manager", u.manager?.name], ["Direct reports", String(u._count.reports)], ["Date of joining", fmtDate(dateKey(u.joinDate))],
          ["Experience here", `${yrs} yr${yrs === 1 ? "" : "s"}`], ["Employee type", u.employeeType.toLowerCase()], ["Work location", u.location?.name],
          ["Shift", `${shift.name} · ${fmtHm(shift.start)} – ${fmtHm(shift.end)}${shift.satEnd ? ` (Sat till ${fmtHm(shift.satEnd)})` : ""}`], ["Saturday", { FULL: "Working", HALF: "0.5 weekend", OFF: "Off", ALT: "2nd & 4th off" }[shift.saturday]],
        ])}</Card>
        {seePersonal ? (
          <Card title="Personal information">{sec([
            ["Mobile", u.phone], ["Date of birth", u.dob ? fmtDate(u.dob) : null], ["Gender", u.gender], ["Address", u.address],
            ["Emergency contact", [u.emergencyName, u.emergencyPhone].filter(Boolean).join(" · ")],
          ])}</Card>
        ) : <Card title="Contact">{sec([["Mobile", u.phone], ["Email", u.email]])}</Card>}
        {seePersonal && <Card title="Education">{sec([["Qualifications", u.education]])}</Card>}
        {seePersonal && <Card title="Work experience">{sec([["Previous roles", u.experience]])}</Card>}
      </div>
      {own && <p className="text-xs text-muted">Work details are managed by HR. Contact them to change your department, manager or shift.</p>}
    </div>
  );
}
