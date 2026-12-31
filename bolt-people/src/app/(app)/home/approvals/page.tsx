import { requireUser } from "@/lib/auth";
import { approvalsFor, kindLabel } from "@/lib/approvals";
import { ApprovalList } from "@/components/approvals";
import { Card, PageHeader, Segmented } from "@/components/ui";

const KINDS = ["ALL", "LEAVE", "COMPOFF", "REGULARIZATION", "PERMISSION", "TIMESHEET", "LETTER", "EXIT"] as const;

export default async function Approvals({ searchParams }: { searchParams: Promise<{ status?: string; kind?: string }> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const status = sp.status === "decided" ? "DECIDED" : "PENDING";
  const kind = KINDS.includes(sp.kind as (typeof KINDS)[number]) ? sp.kind! : "ALL";
  const all = await approvalsFor(me, status);
  const items = all.filter((i) => kind === "ALL" || i.kind === kind);
  const when = (d: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d);
  return (
    <div>
      <PageHeader title="Approvals" subtitle="Requests from your team across leave, attendance, time and HR."
        actions={<Segmented active={status === "PENDING" ? "Pending" : "Approved / Rejected"} items={[{ label: "Pending", href: `?status=pending&kind=${kind}` }, { label: "Approved / Rejected", href: `?status=decided&kind=${kind}` }]} />} />
      <div className="mb-4 flex flex-wrap gap-2">
        {KINDS.map((k) => {
          const n = k === "ALL" ? all.length : all.filter((i) => i.kind === k).length;
          return <a key={k} href={`?status=${status.toLowerCase()}&kind=${k}`} className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${kind === k ? "bg-brand-500 text-onbrand ring-brand-500" : "bg-surface text-muted ring-line hover:text-ink"}`}>{k === "ALL" ? "All" : kindLabel(k)} {n > 0 && `(${n})`}</a>;
        })}
      </div>
      <Card pad={false}>
        <ApprovalList readOnly={status !== "PENDING"} items={items.map((i) => ({ ...i, kindLabel: kindLabel(i.kind), when: when(i.createdAt) }))} />
      </Card>
    </div>
  );
}
