"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ReactNode } from "react";
import type { Result } from "@/app/actions/types";
import { cx } from "./ui";

const Pending = createContext(false);

/**
 * Form bound to a server action. Submits through onSubmit (not the form `action` prop) so React 19
 * doesn't clear the fields after every submit: on a validation error the user keeps what they typed.
 */
export function ActionForm({ action, children, className, resetOnSuccess = false, onSuccess }: {
  action: (prev: Result, fd: FormData) => Promise<Result>;
  children: ReactNode; className?: string; resetOnSuccess?: boolean; onSuccess?: (r: Result) => void;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const cb = useRef(onSuccess);
  useEffect(() => { cb.current = onSuccess; });
  // Runs once per result (not on every render), so callers can pass inline callbacks.
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      cb.current?.(state);
    }
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} className={className} onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(e.currentTarget);
      startTransition(() => formAction(fd));
    }}>
      <Pending.Provider value={pending}>{children}</Pending.Provider>
      {state?.error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>}
      {state?.ok && state.message && <p role="status" className="mt-3 select-text break-words rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{state.message}</p>}
    </form>
  );
}

export function Submit({ children, className }: { children: ReactNode; className?: string }) {
  const pending = useContext(Pending);
  return (
    <button type="submit" disabled={pending} className={cx("btn-primary", className)}>
      {pending ? "Saving…" : children}
    </button>
  );
}
