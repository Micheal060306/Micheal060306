import { appendFile, mkdir, rename, stat } from "fs/promises";
import path from "path";

/** Appends a server error to STORAGE_DIR/logs/errors.log, rotating at ~2 MB. Never throws. */
export async function logError(err: unknown, method: string, url: string) {
  if (!process.env.STORAGE_DIR) return;
  try {
    const dir = path.join(process.env.STORAGE_DIR, "logs");
    const file = path.join(dir, "errors.log");
    await mkdir(dir, { recursive: true });
    const size = await stat(file).then((s) => s.size).catch(() => 0);
    if (size > 2_000_000) await rename(file, file + ".old");
    const e = err as Error & { digest?: string };
    await appendFile(file, `[${new Date().toISOString()}] ${method} ${url} digest=${e?.digest ?? "-"}\n${e?.stack || e?.message || String(err)}\n\n`);
  } catch {
    /* never let logging break a request */
  }
}
