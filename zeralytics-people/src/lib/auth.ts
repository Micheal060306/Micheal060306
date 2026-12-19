import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { COOKIE, verifySession } from "./session";
import { isAdmin, isManager } from "./roles";

export const currentUser = cache(async () => {
  const jar = await cookies();
  const id = await verifySession(jar.get(COOKIE)?.value);
  if (!id) return null;
  const user = await db.user.findUnique({
    where: { id },
    include: { location: true, department: true, shift: true, manager: { select: { id: true, name: true, empCode: true, designation: true, photo: true } } },
  });
  return user?.active ? user : null;
});

export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect("/login");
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
