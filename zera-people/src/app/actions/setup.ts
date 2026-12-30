"use server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { COOKIE, SESSION_SECONDS, signSession } from "@/lib/session";
import { createBaseData } from "@/lib/bootstrap";
import { audit } from "@/lib/notify";
import type { Result } from "./types";

/** First run only: creates the organization's starter data and the first super admin. Refused once any user exists. */
export async function createFirstAdmin(_: Result, fd: FormData): Promise<Result> {
  const v = (k: string) => String(fd.get(k) || "").trim();
  const orgName = v("orgName"), name = v("name"), email = v("email").toLowerCase(), empCode = v("empCode").toUpperCase() || "EMP-001";
  const password = String(fd.get("password") || ""), confirm = String(fd.get("confirm") || "");
  if (!orgName || !name) return { error: "Organization name and your name are required." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email." };
  if (password.length < 8) return { error: "The password must be at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords don't match." };
  if (await db.user.count()) return { error: "Setup is already done. Sign in instead." };
  const hash = await bcrypt.hash(password, 10);
  let userId = "";
  try {
    await db.$transaction(async (tx) => {
      // The Setting row's primary key makes a second, simultaneous setup fail instead of creating two admins.
      await tx.setting.create({ data: { key: "setupDone", value: new Date().toISOString() } });
      if (await tx.user.count()) throw new Error("exists");
      await tx.setting.upsert({ where: { key: "orgName" }, create: { key: "orgName", value: orgName }, update: { value: orgName } });
      const shiftId = await createBaseData(tx, `HR Manager, ${orgName}`);
      const u = await tx.user.create({ data: { empCode, name, email, passwordHash: hash, role: "SUPER_ADMIN", designation: v("designation") || "Administrator", shiftId } });
      userId = u.id;
    });
  } catch {
    return { error: "Setup is already done. Sign in instead." };
  }
  await audit({ id: userId, name }, "Set up the organization", "Setting", "setupDone", orgName);
  (await cookies()).set(COOKIE, await signSession(userId), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_SECONDS,
  });
  redirect("/operations");
}
