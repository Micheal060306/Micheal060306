import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { saveBiometricIds } from "@/app/actions/ops";
import { ActionForm, Submit } from "@/components/action-form";
import { Avatar, Card, PageHeader } from "@/components/ui";

export default async function BiometricMapping() {
  await requireAdmin();
  const users = await db.user.findMany({ where: { active: true }, include: { department: true }, orderBy: { empCode: "asc" } });
  const mapped = users.filter((u) => u.biometricId).length;
  return (
    <div>
      <PageHeader title="Biometric ID mapping" subtitle={`Match each employee to their ID on the attendance device. ${mapped} of ${users.length} mapped. Imports accept either the Employee ID or the Biometric ID.`} />
      <ActionForm action={saveBiometricIds}>
        <Card pad={false}>
          <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Employee</th><th>Employee ID</th><th>Department</th><th className="w-56">Biometric ID</th></tr></thead><tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td><div className="flex items-center gap-2.5"><Avatar name={u.name} photo={u.photo} size={28} /><span className="font-medium">{u.name}</span></div></td>
                <td className="text-muted">{u.empCode}</td><td className="text-muted">{u.department?.name ?? "—"}</td>
                <td><input name={`bio:${u.id}`} defaultValue={u.biometricId} className="input py-1.5 font-mono text-sm" aria-label={`Biometric ID for ${u.name}`} /></td>
              </tr>
            ))}
          </tbody></table></div>
        </Card>
        <div className="mt-4 flex justify-end"><Submit>Save mapping</Submit></div>
      </ActionForm>
    </div>
  );
}
