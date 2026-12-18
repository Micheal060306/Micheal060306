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
  const jar = await cookies();
  jar.set(COOKIE, await signSession(user.id), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 7,
  });
  redirect(user.role === "ADMIN" ? "/admin" : "/home");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}
