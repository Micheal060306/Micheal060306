import { MapPin } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { dateKey, fmtDate } from "@/lib/time";
import { mapsLink } from "@/lib/geo";
import { Card, PageHeader } from "@/components/ui";
import { OrgSettingsForm, OfficeForm, HolidayForm, DeleteHoliday, ProjectForm, ToggleProject, DepartmentForm, AnnouncementForm, DeleteAnnouncement } from "./forms";

export default async function SettingsPage() {
  await requireAdmin();
  const year = dateKey().slice(0, 4);
  const [s, offices, holidays, projects, departments, news] = await Promise.all([
    getSettings(),
    db.office.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } }),
    db.holiday.findMany({ where: { date: { gte: `${year}-01-01` } }, orderBy: { date: "asc" } }),
    db.project.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] }),
    db.department.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } }),
    db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 10 }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" subtitle="Shift timings, geofences, holidays, projects and more." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Attendance policy"><OrgSettingsForm s={s} /></Card>
        <Card title="Offices & geofences">
          <ul className="mb-5 space-y-3">
            {offices.map((o) => (
              <li key={o.id} className="flex items-start gap-3 rounded-2xl border border-line p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-500"><MapPin size={18} /></span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{o.name}</div>
                  <div className="text-xs text-muted">{o.address}</div>
                  <a href={mapsLink(o.lat, o.lng)} target="_blank" rel="noreferrer" className="text-xs font-semibold text-brand-500 hover:underline">{o.lat.toFixed(5)}, {o.lng.toFixed(5)} · radius {o.radiusM} m</a>
                  <div className="text-xs text-muted">{o._count.users} employee(s)</div>
                </div>
                <OfficeForm o={o} />
              </li>
            ))}
          </ul>
          <OfficeForm o={null} />
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={`Holidays ${year}`}>
          <ul className="mb-4 max-h-80 divide-y divide-line overflow-y-auto">
            {holidays.map((h) => (
              <li key={h.id} className="flex items-center justify-between py-2 text-sm">
                <span><span className="inline-block w-24 text-muted">{fmtDate(h.date, { day: "numeric", month: "short", weekday: "short" })}</span>{h.name}</span>
                <DeleteHoliday id={h.id} />
              </li>
            ))}
          </ul>
          <HolidayForm />
        </Card>
        <Card title="Projects (for timesheets)">
          <ul className="mb-4 space-y-2">
            {projects.map((p) => (
              <li key={p.id} className={`flex items-center gap-2 text-sm ${p.active ? "" : "opacity-50"}`}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
                <span className="flex-1">{p.name}{p.client && <span className="text-muted"> · {p.client}</span>}</span>
                <ToggleProject id={p.id} active={p.active} />
              </li>
            ))}
          </ul>
          <ProjectForm />
        </Card>
        <div className="space-y-6">
          <Card title="Departments">
            <div className="mb-4 flex flex-wrap gap-2">
              {departments.map((d) => <span key={d.id} className="rounded-full bg-canvas px-3 py-1 text-xs font-medium">{d.name} · {d._count.users}</span>)}
            </div>
            <DepartmentForm />
          </Card>
          <Card title="Announcements">
            <ul className="mb-4 space-y-2">
              {news.map((n) => <li key={n.id} className="flex items-start justify-between gap-2 text-sm"><span><b>{n.title}</b> <span className="text-muted">· {n.body.slice(0, 60)}</span></span><DeleteAnnouncement id={n.id} /></li>)}
            </ul>
            <AnnouncementForm />
          </Card>
        </div>
      </div>
    </div>
  );
}
