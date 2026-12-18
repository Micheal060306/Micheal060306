import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { readStored } from "@/lib/storage";

// Serves selfies only to the owner, their manager, or an admin.
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const me = await currentUser();
  if (!me) return new Response("Unauthorized", { status: 401 });
  const key = (await params).key.join("/");
  const att = await db.attendance.findFirst({
    where: { OR: [{ checkInSelfie: key }, { checkOutSelfie: key }] },
    include: { user: { select: { managerId: true } } },
  });
  if (!att) return new Response("Not found", { status: 404 });
  const allowed = me.role === "ADMIN" || att.userId === me.id || att.user.managerId === me.id;
  if (!allowed) return new Response("Forbidden", { status: 403 });
  try {
    const buf = await readStored(key);
    const type = key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg";
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
