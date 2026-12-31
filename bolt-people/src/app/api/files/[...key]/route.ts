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

/** RFC 6266 attachment header: an ASCII fallback plus the exact UTF-8 name (RFC 5987). Control and line-break
 *  characters are removed and the UTF-8 form is percent-encoded, so no file name can break or add a header. */
function attachment(name: string) {
  const clean = name.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, "").replace(/\p{Cs}/gu, "\uFFFD").trim() || "download";
  const ascii = clean.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\x20-\x7e]/g, "_").replace(/["\\%]/g, "_");
  const utf8 = encodeURIComponent(clean).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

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
    if (download && !/^(pdf|png|jpe?g|webp)$/.test(ext)) headers["Content-Disposition"] = attachment(download);
    return new Response(new Uint8Array(buf), { headers });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
