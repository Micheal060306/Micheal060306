import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

/**
 * AES-256-GCM for sensitive employee fields (Aadhaar, PAN, UAN, bank).
 * Key: DATA_KEY (64 hex chars) if set, else derived from AUTH_SECRET.
 * Set DATA_KEY in production and keep it out of the database backup.
 */
function key() {
  const k = process.env.DATA_KEY;
  if (k && /^[0-9a-f]{64}$/i.test(k)) return Buffer.from(k, "hex");
  return createHash("sha256").update("zp-sensitive:" + (process.env.AUTH_SECRET || "dev-only-secret-change-me")).digest();
}

export function encryptJson(value: unknown): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), body.toString("base64")].join(".");
}

export function decryptJson<T = Record<string, string>>(blob: string | null | undefined, fallback: T): T {
  if (!blob) return fallback;
  try {
    const [v, iv, tag, body] = blob.split(".");
    if (v !== "v1") return fallback;
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8")) as T;
  } catch {
    return fallback;
  }
}

/**
 * Reads a stored record and says which of three states it is in, so a caller can tell "no details yet"
 * from "details that can't be read with the current key" (decryptJson returns the fallback for both).
 * Same algorithm and key as decryptJson; nothing is logged.
 */
export type StoredState<T> = { state: "none" } | { state: "ok"; value: T } | { state: "unreadable" };
export function readStored<T = Record<string, string>>(blob: string | null | undefined): StoredState<T> {
  if (!blob) return { state: "none" };
  try {
    const [v, iv, tag, body] = blob.split(".");
    if (v !== "v1" || !iv || !tag || body === undefined) return { state: "unreadable" };
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    const value = JSON.parse(Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8")) as T;
    return value && typeof value === "object" ? { state: "ok", value } : { state: "unreadable" };
  } catch {
    return { state: "unreadable" };
  }
}
/** Short fingerprint of a stored (encrypted) record, used to detect that it changed since a form was opened. */
export const storedVersion = (blob: string | null | undefined) => (blob ? createHash("sha256").update(blob).digest("hex").slice(0, 16) : "");

export const SENSITIVE_FIELDS = [
  ["aadhaar", "Aadhaar"], ["pan", "PAN"], ["uan", "UAN"], ["bankName", "Bank name"], ["accountNo", "Account number"],
  ["ifsc", "IFSC code"], ["branch", "Branch"], ["upi", "UPI ID"],
] as const;
export type Sensitive = Partial<Record<(typeof SENSITIVE_FIELDS)[number][0], string>>;

/** Show only the last 4 characters, e.g. for lists. */
export const mask = (v?: string) => (v ? (v.length <= 4 ? v : "•".repeat(Math.min(8, v.length - 4)) + v.slice(-4)) : "");

const RULES: Partial<Record<keyof Sensitive, [RegExp, string]>> = {
  aadhaar: [/^\d{12}$/, "Aadhaar must be 12 digits."],
  pan: [/^[A-Z]{5}\d{4}[A-Z]$/, "PAN must look like ABCDE1234F."],
  uan: [/^\d{12}$/, "UAN must be 12 digits."],
  ifsc: [/^[A-Z]{4}0[A-Z0-9]{6}$/, "IFSC must look like HDFC0001234."],
  accountNo: [/^\d{6,18}$/, "Account number must be 6–18 digits."],
  upi: [/^[\w.\-]{2,}@[a-zA-Z]{2,}$/, "UPI ID must look like name@bank."],
};
/** Normalise and validate. Empty fields are allowed. */
export function cleanSensitive(fd: FormData): { value: Sensitive } | { error: string } {
  const out: Sensitive = {};
  for (const [k] of SENSITIVE_FIELDS) {
    let v = String(fd.get(k) ?? "").trim();
    if (["aadhaar", "uan", "accountNo"].includes(k)) v = v.replace(/\s|-/g, "");
    if (["pan", "ifsc"].includes(k)) v = v.toUpperCase();
    if (v && RULES[k] && !RULES[k]![0].test(v)) return { error: RULES[k]![1] };
    if (v) out[k] = v.slice(0, 80);
  }
  return { value: out };
}
