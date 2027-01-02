import { randomBytes } from "crypto";
import { headers } from "next/headers";
import { db, type Db } from "./db";
import { queueEmail } from "./mail";
import { getSettings } from "./settings";

export const INVITE_DAYS = 7;

/** The app's web address: HR's setting, or the address this request came in on. */
export async function appBase() {
  const s = await getSettings();
  if (s.appUrl) return s.appUrl.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return "";
  return `${h.get("x-forwarded-proto")?.split(",")[0] || (host.startsWith("localhost") ? "http" : "https")}://${host}`;
}

/** A fresh invitation token (valid INVITE_DAYS days) for someone who should set their own password. */
export function newInviteFields() {
  return { loginStatus: "INVITED", inviteToken: randomBytes(24).toString("base64url"), inviteExpires: new Date(Date.now() + INVITE_DAYS * 86400000) };
}

/**
 * Create (or renew) an invitation and email it when email is set up. Returns the full link so HR can also share it
 * by WhatsApp or any other way. The caller checks who may invite whom.
 */
export async function issueInvite(userId: string, c: Db = db) {
  const f = newInviteFields();
  const u = await c.user.update({ where: { id: userId }, data: f, select: { email: true, name: true, firstName: true } });
  const base = await appBase();
  const path = `/invite/${f.inviteToken}`;
  const org = (await getSettings()).orgName;
  const emailed = await queueEmail([u.email], "INVITE", `You're invited to ${org} on Bolt People`, [
    `Hi ${u.firstName || u.name.split(" ")[0]},`,
    `Set your password to start using Bolt People: check in, apply leave and more.`,
    `This link works for ${INVITE_DAYS} days.`,
  ], base ? base + path : path, "Set your password").catch(() => 0);
  return { link: base ? base + path : path, emailed: emailed > 0, email: u.email };
}
