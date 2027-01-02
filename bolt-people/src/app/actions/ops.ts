"use server";
import { dayStatus, recheckDay } from "@/lib/day-rule";
import { issueInvite, newInviteFields } from "@/lib/invite";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { revokeAllFor } from "@/lib/session-revoke";
import { ensureReportingLock, lockReporting, reportingLoop } from "@/lib/reporting";
import { requireAdmin } from "@/lib/auth";
import { decryptJson, encryptJson, cleanSensitive, readStored as readStoredSensitive, type Sensitive } from "@/lib/crypto";
import { ensureQuartersCredited, getOrCreateBalance, halfOf, resyncCarry } from "@/lib/leave";
import { audit, notify, notifyAdmins } from "@/lib/notify";
import { createOnboarding, startOnboarding, welcomeNotice, type Form, type Step } from "@/lib/onboarding";
import { EXIT_QUESTIONS, parseClearances } from "@/lib/exit";
import { DEFAULT_POLICY, type LeavePolicy } from "@/lib/policy";
import { saveSettings, type Settings } from "@/lib/settings";
import { shiftFor } from "@/lib/shift";
import { dateKey, hmToMin } from "@/lib/time";
import { runWorkflows, safeWebhook, TRIGGERS, ACTIONS } from "@/lib/workflows";
import { decide, type Kind } from "./approvals";
import type { Result } from "./types";
import { isDate } from "@/lib/time";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => Number(fd.get(k));
const D = { test: (s: string) => isDate(s) }; // strict: real calendar dates only
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const done = (p = "/", message = "Saved."): Result => { revalidatePath(p, "layout"); return { ok: true, message }; };

// ───────── CSV helpers ─────────
export type CsvRow = Record<string, string>;
function parseCsv(text: string): CsvRow[] {
  const rows: string[][] = [];
  let cur: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true; else if (c === ",") { cur.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; cur.push(cell); rows.push(cur); cur = []; cell = ""; } else cell += c;
  }
  if (cell || cur.length) { cur.push(cell); rows.push(cur); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  if (!head) return [];
  const keys = head.map((h) => h.replace(/^\ufeff/, "").trim().toLowerCase().replace(/[^a-z0-9]/g, ""));
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}
async function readCsv(fd: FormData) {
  const f = fd.get("file");
  if (!(f instanceof File) || !f.size) return { error: "Choose a CSV file." } as const;
  if (f.size > 2 * 1024 * 1024) return { error: "The file is larger than 2 MB." } as const;
  return { name: f.name, rows: parseCsv(await f.text()) } as const;
}

/** Called by DataTable when someone exports a list. */
export async function logExport(module: string, rows: number) {
  const me = await requireAdmin();
  await db.dataJob.create({ data: { kind: "EXPORT", module: module.slice(0, 60), rows, actorName: me.name, fileName: `${module}.csv` } });
}

// ───────── Employee Information ─────────
export async function upsertDesignation(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id"), name = str(fd, "name"), level = Math.max(1, Math.min(20, num(fd, "level") || 1));
  if (!name) return { error: "Name is required." };
  try { if (id) await db.designation.update({ where: { id }, data: { name, level } }); else await db.designation.create({ data: { name, level } }); }
  catch { return { error: "That designation already exists." }; }
  await audit(me, id ? "update" : "create", "Designation", id, name);
  return done("/operations", "Designation saved.");
}
export async function deleteDesignation(id: string) {
  const me = await requireAdmin();
  await db.designation.delete({ where: { id } });
  await audit(me, "delete", "Designation", id);
  revalidatePath("/operations", "layout");
}

/**
 * Employee import. New rows create employees exactly as before. Rows for an existing employee (same Employee ID
 * and same email) update only the cells that are filled in: blank cells keep what is stored, emails and IDs never
 * change, and the same role rules as the employee form apply (super admins protected, no change to your own role).
 * Conflicting, invalid or repeated rows are not applied and are listed with a reason in the Import Log.
 */
export async function importEmployees(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const file = await readCsv(fd);
  if ("error" in file) return { error: file.error! };
  const depts = await db.department.findMany();
  const ROLES = ["EMPLOYEE", "MANAGER", "ADMIN"], TYPES = ["PERMANENT", "INTERN", "CONTRACT"];
  const log: string[] = []; let created = 0, updated = 0, skipped = 0, bad = 0, unprocessed = 0;
  const seenIds = new Map<string, number>(), seenEmails = new Map<string, number>();
  const fail = (line: number, why: string) => { bad++; log.push(`Row ${line}: ${why}`); };
  const isAdminRole = (role: string) => role === "ADMIN" || role === "SUPER_ADMIN";
  // The importer's current access, read again from the database (locked for the row's write when inside a transaction).
  type Actor = { role: string; active: boolean | number; loginStatus: string };
  const allowed = (a: Actor | undefined): a is Actor => !!a && !!Number(a.active) && a.loginStatus !== "DISABLED" && isAdminRole(a.role);
  const lockActor = async (tx: Pick<typeof db, "$queryRaw">) =>
    (await tx.$queryRaw<Actor[]>`SELECT role, active, loginStatus FROM User WHERE id = ${me.id} FOR UPDATE`)[0];
  class Revoked extends Error {}
  class Changed extends Error {}
  // A cell holding nothing but invisible formatting characters counts as blank; text containing them is kept as it is.
  const INVISIBLE_ONLY = /^[\s\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]*$/;
  for (const [i, raw] of file.rows.entries()) {
    const line = i + 2;
    const r = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, INVISIBLE_ONLY.test(v) ? "" : v])) as typeof raw;
    const actorNow = (await db.user.findUnique({ where: { id: me.id }, select: { role: true, active: true, loginStatus: true } })) ?? undefined;
    if (!allowed(actorNow)) {
      unprocessed = file.rows.length - i;
      log.push(`Import stopped at row ${line}: your HR admin access was removed during the import. ${unprocessed} row(s) were not processed.`);
      break;
    }
    const empCode = r.employeeid, email = (r.email || "").toLowerCase();
    const name = [r.firstname, r.lastname].filter(Boolean).join(" ");
    if (!empCode || !email || !name) { fail(line, "Employee ID, first name and email are required."); continue; }
    const dupRow = seenIds.get(empCode.toLowerCase()) ?? seenEmails.get(email);
    if (dupRow) { skipped++; log.push(`Row ${line}: skipped — same Employee ID or email as row ${dupRow} in this file.`); continue; }
    seenIds.set(empCode.toLowerCase(), line); seenEmails.set(email, line);
    const deptName = (r.department || "").trim(), mgrEmail = (r.reportingmanageremail || "").trim().toLowerCase();
    const dept = deptName ? depts.find((d) => d.name.toLowerCase() === deptName.toLowerCase()) : undefined;
    if (deptName && !dept) { fail(line, `department "${deptName}" doesn't exist. Add it in Operations first or leave the cell empty.`); continue; }
    const mgr = mgrEmail ? await db.user.findUnique({ where: { email: mgrEmail } }) : null;
    if (mgrEmail && !mgr) { fail(line, `reporting manager ${mgrEmail} isn't an employee here.`); continue; }
    if (mgr && !mgr.active) { fail(line, `reporting manager ${mgrEmail} has exited.`); continue; }
    try {
      const byId = await db.user.findUnique({ where: { empCode } });
      const byEmail = await db.user.findUnique({ where: { email } });
      if (!byId && !byEmail) {
        // New employee: unchanged behaviour.
        const role = ROLES.includes((r.role || "").toUpperCase()) ? r.role.toUpperCase() : "EMPLOYEE";
        const data = {
          empCode, name, firstName: r.firstname || "", lastName: r.lastname || "", email, designation: r.designation || "", role,
          employeeType: TYPES.includes((r.employmenttype || "").toUpperCase()) ? r.employmenttype.toUpperCase() : "PERMANENT",
          joinDate: new Date((D.test(r.dateofjoining) ? r.dateofjoining : dateKey()) + "T00:00:00Z"),
          departmentId: dept?.id ?? null, managerId: mgr?.id ?? null, phone: r.mobile || "", gender: r.gender || "", dob: D.test(r.dateofbirth || "") ? r.dateofbirth : null, modifiedBy: me.name,
        };
        const passwordHash = await bcrypt.hash(randomBytes(18).toString("base64url"), 10);
        await db.$transaction(async (tx) => {
          if (!allowed(await lockActor(tx))) throw new Revoked();
          // Invited with a ready link, so HR can share it from the employee's page (Send invite emails it).
          await tx.user.create({ data: { ...data, addedBy: me.name, ...newInviteFields(), passwordHash } });
        }, { timeout: 10000 });
        created++; continue;
      }
      if (byId && byEmail && byId.id !== byEmail.id) { fail(line, `Employee ID ${empCode} and email ${email} belong to two different employees.`); continue; }
      if (!byId) { fail(line, `email ${email} belongs to employee ${byEmail!.empCode}, not ${empCode}. Employee IDs can't be changed by import.`); continue; }
      if (!byEmail) { fail(line, `Employee ID ${empCode} is registered with a different email. Emails can't be changed by import; use the employee form.`); continue; }
      type Ex = NonNullable<typeof byId>;
      type Planned = { ex: Ex; upd: Record<string, unknown>; changed: string[] };
      const norm = (v: unknown) => String(v instanceof Date ? v.toISOString() : v ?? "");
      // Works out what this row would change on the given employee record, with the given importer access and manager.
      const planRow = async (ex: Ex, actor: Actor, m: typeof mgr): Promise<{ fail: string } | { skip: string } | Planned> => {
        if (ex.role === "SUPER_ADMIN" && actor.role !== "SUPER_ADMIN") return { skip: "only a super admin can edit a super admin." };
        // Only filled-in cells change anything.
        const upd: Record<string, unknown> = {};
        const roleCell = (r.role || "").trim().toUpperCase();
        if (roleCell && roleCell !== ex.role) {
          if (ex.role === "SUPER_ADMIN") return { fail: "a super admin's role can't be changed by import. Use Settings → Accounts." };
          if (ex.id === me.id) return { fail: "you can't change your own role." };
          if (!ROLES.includes(roleCell)) return { fail: `role "${r.role}" isn't valid. Use EMPLOYEE, MANAGER or ADMIN.` };
          upd.role = roleCell;
        }
        const typeCell = (r.employmenttype || "").trim().toUpperCase();
        if (typeCell) { if (!TYPES.includes(typeCell)) return { fail: `employment type "${r.employmenttype}" isn't valid.` }; upd.employeeType = typeCell; }
        if (r.dateofjoining) { if (!D.test(r.dateofjoining)) return { fail: "date of joining must be YYYY-MM-DD." }; upd.joinDate = new Date(r.dateofjoining + "T00:00:00Z"); }
        if (r.dateofbirth) { if (!D.test(r.dateofbirth)) return { fail: "date of birth must be YYYY-MM-DD." }; upd.dob = r.dateofbirth; }
        if (m) {
          if (m.id === ex.id) return { fail: "an employee can't report to themselves." };
          // Walk up the new manager's chain. Stop at the top, at a repeat (an existing loop that doesn't include this
          // employee), or at the safety limit, which rejects the row because the chain couldn't be fully checked.
          const LIMIT = 10000, seen = new Set<string>([m.id]);
          let up: string | null = m.managerId, loop = false, unverified = false;
          while (up) {
            if (up === ex.id) { loop = true; break; }
            if (seen.has(up)) break;
            if (seen.size >= LIMIT) { unverified = true; break; }
            seen.add(up);
            up = (await db.user.findUnique({ where: { id: up }, select: { managerId: true } }))?.managerId ?? null;
          }
          if (loop) return { fail: `${mgrEmail} already reports (directly or indirectly) to ${ex.name}; this would create a reporting loop.` };
          if (unverified) return { fail: `${mgrEmail}'s reporting chain is longer than ${LIMIT} levels, so it couldn't be checked for loops. Set this manager in the employee form instead.` };
          upd.managerId = m.id;
        }
        if (dept) upd.departmentId = dept.id;
        if (r.firstname) upd.firstName = r.firstname;
        if (r.lastname) upd.lastName = r.lastname;
        if (r.designation) upd.designation = r.designation;
        if (r.mobile) upd.phone = r.mobile;
        if (r.gender) upd.gender = r.gender;
        const cur = ex as unknown as Record<string, unknown>;
        const changed = Object.keys(upd).filter((k) => norm(cur[k]) !== norm(upd[k]));
        // Display name follows first + last only when the sheet gives both, or when the stored display name was built
        // from the stored first + last; otherwise a blank Last Name cell would cut part of the name off.
        const derived = ex.name === [ex.firstName, ex.lastName].filter(Boolean).join(" ");
        const newName = [upd.firstName ?? ex.firstName, upd.lastName ?? ex.lastName].filter(Boolean).join(" ");
        if ((changed.includes("firstName") || changed.includes("lastName")) && ((r.firstname && r.lastname) || derived) && newName !== ex.name)
          upd.name = newName, changed.push("name");
        return { ex, upd, changed };
      };
      // Save only if the employee still has every value this row was checked against (role, identity, names, manager
      // and each field being written), and only while the importer still has the same access; otherwise nothing is saved.
      const write = async (p: Planned, actor: Actor) => { if (p.changed.includes("managerId")) await ensureReportingLock(db); return db.$transaction(async (tx) => {
        // A manager change waits for any other reporting-line change, then re-checks the chain under that lock (N-2):
        // a loop created meanwhile by a parallel import or form edit goes through the re-check below and fails the row.
        if (p.changed.includes("managerId")) {
          await lockReporting(tx);
          if (await reportingLoop(tx, p.ex.id, String(p.upd.managerId))) throw new Changed();
        }
        const a = await lockActor(tx);
        if (!allowed(a)) throw new Revoked();
        if (a.role !== actor.role) throw new Changed();
        const cur = p.ex as unknown as Record<string, unknown>;
        const same = { id: p.ex.id, role: p.ex.role, email: p.ex.email, empCode: p.ex.empCode, firstName: p.ex.firstName, lastName: p.ex.lastName, name: p.ex.name, managerId: p.ex.managerId,
          ...Object.fromEntries(p.changed.map((k) => [k, cur[k] ?? null])) };
        const res = await tx.user.updateMany({ where: same, data: { ...Object.fromEntries(p.changed.map((k) => [k, p.upd[k]])), modifiedBy: me.name } });
        if (res.count !== 1) throw new Changed();
      }, { timeout: 10000 }); };
      // First attempt on the record as read. If it changed before the save, one re-check against the latest record:
      // importer access, the employee's identity and role, the manager, every validation and the planned changes are
      // worked out again; a cell whose field someone else changed to a different value fails the row; a second failed
      // save fails the row too (no further retries).
      let actor: Actor = actorNow, ex: Ex = byId, m = mgr, prev: Planned | null = null;
      for (;;) {
        if (prev) {
          const a2 = (await db.user.findUnique({ where: { id: me.id }, select: { role: true, active: true, loginStatus: true } })) ?? undefined;
          if (!allowed(a2)) throw new Revoked();
          const [i2, e2] = await Promise.all([db.user.findUnique({ where: { empCode } }), db.user.findUnique({ where: { email } })]);
          if (!i2 || !e2 || i2.id !== e2.id || i2.id !== prev.ex.id) throw new Changed();
          if (mgrEmail) {
            m = await db.user.findUnique({ where: { email: mgrEmail } });
            if (!m) { fail(line, `reporting manager ${mgrEmail} isn't an employee here.`); break; }
            if (!m.active) { fail(line, `reporting manager ${mgrEmail} has exited.`); break; }
          }
          actor = a2; ex = i2;
        }
        const p = await planRow(ex, actor, m);
        if ("fail" in p) { fail(line, p.fail); break; }
        if ("skip" in p) { skipped++; log.push(`Row ${line}: skipped — ${p.skip}`); break; }
        if (prev) {
          const was = prev.ex as unknown as Record<string, unknown>, now = ex as unknown as Record<string, unknown>;
          const clash = Object.keys(p.upd).some((k) => k !== "name" && norm(now[k]) !== norm(was[k]) && norm(now[k]) !== norm(p.upd[k]))
            || (prev.changed.includes("name") && ex.name !== prev.ex.name && ex.name !== p.upd.name && ex.name !== [ex.firstName, ex.lastName].filter(Boolean).join(" "));
          if (clash) throw new Changed();
        }
        if (!p.changed.length) { skipped++; log.push(`Row ${line}: ${empCode} unchanged.`); break; }
        try { await write(p, actor); }
        catch (e) { if (e instanceof Changed && !prev) { prev = p; continue; } throw e; }
        updated++; log.push(`Row ${line}: updated ${empCode} (${p.changed.join(", ")}).`);
        break;
      }
    } catch (e) {
      if (e instanceof Revoked) {
        unprocessed = file.rows.length - i;
        log.push(`Import stopped at row ${line}: your HR admin access was removed during the import. ${unprocessed} row(s) were not processed.`);
        break;
      }
      if (e instanceof Changed) { fail(line, `${r.employeeid} was changed by someone else while the import was running, so this row wasn't saved. Import it again.`); continue; }
      fail(line, `${String((e as Error).message).includes("Unique") ? "duplicate Employee ID or email" : "could not be saved"}.`);
    }
  }
  const summary = `${created} created, ${updated} updated, ${skipped} skipped, ${bad} failed${unprocessed ? `, ${unprocessed} not processed` : ""}`;
  await db.dataJob.create({ data: { kind: "IMPORT", module: "Employees", fileName: file.name, rows: created + updated, errors: bad, log: log.join("\n").slice(0, 5000), actorName: me.name } });
  await audit(me, "import", "Employee", "", summary);
  if (created) await ensureQuartersCredited({ force: true }).catch(() => 0); // new joiners' leave for this quarter shows at once
  revalidatePath("/", "layout");
  return bad || unprocessed ? { error: `${summary}. See Data Administration → Import Log.` } : { ok: true, message: `${summary}.${created ? " New employees are set to Invited." : ""}${skipped ? " See Data Administration → Import Log for skipped rows." : ""}` };
}

// ───────── Onboarding & candidates ─────────
export async function addCandidate(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const firstName = str(fd, "firstName"), email = str(fd, "email").toLowerCase();
  if (!firstName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "First name and a valid email are required." };
  const token = randomBytes(24).toString("base64url");
  const c = await db.candidate.create({ data: {
    firstName, lastName: str(fd, "lastName"), email, officialEmail: str(fd, "officialEmail").toLowerCase(), departmentId: str(fd, "departmentId") || null,
    designation: str(fd, "designation"), joinDate: D.test(str(fd, "joinDate")) ? str(fd, "joinDate") : "", token, hrPartnerId: me.id,
  } });
  await audit(me, "create", "Candidate", c.id, `${firstName} ${c.lastName}`);
  return done("/operations", `Candidate added. Share the portal link: /candidate/${token}`);
}
/** Public: the candidate fills the pre-onboarding form via their link. */
export async function submitCandidateForm(_: Result, fd: FormData): Promise<Result> {
  const token = str(fd, "token");
  if (token.length < 16) return { error: "This link is no longer valid." };
  const c = await db.candidate.findUnique({ where: { token } });
  if (!c || c.status === "CONVERTED") return { error: "This link is no longer valid." };
  const sens = cleanSensitive(fd);
  if ("error" in sens) return { error: sens.error };
  if (!sens.value.pan || !sens.value.aadhaar || !sens.value.accountNo || !sens.value.ifsc) return { error: "PAN, Aadhaar, account number and IFSC are required." };
  await db.candidate.update({ where: { id: c.id }, data: {
    firstName: str(fd, "firstName") || c.firstName, lastName: str(fd, "lastName"), phone: str(fd, "phone").slice(0, 20),
    sensitive: encryptJson(sens.value), status: "SUBMITTED", submittedAt: new Date(),
  } });
  await notifyAdmins(`${c.firstName} submitted the onboarding form`, "Review and convert to employee.", "/operations/onboarding/candidates");
  await audit(null, c.status === "SUBMITTED" ? "resubmit" : "submit", "Candidate", c.id, "via candidate link"); // every replacement is on record
  await runWorkflows("CANDIDATE_SUBMITTED", { subjectName: `${c.firstName} ${c.lastName}`, text: c.designation });
  return { ok: true, message: "Thank you! HR has your details and will be in touch before Day 1." };
}
export async function convertCandidate(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const c = await db.candidate.findUnique({ where: { id: str(fd, "id") } });
  if (!c || c.status === "CONVERTED") return { error: "Candidate not found or already converted." };
  const empCode = str(fd, "empCode"), password = str(fd, "password");
  const email = (c.officialEmail || c.email).toLowerCase();
  if (!empCode) return { error: "Assign an Employee ID." };
  if (password.length < 8) return { error: "Set an initial password of at least 8 characters." };
  const managerId = str(fd, "managerId") || null;
  if (managerId && !(await db.user.findFirst({ where: { id: managerId, active: true }, select: { id: true } }))) return { error: "Choose an active reporting manager." };
  const passwordHash = await bcrypt.hash(password, 10);
  // Employee, sensitive data, candidate status and onboarding are saved together: if any step fails, nothing is kept and
  // the candidate can simply be converted again. Claiming the candidate first stops a double conversion.
  let u;
  try {
    u = await db.$transaction(async (tx) => {
      const claim = await tx.candidate.updateMany({ where: { id: c.id, status: { not: "CONVERTED" } }, data: { status: "CONVERTED" } });
      if (!claim.count) return null;
      const user = await tx.user.create({ data: {
        empCode, name: `${c.firstName} ${c.lastName}`.trim(), firstName: c.firstName, lastName: c.lastName, email, personalEmail: c.email, phone: c.phone,
        designation: c.designation, departmentId: c.departmentId, joinDate: new Date((c.joinDate || dateKey()) + "T00:00:00Z"),
        passwordHash, addedBy: me.name, managerId,
      } });
      if (c.sensitive) await tx.employeeSensitive.create({ data: { userId: user.id, data: c.sensitive } });
      await tx.candidate.update({ where: { id: c.id }, data: { userId: user.id } });
      await createOnboarding(user.id, c.hrPartnerId ?? me.id, tx);
      return user;
    }, { timeout: 15000 });
  } catch (e) {
    if (String(e).includes("Unique")) return { error: "That Employee ID or email is already used." };
    throw e;
  }
  if (!u) return { error: "Candidate not found or already converted." };
  await welcomeNotice(u.id);
  await ensureQuartersCredited({ force: true }).catch(() => 0); // the new joiner's leave for this quarter (pro rata) shows at once
  await audit(me, "convert", "Candidate", c.id, empCode);
  await runWorkflows("EMPLOYEE_CREATED", { subjectId: u.id, subjectName: u.name, managerId: u.managerId, actorId: me.id, text: u.designation });
  return done("/", "Converted to employee. Onboarding has started.");
}
export async function deleteCandidate(id: string) {
  const me = await requireAdmin();
  await db.candidate.delete({ where: { id } });
  await audit(me, "delete", "Candidate", id);
  revalidatePath("/operations", "layout");
}
export async function toggleOnboardingTask(id: string, index: number) {
  const me = await requireAdmin();
  // Read-modify-write under a row lock, so simultaneous toggles on the same process don't overwrite each other.
  const tasks = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM OnboardingProcess WHERE id = ${id} FOR UPDATE`;
    const p = await tx.onboardingProcess.findUniqueOrThrow({ where: { id } });
    const list = JSON.parse(p.tasks) as Step[];
    if (list[index]) list[index].done = !list[index].done;
    await tx.onboardingProcess.update({ where: { id }, data: { tasks: JSON.stringify(list) } });
    return list;
  });
  await audit(me, "update", "Onboarding", id, tasks[index]?.item);
  revalidatePath("/operations/onboarding", "layout");
}
export async function setOnboardingForm(id: string, index: number, status: string) {
  const me = await requireAdmin();
  const forms = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM OnboardingProcess WHERE id = ${id} FOR UPDATE`;
    const p = await tx.onboardingProcess.findUniqueOrThrow({ where: { id } });
    const list = JSON.parse(p.forms) as Form[];
    if (list[index] && ["PENDING", "SUBMITTED", "VERIFIED"].includes(status)) list[index].status = status;
    await tx.onboardingProcess.update({ where: { id }, data: { forms: JSON.stringify(list) } });
    return list;
  });
  await audit(me, "update", "OnboardingForm", id, `${forms[index]?.name}: ${status}`);
  revalidatePath("/operations/onboarding", "layout");
}
export async function reassignHrPartner(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  await db.onboardingProcess.update({ where: { id: str(fd, "id") }, data: { hrPartnerId: str(fd, "hrPartnerId") || null } });
  await audit(me, "reassign", "Onboarding", str(fd, "id"));
  return done("/operations/onboarding", "HR partner reassigned.");
}
export async function completeOnboarding(id: string) {
  const me = await requireAdmin();
  const p = await db.onboardingProcess.findUniqueOrThrow({ where: { id } });
  await db.$transaction([
    db.onboardingProcess.update({ where: { id }, data: { status: "COMPLETED", completedAt: new Date() } }),
    db.user.update({ where: { id: p.userId }, data: { onboardingStatus: "COMPLETED" } }),
  ]);
  await notify(p.userId, "Onboarding complete", "Welcome to the team!", "/onboarding");
  await audit(me, "complete", "Onboarding", id);
  revalidatePath("/", "layout");
}
export async function startOnboardingFor(userId: string) {
  const me = await requireAdmin();
  await startOnboarding(userId, me.id);
  await audit(me, "start", "Onboarding", userId);
  revalidatePath("/operations/onboarding", "layout");
}

// ───────── Time Off ─────────
export async function adjustBalance(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const userId = str(fd, "userId"), leaveTypeId = str(fd, "leaveTypeId"), days = num(fd, "days"), reason = str(fd, "reason");
  const year = num(fd, "year") || Number(dateKey().slice(0, 4));
  if (!userId || !leaveTypeId || !Number.isFinite(days) || days === 0 || Math.abs(days) > 365) return { error: "Choose an employee, a leave type and a non-zero number of days." };
  if (Math.round(days * 4) !== days * 4) return { error: "Use steps of 0.25 days." };
  if (!reason) return { error: "Give a reason for the adjustment." };
  const [t, u] = await Promise.all([db.leaveType.findUnique({ where: { id: leaveTypeId } }), db.user.findUnique({ where: { id: userId } })]);
  if (!t || !u) return { error: "That employee or leave type no longer exists." };
  if (t.isCompOff) return { error: "Comp-off balance comes from approved comp-off requests. Add a comp-off request instead." };
  const thisYear = Number(dateKey().slice(0, 4));
  if (year > thisYear) return { error: `${year} hasn't started yet. Adjust it from 1 January ${year}, once its balance opens.` };
  let balId: string;
  if (t.restrictedOnly) {
    // Restricted holidays are counted per half-year from their credit rows: adjust the current half's credit.
    const h = halfOf(year === thisYear ? dateKey() : `${year}-12-31`);
    const credit = await db.leaveCredit.findUnique({ where: { userId_leaveTypeId_year_quarter: { userId, leaveTypeId, year, quarter: h.quarter } } });
    const base = credit ? credit.amount : t.halfYearlyCredit;
    if (base + days < 0) return { error: `That would take ${h.label} below zero.` };
    await db.leaveCredit.upsert({ where: { userId_leaveTypeId_year_quarter: { userId, leaveTypeId, year, quarter: h.quarter } }, create: { userId, leaveTypeId, year, quarter: h.quarter, amount: base + days }, update: { amount: { increment: days } } });
    balId = (await getOrCreateBalance(userId, leaveTypeId, year)).id;
  } else {
    const bal = await getOrCreateBalance(userId, leaveTypeId, year);
    await db.$transaction(async (tx) => {
      const b = await tx.leaveBalance.update({ where: { id: bal.id }, data: { credited: { increment: days } } });
      await resyncCarry(tx, userId, leaveTypeId, year, { credited: b.credited - days, used: b.used }, b);
    });
    balId = bal.id;
  }
  const bal = { id: balId };
  await notify(userId, `Your ${t.name} balance was adjusted`, `${days > 0 ? "+" : ""}${days} day(s): ${reason}`, "/leave");
  await audit(me, "adjust", "LeaveBalance", bal.id, `${t.code} ${days > 0 ? "+" : ""}${days}: ${reason}`);
  return done("/", "Balance adjusted.");
}
export async function saveLeavePolicy(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id");
  const list = (k: string) => fd.getAll(k).map(String).filter(Boolean);
  const int = (k: string, min: number, max: number, dflt: number) => { const v = Number(fd.get(k)); return Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : dflt; };
  const policy: LeavePolicy = {
    effectiveAfterMonths: int("effectiveAfterMonths", 0, 120, 0),
    accrual: "QUARTERLY",
    prorate: fd.get("prorate") === "on", resetCarryMax: int("resetCarryMax", 0, 365, 0),
    departments: list("departments"), employmentTypes: list("employmentTypes"), genders: list("genders"), exceptUserIds: list("exceptUserIds"),
    exceed: str(fd, "exceed") === "ALLOW" ? "ALLOW" : "BLOCK", allowHalfDay: fd.get("allowHalfDay") === "on",
    pastDays: int("pastDays", -1, 3650, DEFAULT_POLICY.pastDays), futureDays: int("futureDays", -1, 3650, DEFAULT_POLICY.futureDays),
    noticeDays: int("noticeDays", 0, 365, 0), minPerRequest: Math.max(0, Number(fd.get("minPerRequest")) || 0), maxPerRequest: Math.max(0, Number(fd.get("maxPerRequest")) || 0),
    sandwich: fd.get("sandwich") === "on", adminOnly: fd.get("adminOnly") === "on", halfCarry: fd.get("halfCarry") === "on",
    eventBased: str(fd, "kind") === "EVENT", eventLimit: int("eventLimit", 0, 100, 0), eventScope: str(fd, "eventScope") === "YEAR" ? "YEAR" : "SERVICE",
    creditFrom: /^\d{4}-\d{2}-\d{2}$/.test(str(fd, "creditFrom")) ? str(fd, "creditFrom") : "",
  };
  const name = str(fd, "name"), code = str(fd, "code").toUpperCase();
  if (!name || !code) return { error: "Name and code are required (step 1)." };
  const perYear = Math.max(0, Number(fd.get("perYear")) || 0);
  const kind = ["COMP_OFF", "RESTRICTED", "EVENT"].includes(str(fd, "kind")) ? str(fd, "kind") : "STANDARD";
  if (kind === "EVENT") {
    if (!(policy.maxPerRequest > 0)) return { error: "Per-occasion leave needs “Maximum per request” (days per occasion) in step 4." };
  }
  const half = str(fd, "frequency") === "HALF_YEARLY" || kind === "RESTRICTED";
  const data = {
    name, code, color: str(fd, "color") || "#FF7F00", unit: "DAY", description: str(fd, "description").slice(0, 500),
    validFrom: D.test(str(fd, "validFrom")) ? str(fd, "validFrom") : "", validTo: D.test(str(fd, "validTo")) ? str(fd, "validTo") : "",
    paid: str(fd, "paid") !== "UNPAID",
    quarterlyCredit: half || kind === "EVENT" ? 0 : Math.round((perYear / 4) * 100) / 100, halfYearlyCredit: half && kind !== "EVENT" ? Math.round((perYear / 2) * 100) / 100 : 0,
    maxBalance: Math.max(0, Number(fd.get("maxBalance")) || 0),
    carryForward: kind === "RESTRICTED" || kind === "EVENT" ? false : fd.get("carryForward") === "on", isCompOff: kind === "COMP_OFF", restrictedOnly: kind === "RESTRICTED",
    active: fd.get("active") !== "off", policy: JSON.stringify(kind === "RESTRICTED" ? { ...policy, allowHalfDay: false } : policy),
  };
  if (data.restrictedOnly) {
    const other = await db.leaveType.findFirst({ where: { restrictedOnly: true, active: true, ...(id ? { id: { not: id } } : {}) } });
    if (other && data.active) return { error: `“${other.name}” is already the restricted-holiday leave type. Edit that one instead.` };
  }
  try { if (id) await db.leaveType.update({ where: { id }, data }); else await db.leaveType.create({ data }); }
  catch (e) { if (String(e).includes("Unique")) return { error: "That code is already used." }; throw e; }
  await audit(me, id ? "update" : "create", "LeavePolicy", id, code);
  return done("/", "Leave policy saved.");
}

// ───────── Attendance ─────────
export async function saveBiometricIds(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const seen = new Map<string, string>(); let n = 0;
  const pairs: [string, string][] = [];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("bio:")) continue;
    const id = String(v).trim().slice(0, 30);
    if (id && seen.has(id)) return { error: `Biometric ID ${id} is used twice.` };
    if (id) seen.set(id, k);
    pairs.push([k.slice(4), id]);
  }
  // Also against employees not on this form (ZP-38): one biometric ID per person, so imports match the right employee.
  const onForm = pairs.map(([u]) => u);
  const taken = await db.user.findFirst({ where: { biometricId: { in: [...seen.keys()] }, id: { notIn: onForm } }, select: { name: true, biometricId: true } });
  if (taken) return { error: `Biometric ID ${taken.biometricId} is already used by ${taken.name}.` };
  for (const [userId, id] of pairs) { await db.user.update({ where: { id: userId }, data: { biometricId: id } }); n++; }
  await audit(me, "update", "BiometricMapping", "", `${n} employee(s)`);
  return done("/operations/attendance", "Biometric IDs saved.");
}
/** CSV columns: employee id (or biometric id), date (YYYY-MM-DD), check-in (HH:mm), check-out (HH:mm). */
export async function importAttendance(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const file = await readCsv(fd);
  if ("error" in file) return { error: file.error! };
  const users = await db.user.findMany({ where: { active: true } });
  // Days that already have attendance are skipped unless HR ticked "Replace days that already have attendance".
  const overwrite = fd.get("overwrite") === "on";
  const log: string[] = []; let ok = 0, bad = 0, skipped = 0;
  for (const [i, r] of file.rows.entries()) {
    const line = i + 2, key = r.employeeid || r.biometricid || "";
    const u = users.find((x) => x.empCode === key || (x.biometricId && x.biometricId === key));
    const date = r.date, cin = r.checkin, cout = r.checkout;
    if (!u) { bad++; log.push(`Row ${line}: no employee with ID ${key || "(blank)"}.`); continue; }
    if (!D.test(date) || date > dateKey() || !HM.test(cin) || (cout && (!HM.test(cout) || cout <= cin))) { bad++; log.push(`Row ${line}: check the date and times (YYYY-MM-DD, HH:mm).`); continue; }
    const shift = await shiftFor(u);
    const at = (hm: string) => new Date(`${date}T${hm}:00+05:30`);
    const work = cout ? hmToMin(cout) - hmToMin(cin) : 0;
    const { status } = await dayStatus(u.id, date, at(cin), cout ? at(cout) : null, shift);
    const data = { checkInAt: at(cin), checkOutAt: cout ? at(cout) : null, source: "BIOMETRIC", status, workMinutes: work };
    if (overwrite) await db.attendance.upsert({ where: { userId_date: { userId: u.id, date } }, create: { userId: u.id, date, ...data }, update: data });
    else {
      const created = await db.attendance.create({ data: { userId: u.id, date, ...data } }).then(() => true).catch((e) => { if (String(e).includes("Unique")) return false; throw e; });
      if (!created) { skipped++; log.push(`Row ${line}: ${u.empCode} already has attendance on ${date}; kept as it is.`); continue; }
    }
    ok++;
  }
  await db.dataJob.create({ data: { kind: "IMPORT", module: "Attendance", fileName: file.name, rows: ok, errors: bad, log: log.join("\n").slice(0, 5000), actorName: me.name } });
  await audit(me, "import", "Attendance", "", `${ok} saved, ${bad} failed, ${skipped} skipped (existing)${overwrite ? ", replace on" : ""}`);
  revalidatePath("/", "layout");
  const skipNote = skipped ? ` ${skipped} day(s) already had attendance and were kept (tick "Replace days that already have attendance" to overwrite them).` : "";
  return bad ? { error: `${ok} saved, ${bad} failed.${skipNote} See Data Administration → Import Log.` } : { ok: true, message: `${ok} attendance record(s) imported.${skipNote}` };
}

// ───────── Shift ─────────
export async function mapShift(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const ids = fd.getAll("userIds").map(String);
  const shiftId = str(fd, "shiftId") || null;
  if (!ids.length) return { error: "Select at least one employee." };
  await db.user.updateMany({ where: { id: { in: ids } }, data: { shiftId } });
  await audit(me, "map", "Shift", shiftId ?? "default", `${ids.length} employee(s)`);
  return done("/", `Shift updated for ${ids.length} employee(s).`);
}

// ───────── Offboarding & General ─────────
export async function hrAddExit(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const userId = str(fd, "userId"), exitType = str(fd, "exitType") === "TERMINATION" ? "TERMINATION" : "RESIGNATION";
  const lwd = str(fd, "lastWorkingDate"), reason = str(fd, "reason");
  if (!userId || !D.test(lwd) || !reason) return { error: "Employee, last working day and reason are required." };
  if (await db.exitRequest.findFirst({ where: { userId, status: { in: ["PENDING", "APPROVED"] } } })) return { error: "This employee already has an active exit." };
  const r = await db.exitRequest.create({ data: { userId, reason: reason.slice(0, 300), requestedLwd: lwd, comments: str(fd, "comments").slice(0, 1000), exitType } });
  await audit(me, "create", "ExitRequest", r.id, exitType);
  if (exitType === "TERMINATION" || fd.get("approveNow") === "on") {
    const res = await decide("EXIT", r.id, "APPROVED", exitType === "TERMINATION" ? "Termination recorded by HR" : "Added by HR");
    if ("error" in res && res.error) return { error: res.error };
  }
  return done("/", "Exit request recorded.");
}
export async function toggleClearance(id: string, index: number) {
  const me = await requireAdmin();
  const list = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM ExitRequest WHERE id = ${id} FOR UPDATE`;
    const ex = await tx.exitRequest.findUniqueOrThrow({ where: { id } });
    const l = parseClearances(ex.clearances);
    if (l[index]) l[index] = { ...l[index], done: !l[index].done, by: l[index].done ? "" : me.name, at: l[index].done ? "" : dateKey() };
    await tx.exitRequest.update({ where: { id }, data: { clearances: JSON.stringify(l) } });
    return l;
  });
  await audit(me, "clearance", "ExitRequest", id, `${list[index]?.dept}: ${list[index]?.done ? "cleared" : "reopened"}`);
  revalidatePath("/operations/offboarding", "layout");
}
export async function saveExitDetails(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id");
  const ex = await db.exitRequest.findUnique({ where: { id } });
  if (!ex) return { error: "Exit request not found." };
  const answers = Object.fromEntries(EXIT_QUESTIONS.map(([k]) => [k, str(fd, k).slice(0, 2000)]));
  await db.exitRequest.update({ where: { id }, data: { exitInterview: JSON.stringify(answers) } });
  await audit(me, "update", "ExitDetails", id);
  return done("/operations/general", "Exit details saved.");
}

// ───────── Approvals ─────────
export async function bulkDecide(items: { kind: Kind; id: string }[], decision: "APPROVED" | "REJECTED", remark: string) {
  await requireAdmin();
  let ok = 0; const errors: string[] = [];
  for (const i of items.slice(0, 200)) {
    const r = await decide(i.kind, i.id, decision, remark);
    if ("error" in r && r.error) errors.push(r.error); else ok++;
  }
  revalidatePath("/", "layout");
  return { ok, errors };
}

// ───────── Settings: accounts ─────────
export async function setAccountStatus(userId: string, status: "ENABLED" | "DISABLED") {
  const me = await requireAdmin();
  if (userId === me.id) return { error: "You can't change your own account status." };
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (u.role === "SUPER_ADMIN" && me.role !== "SUPER_ADMIN") return { error: "Only a super admin can change a super admin." };
  await db.user.update({ where: { id: userId }, data: { loginStatus: status, ...(status === "ENABLED" ? { inviteToken: null, inviteExpires: null } : {}) } });
  if (status === "DISABLED") await revokeAllFor(userId); // re-enabling later must not revive old sessions
  await audit(me, status === "ENABLED" ? "enable" : "disable", "Account", userId, u.email);
  revalidatePath("/settings", "layout");
  return { ok: true };
}
export async function sendInvite(userId: string) {
  const me = await requireAdmin();
  const target = await db.user.findUnique({ where: { id: userId } });
  if (!target) return { error: "That employee no longer exists." };
  // An invite link sets a new password, so it can't be used on a super admin by anyone else, or on yourself.
  if (target.role === "SUPER_ADMIN" && me.role !== "SUPER_ADMIN") return { error: "Only a super admin can invite a super admin." };
  if (target.id === me.id) return { error: "You can't send an invitation to yourself. To change your own password, use Change password in the account menu." };
  if (!target.active) return { error: "This employee has exited. Reactivate them before sending an invitation." };
  const r = await issueInvite(userId);
  await audit(me, "invite", "Account", userId, r.email);
  revalidatePath("/", "layout");
  return { ok: true, link: r.link, emailed: r.emailed, email: r.email };
}
/**
 * Permanently delete an employee and everything stored against them (attendance, leave, requests, time logs...).
 * Super admin only, and only after typing the employee ID. Uploaded files on disk are left in place.
 * For people who leave, "Exited" on the employee record keeps their history instead.
 */
export async function deleteEmployee(userId: string, typed: string) {
  const me = await requireAdmin();
  if (me.role !== "SUPER_ADMIN") return { error: "Only a super admin can delete an employee." };
  if (userId === me.id) return { error: "You can't delete your own record." };
  const u = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, empCode: true, email: true, role: true } });
  if (!u) return { error: "That employee no longer exists." };
  if (typed.trim().toLowerCase() !== u.empCode.trim().toLowerCase()) return { error: `Type the employee ID ${u.empCode} to confirm.` };
  await revokeAllFor(u.id);
  await db.$transaction(async (tx) => {
    // Plain ID references with no database link: clear them so nothing points at a missing person.
    await tx.user.updateMany({ where: { managerId: u.id }, data: { managerId: null } });
    await tx.department.updateMany({ where: { headId: u.id }, data: { headId: null } });
    await tx.candidate.updateMany({ where: { hrPartnerId: u.id }, data: { hrPartnerId: null } });
    await tx.candidate.updateMany({ where: { userId: u.id }, data: { userId: null } });
    await tx.onboardingProcess.updateMany({ where: { hrPartnerId: u.id }, data: { hrPartnerId: null } });
    await tx.user.delete({ where: { id: u.id } });
  }, { timeout: 30000 });
  await audit(me, "delete", "Employee", u.id, `${u.empCode} ${u.name} <${u.email}>`);
  revalidatePath("/", "layout");
  return { ok: true };
}
/** Whether check-in asks for work: one person, or everyone active (userId null). Super admin only. */
export async function setWorkPlan(userId: string | null, on: boolean): Promise<{ error?: string; ok?: boolean }> {
  const me = await requireAdmin();
  if (me.role !== "SUPER_ADMIN") return { error: "Only a super admin can change who is asked for work." };
  if (typeof on !== "boolean" || (userId !== null && typeof userId !== "string")) return { error: "Invalid request." };
  if (userId === null) {
    const { count } = await db.user.updateMany({ where: { active: true, workPlan: !on }, data: { workPlan: on } });
    await audit(me, on ? "enable" : "disable", "WorkPlan", "", `everyone active (${count} changed)`);
  } else {
    const u = await db.user.findUnique({ where: { id: userId }, select: { empCode: true, name: true, active: true } });
    if (!u?.active) return { error: "That employee is not active." };
    await db.user.update({ where: { id: userId }, data: { workPlan: on } });
    await audit(me, on ? "enable" : "disable", "WorkPlan", userId, `${u.empCode} ${u.name}`);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
/** Public: set a password from an invitation link. */
export async function acceptInvite(_: Result, fd: FormData): Promise<Result> {
  const token = str(fd, "token"), p1 = String(fd.get("password") ?? ""), p2 = String(fd.get("confirm") ?? "");
  if (token.length < 16) return { error: "This invitation has expired. Ask HR to resend it." };
  const u = await db.user.findUnique({ where: { inviteToken: token } });
  if (!u || !u.inviteExpires || u.inviteExpires < new Date() || !u.active) return { error: "This invitation has expired. Ask HR to resend it." };
  if (p1.length < 8) return { error: "Use at least 8 characters." };
  if (p1 !== p2) return { error: "The passwords don't match." };
  await db.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(p1, 10), loginStatus: "ENABLED", inviteToken: null, inviteExpires: null } });
  await audit({ id: u.id, name: u.name }, "accept", "Invitation", u.id);
  return { ok: true, message: "Password set. You can sign in now." };
}
export async function changeRole(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const userId = str(fd, "userId"), role = str(fd, "role");
  if (!["EMPLOYEE", "MANAGER", "ADMIN", "SUPER_ADMIN"].includes(role)) return { error: "Invalid role." };
  if ((role === "SUPER_ADMIN") && me.role !== "SUPER_ADMIN") return { error: "Only a super admin can grant super admin." };
  if (userId === me.id) return { error: "You can't change your own role." };
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (u.role === "SUPER_ADMIN" && me.role !== "SUPER_ADMIN") return { error: "Only a super admin can change a super admin." };
  await db.user.update({ where: { id: userId }, data: { role } });
  await audit(me, "role", "Account", userId, `${u.role} → ${role}`);
  return done("/", "Role updated.");
}

// ───────── Settings: generic keys ─────────
const EDITABLE: (keyof Settings)[] = [
  "orgName", "website", "quickLinks", "orgType", "contactPerson", "contactPhone", "contactEmail", "orgAddress", "licenceCount",
  "regularizationEnabled", "permissionEnabled", "blockCheckinOnLeave", "permissionLimitMinutes", "absentOnMissedCheckout", "compOffExpiryDays",
  "checkInCutoff", "checkOutCutoff", "strictHours", "permissionMaxMinutes", "regularizationMonthlyLimit", "requestPastDays", "requestFutureDays",
  "monthlyReminderDay", "approvalDeadlineDay", "birthdayWishes", "emailReminders", "appUrl",
];
const NUM_KEYS: Partial<Record<keyof Settings, [number, number]>> = {
  licenceCount: [0, 100000], permissionLimitMinutes: [0, 6000], permissionMaxMinutes: [0, 600], regularizationMonthlyLimit: [0, 31],
  requestPastDays: [0, 365], requestFutureDays: [0, 365], monthlyReminderDay: [0, 28], approvalDeadlineDay: [0, 31],
};
export async function saveSettingKeys(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const vals: Partial<Settings> = {};
  for (const k of EDITABLE) {
    if (!fd.has(k) && !fd.has(`${k}__checkbox`)) continue;
    let v = fd.has(`${k}__checkbox`) ? (fd.get(k) === "on" ? "1" : "0") : str(fd, k);
    const range = NUM_KEYS[k];
    if (range) v = String(Math.max(range[0], Math.min(range[1], Math.round(Number(v) || 0))));
    if ((k === "checkInCutoff" || k === "checkOutCutoff") && v && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return { error: "Enter cutoff times as HH:MM." };
    if (k === "compOffExpiryDays") v = String(Math.max(1, Math.min(730, Math.round(Number(v) || 90))));
    if (k === "contactEmail" && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return { error: "Enter a valid contact email." };
    if (k === "website" && v && !/^https?:\/\//.test(v)) return { error: "Website must start with https://" };
    if (k === "appUrl" && v && !/^https?:\/\/[^\s/]+$/.test(v.replace(/\/+$/, ""))) return { error: "App address must look like https://people.example.com" };
    vals[k] = v.slice(0, k === "quickLinks" ? 3000 : 500);
  }
  await saveSettings(vals);
  await audit(me, "update", "Settings", "", Object.keys(vals).join(", "));
  return done("/", "Settings saved.");
}
export async function saveApprovalRoutes(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const kinds = ["LEAVE", "COMPOFF", "REGULARIZATION", "PERMISSION", "TIMESHEET", "LETTER", "EXIT"];
  const route = Object.fromEntries(kinds.map((k) => [k, ["LETTER", "EXIT"].includes(k) ? "HR" : str(fd, k) === "HR" ? "HR" : "MANAGER"]));
  await saveSettings({ approvalRoute: JSON.stringify(route) });
  await audit(me, "update", "ApprovalRoutes", "", JSON.stringify(route));
  return done("/", "Approval routing saved.");
}

// ───────── Settings: automation ─────────
export async function upsertWorkflow(_: Result, fd: FormData): Promise<Result> {
  const me = await requireAdmin();
  const id = str(fd, "id"), name = str(fd, "name"), trigger = str(fd, "trigger"), action = str(fd, "action"), target = str(fd, "target");
  if (!name || !(trigger in TRIGGERS) || !(action in ACTIONS)) return { error: "Name, trigger and action are required." };
  if (action === "WEBHOOK" && !safeWebhook(target)) return { error: "Webhook URL must be a public https address." };
  const data = { name: name.slice(0, 100), trigger, action, target: target.slice(0, 500), message: str(fd, "message").slice(0, 500), active: fd.get("active") !== "off" };
  if (id) await db.workflow.update({ where: { id }, data }); else await db.workflow.create({ data });
  await audit(me, id ? "update" : "create", "Workflow", id, name);
  return done("/settings", "Workflow saved.");
}
export async function toggleWorkflow(id: string) {
  const me = await requireAdmin();
  const w = await db.workflow.findUniqueOrThrow({ where: { id } });
  await db.workflow.update({ where: { id }, data: { active: !w.active } });
  await audit(me, w.active ? "disable" : "enable", "Workflow", id, w.name);
  revalidatePath("/settings", "layout");
}
export async function deleteWorkflow(id: string) {
  const me = await requireAdmin();
  await db.workflow.delete({ where: { id } });
  await audit(me, "delete", "Workflow", id);
  revalidatePath("/settings", "layout");
}

// ───────── Sensitive data: read for the profile (admin or self) ─────────
/** "Show and edit" on the employee page: HR only; every reveal is recorded in the activity log. */
export async function revealSensitive(userId: string): Promise<{ values: Record<string, string> } | { error: string }> {
  const me = await requireAdmin();
  const row = await db.employeeSensitive.findUnique({ where: { userId } });
  const stored = readStoredSensitive(row?.data);
  if (stored.state === "unreadable") return { error: "These details can't be read with the current encryption key, so they can't be shown or changed." };
  await audit(me, "view", "EmployeeSensitive", userId, "revealed for editing");
  return { values: stored.state === "ok" ? (stored.value as Record<string, string>) : {} };
}

export async function readSensitive(userId: string): Promise<Sensitive> {
  const me = await requireAdmin();
  const row = await db.employeeSensitive.findUnique({ where: { userId } });
  await audit(me, "view", "EmployeeSensitive", userId);
  return decryptJson<Sensitive>(row?.data, {});
}
