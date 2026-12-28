import { requireAdmin } from "@/lib/auth";
import { fmtDate, dateKey } from "@/lib/time";
import { Card, PageHeader } from "@/components/ui";

export default async function Localization() {
  await requireAdmin();
  const rows: [string, string][] = [
    ["Time zone", "Asia/Kolkata (IST, UTC+05:30)"], ["Date format", `DD MMM YYYY — e.g. ${fmtDate(dateKey())}`], ["Time format", "12-hour (e.g. 6:30 pm)"],
    ["Currency", "Indian Rupee (₹, INR)"], ["Number format", "Indian grouping (1,00,000)"], ["Week starts on", "Monday"], ["Language", "English"],
    ["Identity fields", "Aadhaar, PAN, UAN, IFSC (validated to Indian formats)"],
  ];
  return (
    <div>
      <PageHeader title="Localization" subtitle="Regional formats used across the app." />
      <Card pad={false}>
        <dl className="divide-y divide-line">{rows.map(([k, v]) => <div key={k} className="grid gap-1 px-5 py-3 sm:grid-cols-[14rem_1fr]"><dt className="text-sm text-muted">{k}</dt><dd className="text-sm font-medium">{v}</dd></div>)}</dl>
      </Card>
      <p className="mt-3 text-xs text-muted">These are fixed for India in this version. Multi-country formats and other languages are not available yet.</p>
    </div>
  );
}
