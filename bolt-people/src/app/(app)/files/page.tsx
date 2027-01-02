import { Upload } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fileRows } from "@/lib/files";
import { isAdmin } from "@/lib/roles";
import { uploadFile } from "@/app/actions/admin";
import { FileTable } from "@/components/file-table";
import { FormModal } from "@/components/request-bits";
import { UploadFields } from "@/components/upload-fields";
import { Card, PageHeader } from "@/components/ui";

export default async function OrgFiles({ searchParams }: { searchParams: Promise<{ folder?: string }> }) {
  const me = await requireUser();
  const admin = isAdmin(me);
  const folder = (await searchParams).folder;
  const [all, depts, total] = await Promise.all([fileRows(me.id, { scope: "ORG" }), db.department.findMany({ orderBy: { name: "asc" } }), db.user.count({ where: { active: true } })]);
  const folders = [...new Set(all.map((f) => f.folder))];
  const files = folder ? all.filter((f) => f.folder === folder) : all;
  return (
    <div>
      <PageHeader title="Organization Files" subtitle="Documents shared with everyone."
        actions={admin && <FormModal label="Upload file" title="Upload a file" action={uploadFile} icon={<Upload size={16} />} submitLabel="Upload"><UploadFields departments={depts} /></FormModal>} />
      <div className="grid gap-5 md:grid-cols-[200px_1fr] [&>*]:min-w-0">
        <Card pad={false}>
          <nav className="p-2 text-sm">
            <a href="/files" className={`block rounded-lg px-3 py-2 ${!folder ? "bg-brand-50 font-semibold text-brand-600" : "text-muted hover:bg-canvas"}`}>All files ({all.length})</a>
            {folders.map((f) => <a key={f} href={`/files?folder=${encodeURIComponent(f)}`} className={`block rounded-lg px-3 py-2 ${folder === f ? "bg-brand-50 font-semibold text-brand-600" : "text-muted hover:bg-canvas"}`}>{f}</a>)}
          </nav>
        </Card>
        <Card pad={false}><FileTable files={files} canDelete={admin} total={total} /></Card>
      </div>
    </div>
  );
}
