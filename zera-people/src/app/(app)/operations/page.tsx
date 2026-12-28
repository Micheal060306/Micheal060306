import { Inbox, Rocket, UserMinus, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { approvalsFor } from "@/lib/approvals";
import { db } from "@/lib/db";
import { dateKey } from "@/lib/time";
import { OpsGrid } from "@/components/ops-grid";
import { PageHeader, Stat } from "@/components/ui";

export default async function Operations() {
  const me = await requireAdmin();
  const today = dateKey();
  const [headcount, onLeave, onboarding, exits, pending, candidates, regs] = await Promise.all([
    db.user.count({ where: { active: true } }),
    db.leaveRequest.count({ where: { status: "APPROVED", fromDate: { lte: today }, toDate: { gte: today } } }),
    db.onboardingProcess.count({ where: { status: { not: "COMPLETED" } } }),
    db.exitRequest.count({ where: { status: { in: ["PENDING", "APPROVED"] } } }),
    approvalsFor(me),
    db.candidate.count({ where: { status: "SUBMITTED" } }),
    db.regularization.count({ where: { status: "PENDING" } }),
  ]);
  const leaveReq = pending.filter((p) => p.kind === "LEAVE" || p.kind === "COMPOFF").length;
  return (
    <div>
      <PageHeader title="Operations" subtitle="Every HR service in one place. Pick a service to manage it." />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Active employees" value={headcount} icon={<Users size={20} />} />
        <Stat label="Pending approvals" value={pending.length} accent="sun" icon={<Inbox size={20} />} hint={`${onLeave} on leave today`} />
        <Stat label="Onboarding" value={onboarding} accent="green" icon={<Rocket size={20} />} hint={candidates ? `${candidates} candidate form(s) to review` : "in progress"} />
        <Stat label="Active exits" value={exits} accent="red" icon={<UserMinus size={20} />} />
      </div>
      <OpsGrid counts={{ "ops-approvals": pending.length, "ops-leave": leaveReq, "ops-attendance": regs, "ops-onboarding": candidates, "ops-offboarding": exits }} />
    </div>
  );
}
