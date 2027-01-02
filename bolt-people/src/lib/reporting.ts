import type { Db } from "./db";

/**
 * One lock for every reporting-line change (employee form and CSV import; ZP-33 / N-2): inside a transaction, a second
 * change waits here until the first commits, so two simultaneous edits (A→B and B→A) can't both pass the loop check.
 * Uses a row in the existing Setting table (no schema change). Plain reads after this lock see committed data.
 */
export async function lockReporting(tx: Db) {
  await lockRow(tx, "lock:reporting");
}

/** Creates a lock row if it's missing. Call it OUTSIDE the transaction (its own short statement): creating it inside
 *  concurrent transactions could deadlock on the first use. */
export async function ensureLockRow(c: Pick<Db, "$executeRaw">, key: string) {
  await c.$executeRaw`INSERT IGNORE INTO Setting (\`key\`, value) VALUES (${key}, '')`;
}
export const ensureReportingLock = (c: Pick<Db, "$executeRaw">) => ensureLockRow(c, "lock:reporting");

/** Exclusive lock on a Setting row (made by ensureLockRow before the transaction; created here as a fallback). */
export async function lockRow(tx: Db, key: string) {
  const got = await tx.$queryRaw<unknown[]>`SELECT \`key\` FROM Setting WHERE \`key\` = ${key} FOR UPDATE`;
  if (got.length) return;
  await tx.$executeRaw`INSERT IGNORE INTO Setting (\`key\`, value) VALUES (${key}, '')`;
  await tx.$queryRaw`SELECT \`key\` FROM Setting WHERE \`key\` = ${key} FOR UPDATE`;
}

/** Would making `managerId` this employee's manager create a reporting loop? "unverified" = chain too long to check. */
export async function reportingLoop(c: Db, employeeId: string, managerId: string): Promise<"loop" | "unverified" | null> {
  if (managerId === employeeId) return "loop";
  const LIMIT = 10000, seen = new Set<string>([managerId]);
  let up = (await c.user.findUnique({ where: { id: managerId }, select: { managerId: true } }))?.managerId ?? null;
  while (up) {
    if (up === employeeId) return "loop";
    if (seen.has(up)) return null; // an existing loop elsewhere that doesn't include this employee
    if (seen.size >= LIMIT) return "unverified";
    seen.add(up);
    up = (await c.user.findUnique({ where: { id: up }, select: { managerId: true } }))?.managerId ?? null;
  }
  return null;
}

/** Same for departments: would `parentId` as this department's parent create a loop in the department tree? */
export async function departmentLoop(c: Db, deptId: string, parentId: string) {
  if (parentId === deptId) return true;
  const seen = new Set<string>([parentId]);
  let up = (await c.department.findUnique({ where: { id: parentId }, select: { parentId: true } }))?.parentId ?? null;
  while (up) {
    if (up === deptId) return true;
    if (seen.has(up) || seen.size > 10000) return false;
    seen.add(up);
    up = (await c.department.findUnique({ where: { id: up }, select: { parentId: true } }))?.parentId ?? null;
  }
  return false;
}
