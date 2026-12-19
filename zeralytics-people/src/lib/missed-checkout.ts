import { db } from "./db";
import { notify } from "./notify";
import { getSettings } from "./settings";
import { dateKey, fmtDate } from "./time";

/**
 * Any attendance from a past day that was never checked out is marked ABSENT.
 * The employee is told to raise a regularization; approving it restores the day.
 * Safe to run repeatedly (only open rows that are not yet ABSENT are touched).
 */
export async function markMissedCheckouts() {
  const s = await getSettings();
  if (s.absentOnMissedCheckout !== "1") return 0;
  const open = await db.attendance.findMany({ where: { date: { lt: dateKey() }, checkOutAt: null, status: { not: "ABSENT" } }, select: { id: true, userId: true, date: true } });
  for (const a of open) {
    const n = await db.attendance.updateMany({ where: { id: a.id, checkOutAt: null, status: { not: "ABSENT" } }, data: { status: "ABSENT", workMinutes: 0 } });
    if (n.count) await notify(a.userId, "Marked absent: no check-out", `You didn't check out on ${fmtDate(a.date)}, so the day is marked absent. Raise a regularization if you worked.`, `/attendance/regularization?new=1&date=${a.date}`);
  }
  return open.length;
}
