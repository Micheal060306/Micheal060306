import { db } from "./db";
import { getOrCreateBalance } from "./leave";
import { fmtDate } from "./time";

export async function pendingApprovals(scope: { managerId?: string }) {
  const reqs = await db.leaveRequest.findMany({
    where: { status: "PENDING", ...(scope.managerId ? { user: { managerId: scope.managerId } } : {}) },
    include: { user: true, leaveType: true }, orderBy: { createdAt: "asc" },
  });
  return Promise.all(reqs.map(async (r) => {
    const b = r.leaveType.paid ? await getOrCreateBalance(r.userId, r.leaveTypeId, Number(r.fromDate.slice(0, 4))) : null;
    return {
      id: r.id, name: r.user.name, type: r.leaveType.code, color: r.leaveType.color, days: r.days, reason: r.reason,
      dates: r.fromDate === r.toDate ? fmtDate(r.fromDate) : `${fmtDate(r.fromDate, { day: "numeric", month: "short" })} – ${fmtDate(r.toDate)}`,
      balance: b ? `${b.credited - b.used} ${r.leaveType.name} available` : "Unpaid leave",
    };
  }));
}
