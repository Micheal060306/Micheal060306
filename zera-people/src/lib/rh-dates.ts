import { db } from "./db";
import { fmtDate } from "./time";
import type { RhDate } from "@/components/leave-fields";

/** Restricted holidays from `from` to the end of next year, for one location (or all locations when locationId is undefined). */
export async function upcomingRestricted(from: string, locationId?: string | null): Promise<RhDate[]> {
  const to = `${Number(from.slice(0, 4)) + 1}-12-31`;
  const rows = await db.holiday.findMany({
    where: { classification: "RESTRICTED", date: { gte: from, lte: to }, ...(locationId === undefined ? {} : { OR: [{ locationId: null }, ...(locationId ? [{ locationId }] : [])] }) },
    include: { location: true }, orderBy: { date: "asc" },
  });
  return rows.map((h) => ({ date: h.date, name: h.name + (h.location && locationId === undefined ? ` (${h.location.name})` : ""), label: fmtDate(h.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) }));
}
