import Link from "next/link";
import { Building2, CalendarDays, FileText, Gift, MapPin, Megaphone, Network, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { wallPosts } from "@/lib/wall";
import { Wall } from "@/components/wall";
import { BirthdayBanner } from "@/components/birthday-banner";
import { birthdaysOn } from "@/lib/birthdays";
import { Card } from "@/components/ui";

const SERVICES = [
  { label: "Announcements", href: "/home/org/announcements", icon: Megaphone },
  { label: "Policies", href: "/home/org/policies", icon: FileText },
  { label: "Employee Tree", href: "/home/org/tree", icon: Network },
  { label: "Department Directory", href: "/home/org/directory", icon: Building2 },
  { label: "Birthday Folks", href: "/home/org/birthdays", icon: Gift },
  { label: "Holidays", href: "/leave/holidays", icon: CalendarDays },
];

export default async function OrgOverview() {
  const me = await requireUser();
  const [s, employees, depts, locations, posts] = await Promise.all([
    getSettings(),
    db.user.count({ where: { active: true } }),
    db.department.count(),
    db.location.findMany({ include: { _count: { select: { users: { where: { active: true } } } } }, orderBy: { name: "asc" } }),
    wallPosts(me.id, {}),
  ]);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <h1 className="sr-only">Organization</h1>
      <div className="min-w-0 space-y-5">
        <div className="card relative overflow-hidden p-6">
          <div className="absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-brand-50 to-transparent" />
          <div className="relative">
            <div className="font-display text-2xl font-bold">{s.orgName}</div>
            {s.website && <a href={s.website} target="_blank" rel="noreferrer" className="text-sm text-brand-600 hover:underline">{s.website.replace(/^https?:\/\//, "")}</a>}
            <div className="mt-5 flex flex-wrap gap-6 text-sm">
              <span className="flex items-center gap-2"><Users size={16} className="text-brand-500" /><b>{employees}</b> employees</span>
              <span className="flex items-center gap-2"><Building2 size={16} className="text-brand-500" /><b>{depts}</b> departments</span>
              <span className="flex items-center gap-2"><MapPin size={16} className="text-brand-500" /><b>{locations.length}</b> locations</span>
            </div>
          </div>
        </div>
        <h2 className="text-[15px] font-semibold">Organization Wall</h2>
        <BirthdayBanner meId={me.id} departmentId={null} people={await birthdaysOn()} />
        <Wall posts={posts} placeholder="Share something with everyone at the company…" />
      </div>
      <div className="space-y-5">
        <Card title="Services">
          <div className="grid grid-cols-3 gap-3">
            {SERVICES.map(({ label, href, icon: I }) => (
              <Link key={href} href={href} className="flex flex-col items-center gap-2 rounded-xl p-2 text-center text-[11px] font-medium text-muted hover:bg-canvas hover:text-ink">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-500"><I size={18} /></span>{label}
              </Link>
            ))}
          </div>
        </Card>
        <Card title="Locations" pad={false}>
          <ul className="divide-y divide-line">
            {locations.map((l) => (
              <li key={l.id} className="flex items-start gap-3 px-5 py-3">
                <MapPin size={16} className="mt-0.5 text-brand-500" />
                <div className="flex-1 text-sm"><div className="font-medium">{l.name}</div><div className="text-xs text-muted">{[l.address, l.state].filter(Boolean).join(", ")}</div></div>
                <span className="text-xs font-semibold text-muted">{l._count.users}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
