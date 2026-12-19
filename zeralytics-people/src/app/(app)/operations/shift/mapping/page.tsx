import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { ShiftMapper } from "@/components/shift-mapper";
import { PageHeader } from "@/components/ui";

export default async function ShiftMapping() {
  await requireAdmin();
  const [users, shifts] = await Promise.all([
    db.user.findMany({ where: { active: true }, include: { department: true, shift: true }, orderBy: { name: "asc" } }),
    db.shift.findMany({ orderBy: { name: "asc" } }),
  ]);
  return (
    <div>
      <PageHeader title="Employee shift mapping" subtitle="Select employees and assign them a shift in one go." />
      <ShiftMapper shifts={shifts.map((s) => ({ id: s.id, label: `${s.name} · ${s.start}–${s.end}` }))}
        people={users.map((u) => ({ id: u.id, name: u.name, empCode: u.empCode, department: u.department?.name ?? "", shift: u.shift ? `${u.shift.name} (${u.shift.start}–${u.shift.end})` : "General" }))} />
    </div>
  );
}
