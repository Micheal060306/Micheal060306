import { db } from "./db";
import { isAdmin } from "./roles";
import { approvalRoute, getSettings } from "./settings";
import { fmtDate, fmtDuration } from "./time";
import type { Kind } from "@/app/actions/approvals";

export type ApprovalItem = {
  kind: Kind; id: string; userId: string; name: string; photo: string | null; empCode: string; title: string; detail: string; reason: string;
  status: string; createdAt: Date; color?: string;
};
const KIND_LABEL: Record<Kind, string> = {
  LEAVE: "Leave", COMPOFF: "Comp-off", REGULARIZATION: "Regularization", PERMISSION: "Hourly permission", TIMESHEET: "Timesheet", LETTER: "HR letter", EXIT: "Resignation",
};
export const kindLabel = (k: Kind) => KIND_LABEL[k];
const range = (a: string, b: string) => (a === b ? fmtDate(a) : `${fmtDate(a, { day: "numeric", month: "short" })} – ${fmtDate(b)}`);
const LETTER: Record<string, string> = { ADDRESS_PROOF: "Address Proof", BONAFIDE: "Bonafide Letter", EXPERIENCE: "Experience Letter" };
export const letterName = (t: string) => LETTER[t] ?? t;

/** Every request this user can approve, across modules. status: PENDING or "DECIDED". */
export async function approvalsFor(me: { id: string; role: string }, status: "PENDING" | "DECIDED" = "PENDING") {
  const admin = isAdmin(me);
  const scope = admin ? {} : { user: { managerId: me.id } };
  const st = status === "PENDING" ? { status: "PENDING" } : { status: { in: ["APPROVED", "REJECTED"] } };
  const where = { ...st, ...scope };
  const take = 100;
  const u = { user: true } as const;
  const [leave, comp, reg, perm, ts, letters, exits] = await Promise.all([
    db.leaveRequest.findMany({ where, include: { user: true, leaveType: true }, orderBy: { createdAt: "desc" }, take }),
    db.compOff.findMany({ where, include: u, orderBy: { createdAt: "desc" }, take }),
    db.regularization.findMany({ where, include: u, orderBy: { createdAt: "desc" }, take }),
    db.hourlyPermission.findMany({ where, include: u, orderBy: { createdAt: "desc" }, take }),
    db.timesheet.findMany({ where, include: u, orderBy: { createdAt: "desc" }, take }),
    admin ? db.letterRequest.findMany({ where: st, include: u, orderBy: { createdAt: "desc" }, take }) : Promise.resolve([]),
    admin ? db.exitRequest.findMany({ where: st, include: u, orderBy: { createdAt: "desc" }, take }) : Promise.resolve([]),
  ]);
  const base = (kind: Kind, r: { id: string; userId: string; status: string; createdAt: Date; user: { name: string; photo: string | null; empCode: string } }) => ({
    kind, id: r.id, userId: r.userId, name: r.user.name, photo: r.user.photo, empCode: r.user.empCode, status: r.status, createdAt: r.createdAt,
  });
  const route = approvalRoute(await getSettings());
  const items: ApprovalItem[] = [
    ...leave.map((r) => ({ ...base("LEAVE", r), title: r.leaveType.name, color: r.leaveType.color, detail: `${range(r.fromDate, r.toDate)} · ${r.days} day(s)${r.session !== "FULL" ? ` · ${r.session === "FIRST_HALF" ? "1st" : "2nd"} half` : ""}`, reason: r.reason })),
    ...comp.map((r) => ({ ...base("COMPOFF", r), title: "Comp-off", detail: `Worked ${fmtDate(r.workedDate)} (${r.fromTime}–${r.toTime}) · ${r.duration === 1 ? "Full day" : "Half day"} · expires ${fmtDate(r.expiryDate)}`, reason: r.reason })),
    ...reg.map((r) => ({ ...base("REGULARIZATION", r), title: "Regularization", detail: `${fmtDate(r.date)} · ${r.inTime} – ${r.outTime}`, reason: r.reason })),
    ...perm.map((r) => ({ ...base("PERMISSION", r), title: "Hourly permission", detail: `${fmtDate(r.date)} · ${r.fromTime} – ${r.toTime} (${fmtDuration(r.minutes)})`, reason: r.reason })),
    ...ts.map((r) => ({ ...base("TIMESHEET", r), title: "Timesheet", detail: `${r.name} · ${fmtDuration(r.minutes)}`, reason: "" })),
    ...letters.map((r) => {
      const d = JSON.parse(r.data) as Record<string, string>;
      return { ...base("LETTER", r), title: letterName(r.type), detail: `Reason: ${d.reason}${d.otherReason ? ` – ${d.otherReason}` : ""}`, reason: d.purpose || "" };
    }),
    ...exits.map((r) => ({ ...base("EXIT", r), title: "Resignation", detail: `Proposed last day ${fmtDate(r.requestedLwd)}`, reason: `${r.reason}${r.comments ? ` — ${r.comments}` : ""}` })),
  ];
  return items.filter((i) => (i.userId !== me.id || me.role === "SUPER_ADMIN") && (admin || route[i.kind] !== "HR")).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function pendingCount(me: { id: string; role: string }) {
  return (await approvalsFor(me)).length;
}
