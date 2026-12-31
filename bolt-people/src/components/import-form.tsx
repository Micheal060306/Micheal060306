import { Upload } from "lucide-react";
import type { Result } from "@/app/actions/types";
import { FormModal } from "./request-bits";

/** CSV import modal with the expected columns spelled out and a sample file. */
export function ImportButton({ title, action, columns, sample, label = "Import", children }: {
  title: string; action: (p: Result, fd: FormData) => Promise<Result>; columns: string[]; sample: string; label?: string; children?: React.ReactNode;
}) {
  const href = `data:text/csv;charset=utf-8,${encodeURIComponent(columns.join(",") + "\n" + sample)}`;
  return (
    <FormModal label={label} title={title} action={action} className="btn-ghost btn-sm" icon={<Upload size={14} />} submitLabel="Import">
      <p className="text-sm text-muted">Upload a CSV with a header row. Columns (any order):</p>
      <div className="flex flex-wrap gap-1.5">{columns.map((c) => <code key={c} className="rounded-md bg-canvas px-2 py-0.5 text-xs">{c}</code>)}</div>
      <a href={href} download="sample.csv" className="text-sm font-semibold text-brand-600 hover:underline">Download a sample file</a>
      <input type="file" name="file" accept=".csv,text/csv" required className="input" />
      {children}
      <p className="text-xs text-muted">Each run is recorded in Data Administration → Import Log, with the rows that failed and why.</p>
    </FormModal>
  );
}
