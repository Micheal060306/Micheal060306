"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { login } from "@/app/actions/auth";
import { ActionForm, Submit } from "@/components/action-form";

export function LoginForm({ panel, expired }: { panel?: "admin"; expired?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <ActionForm action={login} className="mt-8 space-y-4">
      {expired && <p role="note" className="rounded-xl bg-sun-100 px-4 py-3 text-sm font-medium text-ink">For your security you were signed out after 6 hours. Please sign in again.</p>}
      {panel && <input type="hidden" name="panel" value={panel} />}
      <div>
        <label className="sr-only" htmlFor="email">Email address</label>
        <input id="email" name="email" type="email" required autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false}
          className="input h-12 text-[15px]" placeholder="Email address" />
      </div>
      <div className="relative">
        <label className="sr-only" htmlFor="password">Password</label>
        <input id="password" name="password" type={show ? "text" : "password"} required autoComplete="current-password"
          className="input h-12 pr-12 text-[15px]" placeholder="Password" />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
          className="absolute inset-y-0 right-1 my-auto flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:text-ink">
          {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>
      <Submit className="h-12 w-full text-[15px]">Sign in</Submit>
    </ActionForm>
  );
}
