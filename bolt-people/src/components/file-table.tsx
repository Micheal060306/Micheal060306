import { Download, FileText } from "lucide-react";
import { AckButton } from "./ack-button";
import { ActionButton } from "./request-bits";
import { deleteFile } from "@/app/actions/admin";

export type FileRow = { id: string; title: string; description: string; folder: string; key: string; fileName: string; size: number; createdAt: Date; ackRequired: boolean; acked: boolean; ackCount?: number; department?: string | null };
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function FileTable({ files, canDelete, total }: { files: FileRow[]; canDelete: boolean; total?: number }) {
  if (!files.length) return <p className="px-5 py-10 text-center text-sm text-muted">No files here yet.</p>;
  return (
    <div className="relative overflow-x-auto">
      <table className="table">
        <thead><tr><th>File</th><th>Folder</th><th>Size</th><th>Uploaded</th><th>Acknowledgement</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {files.map((f) => (
            <tr key={f.id}>
              <td><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-500"><FileText size={16} /></span>
                <div><div className="font-medium">{f.title}</div><div className="text-xs text-muted">{f.description || f.fileName}{f.department ? ` · ${f.department}` : ""}</div></div></div></td>
              <td>{f.folder}</td>
              <td className="text-muted">{kb(f.size)}</td>
              <td className="text-muted">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(f.createdAt)}</td>
              <td>{f.ackRequired ? <div className="flex items-center gap-2"><AckButton kind="file" id={f.id} done={f.acked} />{canDelete && total != null && <span className="text-xs text-muted">{f.ackCount}/{total}</span>}</div> : <span className="text-xs text-muted">—</span>}</td>
              <td className="text-right"><div className="flex justify-end gap-1">
                <a href={`/api/files/${f.key}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm"><Download size={14} />Open</a>
                {canDelete && <ActionButton action={deleteFile.bind(null, f.id)} label="Delete" confirmText={`Delete ${f.title}?`} />}
              </div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
