import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { pendingCount } from "@/lib/approvals";
import { markMissedCheckouts } from "@/lib/missed-checkout";

function ago(d: Date) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  await markMissedCheckouts();
  const [notes, unread, pending] = await Promise.all([
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 12 }),
    db.notification.count({ where: { userId: user.id, read: false } }),
    pendingCount(user),
  ]);
  return (
    <Shell
      user={{ name: user.name, role: user.role, designation: user.designation, empCode: user.empCode, photo: user.photo }}
      notes={notes.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, read: n.read, at: ago(n.createdAt) }))}
      unread={unread}
      pendingApprovals={pending}
    >
      {children}
    </Shell>
  );
}
