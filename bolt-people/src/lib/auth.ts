import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { COOKIE, sessionInfo } from "./session";
import { isRevoked } from "./session-revoke";
import { isAdmin, isManager } from "./roles";

export const currentUser = cache(async () => {
  const jar = await cookies();
  const s = await sessionInfo(jar.get(COOKIE)?.value);
  // A session signed out on the server (or ended by a password reset or access change) is no longer accepted.
  if (!s || (await isRevoked(s))) return null;
  const id = s.userId;
  const user = await db.user.findUnique({
    where: { id },
    include: { location: true, department: true, shift: true, manager: { select: { id: true, name: true, empCode: true, designation: true, photo: true } } },
  });
  // A deactivated or sign-in-disabled account loses any session it still holds.
  return user?.active && user.loginStatus !== "DISABLED" ? user : null;
});

export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect("/login?signedout=1");
  return u;
}
export async function requireAdmin() {
  const u = await requireUser();
  if (!isAdmin(u)) redirect("/home");
  return u;
}
export async function requireApprover() {
  const u = await requireUser();
  if (!isManager(u)) redirect("/home");
  return u;
}
export type CurrentUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;
