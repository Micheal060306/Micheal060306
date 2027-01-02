import { redirect } from "next/navigation";
import { userCountOrProblem } from "@/lib/db";
import { BoltLogo } from "@/components/bolt-logo";
import { SetupForm } from "./form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up · Bolt People" };

/** First-run page: shown only while the database has no users. */
export default async function SetupPage() {
  const db0 = await userCountOrProblem();
  if ("count" in db0 && db0.count) redirect("/login");
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-4 sm:p-6">
      <div className="card w-full max-w-lg p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <BoltLogo className="h-12 w-auto" />
          <div><div className="font-display text-lg font-bold">Bolt People</div><div className="text-xs text-muted">First-time setup</div></div>
        </div>
        <h1 className="font-display text-2xl font-bold">Create the first admin</h1>
        <p className="mt-1 text-sm text-muted">This page appears only once, on a new installation. The account you create here is the super admin. Add everyone else from the admin panel afterwards.</p>
        {"problem" in db0 ? <p role="alert" className="mt-4 rounded-xl bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-800">{db0.problem}</p> : <SetupForm />}
      </div>
    </div>
  );
}
