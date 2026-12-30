import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { REPORTS, runReport, toCsv } from "@/lib/reports";
import { dateKey } from "@/lib/time";
import { isDate } from "@/lib/time";

const D = { test: (s: string) => isDate(s) }; // strict: real calendar dates only
export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const me = await currentUser();
  if (!me) return new NextResponse("Unauthorized", { status: 401 });
  const { key } = await params;
  const u = new URL(req.url);
  const to = D.test(u.searchParams.get("to") ?? "") ? u.searchParams.get("to")! : dateKey();
  const from = D.test(u.searchParams.get("from") ?? "") ? u.searchParams.get("from")! : `${to.slice(0, 7)}-01`;
  const data = await runReport(me, key, from, to);
  if (!data) return new NextResponse("Not found", { status: 404 });
  const name = REPORTS.find((r) => r.key === key)!.title.toLowerCase().replace(/\W+/g, "-");
  return new NextResponse("\uFEFF" + toCsv(data.columns, data.rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}_${from}_${to}.csv"` },
  });
}
