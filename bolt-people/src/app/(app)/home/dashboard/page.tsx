import Link from "next/link";
import { Cake, ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { balancesFor } from "@/lib/leave";
import { dayStatuses } from "@/lib/attendance";
import { getSettings } from "@/lib/settings";
import { addDays, dateKey, fmtDate } from "@/lib/time";
import { WidgetGrid } from "@/components/widget-grid";
import { Avatar } from "@/components/ui";
import { isAdmin } from "@/lib/roles";

export default async function Dashboard() {
  const me = await requireUser();
  const today = dateKey();
  const year = Number(today.slice(0, 4));
  const [users, news, balances, days, s] = await Promise.all([
    db.user.findMany({ where: { active: true }, include: { department: true, location: true }, orderBy: { joinDate: "desc" } }),
    db.announcement.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
    balancesFor(me.id, year),
    dayStatuses(me, `${year}-01-01`, today),
    getSettings(),
  ]);
  const bdays = users.filter((u) => u.dob?.slice(5) === today.slice(5));
  const newHires = users.filter((u) => dateKey(u.joinDate) >= addDays(today, -30)).slice(0, 6);
  const absent = days.filter((d) => d.status === "ABSENT").reduce((a, d) => a + d.weight, 0);
  const links = s.quickLinks.split("\n").map((l) => l.split("|")).filter((p) => p.length === 2);

  const widgets = [
    { key: "birthday", title: "Birthday today", node: bdays.length ? (
      <ul className="divide-y divide-line">{bdays.map((u) => <li key={u.id} className="flex items-center gap-3 px-5 py-3"><Avatar name={u.name} photo={u.photo} size={36} /><div className="text-sm"><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.designation}</div></div><Cake size={18} className="ml-auto text-pink-500" /></li>)}</ul>
    ) : <p className="px-5 py-8 text-center text-sm text-muted">No birthdays today.</p> },
    { key: "hires", title: "New Hires", node: newHires.length ? (
      <ul className="divide-y divide-line">{newHires.map((u) => (
        <li key={u.id} className="flex items-center gap-3 px-5 py-3"><Avatar name={u.name} photo={u.photo} size={36} />
          <div className="min-w-0 text-sm"><div className="font-medium">{u.name}</div><div className="truncate text-xs text-muted">{[u.designation, u.department?.name, u.location?.name].filter(Boolean).join(" · ")}</div>{u.phone && <div className="text-xs text-muted">{u.phone}</div>}</div>
        </li>))}</ul>
    ) : <p className="px-5 py-8 text-center text-sm text-muted">No new hires in the last 30 days.</p> },
    { key: "leave", title: "Leave Report", node: (
      <div className="grid grid-cols-2 gap-3 p-5">
        <div className="rounded-xl bg-red-50 p-3"><div className="text-xs font-semibold text-red-700">Absent</div><div className="font-display text-2xl font-bold">{absent}</div></div>
        {balances.filter((b): boolean => !("event" in b && b.event)).map((b) => <div key={b.type.id} className="rounded-xl bg-canvas p-3"><div className="flex items-center gap-1.5 truncate text-xs font-semibold"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: b.type.color }} aria-hidden />{b.type.name}</div><div className="font-display text-2xl font-bold">{b.type.paid ? b.available : "—"}</div><div className="text-[11px] text-muted">available</div></div>)}
      </div>
    ) },
    { key: "news", title: "Announcements", wide: true, node: news.length ? (
      <ul className="divide-y divide-line">{news.map((n) => <li key={n.id} className="px-5 py-3"><div className="text-sm font-semibold">{n.title}</div><div className="line-clamp-2 text-sm text-muted">{n.body}</div><div className="mt-1 text-[11px] text-muted">{fmtDate(dateKey(n.createdAt))}</div></li>)}</ul>
    ) : <p className="px-5 py-8 text-center text-sm text-muted">No announcements.</p> },
    { key: "links", title: "Quick Links", node: (
      links.length === 0 ? <p className="px-5 py-8 text-center text-sm text-muted">{isAdmin(me) ? <>No links yet. <Link href="/settings/org" className="font-semibold text-brand-600 hover:underline">Add quick links</Link> for your team.</> : "Your HR team hasn't added any links yet."}</p> : <ul className="space-y-1 p-3">{links.map(([label, url]) => <li key={url}><a href={url} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-brand-50">{label}<ExternalLink size={14} className="text-muted" /></a></li>)}</ul>
    ) },
    { key: "favorites", title: "Favorites", node: (
      <ul className="space-y-1 p-3">{[["Apply leave", "/leave?apply=1"], ["Time logs", "/time"], ["Attendance summary", "/attendance"], ["My tasks", "/tasks"], ["Request a letter", "/letters"]].map(([l, h]) => <li key={h}><Link href={h} className="block rounded-lg px-3 py-2 text-sm hover:bg-brand-50">{l}</Link></li>)}</ul>
    ) },
  ];
  return <><h1 className="sr-only">Dashboard</h1><WidgetGrid widgets={widgets} /></>;
}
