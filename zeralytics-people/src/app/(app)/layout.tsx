import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  let pending = 0;
  if (user.role === "ADMIN") pending = await db.leaveRequest.count({ where: { status: "PENDING" } });
  else if (user.role === "MANAGER") pending = await db.leaveRequest.count({ where: { status: "PENDING", user: { managerId: user.id } } });
  return (
    <Shell user={{ name: user.name, role: user.role, designation: user.designation, email: user.email }} pendingApprovals={pending}>
      {children}
    </Shell>
  );
}
