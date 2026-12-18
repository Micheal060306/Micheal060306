import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

// Local disk storage for selfies. In production swap this for S3 / Cloudflare R2
// (same two functions: save + read) — see PLAN.md.
const ROOT = path.join(process.cwd(), "storage");

export async function saveSelfie(dataUrl: string, userId: string, date: string) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("Invalid selfie image");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 3 * 1024 * 1024) throw new Error("Selfie too large");
  const key = `selfies/${date}/${userId}-${crypto.randomBytes(6).toString("hex")}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
  const full = path.join(ROOT, key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, buf);
  return key;
}

export async function readStored(key: string) {
  const full = path.normalize(path.join(ROOT, key));
  if (!full.startsWith(ROOT + path.sep)) throw new Error("Bad path");
  return readFile(full);
}
