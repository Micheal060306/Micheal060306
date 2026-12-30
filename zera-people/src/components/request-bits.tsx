"use client";
import { useState, useTransition, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { withdraw, type Kind } from "@/app/actions/approvals";
import { cancelLeave } from "@/app/actions/leave";
import type { Result } from "@/app/actions/types";
import { ActionForm, Submit } from "./action-form";

/** A button that opens a modal holding a form; opens automatically when `initiallyOpen`. */
export function ModalButton({ label, title, children, initiallyOpen = false, icon = <Plus size={16} />, className = "btn-primary", wide = false }: {
  label: string; title: string; children: (close: () => void) => ReactNode; initiallyOpen?: boolean; icon?: ReactNode; className?: string; wide?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const close = () => setOpen(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className={className}>{icon}{label}</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div className={`fade-up max-h-[94vh] w-full ${wide ? "max-w-3xl" : "max-w-xl"} overflow-y-auto rounded-t-3xl bg-white p-6 text-ink shadow-pop sm:rounded-3xl`} role="dialog" aria-modal="true" aria-label={title}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">{title}</h3>
              <button onClick={close} className="rounded-lg p-1.5 text-muted hover:bg-canvas" aria-label="Close"><X size={18} /></button>
            </div>
            {children(close)}
          </div>
        </div>
      )}
    </>
  );
}

export function WithdrawButton({ kind, id }: { kind: Exclude<Kind, "LEAVE"> | "LEAVE"; id: string }) {
  const [p, start] = useTransition();
  return (
    <button disabled={p} className="btn-ghost btn-sm"
      onClick={() => confirm("Withdraw this request?") && start(async () => { if (kind === "LEAVE") await cancelLeave(id); else await withdraw(kind, id); })}>
      {kind === "LEAVE" ? "Cancel" : "Withdraw"}
    </button>
  );
}

/** Modal + server-action form. Children are the form fields (may be server-rendered). */
export function FormModal({ label, title, action, children, initiallyOpen = false, icon, className, submitLabel = "Submit", wide = false }: {
  label: string; title: string; action: (p: Result, fd: FormData) => Promise<Result>; children: ReactNode;
  initiallyOpen?: boolean; icon?: ReactNode; className?: string; submitLabel?: string; wide?: boolean;
}) {
  return (
    <ModalButton label={label} title={title} initiallyOpen={initiallyOpen} icon={icon} className={className} wide={wide}>
      {(close) => (
        <ActionForm action={action} onSuccess={() => setTimeout(close, 700)} className="space-y-4">
          {children}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={close} className="btn-ghost">Cancel</button>
            <Submit>{submitLabel}</Submit>
          </div>
        </ActionForm>
      )}
    </ModalButton>
  );
}

/** Runs a bound server action after an optional confirm. */
export function ActionButton({ action, label, confirmText, className = "btn-ghost btn-sm", icon }: {
  action: () => Promise<unknown>; label: string; confirmText?: string; className?: string; icon?: ReactNode;
}) {
  const [p, start] = useTransition();
  return (
    <button disabled={p} className={className} onClick={() => (!confirmText || confirm(confirmText)) && start(async () => { const r = (await action()) as { error?: string } | undefined; if (r && typeof r === "object" && r.error) alert(r.error); })}>
      {icon}{p ? "…" : label}
    </button>
  );
}
