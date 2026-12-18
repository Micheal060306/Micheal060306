import { requireUser } from "@/lib/auth";
import { fmtDate, dateKey } from "@/lib/time";
import { getSettings } from "@/lib/settings";
import { Avatar, Badge, Card, PageHeader } from "@/components/ui";

export default async function ProfilePage() {
  const u = await requireUser();
  const s = await getSettings();
  const rows: [string, string][] = [
    ["Employee ID", u.empCode], ["Email", u.email], ["Phone", u.phone || "—"], ["Department", u.department?.name ?? "—"],
    ["Designation", u.designation || "—"], ["Reporting to", u.manager?.name ?? "—"], ["Date of joining", fmtDate(dateKey(u.joinDate))],
    ["Work location", u.office ? `${u.office.name} (geofence ${u.office.radiusM} m)` : "Not assigned"], ["Shift", `${s.shiftStart} – ${s.shiftEnd}`],
  ];
  return (
    <div>
      <PageHeader title="My profile" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card flex flex-col items-center p-8 text-center">
          <Avatar name={u.name} size={88} />
          <div className="mt-4 font-display text-xl font-bold">{u.name}</div>
          <div className="text-sm text-muted">{u.designation}</div>
          <div className="mt-3 flex gap-2"><Badge tone="brand">{u.role}</Badge>{u.allowRemote && <Badge tone="sun">Remote allowed</Badge>}</div>
        </div>
        <Card className="lg:col-span-2" title="Work information">
          <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {rows.map(([k, v]) => <div key={k}><dt className="label">{k}</dt><dd className="text-sm font-medium">{v}</dd></div>)}
          </dl>
          <p className="mt-6 text-xs text-muted">To change any of these details, contact HR.</p>
        </Card>
      </div>
    </div>
  );
}
