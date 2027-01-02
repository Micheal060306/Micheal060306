import { Prisma } from "@prisma/client";
import { pendingCount } from "./approvals";
import { applyPolicy2027 } from "./bootstrap";
import { birthdaysOn } from "./birthdays";
import { processOutbox, queueEmail } from "./mail";
import { db } from "./db";
import { notify } from "./notify";
import { fullLeaveCover } from "./leave";
import { getSettings } from "./settings";
import { addDays, dateKey, fmtDate, fmtHm, hmToMin, minutesOfDay, ordinal } from "./time";

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * A day that was never checked out lapses: after the day ends, or today once the check-out cutoff (22:00) passes,
 * it is marked ABSENT (counted as leave). The employee can raise a regularization; approving it restores the day.
 * Safe to run repeatedly (only open rows that are not yet ABSENT are touched).
 */
export async function markMissedCheckouts() {
  const s = await getSettings();
  if (s.absentOnMissedCheckout !== "1") return 0;
  const today = dateKey();
  const pastCut = HM.test(s.checkOutCutoff) && minutesOfDay() >= hmToMin(s.checkOutCutoff);
  const open = await db.attendance.findMany({
    where: { date: pastCut ? { lte: today } : { lt: today }, checkOutAt: null, status: { not: "ABSENT" } },
    select: { id: true, userId: true, date: true, user: { select: { email: true } } },
  });
  for (const a of open) {
    const n = await db.attendance.updateMany({ where: { id: a.id, checkOutAt: null, status: { not: "ABSENT" } }, data: { status: "ABSENT", workMinutes: 0 } });
    if (!n.count) continue;
    const body = `You didn't check out on ${fmtDate(a.date)}${HM.test(s.checkOutCutoff) ? ` before ${fmtHm(s.checkOutCutoff)}` : ""}, so the day counts as leave. Raise a regularization if you worked.`;
    const link = `/attendance/regularization?new=1&date=${a.date}`;
    await notify(a.userId, "Day lapsed: no check-out", body, link);
    // Email only for the last few days, so a backlog (e.g. the first run after an update) doesn't flood inboxes.
    if (a.date >= addDays(today, -3)) await queueEmail([a.user.email], "LAPSED", "Day lapsed: no check-out", [body], link, "Raise a regularization");
  }
  return open.length;
}

/** Claims a once-per-day job. Only the first caller for a key gets true, even across processes. */
async function claim(job: string, day: string) {
  try {
    await db.setting.create({ data: { key: `job:${job}:${day}`, value: new Date().toISOString() } });
    return true;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false;
    throw e;
  }
}

export const lastDayOfMonth = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();

/** Monthly reminders: employees on the 25th, managers two days before and on the approval deadline (30th). */
export async function monthlyReminders(today: string) {
  const s = await getSettings();
  const ym = today.slice(0, 7), day = Number(today.slice(8, 10)), end = lastDayOfMonth(ym);
  const remindDay = Math.min(Number(s.monthlyReminderDay) || 0, end);
  const deadline = Math.min(Number(s.approvalDeadlineDay) || 0, end);
  const monthName = fmtDate(today, { month: "long", year: "numeric" });
  if (remindDay > 0 && day === remindDay && (await claim("monthly-reminder", today))) {
    const users = await db.user.findMany({ where: { active: true, loginStatus: { not: "DISABLED" } }, select: { id: true, email: true, name: true, preferredName: true } });
    // Days on approved full-day leave are leave, not absence (as on the attendance screens).
    const absent = await db.attendance.findMany({ where: { date: { startsWith: ym }, status: "ABSENT" }, select: { userId: true, date: true } });
    const onLeave = await fullLeaveCover(null, `${ym}-01`, `${ym}-${String(end).padStart(2, "0")}`);
    const count = new Map<string, number>();
    for (const a of absent) if (!onLeave(a.userId, a.date)) count.set(a.userId, (count.get(a.userId) ?? 0) + 1);
    if (users.length) await db.notification.createMany({
      data: users.map((u) => {
        const n = count.get(u.id) ?? 0;
        return {
          userId: u.id, title: `Close ${monthName}: regularize and apply leave`,
          body: `${n ? `${n} day(s) this month are marked absent. ` : ""}Raise regularizations and apply any pending leave now${deadline ? `. Managers approve by the ${ordinal(deadline)}${deadline === end ? " (month end)" : ""}` : ""}.`,
          link: n ? "/attendance" : "/leave",
        };
      }),
    });
    for (const u of users) {
      const n = count.get(u.id) ?? 0;
      await queueEmail([u.email], "MONTHLY", `Close ${monthName}: regularize and apply leave`, [
        `Hi ${(u.preferredName || u.name).split(" ")[0]},`,
        n ? `${n} day(s) in ${monthName} are marked absent. If you were working, raise a regularization for each.` : `Please check your attendance for ${monthName}.`,
        `Apply any leave you took this month that isn't applied yet.${deadline ? ` Managers approve by the ${ordinal(deadline)}${deadline === end ? " (month end)" : ""}.` : ""}`,
      ], n ? "/attendance" : "/leave", n ? "Check my attendance" : "Apply leave");
    }
  }
  if (deadline > 0 && (day === Math.max(1, deadline - 2) || day === deadline) && (await claim("approval-deadline", today))) {
    const approvers = await db.user.findMany({ where: { active: true, OR: [{ role: { in: ["ADMIN", "SUPER_ADMIN"] } }, { reports: { some: {} } }] }, select: { id: true, role: true, email: true } });
    const by = fmtDate(`${ym}-${String(deadline).padStart(2, "0")}`, { day: "numeric", month: "short" });
    for (const a of approvers) {
      const n = await pendingCount(a);
      if (n === 0) continue;
      const title = day === deadline ? `Last day: ${n} request(s) awaiting your approval` : `${n} request(s) to approve by ${by}`;
      const body = `Approve or reject leave, regularization and permission requests for ${monthName} so attendance can be closed.`;
      await notify(a.id, title, body, "/home/approvals");
      await queueEmail([a.email], "DEADLINE", title, [body], "/home/approvals", "Review approvals");
    }
  }
}

/** Birthday notifications to everyone. 29 Feb birthdays are wished on 28 Feb in other years. The walls also show a highlighted birthday card all day. */
export async function birthdays(today: string) {
  if ((await getSettings()).birthdayWishes !== "1" || !(await claim("birthdays", today))) return;
  const people = await birthdaysOn(today);
  if (!people.length) return;
  const everyone = await db.user.findMany({ where: { active: true }, select: { id: true, email: true } });
  for (const p of people) {
    const name = p.name;
    const org = (await getSettings()).orgName;
    await notify(p.id, `Happy birthday, ${name.split(" ")[0]}!`, "Wishing you a wonderful year ahead from all of us.", "/home/org/birthdays");
    await queueEmail([everyone.find((u) => u.id === p.id)?.email], "BIRTHDAY", `Happy birthday, ${name.split(" ")[0]}! 🎂`,
      [`Wishing you a wonderful year ahead, from all of us at ${org}.`, "Your colleagues can send you wishes on the wall today."], "/home?tab=feeds", "See your wishes");
    const others = everyone.filter((u) => u.id !== p.id);
    if (others.length) await db.notification.createMany({ data: others.map((u) => ({ userId: u.id, title: `It's ${name}'s birthday today`, body: "Send your wishes on the wall!", link: p.departmentId ? "/home/team" : "/home?tab=feeds" })) });
    await queueEmail(others.map((u) => u.email), "BIRTHDAY", `It's ${name}'s birthday today 🎂`,
      [`${name}${p.designation ? `, ${p.designation}${p.department ? ` in ${p.department}` : ""},` : ""} celebrates a birthday today.`, "Send your wishes on the wall."], p.departmentId ? "/home/team" : "/home?tab=feeds", "Send wishes");
  }
}

let lastRun = 0;
/** Runs the daily jobs at most once a minute per server process (page visits, or /api/cron with force). Each job is
 *  claimed once per day in the database. Each job runs on its own, so one failing job doesn't stop the others. */
export async function runDailyJobs(opts: { force?: boolean } = {}) {
  if (!opts.force && Date.now() - lastRun < 60_000) return;
  lastRun = Date.now();
  const today = dateKey();
  const step = async (name: string, fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { console.error(`daily job ${name} failed`, e); } };
  await step("policy-2027", () => applyPolicy2027(db));
  await step("missed-checkouts", () => markMissedCheckouts());
  await step("monthly-reminders", () => monthlyReminders(today));
  await step("birthdays", () => birthdays(today));
  void processOutbox().catch((e) => console.error("daily job outbox failed", e)); // retries anything still queued
  await step("cleanup", async () => {
    if (await claim("cleanup", today)) {
      // keep 60 days of job keys
      const old = addDays(today, -60);
      const keys = await db.setting.findMany({ where: { key: { startsWith: "job:" } }, select: { key: true } });
      const stale = keys.map((k) => k.key).filter((k) => k.slice(-10) < old);
      if (stale.length) await db.setting.deleteMany({ where: { key: { in: stale } } });
    }
  });
}
