import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { fmtDate, fmtDuration } from "@/lib/time";
import { cx } from "./ui";

type Day = { date: string; status: string; label: string; weight: number; att: { workMinutes: number; checkOutAt: Date | null } | null };

export function monthBounds(m: string) {
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { from: `${m}-01`, to: `${m}-${String(last).padStart(2, "0")}` };
}
export function shiftMonth(m: string, n: number) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
}

export function MonthNav({ month, base }: { month: string; base: string }) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
      <Link href={`${base}?month=${shiftMonth(month, -1)}`} className="rounded-lg p-2 hover:bg-canvas" aria-label="Previous month"><ChevronLeft size={16} /></Link>
      <form action={base} className="contents"><input type="month" name="month" placeholder="YYYY-MM" pattern="\d{4}-\d{2}" title="Year and month, e.g. 2027-01" defaultValue={month} className="rounded-lg px-2 py-1 text-sm font-semibold" aria-label="Pick month" /></form>
      <Link href={`${base}?month=${shiftMonth(month, 1)}`} className="rounded-lg p-2 hover:bg-canvas" aria-label="Next month"><ChevronRight size={16} /></Link>
    </div>
  );
}

const chip: Record<string, string> = {
  PRESENT: "bg-emerald-100 text-emerald-800", LATE: "bg-sun-100 text-amber-800", HALF_DAY: "bg-sky-100 text-sky-800", ABSENT: "bg-red-100 text-red-700",
  LEAVE: "bg-brand-100 text-brand-700", HOLIDAY: "bg-amber-100 text-amber-800",
};

export function MonthCalendar({ days, today }: { days: Day[]; today: string }) {
  const firstDow = new Date(days[0].date + "T00:00:00Z").getUTCDay();
  return (
    <div className="card p-4">
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: firstDow }).map((_, i) => <div key={"b" + i} />)}
        {days.map((d) => {
          const weekend = d.status === "WEEKOFF";
          let text = "";
          if (d.att && d.status === "ABSENT") text = "Absent · no check-out";
          else if (d.att) text = d.status === "HALF_DAY" ? `0.5 day Present · ${fmtDuration(d.att.workMinutes)}` : `Present · ${d.att.checkOutAt ? fmtDuration(d.att.workMinutes) : "in"}`;
          else if (d.status === "LEAVE") text = d.label;
          else if (d.status === "HOLIDAY") text = d.label;
          else if (d.status === "ABSENT") text = "Absent";
          else if (weekend) text = "Weekend";
          return (
            <div key={d.date} className={cx("flex min-h-[84px] flex-col rounded-xl border p-1.5 text-left", d.date === today ? "border-brand-400 ring-2 ring-brand-100" : "border-line", weekend && "bg-canvas")}>
              <span className={cx("text-sm font-bold", d.date === today && "text-brand-600")}>{Number(d.date.slice(8))}</span>
              {d.weight === 0.5 && !d.att && <span className="text-[10px] text-muted">0.5 Weekend</span>}
              {text && !weekend && <span className={cx("mt-auto truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold", chip[d.status] ?? "text-muted")} title={text}>{text}</span>}
              {weekend && <span className="mt-auto text-[10px] text-muted">Weekend</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function calendarTitle(month: string) { return fmtDate(`${month}-01`, { month: "long", year: "numeric" }); }
