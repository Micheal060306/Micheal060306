import { requireUser } from "@/lib/auth";
import { dayStatuses } from "@/lib/attendance";
import { dateKey } from "@/lib/time";
import { MonthCalendar, MonthNav, calendarTitle, monthBounds } from "@/components/month-calendar";
import { PageHeader } from "@/components/ui";

export default async function AttendanceCalendar({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireUser();
  const m = (await searchParams).month;
  const month = /^\d{4}-\d{2}$/.test(m ?? "") ? m! : dateKey().slice(0, 7);
  const { from, to } = monthBounds(month);
  const days = await dayStatuses(me, from, to);
  const c = (s: string) => days.filter((d) => d.status === s).length;
  return (
    <div>
      <PageHeader title={calendarTitle(month)} subtitle={`Present ${c("PRESENT") + c("LATE")} · Half day ${c("HALF_DAY")} · Leave ${c("LEAVE")} · Absent ${c("ABSENT")} · Holidays ${c("HOLIDAY")}`} actions={<MonthNav month={month} base="/attendance/calendar" />} />
      <MonthCalendar days={days} today={dateKey()} />
    </div>
  );
}
