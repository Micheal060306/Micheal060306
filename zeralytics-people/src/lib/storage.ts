import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

// Local disk storage. In production swap these three functions for S3 / Cloudflare R2.
const ROOT = process.env.STORAGE_DIR || path.join(process.cwd(), "storage");

async function put(key: string, buf: Buffer) {
  const full = path.join(ROOT, key);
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
  const full = path.normalize(path.join(ROOT, key));
  if (!full.startsWith(ROOT + path.sep)) throw new Error("Bad path");
  return readFile(full);
}
