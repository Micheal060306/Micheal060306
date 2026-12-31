import { timingSafeEqual } from "crypto";
import { runDailyJobs } from "@/lib/missed-checkout";

export const dynamic = "force-dynamic";

/**
 * Optional scheduled trigger for the daily jobs (ZP-15), for a hosting cron (e.g. hPanel → Cron Jobs) so lapsed days,
 * reminders and birthday notices run even when nobody opens the app. Off unless CRON_SECRET (16+ characters) is set.
 * Call: curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron
 * Every job is claimed once per day in the database, so calling this often, or alongside normal visits, is safe.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET || "";
  if (secret.length < 16) return new Response("Not found", { status: 404 });
  const given = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(given), b = Buffer.from(secret);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return new Response("Unauthorized", { status: 401 });
  await runDailyJobs({ force: true });
  return Response.json({ ok: true, at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
