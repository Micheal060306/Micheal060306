"use server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { COOKIE, signSession } from "@/lib/session";
import type { Result } from "./types";

export async function login(_: Result, fd: FormData): Promise<Result> {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash)))
    return { error: "Invalid email or password" };
  if (user.loginStatus === "DISABLED") return { error: "Your sign-in has been disabled. Contact HR." };
  if (user.loginStatus === "INVITED") return { error: "Accept your invitation first: use the link HR shared with you." };
  const jar = await cookies();
  jar.set(COOKIE, await signSession(user.id), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 7,
  });
  redirect("/home");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}
