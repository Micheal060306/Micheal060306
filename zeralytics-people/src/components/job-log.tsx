import { db } from "@/lib/db";
import { DataTable } from "./data-table";
import { Badge, PageHeader } from "./ui";

/** Import / export history (Data Administration). */
export async function JobLog({ kind }: { kind: "IMPORT" | "EXPORT" }) {
  const jobs = await db.dataJob.findMany({ where: { kind }, orderBy: { createdAt: "desc" }, take: 500 });
  const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  return (
    <div>
      <PageHeader title={kind === "IMPORT" ? "Import log" : "Export log"} subtitle={kind === "IMPORT" ? "Every CSV import: rows saved, rows that failed and why." : "Every list exported from Operations, by whom and when."} />
      <DataTable id={`ops-${kind.toLowerCase()}-log`} exportName={`${kind.toLowerCase()}-log`} empty={`No ${kind.toLowerCase()}s yet.`}
        columns={[{ key: "when", label: "When" }, { key: "module", label: "Module" }, { key: "file", label: "File" }, { key: "rows", label: "Rows", align: "right" }, ...(kind === "IMPORT" ? [{ key: "errors", label: "Failed", align: "right" as const }, { key: "log", label: "Details" }] : []), { key: "by", label: "By" }]}
        rows={jobs.map((j) => ({
          id: j.id,
          values: { when: j.createdAt.toISOString(), module: j.module, file: j.fileName, rows: j.rows, errors: j.errors, log: j.log, by: j.actorName },
          cells: { when: when(j.createdAt), errors: j.errors ? <Badge tone="red">{j.errors}</Badge> : "0",
            log: j.log ? <details><summary className="cursor-pointer text-xs text-brand-600">View</summary><pre className="mt-1 max-w-md whitespace-pre-wrap text-xs text-muted">{j.log}</pre></details> : <span className="text-xs text-muted">—</span> },
        }))} />
    </div>
  );
}
