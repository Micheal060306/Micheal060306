import { requireUser } from "@/lib/auth";
import { dayStatuses } from "@/lib/attendance";
import { dateKey } from "@/lib/time";
import { MonthCalendar, MonthNav, calendarTitle, monthBounds } from "@/components/month-calendar";
import { PageHeader } from "@/components/ui";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : dateKey().slice(0, 7);
  const { from, to } = monthBounds(month);
  const days = await dayStatuses(me, from, to);
  return (
    <div>
      <PageHeader title={calendarTitle(month)} subtitle="Attendance, leave and holidays at a glance." actions={<MonthNav month={month} base="/home/calendar" />} />
      <MonthCalendar days={days} today={dateKey()} />
    </div>
  );
}
