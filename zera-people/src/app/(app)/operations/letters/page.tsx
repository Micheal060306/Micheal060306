import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { letterName } from "@/lib/approvals";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { DataTable } from "@/components/data-table";
import { DecideButtons } from "@/components/decide-buttons";
import { PageHeader, Status } from "@/components/ui";

export default async function LettersOps() {
  await requireAdmin();
  const list = await db.letterRequest.findMany({ include: { user: true }, orderBy: { createdAt: "desc" } });
  return (
    <div>
      <PageHeader title="HR letter requests" subtitle="Approve to generate the letter from its template (Settings → Organization → Letter templates)."
        actions={<Link href="/settings/org?tab=letters" className="btn-ghost">Edit templates</Link>} />
      <DataTable id="ops-letters" exportName="letter-requests" logged empty="No letter requests."
        columns={[{ key: "name", label: "Employee" }, { key: "type", label: "Letter" }, { key: "reason", label: "Reason" }, { key: "date", label: "Requested" }, { key: "status", label: "Status" }, { key: "actions", label: "" }]}
        rows={list.map((r) => {
          const d = JSON.parse(r.data) as Record<string, string>;
          return {
            id: r.id,
            values: { name: r.user.name, type: letterName(r.type), reason: d.otherReason || d.reason || "", date: dateKey(r.createdAt), status: r.status },
            cells: { name: <span className="font-medium">{r.user.name}</span>, date: fmtDate(dateKey(r.createdAt)), status: <Status s={r.status} />,
              actions: r.status === "PENDING" ? <DecideButtons kind="LETTER" id={r.id} /> : r.status === "APPROVED" ? <Link href={`/letters/${r.id}`} className="btn-ghost btn-sm">View letter</Link> : null },
          };
        })} />
    </div>
  );
}
