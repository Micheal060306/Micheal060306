import { PrismaClient, type Prisma } from "@prisma/client";

/** The shared client or an open transaction: helpers that take one join the caller's transaction. */
export type Db = Prisma.TransactionClient;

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

/** Serialises one person's request submissions: inside a transaction, a second submit waits here until the first
 *  commits, so its duplicate/overlap checks see the first one's row. Plain reads after this lock see committed data. */
export async function lockUser(tx: Db, userId: string) {
  await tx.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
}

/** How many users exist, or a plain explanation when the database can't be used (ZP-44): shown on the sign-in and
 *  setup pages instead of a bare error page. Never includes the connection string or the raw error. */
export async function userCountOrProblem(): Promise<{ count: number } | { problem: string }> {
  if (!process.env.DATABASE_URL) return { problem: "The server's database connection (DATABASE_URL) is not set. Ask your administrator to add it in the hosting environment variables and restart the app." };
  try {
    return { count: await db.user.count() };
  } catch (e) {
    console.error("database unavailable", e instanceof Error ? e.message.split("\n")[0] : "");
    return { problem: "The server can't reach its database right now. Try again in a few minutes, or ask your administrator to check the database settings." };
  }
}
