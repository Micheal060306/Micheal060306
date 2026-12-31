import "server-only";
import { db } from "./db";

// Session revocation without a schema change (ZP-13): entries in the existing Setting key/value table.
//  sess-revoked:<session id> = end time (ms)  → that one session was signed out.
//  sess-after:<user id>      = time (ms)      → every session that person signed in before this time is ended
//                                                (password reset, sign-in disabled, account deactivated).
// The 6-hour session limit itself is unchanged. Sessions issued before this change (no id) end at their 6 hours.

/** Sign one session out on the server, so a copied cookie stops working. */
export async function revokeSession(jti: string | undefined, endsAt: number) {
  if (!jti) return;
  const key = `sess-revoked:${jti}`;
  await db.setting.upsert({ where: { key }, create: { key, value: String(endsAt) }, update: { value: String(endsAt) } });
  // Housekeeping: entries for sessions that have expired anyway are no longer needed.
  const old = await db.setting.findMany({ where: { key: { startsWith: "sess-revoked:" } } });
  const stale = old.filter((r) => Number(r.value) < Date.now()).map((r) => r.key);
  if (stale.length) await db.setting.deleteMany({ where: { key: { in: stale } } });
}

/** End every session this person currently holds. */
export async function revokeAllFor(userId: string) {
  const key = `sess-after:${userId}`, value = String(Date.now());
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

/** True when this session was signed out or ended by one of the actions above. */
export async function isRevoked(s: { userId: string; jti?: string; iat: number; ims?: number }) {
  const keys = [`sess-after:${s.userId}`, ...(s.jti ? [`sess-revoked:${s.jti}`] : [])];
  const rows = await db.setting.findMany({ where: { key: { in: keys } } });
  for (const r of rows) {
    if (r.key.startsWith("sess-revoked:")) return true;
    if ((s.ims ?? s.iat * 1000) < Number(r.value)) return true; // issued before "sign everyone out"
  }
  return false;
}
