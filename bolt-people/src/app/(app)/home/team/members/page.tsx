import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateKey } from "@/lib/time";
import { PeopleGrid } from "@/components/people-grid";
import { PageHeader, Segmented } from "@/components/ui";

export default async function Members({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireUser();
  const view = (await searchParams).view === "peers" ? "peers" : "department";
  const today = dateKey();
  const where = view === "peers"
    ? { active: true, managerId: me.managerId ?? "__none__", id: { not: me.id } }
    : { active: true, departmentId: me.departmentId ?? "__none__" };
  const users = await db.user.findMany({ where, include: { department: true, location: true, attendance: { where: { date: today } } }, orderBy: { name: "asc" } });
  return (
    <div>
      <PageHeader title={view === "peers" ? "Peers" : "Department"} subtitle={view === "peers" ? "People who share your reporting manager." : "Everyone in your department."}
        actions={<Segmented active={view === "peers" ? "Peers" : "Department"} items={[{ label: "Department", href: "?view=department" }, { label: "Peers", href: "?view=peers" }]} />} />
      <PeopleGrid people={users.map((u) => ({ ...u, department: u.department?.name, location: u.location?.name, status: !u.attendance[0] ? "Yet" : u.attendance[0].checkOutAt ? "Out" : "In" }))} />
    </div>
  );
}
