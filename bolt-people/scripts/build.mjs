// npm run build: generate the Prisma client, create or update the database tables, then build Next.js.
// Hostinger runs this on every deploy with your environment variables, so the tables follow the schema.
// `prisma db push` refuses changes that would delete data, so a deploy can never wipe the database.
// Set SKIP_DB_PUSH=1 to skip the table step (for example in a Docker build that has no database).
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });
if (!process.env.DATABASE_URL && existsSync(".env")) { try { process.loadEnvFile(); } catch { /* ignore */ } }

run("npx prisma generate");
if (process.env.DATABASE_URL && !process.env.SKIP_DB_PUSH) {
  console.log("› Creating or updating database tables");
  run("npx prisma db push --skip-generate");
} else {
  console.log("› No DATABASE_URL: skipping the database tables step");
}
run("npx next build");
