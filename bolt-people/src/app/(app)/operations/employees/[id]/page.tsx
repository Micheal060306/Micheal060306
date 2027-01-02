import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { readStored, storedVersion, type Sensitive } from "@/lib/crypto";
import { db } from "@/lib/db";
import { audit } from "@/lib/notify";
import { dateKey, fmtDate } from "@/lib/time";
import { upsertEmployee } from "@/app/actions/admin";
import { ActionForm, Submit } from "@/components/action-form";
import { EmployeeFields } from "@/components/employee-fields";
import { AccountActions } from "@/components/account-actions";
import { DeleteEmployee } from "@/components/delete-employee";
import { appBase } from "@/lib/invite";
import { Avatar, Badge, Card } from "@/components/ui";

export default async function EditEmployee({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  const e = await db.user.findUnique({ where: { id }, include: { department: true, sensitive: true } });
  if (!e) notFound();
  if (e.sensitive) await audit(me, "view", "EmployeeSensitive", e.id, `${e.empCode} (masked)`);
  const stored = readStored<Sensitive>(e.sensitive?.data);
  const [depts, locations, shifts, managers, designations] = await Promise.all([
    db.department.findMany({ orderBy: { name: "asc" } }), db.location.findMany({ orderBy: { name: "asc" } }), db.shift.findMany({ orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.designation.findMany({ orderBy: [{ level: "asc" }, { name: "asc" }] }),
  ]);
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/operations/employees" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={14} /> Employees</Link>
      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={e.name} photo={e.photo} size={56} />
          <div className="flex-1">
            <h1 className="font-display text-xl font-bold">{e.name}</h1>
            <p className="text-sm text-muted">{e.empCode} · {e.designation || "—"} · {e.department?.name ?? "No department"}</p>
          </div>
          <Badge tone={e.active ? "green" : "red"}>{e.active ? "Active" : "Exited"}</Badge>
          <Badge tone={e.loginStatus === "ENABLED" ? "green" : "sun"}>sign-in {e.loginStatus.toLowerCase()}</Badge>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <span className="text-sm text-muted">Sign-in: {e.loginStatus === "INVITED" ? "waiting for the employee to accept the invitation" : e.loginStatus.toLowerCase()}</span>
          <AccountActions id={e.id} status={e.loginStatus} self={e.id === me.id}
            current={e.loginStatus === "INVITED" && e.inviteToken && e.inviteExpires && e.inviteExpires > new Date() ? `${await appBase()}/invite/${e.inviteToken}` : ""} />
        </div>
        <p className="mt-3 text-xs text-muted">Added by {e.addedBy || "—"} on {fmtDate(dateKey(e.createdAt))} · Last modified by {e.modifiedBy || "—"} on {fmtDate(dateKey(e.updatedAt))}</p>
      </Card>
      <ActionForm action={upsertEmployee} className="space-y-4">
        <EmployeeFields e={e} depts={depts} locations={locations} shifts={shifts} managers={managers} designations={designations}
          canSuper={me.role === "SUPER_ADMIN"} sensitive={stored.state === "ok" ? stored.value : {}}
          sensitiveUnreadable={stored.state === "unreadable"} sensitiveVersion={storedVersion(e.sensitive?.data)} />
        <div className="sticky bottom-20 z-10 flex justify-end gap-2 rounded-2xl bg-surface/90 p-3 shadow-pop backdrop-blur lg:bottom-4">
          <Link href={`/profile?id=${e.id}`} className="btn-ghost">View profile</Link>
          <Submit>Save changes</Submit>
        </div>
      </ActionForm>
      {me.role === "SUPER_ADMIN" && e.id !== me.id && (
        <Card className="mt-6 border-red-200">
          <h2 className="mb-2 font-display font-bold text-red-700">Delete employee</h2>
          <DeleteEmployee id={e.id} empCode={e.empCode} name={e.name} />
        </Card>
      )}
    </div>
  );
}
