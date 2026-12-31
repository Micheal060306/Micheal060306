"use server";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { COOKIE, SESSION_SECONDS, secretMissing, sessionInfo, signSession } from "@/lib/session";
import { revokeSession } from "@/lib/session-revoke";
import type { Result } from "./types";

// Failed sign-ins per email and per network address, in memory (one Node process on the host).
// A valid bcrypt hash (cost 10) of a random throwaway value: unknown emails are checked against it, so the response
// takes as long as for a real account and can't reveal which emails exist.
const DUMMY_HASH = "$2a$10$CwTycUXWue0Thq9StjUM0uJ8.pZbV5n6FQw1s1yQmB0gQ4mE1x9W6";
const fails = new Map<string, { n: number; until: number }>();
const WINDOW = 15 * 60_000, MAX_EMAIL = 8, MAX_IP = 30;
function blocked(key: string, max: number) {
  const f = fails.get(key);
  if (!f || f.until < Date.now()) return false;
  return f.n >= max;
}
function fail(key: string) {
  const f = fails.get(key);
  if (!f || f.until < Date.now()) fails.set(key, { n: 1, until: Date.now() + WINDOW });
  else f.n++;
  if (fails.size > 5000) for (const [k, v] of fails) if (v.until < Date.now()) fails.delete(k);
}

export async function login(_: Result, fd: FormData): Promise<Result> {
  const email = String(fd.get("email") || "").trim().toLowerCase().slice(0, 200);
  const password = String(fd.get("password") || "").slice(0, 200);
  if (secretMissing()) return { error: "Sign-in is unavailable: the server's AUTH_SECRET is not set. Ask your administrator to add it." };
  const h = await headers();
  // The client can put anything in X-Forwarded-For; the hosting proxy appends the real address at the end, so the last
  // entry is the one that can't be chosen per attempt (the first one could, which bypassed the per-address limit).
  const ip = (h.get("x-forwarded-for") || "").split(",").map((x) => x.trim()).filter(Boolean).pop() || h.get("x-real-ip") || "local";
  if (blocked(`e:${email}`, MAX_EMAIL) || blocked(`i:${ip}`, MAX_IP)) return { error: "Too many failed attempts. Wait 15 minutes and try again." };
  const user = await db.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user || !user.active || !ok) {
    fail(`e:${email}`); fail(`i:${ip}`);
    return { error: "Invalid email or password" };
  }
  fails.delete(`e:${email}`);
  if (user.loginStatus === "DISABLED") return { error: "Your sign-in has been disabled. Contact HR." };
  if (user.loginStatus === "INVITED") return { error: "Accept your invitation first: use the link HR shared with you." };
  const adminPanel = fd.get("panel") === "admin";
  if (adminPanel && user.role !== "ADMIN" && user.role !== "SUPER_ADMIN")
    return { error: "This sign-in is for HR and admins. Employees sign in at the employee panel." };
  const jar = await cookies();
  jar.set(COOKIE, await signSession(user.id), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_SECONDS,
  });
  redirect(adminPanel ? "/operations" : "/home");
}

export async function logout() {
  const jar = await cookies();
  // End this session on the server too, so a copy of the cookie can't be used after sign-out.
  const s = await sessionInfo(jar.get(COOKIE)?.value);
  if (s) await revokeSession(s.jti, s.endsAt).catch(() => {});
  jar.delete(COOKIE);
  redirect("/login");
}
