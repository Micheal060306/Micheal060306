import { Prisma } from "@prisma/client";
import { pendingCount } from "./approvals";
import { applyPolicy2027 } from "./bootstrap";
import { db } from "./db";
import { notify } from "./notify";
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
    select: { id: true, userId: true, date: true },
  });
  for (const a of open) {
    const n = await db.attendance.updateMany({ where: { id: a.id, checkOutAt: null, status: { not: "ABSENT" } }, data: { status: "ABSENT", workMinutes: 0 } });
    if (n.count) await notify(a.userId, "Day lapsed: no check-out",
      `You didn't check out on ${fmtDate(a.date)}${HM.test(s.checkOutCutoff) ? ` before ${fmtHm(s.checkOutCutoff)}` : ""}, so the day counts as leave. Raise a regularization if you worked.`,
      `/attendance/regularization?new=1&date=${a.date}`);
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
    const users = await db.user.findMany({ where: { active: true, loginStatus: { not: "DISABLED" } }, select: { id: true } });
    const absent = await db.attendance.groupBy({ by: ["userId"], where: { date: { startsWith: ym }, status: "ABSENT" }, _count: { _all: true } });
    const count = new Map(absent.map((a) => [a.userId, a._count._all]));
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
  }
  if (deadline > 0 && (day === Math.max(1, deadline - 2) || day === deadline) && (await claim("approval-deadline", today))) {
    const approvers = await db.user.findMany({ where: { active: true, OR: [{ role: { in: ["ADMIN", "SUPER_ADMIN"] } }, { reports: { some: {} } }] }, select: { id: true, role: true } });
    const by = fmtDate(`${ym}-${String(deadline).padStart(2, "0")}`, { day: "numeric", month: "short" });
    for (const a of approvers) {
      const n = await pendingCount(a);
      if (n > 0) await notify(a.id, day === deadline ? `Last day: ${n} request(s) awaiting your approval` : `${n} request(s) to approve by ${by}`,
        `Approve or reject leave, regularization and permission requests for ${monthName} so attendance can be closed.`, "/home/approvals");
    }
  }
}

/** Birthday notifications to everyone. 29 Feb birthdays are wished on 28 Feb in other years. */
export async function birthdays(today: string) {
  if ((await getSettings()).birthdayWishes !== "1" || !(await claim("birthdays", today))) return;
  const md = today.slice(5);
  const leap = lastDayOfMonth(today.slice(0, 4) + "-02") === 29;
  const mds = md === "02-28" && !leap ? ["02-28", "02-29"] : [md];
  const people = (await db.user.findMany({ where: { active: true, dob: { not: null } }, select: { id: true, name: true, preferredName: true, dob: true } }))
    .filter((u) => mds.includes(u.dob!.slice(5)));
  if (!people.length) return;
  const everyone = await db.user.findMany({ where: { active: true }, select: { id: true } });
  for (const p of people) {
    const name = p.preferredName || p.name;
    await notify(p.id, `Happy birthday, ${name.split(" ")[0]}!`, "Wishing you a wonderful year ahead from all of us.", "/home/org/birthdays");
    const others = everyone.filter((u) => u.id !== p.id);
    if (others.length) await db.notification.createMany({ data: others.map((u) => ({ userId: u.id, title: `It's ${name}'s birthday today`, body: "Send your wishes!", link: "/home/org/birthdays" })) });
  }
}

let lastRun = 0;
/** Runs the daily jobs at most once a minute per server process. Each job is claimed once per day in the database. */
export async function runDailyJobs() {
  if (Date.now() - lastRun < 60_000) return;
  lastRun = Date.now();
  const today = dateKey();
  try {
    await applyPolicy2027(db);
    await markMissedCheckouts();
    await monthlyReminders(today);
    await birthdays(today);
    if (await claim("cleanup", today)) {
      // keep 60 days of job keys
      const old = addDays(today, -60);
      const keys = await db.setting.findMany({ where: { key: { startsWith: "job:" } }, select: { key: true } });
      const stale = keys.map((k) => k.key).filter((k) => k.slice(-10) < old);
      if (stale.length) await db.setting.deleteMany({ where: { key: { in: stale } } });
    }
  } catch (e) {
    console.error("daily jobs failed", e);
  }
}
