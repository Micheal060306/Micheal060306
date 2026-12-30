"use client";
import { login } from "@/app/actions/auth";
import { ActionForm, Submit } from "@/components/action-form";

export function LoginForm({ panel, expired }: { panel?: "admin"; expired?: boolean }) {
  return (
    <ActionForm action={login} className="mt-8 space-y-4">
      {expired && <p role="note" className="rounded-xl bg-sun-100 px-4 py-3 text-sm font-medium text-ink">For your security you were signed out after 6 hours. Please sign in again.</p>}
      {panel && <input type="hidden" name="panel" value={panel} />}
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required autoComplete="email" className="input" placeholder="you@zeralytics.in" />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
      </div>
      <Submit className="w-full py-3">Sign in</Submit>
    </ActionForm>
  );
}
