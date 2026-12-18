"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireApprover, requireUser } from "@/lib/auth";
import { countLeaveDays, getOrCreateBalance } from "@/lib/leave";
import type { Result } from "./types";

const D = /^\d{4}-\d{2}-\d{2}$/;

export async function applyLeave(_: Result, fd: FormData): Promise<Result> {
  const user = await requireUser();
  const leaveTypeId = String(fd.get("leaveTypeId") || "");
  const fromDate = String(fd.get("fromDate") || "");
  const toDate = String(fd.get("toDate") || fromDate);
  const halfDay = fd.get("halfDay") === "on";
  const reason = String(fd.get("reason") || "").trim();
  if (!D.test(fromDate) || !D.test(toDate) || toDate < fromDate) return { error: "Choose a valid date range." };
  if (halfDay && fromDate !== toDate) return { error: "Half-day leave must be a single date." };
  if (!reason) return { error: "Please give a reason." };
  const type = await db.leaveType.findFirst({ where: { id: leaveTypeId, active: true } });
  if (!type) return { error: "Choose a leave type." };
  if (fromDate.slice(0, 4) !== toDate.slice(0, 4)) return { error: "A request can't span two calendar years — split it." };

  const days = await countLeaveDays(fromDate, toDate, halfDay);
  if (days <= 0) return { error: "Those dates are all holidays or weekly-offs." };

  const overlap = await db.leaveRequest.findFirst({
    where: { userId: user.id, status: { in: ["PENDING", "APPROVED"] }, fromDate: { lte: toDate }, toDate: { gte: fromDate } },
  });
  if (overlap) return { error: "You already have a leave request covering some of these dates." };

  if (type.paid) {
    const bal = await getOrCreateBalance(user.id, type.id, Number(fromDate.slice(0, 4)));
    const pending = await db.leaveRequest.aggregate({
      where: { userId: user.id, leaveTypeId: type.id, status: "PENDING", fromDate: { startsWith: fromDate.slice(0, 4) } },
      _sum: { days: true },
    });
    const available = bal.credited - bal.used - (pending._sum.days ?? 0);
    if (days > available) return { error: `Insufficient ${type.name} balance: ${available} day(s) available, ${days} requested.` };
  }
  await db.leaveRequest.create({
    data: { userId: user.id, leaveTypeId: type.id, fromDate, toDate, halfDay, days, reason: reason.slice(0, 1000) },
  });
  revalidatePath("/leave");
  return { ok: true, message: `Leave request for ${days} day(s) submitted.` };
}

export async function cancelLeave(id: string) {
  const user = await requireUser();
  const r = await db.leaveRequest.findFirst({ where: { id, userId: user.id }, include: { leaveType: true } });
  if (!r || !["PENDING", "APPROVED"].includes(r.status)) return { error: "This request can't be cancelled." };
  await db.$transaction(async (tx) => {
    await tx.leaveRequest.update({ where: { id }, data: { status: "CANCELLED" } });
    if (r.status === "APPROVED" && r.leaveType.paid)
      await tx.leaveBalance.updateMany({
        where: { userId: r.userId, leaveTypeId: r.leaveTypeId, year: Number(r.fromDate.slice(0, 4)) },
        data: { used: { decrement: r.days } },
      });
  });
  revalidatePath("/leave");
  return { ok: true };
}

export async function decideLeave(id: string, decision: "APPROVED" | "REJECTED", remark = "") {
  const me = await requireApprover();
  const r = await db.leaveRequest.findUnique({ where: { id }, include: { user: true, leaveType: true } });
  if (!r || r.status !== "PENDING") return { error: "Request is no longer pending." };
  if (me.role !== "ADMIN" && r.user.managerId !== me.id) return { error: "Not your reportee." };
  if (r.userId === me.id && me.role !== "ADMIN") return { error: "You can't approve your own leave." };
  const year = Number(r.fromDate.slice(0, 4));
  if (decision === "APPROVED" && r.leaveType.paid) await getOrCreateBalance(r.userId, r.leaveTypeId, year);
  await db.$transaction(async (tx) => {
    await tx.leaveRequest.update({
      where: { id },
      data: { status: decision, approverId: me.id, decidedAt: new Date(), remark: remark.slice(0, 500) },
    });
    if (decision === "APPROVED" && r.leaveType.paid) {
      await tx.leaveBalance.update({
        where: { userId_leaveTypeId_year: { userId: r.userId, leaveTypeId: r.leaveTypeId, year } },
        data: { used: { increment: r.days } },
      });
    }
  });
  revalidatePath("/", "layout");
  return { ok: true };
}
