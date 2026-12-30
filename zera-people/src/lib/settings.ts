import { db } from "./db";

export const DEFAULT_SETTINGS = {
  orgName: "Zeralytics",
  website: "",
  permissionLimitMinutes: "120", // hourly permission allowed per month
  slotMinutes: "60", // no longer used (the check-in plan is work items, not time slots)
  absentOnMissedCheckout: "1", // a day with no check-out is marked absent after it ends
  // Organization setup
  orgType: "Private Limited", contactPerson: "", contactPhone: "", contactEmail: "", orgAddress: "", licenceCount: "25",
  // Attendance methods and check-in policy
  regularizationEnabled: "1", permissionEnabled: "1", blockCheckinOnLeave: "1", regularizationWindowDays: "30",
  // Who approves each request type: MANAGER (reporting manager; HR can also act) or HR (HR only)
  approvalRoute: '{"LEAVE":"MANAGER","COMPOFF":"MANAGER","REGULARIZATION":"MANAGER","PERMISSION":"MANAGER","TIMESHEET":"MANAGER","LETTER":"HR","EXIT":"HR"}',
  quickLinks: "",
  compOffExpiryDays: "90", // a comp-off credit can be used up to this many days after the worked date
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

export type Route = "MANAGER" | "HR";
export function approvalRoute(s: Settings): Record<string, Route> {
  try { return JSON.parse(s.approvalRoute) as Record<string, Route>; } catch { return JSON.parse(DEFAULT_SETTINGS.approvalRoute) as Record<string, Route>; }
}
