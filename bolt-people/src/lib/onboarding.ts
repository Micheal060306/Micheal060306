import { db, type Db } from "./db";
import { notify } from "./notify";
import { getSettings } from "./settings";

/** Default onboarding process: tasks + forms the new joiner completes. */
export async function startOnboarding(userId: string, hrPartnerId: string) {
  await createOnboarding(userId, hrPartnerId);
  await welcomeNotice(userId);
}

/** The welcome notice, using the organization name from Settings. */
export async function welcomeNotice(userId: string) {
  const org = (await getSettings()).orgName.trim();
  await notify(userId, org ? `Welcome to ${org}!` : "Welcome aboard!", "Your onboarding checklist is ready.", "/onboarding");
}

/** The onboarding records only (no notice), so a caller can include them in its own transaction. */
export async function createOnboarding(userId: string, hrPartnerId: string, c: Db = db) {
  const tasks = ["Welcome aboard", "Profile and other forms", "Laptop and email setup", "Policy acknowledgement", "Meet your buddy"].map((item) => ({ item, done: false }));
  const forms = ["Employee form", "Address proof", "Bank details", "Educational certificates"].map((name) => ({ name, status: "PENDING" }));
  await c.onboardingProcess.upsert({ where: { userId }, create: { userId, hrPartnerId, tasks: JSON.stringify(tasks), forms: JSON.stringify(forms) }, update: {} });
  await c.user.update({ where: { id: userId }, data: { onboardingStatus: "IN_PROGRESS" } });
}

export type Step = { item: string; done: boolean };
export type Form = { name: string; status: string };
