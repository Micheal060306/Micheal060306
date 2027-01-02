import { Inbox, Rocket, UserMinus, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { approvalsFor } from "@/lib/approvals";
import { db } from "@/lib/db";
import { dateKey } from "@/lib/time";
import { OpsGrid } from "@/components/ops-grid";
import { SetupGuide } from "@/components/setup-guide";
import { ActionButton } from "@/components/request-bits";
import { setGuideHidden } from "@/app/actions/guide";
import { setupGuide } from "@/lib/setup-guide";
import { getSettings } from "@/lib/settings";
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
  const [guide, s] = await Promise.all([setupGuide(), getSettings()]);
  const leaveReq = pending.filter((p) => p.kind === "LEAVE" || p.kind === "COMPOFF").length;
  return (
    <div>
      <PageHeader title="Operations" subtitle="Every HR service in one place. Pick a service to manage it."
        actions={guide.hidden ? <ActionButton action={setGuideHidden.bind(null, false)} label="Show setup guide" className="btn-ghost btn-sm" /> : undefined} />
      {process.env.NODE_ENV === "production" && !process.env.STORAGE_DIR && (
        <p role="alert" className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <b>Set STORAGE_DIR.</b> Selfies and documents are being saved inside the app folder, which your host may replace on the next deploy.
          Add the environment variable <code>STORAGE_DIR</code> with a folder outside the app (for example <code>/home/your-user/bolt-people-files</code>) and redeploy.
        </p>
      )}
      <SetupGuide g={guide} orgName={s.orgName} />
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
