"use server";
import { dayStatus, recheckDay } from "@/lib/day-rule";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getOrCreateBalance, resyncCarry } from "@/lib/leave";
import { dateKey } from "@/lib/time";
import { audit, notifyWithEmail } from "@/lib/notify";
import { isAdmin } from "@/lib/roles";
import { shiftFor } from "@/lib/shift";
import { hmToMin } from "@/lib/time";
import { approvalRoute, getSettings } from "@/lib/settings";

export type Kind = "LEAVE" | "COMPOFF" | "REGULARIZATION" | "PERMISSION" | "TIMESHEET" | "LETTER" | "EXIT";
const HR_ONLY: Kind[] = ["LETTER", "EXIT"];

async function load(kind: Kind, id: string) {
  const inc = { user: true } as const;
  switch (kind) {
    case "LEAVE": return db.leaveRequest.findUnique({ where: { id }, include: { user: true, leaveType: true } });
    case "COMPOFF": return db.compOff.findUnique({ where: { id }, include: inc });
    case "REGULARIZATION": return db.regularization.findUnique({ where: { id }, include: inc });
    case "PERMISSION": return db.hourlyPermission.findUnique({ where: { id }, include: inc });
    case "TIMESHEET": return db.timesheet.findUnique({ where: { id }, include: inc });
    case "LETTER": return db.letterRequest.findUnique({ where: { id }, include: inc });
    case "EXIT": return db.exitRequest.findUnique({ where: { id }, include: inc });
  }
}

const label: Record<Kind, string> = {
  LEAVE: "leave request", COMPOFF: "comp-off request", REGULARIZATION: "regularization", PERMISSION: "hourly permission",
  TIMESHEET: "timesheet", LETTER: "letter request", EXIT: "resignation",
};
const link: Record<Kind, string> = {
  LEAVE: "/leave/requests", COMPOFF: "/leave/comp-off", REGULARIZATION: "/attendance/regularization", PERMISSION: "/attendance/permission",
  TIMESHEET: "/time/timesheets", LETTER: "/letters", EXIT: "/offboarding",
};

export async function decide(kind: Kind, id: string, decision: "APPROVED" | "REJECTED", remark = "") {
  const me = await requireUser();
  const r = await load(kind, id);
  if (!r || r.status !== "PENDING") return { error: "This request is no longer pending." };
  const admin = isAdmin(me);
  const route = approvalRoute(await getSettings());
  if ((HR_ONLY.includes(kind) || route[kind] === "HR") && !admin) return { error: "Only HR can decide this request." };
  if (!admin && r.user.managerId !== me.id) return { error: "You are not the approver for this request." };
  if (r.userId === me.id && me.role !== "SUPER_ADMIN") return { error: "You can't approve your own request." };
  const common = { status: decision, approverId: me.id, decidedAt: new Date(), remark: remark.slice(0, 500) };
  const approved = decision === "APPROVED";
  // A worked day and approved full-day leave can't both stand: the leave has to be resolved before the regularization.
  if (kind === "REGULARIZATION" && approved) {
    const rg = r as { userId: string; date: string };
    if (await db.leaveRequest.findFirst({ where: { userId: rg.userId, status: "APPROVED", session: "FULL", fromDate: { lte: rg.date }, toDate: { gte: rg.date } } }))
      return { error: `${r.user.name} has approved full-day leave on ${rg.date}. Resolve that leave first, then approve this regularization.` };
  }
  // Claim the request and apply its effects in one transaction: if any write fails, nothing is saved and the request stays
  // pending, so it can simply be decided again. If someone else decided it a moment ago, stop here (no double deduction).
  const claim = { where: { id, status: "PENDING" }, data: common };
  const shift = kind === "REGULARIZATION" && approved ? await shiftFor(r.user) : null;
  const done = await db.$transaction(async (tx) => {
    const n = await ({
      LEAVE: () => tx.leaveRequest.updateMany(claim), COMPOFF: () => tx.compOff.updateMany(claim), REGULARIZATION: () => tx.regularization.updateMany(claim),
      PERMISSION: () => tx.hourlyPermission.updateMany(claim), TIMESHEET: () => tx.timesheet.updateMany(claim), LETTER: () => tx.letterRequest.updateMany(claim),
      EXIT: () => tx.exitRequest.updateMany(claim),
    })[kind]();
    if (!n.count) return false;

    switch (kind) {
      case "LEAVE": {
        const lr = await tx.leaveRequest.findUniqueOrThrow({ where: { id }, include: { leaveType: true } });
        const year = Number(lr.fromDate.slice(0, 4));
        // A year that hasn't started has no balance row yet; its approved days are counted when the row is created.
        const store = approved && lr.leaveType.paid && year <= Number(dateKey().slice(0, 4));
        const key = { userId_leaveTypeId_year: { userId: lr.userId, leaveTypeId: lr.leaveTypeId, year } };
        // A newly created row already counts this (now approved) request, so only an existing row is incremented.
        const existing = store ? await tx.leaveBalance.findUnique({ where: key }) : null;
        if (store && !existing) await getOrCreateBalance(lr.userId, lr.leaveTypeId, year, tx);
        else if (store && existing) {
          await tx.leaveBalance.update({ where: key, data: { used: { increment: lr.days } } });
          await resyncCarry(tx, lr.userId, lr.leaveTypeId, year, existing, { credited: existing.credited, used: existing.used + lr.days });
        }
        // Half-day leave halves the hours required that day.
        if (approved && lr.session !== "FULL") await recheckDay(lr.userId, lr.fromDate, tx);
        break;
      }
      case "PERMISSION": {
        // An approved permission covers a short day.
        if (approved) { const p = await tx.hourlyPermission.findUniqueOrThrow({ where: { id } }); await recheckDay(p.userId, p.date, tx); }
        break;
      }
      case "TIMESHEET":
        if (decision === "REJECTED") await tx.timeLog.updateMany({ where: { timesheetId: id }, data: { timesheetId: null } });
        break;
      case "REGULARIZATION": {
        const rg = (await tx.regularization.findUnique({ where: { id } }))!;
        if (approved && shift) {
          const at = (hm: string) => new Date(`${rg.date}T${hm}:00+05:30`);
          const work = hmToMin(rg.outTime) - hmToMin(rg.inTime);
          const { status } = await dayStatus(rg.userId, rg.date, at(rg.inTime), at(rg.outTime), shift, tx);
          await tx.attendance.upsert({
            where: { userId_date: { userId: rg.userId, date: rg.date } },
            create: { userId: rg.userId, date: rg.date, checkInAt: at(rg.inTime), checkOutAt: at(rg.outTime), workMinutes: work, status, source: "REGULARIZATION", checkOutNote: `Regularized: ${rg.reason}` },
            update: { checkInAt: at(rg.inTime), checkOutAt: at(rg.outTime), workMinutes: work, status, source: "REGULARIZATION" },
          });
        }
        break;
      }
      case "EXIT": {
        const ex = (await tx.exitRequest.findUnique({ where: { id } }))!;
        const checklist = JSON.stringify(["Return laptop & ID card", "Knowledge transfer to team", "Remove email & tool access", "Exit interview", "Full & final settlement", "Issue relieving & experience letter"].map((item) => ({ item, done: false })));
        const clearances = JSON.stringify(["IT assets", "Finance", "HR", "Reporting manager"].map((dept) => ({ dept, done: false, by: "", at: "" })));
        await tx.exitRequest.update({ where: { id }, data: { approvedLwd: approved ? ex.requestedLwd : null, checklist: approved ? checklist : ex.checklist, clearances: approved ? clearances : ex.clearances } });
        if (approved) await tx.user.update({ where: { id: ex.userId }, data: { exitDate: new Date(ex.requestedLwd + "T00:00:00Z") } });
        break;
      }
    }
    return true;
  }, { timeout: 15000 });
  if (!done) return { error: "This request was just decided by someone else." };

  if (kind === "LEAVE" || (kind === "EXIT" && approved)) {
    const { runWorkflows } = await import("@/lib/workflows");
    await runWorkflows(kind === "LEAVE" ? "LEAVE_DECIDED" : "EXIT_APPROVED", { subjectId: r.userId, subjectName: r.user.name, managerId: r.user.managerId, actorId: me.id, text: `${label[kind]} ${decision.toLowerCase()}` });
  }
  await notifyWithEmail(r.userId, `Your ${label[kind]} was ${approved ? "approved" : "rejected"}`, remark ? `${me.name}: ${remark}` : `By ${me.name}`, link[kind]);
  await audit(me, decision.toLowerCase(), kind, id, remark);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Requester withdraws a pending request (non-leave kinds). */
export async function withdraw(kind: Exclude<Kind, "LEAVE">, id: string) {
  const me = await requireUser();
  const where = { id, userId: me.id, status: "PENDING" };
  const data = { status: kind === "EXIT" ? "WITHDRAWN" : "CANCELLED" };
  const n = await ({
    COMPOFF: () => db.compOff.updateMany({ where, data }), REGULARIZATION: () => db.regularization.updateMany({ where, data }),
    PERMISSION: () => db.hourlyPermission.updateMany({ where, data }), TIMESHEET: () => db.timesheet.updateMany({ where, data }),
    LETTER: () => db.letterRequest.updateMany({ where, data }), EXIT: () => db.exitRequest.updateMany({ where, data }),
  })[kind]();
  if (kind === "TIMESHEET" && n.count) await db.timeLog.updateMany({ where: { timesheetId: id }, data: { timesheetId: null } });
  revalidatePath("/", "layout");
  return n.count ? { ok: true } : { error: "Can't withdraw this request." };
}
