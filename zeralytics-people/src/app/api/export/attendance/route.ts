import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtTime } from "@/lib/time";
import { mapsLink } from "@/lib/geo";

const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export async function GET(req: Request) {
  const me = await currentUser();
  if (!me || me.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const month = new URL(req.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-\d{2}$/.test(month)) return new Response("month=YYYY-MM required", { status: 400 });
  const rows = await db.attendance.findMany({
    where: { date: { startsWith: month } }, include: { user: true }, orderBy: [{ date: "asc" }, { checkInAt: "asc" }],
  });
  const header = ["Date", "Employee ID", "Name", "Check in", "Check out", "Worked (min)", "Status", "In lat", "In lng", "In distance from office (m)", "Out lat", "Out lng", "In map", "Out map"];
  const lines = rows.map((r) => [
    r.date, r.user.empCode, r.user.name, fmtTime(r.checkInAt), fmtTime(r.checkOutAt), r.workMinutes, r.status,
    r.checkInLat, r.checkInLng, r.checkInDistanceM, r.checkOutLat, r.checkOutLng, mapsLink(r.checkInLat, r.checkInLng), r.checkOutLat != null ? mapsLink(r.checkOutLat, r.checkOutLng!) : "",
  ].map(esc).join(","));
  return new Response([header.map(esc).join(","), ...lines].join("\n"), {
    headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="attendance-${month}.csv"` },
  });
}
