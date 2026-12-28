"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth";

const STEPS = new Set(["shift", "leave", "approvals", "app"]);

async function update(change: (g: { done: string[]; hidden: boolean }) => void) {
  const row = await db.setting.findUnique({ where: { key: "setupGuide" } });
  let g = { done: [] as string[], hidden: false };
  try { g = { ...g, ...JSON.parse(row?.value || "{}") }; } catch { /* ignore */ }
  change(g);
  const value = JSON.stringify(g);
  await db.setting.upsert({ where: { key: "setupGuide" }, create: { key: "setupGuide", value }, update: { value } });
  revalidatePath("/", "layout");
}

/** Tick a setup step that can't be detected automatically. */
export async function markGuideStep(key: string) {
  await requireAdmin();
  if (!STEPS.has(key)) return;
  await update((g) => { if (!g.done.includes(key)) g.done.push(key); });
}
export async function setGuideHidden(hidden: boolean) {
  await requireAdmin();
  await update((g) => { g.hidden = hidden; });
}

/** The welcome tour is shown once per person. */
export async function finishWelcome() {
  const me = await requireUser();
  await db.user.update({ where: { id: me.id }, data: { welcomedAt: new Date() } });
}
