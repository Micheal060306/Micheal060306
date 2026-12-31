// Manual rollback of the automatic 2027 policy update (see docs/POLICY-2027.md).
// Dry run by default: prints what would change. Pass --apply to make the changes.
// Restores an item only if it still has the value the update gave it; anything HR changed since is skipped and listed.
// Leave types the update created are set inactive (never deleted), and only if no requests or balances use them.
import { PrismaClient } from "@prisma/client";

const apply = process.argv.includes("--apply");
const db = new PrismaClient();
const FLAG = "migration:policy-2027";
try {
  const row = await db.setting.findUnique({ where: { key: `${FLAG}:snapshot` } });
  if (!row) { console.log("No snapshot found: the safe 2027 update has not run here (or ran in an earlier version). Nothing to roll back."); process.exit(0); }
  const snap = JSON.parse(row.value);
  const plan = [], skipped = [];
  for (const s of snap.shifts) {
    const cur = await db.shift.findUnique({ where: { id: s.id } });
    const still = cur && ["start", "end", "saturday", "satEnd"].every((k) => cur[k] === s.after[k]);
    if (still) plan.push({ what: `shift ${s.name} back to ${s.before.start}-${s.before.end}, Saturday ${s.before.saturday}`, run: (c) => c.shift.update({ where: { id: s.id }, data: s.before }) });
    else skipped.push(`shift ${s.name}: changed since the update (or removed)`);
  }
  for (const t of snap.created) {
    const used = (await db.leaveRequest.count({ where: { leaveTypeId: t.id } })) + (await db.leaveBalance.count({ where: { leaveTypeId: t.id } }));
    const cur = await db.leaveType.findUnique({ where: { id: t.id } });
    if (cur?.active && !used) plan.push({ what: `set added leave type ${t.code} inactive`, run: (c) => c.leaveType.update({ where: { id: t.id }, data: { active: false } }) });
    else skipped.push(`leave type ${t.code}: ${!cur ? "removed" : !cur.active ? "already inactive" : "already in use"}`);
  }
  for (const t of snap.deactivated) {
    const cur = await db.leaveType.findUnique({ where: { id: t.id } });
    if (cur && !cur.active) plan.push({ what: `re-activate leave type ${t.code}`, run: (c) => c.leaveType.update({ where: { id: t.id }, data: { active: true } }) });
    else skipped.push(`leave type ${t.code}: ${cur ? "already active" : "removed"}`);
  }
  console.log(`${apply ? "Applying" : "Dry run"}: ${plan.length} change(s)`); plan.forEach((p) => console.log("  - " + p.what));
  if (skipped.length) { console.log(`Skipped ${skipped.length}:`); skipped.forEach((s) => console.log("  - " + s)); }
  if (apply && plan.length) {
    await db.$transaction(async (tx) => {
      for (const p of plan) await p.run(tx);
      await tx.auditLog.create({ data: { actorName: "system", action: "rollback", entity: "Policy", details: `2027 policy rollback: ${plan.map((p) => p.what).join("; ")}`.slice(0, 1000) } });
    });
    console.log("Done. The completion flag is kept, so the update won't run again. Remove it only if you want it to.");
  }
} finally { await db.$disconnect(); }
