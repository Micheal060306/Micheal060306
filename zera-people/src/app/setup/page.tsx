import Image from "next/image";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { SetupForm } from "./form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up · Zera People" };

/** First-run page: shown only while the database has no users. */
export default async function SetupPage() {
  if (await db.user.count()) redirect("/login");
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas p-4 sm:p-6">
      <div className="card w-full max-w-lg p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <Image src="/logo.webp" alt="" width={40} height={40} className="rounded-xl" />
          <div><div className="font-display text-lg font-bold">Zera People</div><div className="text-xs text-muted">First-time setup</div></div>
        </div>
        <h1 className="font-display text-2xl font-bold">Create the first admin</h1>
        <p className="mt-1 text-sm text-muted">This page appears only once, on a new installation. The account you create here is the super admin. Add everyone else from the admin panel afterwards.</p>
        <SetupForm />
      </div>
    </div>
  );
}
