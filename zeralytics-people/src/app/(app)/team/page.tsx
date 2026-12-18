import { requireApprover } from "@/lib/auth";
import { db } from "@/lib/db";
import { pendingApprovals } from "@/lib/approvals";
import { dateKey, fmtTime } from "@/lib/time";
import { Approvals } from "@/components/approvals";
import { Avatar, Card, PageHeader, Status } from "@/components/ui";
import { SelfieThumb } from "@/components/selfie-thumb";

export default async function TeamPage() {
  const me = await requireApprover();
  const today = dateKey();
  const [team, items] = await Promise.all([
    db.user.findMany({ where: { managerId: me.id, active: true }, include: { attendance: { where: { date: today } } }, orderBy: { name: "asc" } }),
    pendingApprovals({ managerId: me.id }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Team & approvals" subtitle={`${team.length} direct report(s)`} />
      <Card title="Leave approvals" pad={false}><Approvals items={items} /></Card>
      <Card title="Today" pad={false}>
        <ul className="divide-y divide-line">
          {team.map((u) => {
            const a = u.attendance[0];
            return (
              <li key={u.id} className="flex items-center gap-3 px-5 py-3">
                {a ? <SelfieThumb k={a.checkInSelfie} size={36} /> : <Avatar name={u.name} />}
                <div className="flex-1"><div className="text-sm font-medium">{u.name}</div><div className="text-xs text-muted">{u.designation}</div></div>
                <span className="text-sm text-muted">{a ? `${fmtTime(a.checkInAt)} – ${fmtTime(a.checkOutAt)}` : "Not checked in"}</span>
                {a && <Status s={a.status} />}
              </li>
            );
          })}
          {team.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted">No one reports to you yet.</li>}
        </ul>
      </Card>
    </div>
  );
}
