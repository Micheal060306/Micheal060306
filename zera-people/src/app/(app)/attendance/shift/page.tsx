import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { shiftFor, dayWeight, endOn } from "@/lib/shift";
import { addDays, dateKey, fmtDate, fmtHm } from "@/lib/time";
import { SAT } from "@/components/org-fields";
import { Card, PageHeader } from "@/components/ui";

export default async function MyShift() {
  const me = await requireUser();
  const s = await shiftFor(me);
  const today = dateKey();
  const monday = addDays(today, -((new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7));
  const days = Array.from({ length: 14 }, (_, i) => addDays(monday, i));
  const hol = await db.holiday.findMany({ where: { date: { gte: days[0], lte: days[13] }, OR: [{ locationId: null }, ...(me.locationId ? [{ locationId: me.locationId }] : [])] } });
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="My shift" subtitle="Your working hours and the next two weeks." />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Card><div className="label">Shift</div><div className="font-display text-xl font-bold">{s.name}</div></Card>
        <Card><div className="label">Timing</div><div className="font-display text-xl font-bold">{fmtHm(s.start)} – {fmtHm(s.end)}</div>{s.satEnd && <div className="text-sm font-semibold">Saturday {fmtHm(s.start)} – {fmtHm(s.satEnd)}</div>}<div className="text-xs text-muted">Late after {s.graceMinutes} min grace</div></Card>
        <Card><div className="label">Weekly off</div><div className="text-sm font-semibold">Saturday: {SAT[s.saturday]}</div><div className="text-sm font-semibold">Sunday: {s.sundayOff ? "Off" : "Working"}</div></Card>
      </div>
      <Card title="Schedule" pad={false}>
        <ul className="grid grid-cols-2 gap-px bg-line sm:grid-cols-7">
          {days.map((d) => {
            const h = hol.find((x) => x.date === d);
            const w = h?.classification === "WORKING" ? 1 : h?.classification === "HOLIDAY" ? 0 : dayWeight(d, s);
            const label = h ? (h.classification === "WORKING" ? `Working: ${h.name}` : h.name) : w === 0 ? "Weekly off" : w === 0.5 ? "Half day" : `${fmtHm(s.start)}–${fmtHm(endOn(d, s))}`;
            return (
              <li key={d} className={`bg-surface p-3 text-sm ${d === today ? "ring-2 ring-inset ring-brand-400" : ""} ${w === 0 ? "text-muted" : ""}`}>
                <div className="text-xs font-semibold uppercase">{fmtDate(d, { weekday: "short", day: "numeric", month: "short" })}</div>
                <div className={`mt-1 text-xs ${h && h.classification !== "WORKING" ? "font-semibold text-sun-600" : ""}`}>{label}</div>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
