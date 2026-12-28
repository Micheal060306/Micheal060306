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
      {process.env.NODE_ENV !== "production" && (
        <div className="rounded-xl border border-dashed border-brand-200 bg-brand-50/60 p-3 text-xs text-muted">
          <div className="mb-1 font-semibold text-brand-600">Demo accounts (password: <code>zera@123</code>)</div>
          {panel ? "admin@zeralytics.in · hr@zeralytics.in" : "admin@zeralytics.in · manager@zeralytics.in · priya@zeralytics.in"}
        </div>
      )}
    </ActionForm>
  );
}
