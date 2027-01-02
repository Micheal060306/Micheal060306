import { Upload } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { uploadFile, deleteFile } from "@/app/actions/admin";
import { DataTable } from "@/components/data-table";
import { ActionButton, FormModal } from "@/components/request-bits";
import { UploadFields } from "@/components/upload-fields";
import { Badge, PageHeader } from "@/components/ui";

export default async function FilesOps() {
  await requireAdmin();
  const [files, depts, headcount] = await Promise.all([
    db.fileDoc.findMany({ include: { department: true, _count: { select: { acks: true } } }, orderBy: { createdAt: "desc" } }),
    db.department.findMany({ orderBy: { name: "asc" } }),
    db.user.count({ where: { active: true } }),
  ]);
  return (
    <div>
      <PageHeader title="Files" subtitle="Organization, department and policy documents with acknowledgement tracking." />
      <DataTable id="ops-files" exportName="files" logged empty="No files uploaded yet."
        columns={[{ key: "title", label: "File" }, { key: "folder", label: "Folder" }, { key: "scope", label: "Shared with" }, { key: "ack", label: "Acknowledged" }, { key: "uploaded", label: "Uploaded" }, { key: "actions", label: "" }]}
        rows={files.map((f) => ({
          id: f.id,
          values: { title: f.title, folder: f.folder, scope: f.scope === "ORG" ? "Everyone" : f.department?.name ?? f.scope, ack: f.ackRequired ? f._count.acks : "", uploaded: f.createdAt.toISOString().slice(0, 10) },
          cells: {
            title: <a href={`/api/files/${f.key}`} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline">{f.title}</a>,
            scope: <>{f.scope === "ORG" ? "Everyone" : f.department?.name ?? f.scope}{f.isPolicy && <Badge tone="brand">policy</Badge>}</>,
            ack: f.ackRequired ? `${f._count.acks} / ${headcount}` : "—",
            actions: <ActionButton action={deleteFile.bind(null, f.id)} label="Delete" confirmText={`Delete ${f.title}?`} />,
          },
        }))}
        toolbar={<FormModal label="Upload file" title="Upload a file" action={uploadFile} className="btn-primary btn-sm" icon={<Upload size={14} />} submitLabel="Upload"><UploadFields departments={depts} /></FormModal>} />
    </div>
  );
}
