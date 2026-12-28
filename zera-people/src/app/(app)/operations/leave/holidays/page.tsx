import { requireAdmin } from "@/lib/auth";
import { dateKey } from "@/lib/time";
import { HolidayAdmin } from "@/components/holiday-admin";

export default async function HolidaysOps({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  await requireAdmin();
  const year = Number((await searchParams).year) || Number(dateKey().slice(0, 4));
  return <HolidayAdmin working={false} year={year} />;
}
