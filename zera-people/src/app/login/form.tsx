"use client";
import { login } from "@/app/actions/auth";
import { ActionForm, Submit } from "@/components/action-form";

export function LoginForm({ panel }: { panel?: "admin" }) {
  return (
    <ActionForm action={login} className="mt-8 space-y-4">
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
