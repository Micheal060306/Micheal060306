import { db } from "./db";

export const DEFAULT_SETTINGS = {
  orgName: "Zeralytics",
  shiftStart: "10:00",
  shiftEnd: "18:30",
  graceMinutes: "15",
  halfDayMinutes: "270", // < 4h30m worked = half day
  geofenceMode: "flag", // "flag" = allow but mark, "block" = refuse check-in outside fence
  workingDays: "1,2,3,4,5,6", // Mon–Sat (0 = Sunday)
  slotMinutes: "60",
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
