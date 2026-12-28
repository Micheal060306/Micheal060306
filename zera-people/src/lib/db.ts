import { PrismaClient } from "@prisma/client";

/**
 * Shared hosting (e.g. Hostinger) caps how many MySQL connections one user may hold.
 * Prisma's default pool grows with the server's CPU count, which can exceed that cap,
 * so keep it small unless DATABASE_URL already sets connection_limit.
 */
function url() {
  const u = process.env.DATABASE_URL;
  if (!u || /[?&]connection_limit=/.test(u)) return undefined;
  return u + (u.includes("?") ? "&" : "?") + "connection_limit=5&pool_timeout=20";
}

const g = globalThis as unknown as { prisma?: PrismaClient };
const dsUrl = url();
export const db = g.prisma ?? new PrismaClient(dsUrl ? { datasources: { db: { url: dsUrl } } } : undefined);
g.prisma = db;
