import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

// Local disk storage under STORAGE_DIR (keep it outside the app folder on Hostinger; see docs/HOSTING.md).
// Resolved once: a trailing "/" or a relative value points at the same folder as before.
const ROOT = path.resolve(process.env.STORAGE_DIR || path.join(process.cwd(), "storage"));

/** Absolute path for a storage key, refused if it would leave the storage folder ("..", absolute keys). */
function inside(key: string) {
  const full = path.resolve(ROOT, key);
  const rel = path.relative(ROOT, full);
  if (!rel || rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel)) throw new Error("Bad path");
  return full;
}

async function put(key: string, buf: Buffer) {
  const full = inside(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf);
  return key;
}

/** Save a data: URL image (selfies, profile photos). */
export async function saveDataUrl(dataUrl: string, folder: string, prefix: string) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("Invalid image");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 3 * 1024 * 1024) throw new Error("Image too large");
  return put(`${folder}/${prefix}-${crypto.randomBytes(6).toString("hex")}.${m[1] === "jpeg" ? "jpg" : m[1]}`, buf);
}

const ALLOWED = /\.(pdf|docx?|xlsx?|pptx?|txt|csv|png|jpe?g|webp)$/i;
/** Save an uploaded document (Files module). */
export async function saveUpload(file: File, folder: string) {
  if (!ALLOWED.test(file.name)) throw new Error("File type not allowed");
  if (file.size > 15 * 1024 * 1024) throw new Error("File is larger than 15 MB");
  const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
  return put(`${folder}/${crypto.randomBytes(8).toString("hex")}-${safe}`, Buffer.from(await file.arrayBuffer()));
}

export async function readStored(key: string) {
  return readFile(inside(key));
}

/** Removes a file this same request just saved, when the record that would point to it wasn't saved (no orphan files).
 *  Never used for existing documents, photos or selfies. Stays inside the storage folder; never throws. */
export async function discardNew(key: string | null | undefined) {
  if (!key) return;
  try { await unlink(inside(key)); } catch { /* already gone or not removable: harmless */ }
}
