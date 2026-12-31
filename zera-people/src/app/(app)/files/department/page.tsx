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

export default async function DeptFiles() {
  const me = await requireUser();
  const admin = isAdmin(me);
  const where = admin ? { scope: "DEPARTMENT" } : { scope: "DEPARTMENT", departmentId: me.departmentId ?? "__none__" };
  const [files, depts] = await Promise.all([fileRows(me.id, where), db.department.findMany({ orderBy: { name: "asc" } })]);
  return (
    <div>
      <PageHeader title="Department Files" subtitle={admin ? "Files shared with individual departments." : `Files shared with ${me.department?.name ?? "your department"}.`}
        actions={admin && <FormModal label="Upload file" title="Upload a department file" action={uploadFile} icon={<Upload size={16} />} submitLabel="Upload"><UploadFields departments={depts} scope="DEPARTMENT" /></FormModal>} />
      <Card pad={false}><FileTable files={files} canDelete={admin} /></Card>
    </div>
  );
}
