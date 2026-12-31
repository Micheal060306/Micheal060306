import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/roles";
import { readStored } from "@/lib/storage";

const TYPES: Record<string, string> = {
  png: "image/png", webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", pdf: "application/pdf", txt: "text/plain", csv: "text/csv",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

// Access rules: profile photos → any signed-in user; selfies → owner, their manager, admin; documents → their audience.
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const me = await currentUser();
  if (!me) return new Response("Unauthorized", { status: 401 });
  const parts = (await params).key;
  // Reject "..", empty and odd segments before any access rule is checked (no "photos/../selfies/…").
  if (!parts.length || parts.some((s) => !s || s === "." || s === ".." || s.includes("\\") || s.includes("\0"))) return new Response("Forbidden", { status: 403 });
  const key = parts.join("/");
  let allowed = false;
  let download: string | null = null;
  if (key.startsWith("photos/")) allowed = true;
  else if (key.startsWith("selfies/")) {
    const atts = await db.attendance.findMany({ where: { OR: [{ checkInSelfie: key }, { checkOutSelfie: key }] }, select: { userId: true, user: { select: { managerId: true } } }, take: 500 });
    allowed = atts.length > 0 && (isAdmin(me) || atts.some((a) => a.userId === me.id || a.user.managerId === me.id));
  } else if (key.startsWith("docs/")) {
    const f = await db.fileDoc.findFirst({ where: { key } });
    allowed = !!f && (f.scope === "ORG" || isAdmin(me) || (f.scope === "DEPARTMENT" && !!f.departmentId && f.departmentId === me.departmentId));
    download = f?.fileName ?? null;
  }
  if (!allowed) return new Response("Forbidden", { status: 403 });
  try {
    const buf = await readStored(key);
    const ext = key.split(".").pop()!.toLowerCase();
    const headers: Record<string, string> = { "Content-Type": TYPES[ext] ?? "application/octet-stream", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" };
    if (download && !/^(pdf|png|jpe?g|webp)$/.test(ext)) headers["Content-Disposition"] = `attachment; filename="${download.replace(/"/g, "")}"`;
    return new Response(new Uint8Array(buf), { headers });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
