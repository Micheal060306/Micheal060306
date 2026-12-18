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

export default async function Policies() {
  const me = await requireUser();
  const admin = isAdmin(me);
  const scope = admin ? {} : { OR: [{ scope: "ORG" }, { departmentId: me.departmentId ?? "__none__" }] };
  const [files, depts, total] = await Promise.all([fileRows(me.id, { isPolicy: true, ...scope }), db.department.findMany({ orderBy: { name: "asc" } }), db.user.count({ where: { active: true } })]);
  const pending = files.filter((f) => f.ackRequired && !f.acked).length;
  return (
    <div>
      <PageHeader title="Policies" subtitle={pending ? `${pending} polic${pending > 1 ? "ies need" : "y needs"} your acknowledgement.` : "Company policies you should read."}
        actions={admin && <FormModal label="Upload policy" title="Upload a policy" action={uploadFile} icon={<Upload size={16} />} submitLabel="Upload"><UploadFields departments={depts} policy /></FormModal>} />
      <Card pad={false}><FileTable files={files} canDelete={admin} total={total} /></Card>
    </div>
  );
}
