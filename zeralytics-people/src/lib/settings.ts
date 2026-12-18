import { db } from "./db";

export const DEFAULT_SETTINGS = {
  orgName: "Zeralytics",
  website: "https://zeralytics.in",
  permissionLimitMinutes: "120", // hourly permission allowed per month
  slotMinutes: "60",
  absentOnMissedCheckout: "1", // a day with no check-out is marked absent after it ends // timesheet slot length in the check-in day plan
  quickLinks: "Zeralytics website|https://zeralytics.in\nGoogle Drive|https://drive.google.com",
};
export type Settings = typeof DEFAULT_SETTINGS;

export async function getSettings(): Promise<Settings> {
  const rows = await db.setting.findMany();
  const s = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in s) (s as Record<string, string>)[r.key] = r.value;
  return s;
}
export async function saveSettings(values: Partial<Settings>) {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue;
    await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
}
