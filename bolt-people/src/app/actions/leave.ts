"use server";
import { revalidatePath } from "next/cache";
import { db, lockUser } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { availableFor, countLeaveDays, halfOf, resyncCarry } from "@/lib/leave";
import { audit, notifyApprover } from "@/lib/notify";
import { addDays, dateKey, fmtDate } from "@/lib/time";
import { isAdmin } from "@/lib/roles";
import { applicable, checkRequest, parsePolicy } from "@/lib/policy";
import { getSettings } from "@/lib/settings";
import type { Result } from "./types";
import { isDate } from "@/lib/time";

const D = { test: (s: string) => isDate(s) }; // strict: real calendar dates only

export async function applyLeave(_: Result, fd: FormData): Promise<Result> {
  const me = await requireUser();
  const onBehalf = String(fd.get("userId") || "");
  if (onBehalf && !isAdmin(me)) return { error: "Only HR can apply leave for someone else." };
  const user = onBehalf ? await db.user.findFirst({ where: { id: onBehalf, active: true } }) : me;
  if (!user) return { error: "Choose an employee." };
  const leaveTypeId = String(fd.get("leaveTypeId") || "");
  const fromDate = String(fd.get("fromDate") || "");
  const session = String(fd.get("session") || "FULL");
  const toDate = session === "FULL" ? String(fd.get("toDate") || fromDate) : fromDate;
  const reason = String(fd.get("reason") || "").trim();
  if (!D.test(fromDate) || !D.test(toDate) || toDate < fromDate) return { error: "Choose a valid date range." };
  if (!["FULL", "FIRST_HALF", "SECOND_HALF"].includes(session)) return { error: "Invalid session." };
  if (!reason) return { error: "Please give a reason." };
  if (fromDate.slice(0, 4) !== toDate.slice(0, 4)) return { error: "A request can't span two calendar years — split it." };
  const joined = dateKey(user.joinDate);
  if (fromDate < joined) return { error: `Leave can't start before the joining date (${fmtDate(joined)}).` };
  if (user.exitDate && toDate > dateKey(user.exitDate)) return { error: `Leave can't go past the last working day (${fmtDate(dateKey(user.exitDate))}).` };
  const type = await db.leaveType.findFirst({ where: { id: leaveTypeId, active: true } });
  if (!type) return { error: "Choose a leave type." };
  const policy = parsePolicy(type.policy);
  if (!applicable(policy, user)) return { error: `${type.name} doesn't apply to ${onBehalf ? "this employee" : "you"}.` };
  let days: number;
  if (type.restrictedOnly) {
    // A restricted holiday is one optional day: it must be on the calendar, and not a day the person is already off.
    if (toDate !== fromDate || session !== "FULL") return { error: `${type.name} is taken for one full day at a time.` };
    const rh = await db.holiday.findFirst({ where: { date: fromDate, classification: "RESTRICTED", OR: [{ locationId: null }, ...(user.locationId ? [{ locationId: user.locationId }] : [])] } });
    if (!rh) return { error: `${fmtDate(fromDate)} isn't a restricted holiday. Pick one of the dates in the holiday calendar.` };
    if ((await countLeaveDays(user, fromDate, fromDate, "FULL")) <= 0) return { error: `${rh.name} falls on a day you're already off, so there's no need to use a restricted holiday.` };
    days = 1;
  } else days = await countLeaveDays(user, fromDate, toDate, session, policy.sandwich);
  const ruleErr = checkRequest(policy, { fromDate, toDate, session, days, today: dateKey(), byAdmin: !!onBehalf });
  if (ruleErr) return { error: ruleErr };
  if (!onBehalf) {
    // Company rule: leave can be applied only for the last N and next N days (Settings → Attendance).
    const cfg = await getSettings();
    const past = Number(cfg.requestPastDays), ahead = Number(cfg.requestFutureDays), today = dateKey();
    const diff = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
    if (past > 0 && diff(today, fromDate) > past) return { error: `Leave can be applied for at most the last ${past} days.` };
    if (ahead > 0 && diff(toDate, today) > ahead) return { error: `Leave can be applied at most ${ahead} days ahead.` };
  }
  if (days <= 0) return { error: "Those dates are all holidays or weekly-offs." };
  // Checks and insert run under a per-person lock, so two submits at the same moment can't both pass the overlap,
  // limit or balance checks (the second one sees the first one's request).
  const out = await db.$transaction(async (tx) => {
    await lockUser(tx, user.id);
    if (policy.eventBased && policy.eventLimit > 0) {
      const taken = await tx.leaveRequest.count({ where: { userId: user.id, leaveTypeId: type.id, status: { in: ["PENDING", "APPROVED"] }, ...(policy.eventScope === "YEAR" ? { fromDate: { startsWith: fromDate.slice(0, 4) } } : {}) } });
      if (taken >= policy.eventLimit) return { error: `${type.name} can be taken ${policy.eventLimit === 1 ? "once" : `${policy.eventLimit} times`} ${policy.eventScope === "YEAR" ? "a year" : "during your employment"}, and it's already used.` };
    }
    const overlap = await tx.leaveRequest.findFirst({ where: { userId: user.id, status: { in: ["PENDING", "APPROVED"] }, fromDate: { lte: toDate }, toDate: { gte: fromDate } } });
    if (overlap) return { error: "You already have a leave request covering some of these dates." };
    if (type.paid && !policy.eventBased) {
      const available = await availableFor(user, type, fromDate, tx);
      if (type.restrictedOnly && days > available) return { error: `You've used your restricted holidays for ${halfOf(fromDate).label} (${type.halfYearlyCredit} per half-year).` };
      if (days > available && policy.exceed === "BLOCK") return { error: `Insufficient ${type.name} balance: ${Math.max(0, available)} day(s) available on ${fmtDate(fromDate)}, ${days} requested.` };
    }
    return { r: await tx.leaveRequest.create({ data: { userId: user.id, leaveTypeId: type.id, fromDate, toDate, session, days, reason: reason.slice(0, 1000) } }) };
  }, { timeout: 15000 });
  if ("error" in out) return { error: out.error };
  const r = out.r;
  await audit(me, "create", "LeaveRequest", r.id, `${type.code} ${fromDate}..${toDate}${onBehalf ? ` for ${user.name}` : ""}`);
  if (onBehalf && fd.get("approveNow") === "on") {
    const { decide } = await import("./approvals");
    const res = await decide("LEAVE", r.id, "APPROVED", "Added by HR");
    if ("error" in res && res.error) return { error: res.error };
    revalidatePath("/", "layout");
    return { ok: true, message: `Leave of ${days} day(s) added and approved for ${user.name}.` };
  }
  await notifyApprover(user, `${user.name} ${onBehalf ? "has a leave request added by HR" : `applied for ${type.name}`}`, `${fromDate}${toDate !== fromDate ? ` – ${toDate}` : ""} · ${days} day(s)`);
  revalidatePath("/", "layout");
  return { ok: true, message: `Leave request for ${days} day(s) submitted.` };
}

export async function cancelLeave(id: string) {
  const user = await requireUser();
  const r = await db.leaveRequest.findFirst({ where: { id, userId: user.id }, include: { leaveType: true } });
  if (!r || !["PENDING", "APPROVED"].includes(r.status)) return { error: "This request can't be cancelled." };
  if (r.status === "APPROVED" && r.fromDate <= dateKey()) return { error: "Leave that has started can't be cancelled. Contact HR." };
  const changed = await db.$transaction(async (tx) => {
    // Only if it is still in the state we read (an approver may have acted in the meantime).
    const n = await tx.leaveRequest.updateMany({ where: { id, status: r.status }, data: { status: "CANCELLED" } });
    if (!n.count) return false;
    if (r.status === "APPROVED" && r.leaveType.paid) {
      const year = Number(r.fromDate.slice(0, 4));
      const b = await tx.leaveBalance.findUnique({ where: { userId_leaveTypeId_year: { userId: r.userId, leaveTypeId: r.leaveTypeId, year } } });
      await tx.leaveBalance.updateMany({ where: { userId: r.userId, leaveTypeId: r.leaveTypeId, year }, data: { used: { decrement: r.days } } });
      if (b) await resyncCarry(tx, r.userId, r.leaveTypeId, year, b, { credited: b.credited, used: b.used - r.days });
    }
    return true;
  });
  if (!changed) return { error: "This request was just decided. Refresh and try again." };
  await audit(user, "cancel", "LeaveRequest", id);
  revalidatePath("/leave", "layout");
  return { ok: true };
}

export async function requestCompOff(_: Result, fd: FormData): Promise<Result> {
  const user = await requireUser();
  const workedDate = String(fd.get("workedDate") || "");
  const duration = String(fd.get("duration")) === "0.5" ? 0.5 : 1;
  const fromTime = String(fd.get("fromTime") || ""), toTime = String(fd.get("toTime") || "");
  const reason = String(fd.get("reason") || "").trim();
  if (!D.test(workedDate) || workedDate > dateKey()) return { error: "Choose the date you worked (today or earlier)." };
  // The expiry comes from HR's setting, not from the request.
  const cfg = await getSettings();
  const past = Number(cfg.requestPastDays);
  if (past > 0 && Math.round((Date.parse(dateKey()) - Date.parse(workedDate)) / 86400000) > past) return { error: `Comp-off can be requested for days worked in the last ${past} days.` };
  const expiryDate = addDays(workedDate, Math.max(1, Number(cfg.compOffExpiryDays) || 90));
  if (expiryDate < dateKey()) return { error: `Comp-off must be requested within ${(await getSettings()).compOffExpiryDays} days of the day worked.` };
  if (!/^\d{2}:\d{2}$/.test(fromTime) || !/^\d{2}:\d{2}$/.test(toTime) || toTime <= fromTime) return { error: "Enter the time you worked (to must be after from)." };
  if (!reason) return { error: "Please give a reason." };
  const { dayWeight, shiftFor, holidaysBetween } = await import("@/lib/shift");
  const shift = await shiftFor(user);
  const isHoliday = (await holidaysBetween(workedDate, workedDate, user.locationId)).length > 0;
  const { workingDaysBetween } = await import("@/lib/shift");
  const extraWorking = (await workingDaysBetween(workedDate, workedDate, user.locationId)).has(workedDate);
  if (!isHoliday && (extraWorking || dayWeight(workedDate, shift) === 1)) return { error: "Comp-off can only be requested for a holiday or weekly-off you worked on." };
  const att = await db.attendance.findUnique({ where: { userId_date: { userId: user.id, date: workedDate } } });
  if (!att || att.status === "ABSENT") return { error: "No completed attendance on that date (missing check-out). Regularize it first." };
  const r = await db.$transaction(async (tx) => {
    await lockUser(tx, user.id); // a double submit waits here and then sees the first request
    if (await tx.compOff.findFirst({ where: { userId: user.id, workedDate, status: { in: ["PENDING", "APPROVED"] } } })) return null;
    return tx.compOff.create({ data: { userId: user.id, workedDate, duration, fromTime, toTime, expiryDate, reason: reason.slice(0, 500) } });
  });
  if (!r) return { error: "A comp-off request already exists for that date." };
  await notifyApprover(user, `${user.name} requested a comp-off`, `Worked on ${workedDate}`);
  await audit(user, "create", "CompOff", r.id);
  revalidatePath("/leave", "layout");
  return { ok: true, message: "Comp-off request submitted." };
}
