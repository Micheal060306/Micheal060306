import { db, type Db } from "./db";

export const DEFAULT_SETTINGS = {
  orgName: "Bolt Academy",
  website: "",
  permissionLimitMinutes: "120", // hourly permission allowed per month
  slotMinutes: "60", // no longer used (the check-in plan is work items, not time slots)
  absentOnMissedCheckout: "1", // a day with no check-out is marked absent after it ends
  // Organization setup
  orgType: "Private Limited", contactPerson: "", contactPhone: "", contactEmail: "", orgAddress: "", licenceCount: "25",
  // Attendance methods and check-in policy
  regularizationEnabled: "1", permissionEnabled: "1", blockCheckinOnLeave: "1", regularizationWindowDays: "30", // replaced by requestPastDays
  // Who approves each request type: MANAGER (reporting manager; HR can also act) or HR (HR only)
  approvalRoute: '{"LEAVE":"MANAGER","COMPOFF":"MANAGER","REGULARIZATION":"MANAGER","PERMISSION":"MANAGER","TIMESHEET":"MANAGER","LETTER":"HR","EXIT":"HR"}',
  quickLinks: "",
  compOffExpiryDays: "90", // a comp-off credit can be used up to this many days after the worked date
  // Attendance policy
  checkInCutoff: "11:00", // check-in closes at this time ("" = no cutoff)
  checkOutCutoff: "22:00", // a day not checked out by this time lapses and counts as absent
  strictHours: "1", // the full shift length must be worked; a shortfall needs a permission or counts as leave
  permissionMaxMinutes: "60", // longest single hourly permission
  regularizationMonthlyLimit: "4", // regularization requests per month (0 = no limit)
  requestPastDays: "30", // leave, regularization, permission and comp-off: how far back
  requestFutureDays: "30", // leave and permission: how far ahead
  // Reminders
  monthlyReminderDay: "25", // employees: regularize and apply leave
  approvalDeadlineDay: "30", // managers: approve by this day (last day of shorter months)
  birthdayWishes: "1",
  emailReminders: "1", // also send reminders by email (needs the SMTP_* environment variables)
  appUrl: process.env.APP_URL || "", // web address used in email links; filled in from the first visit when empty
};
export type Settings = typeof DEFAULT_SETTINGS;

export async function getSettings(c: Pick<Db, "setting"> = db): Promise<Settings> {
  const rows = await c.setting.findMany();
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
