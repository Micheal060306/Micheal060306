"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteEmployee } from "@/app/actions/ops";

/** Super admin only: permanently delete an employee after typing their employee ID. */
export function DeleteEmployee({ id, empCode, name }: { id: string; empCode: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  const [p, start] = useTransition();
  const router = useRouter();
  const go = () => start(async () => {
    const r = await deleteEmployee(id, typed);
    if ("error" in r && r.error) { setErr(r.error); return; }
    router.replace("/operations/employees");
  });
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="btn-ghost btn-sm text-red-600"><Trash2 size={14} /> Delete employee</button>;
  return (
    <div className="space-y-2">
      <p className="text-sm">This permanently deletes <b>{name}</b> and all their attendance, leave, requests, time logs and documents list. It can&apos;t be undone. To keep their history, set the status to Exited instead.</p>
      <label className="block text-sm">Type the employee ID <b>{empCode}</b> to confirm
        <input value={typed} onChange={(e) => { setTyped(e.target.value); setErr(""); }} className="input mt-1 w-full max-w-60" autoComplete="off" />
      </label>
      {err && <p className="text-sm text-red-600" role="alert">{err}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={p || typed.trim().toLowerCase() !== empCode.trim().toLowerCase()} onClick={go} className="btn-sm rounded-xl bg-red-600 px-3 font-semibold text-white disabled:opacity-50">{p ? "Deleting…" : "Delete permanently"}</button>
        <button type="button" onClick={() => { setOpen(false); setTyped(""); setErr(""); }} className="btn-ghost btn-sm">Cancel</button>
      </div>
    </div>
  );
}
