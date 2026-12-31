import { requireAdmin } from "@/lib/auth";
import { pickYear } from "@/lib/year";
import { HolidayAdmin } from "@/components/holiday-admin";

export default async function HolidaysOps({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  await requireAdmin();
  const year = pickYear((await searchParams).year);
  return <HolidayAdmin working={false} year={year} />;
}
