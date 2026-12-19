import { db } from "./db";
import { notify } from "./notify";

/** Default onboarding process: tasks + forms the new joiner completes. */
export async function startOnboarding(userId: string, hrPartnerId: string) {
  const tasks = ["Welcome aboard", "Profile and other forms", "Laptop and email setup", "Policy acknowledgement", "Meet your buddy"].map((item) => ({ item, done: false }));
  const forms = ["Employee form", "Address proof", "Bank details", "Educational certificates"].map((name) => ({ name, status: "PENDING" }));
  await db.onboardingProcess.upsert({ where: { userId }, create: { userId, hrPartnerId, tasks: JSON.stringify(tasks), forms: JSON.stringify(forms) }, update: {} });
  await db.user.update({ where: { id: userId }, data: { onboardingStatus: "IN_PROGRESS" } });
  await notify(userId, "Welcome to Zeralytics!", "Your onboarding checklist is ready.", "/onboarding");
}

export type Step = { item: string; done: boolean };
export type Form = { name: string; status: string };
