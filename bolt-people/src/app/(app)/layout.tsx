import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { pendingCount } from "@/lib/approvals";
import { runDailyJobs } from "@/lib/missed-checkout";
import { getSettings } from "@/lib/settings";
import { WelcomeTour } from "@/components/welcome-tour";
import { isAdmin } from "@/lib/roles";
import { needsWorkPlan } from "@/lib/work-plan";
import { fmtHm, ordinal } from "@/lib/time";
import { cookies, headers } from "next/headers";
import { saveSettings } from "@/lib/settings";
import { COOKIE, sessionInfo } from "@/lib/session";
import { SessionTimer } from "@/components/session-timer";

function ago(d: Date) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  await runDailyJobs();
  const s = await getSettings();
  const session = await sessionInfo((await cookies()).get(COOKIE)?.value);
  // Email links need the app's web address: take it from an admin's visit when HR hasn't set one
  // (only admins, so nobody else can plant a different address through a forged Host header). HR can edit it in Settings.
  if (!s.appUrl && isAdmin(user)) {
    const h = await headers();
    const host = h.get("x-forwarded-host") || h.get("host");
    if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) await saveSettings({ appUrl: `${h.get("x-forwarded-proto")?.split(",")[0] || (host.startsWith("localhost") ? "http" : "https")}://${host}` });
  }
  const [notes, unread, pending, onboarding] = await Promise.all([
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 12 }),
    db.notification.count({ where: { userId: user.id, read: false } }),
    pendingCount(user),
    db.onboardingProcess.count({ where: { userId: user.id } }),
  ]);
  return (
    <Shell
      user={{ name: user.name, role: user.role, designation: user.designation, empCode: user.empCode, photo: user.photo }}
      notes={notes.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, read: n.read, at: ago(n.createdAt) }))}
      unread={unread}
      pendingApprovals={pending}
      hasOnboarding={onboarding > 0}
    >
      {children}
      {session && <SessionTimer endsAt={session.endsAt} />}
      {!user.welcomedAt && (
        <WelcomeTour firstName={user.preferredName || user.firstName || user.name.split(" ")[0]} orgName={s.orgName} admin={isAdmin(user)} planRequired={needsWorkPlan(user.department?.name)}
          rules={[
            s.checkInCutoff && `Check in before ${fmtHm(s.checkInCutoff)}`, s.checkOutCutoff && `check out before ${fmtHm(s.checkOutCutoff)}`,
          ].filter(Boolean).join(" and ") + (s.checkInCutoff || s.checkOutCutoff ? ", or the day counts as leave. " : "Remember to check out. ") + (s.strictHours === "1" ? "Work the full shift; for a short day, ask for an hourly permission." : "")}
          requests={`${Number(s.requestPastDays) ? `Requests can go back ${s.requestPastDays} days${Number(s.requestFutureDays) ? ` and ahead ${s.requestFutureDays} days` : ""}. ` : ""}${Number(s.regularizationMonthlyLimit) ? `Up to ${s.regularizationMonthlyLimit} regularizations a month. ` : ""}${Number(s.monthlyReminderDay) ? `You get a reminder on the ${ordinal(Number(s.monthlyReminderDay))} to close the month.` : "You're notified when a request is decided."}`}
          shift={user.shift ? `${user.shift.name}, ${user.shift.start}–${user.shift.end}${user.shift.satEnd ? ` (Saturday till ${user.shift.satEnd})` : ""}` : "your company's standard shift"} />
      )}
    </Shell>
  );
}
