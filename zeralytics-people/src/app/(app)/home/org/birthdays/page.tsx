import { Cake } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { Avatar, Card, Empty, PageHeader, Segmented } from "@/components/ui";

export default async function Birthdays({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requireUser();
  const view = (await searchParams).view === "month" ? "month" : "week";
  const today = dateKey();
  const users = await db.user.findMany({ where: { active: true, dob: { not: null } }, select: { id: true, name: true, designation: true, photo: true, dob: true, department: { select: { name: true } } } });
  const mmdd = (d: string) => d.slice(5);
  const upcoming = (offsetDays: number) => {
    const t = new Date(today + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + offsetDays); return t.toISOString().slice(5, 10);
  };
  const window = view === "week" ? Array.from({ length: 7 }, (_, i) => upcoming(i)) : null;
  const list = users
    .filter((u) => (window ? window.includes(mmdd(u.dob!)) : u.dob!.slice(5, 7) === today.slice(5, 7)))
    .sort((a, b) => (window ? window.indexOf(mmdd(a.dob!)) - window.indexOf(mmdd(b.dob!)) : mmdd(a.dob!).localeCompare(mmdd(b.dob!))));
  return (
    <div>
      <PageHeader title="Birthday Folks" subtitle="Wish your colleagues on their day."
        actions={<Segmented active={view === "week" ? "Next 7 days" : "This month"} items={[{ label: "Next 7 days", href: "?view=week" }, { label: "This month", href: "?view=month" }]} />} />
      {list.length === 0 ? <Card><Empty icon={<Cake size={20} />} title="No birthdays in this period" /></Card> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((u) => {
            const isToday = mmdd(u.dob!) === mmdd(today);
            return (
              <div key={u.id} className={`card flex items-center gap-4 p-5 ${isToday ? "ring-2 ring-sun-400" : ""}`}>
                <Avatar name={u.name} photo={u.photo} size={48} />
                <div className="flex-1"><div className="font-semibold">{u.name}</div><div className="text-xs text-muted">{u.designation}{u.department ? ` · ${u.department.name}` : ""}</div></div>
                <div className="text-right"><div className="text-sm font-semibold text-brand-600">{fmtDate(`2000-${mmdd(u.dob!)}`, { day: "numeric", month: "short" })}</div>{isToday && <div className="text-[11px] font-semibold text-amber-700">Today 🎂</div>}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
