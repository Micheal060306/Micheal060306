import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Circle } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Form, Step } from "@/lib/onboarding";
import { dateKey, fmtDate } from "@/lib/time";
import { completeOnboarding, reassignHrPartner, setOnboardingForm, toggleOnboardingTask } from "@/app/actions/ops";
import { Field } from "@/components/fields";
import { ActionButton, FormModal } from "@/components/request-bits";
import { SelectAction } from "@/components/select-action";
import { Avatar, Badge, Card } from "@/components/ui";

export default async function OnboardingDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const p = await db.onboardingProcess.findUnique({ where: { id }, include: { user: { include: { department: true, manager: true } } } });
  if (!p) notFound();
  const admins = await db.user.findMany({ where: { active: true, role: { in: ["ADMIN", "SUPER_ADMIN"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const tasks = JSON.parse(p.tasks) as Step[], forms = JSON.parse(p.forms) as Form[];
  const pct = tasks.length ? Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100) : 0;
  const done = p.status === "COMPLETED";
  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/operations/onboarding" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={14} /> Track onboarding</Link>
      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={p.user.name} photo={p.user.photo} size={56} />
          <div className="flex-1"><h1 className="font-display text-xl font-bold">{p.user.name}</h1>
            <p className="text-sm text-muted">{p.user.empCode} · {p.user.designation} · {p.user.department?.name ?? "—"} · joins {fmtDate(dateKey(p.user.joinDate))}</p></div>
          <Badge tone={done ? "green" : "sun"}>{p.status.replace("_", " ").toLowerCase()}</Badge>
        </div>
        <div className="mt-4 flex items-center gap-3"><span className="h-2.5 flex-1 overflow-hidden rounded-full bg-canvas"><span className="block h-full rounded-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} /></span><span className="text-sm font-semibold">{pct}%</span></div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">HR partner: <b className="text-ink">{admins.find((a) => a.id === p.hrPartnerId)?.name ?? "—"}</b></span>
          {!done && <FormModal label="Reassign" title="Reassign HR partner" action={reassignHrPartner} className="btn-ghost btn-sm" submitLabel="Save">
            <input type="hidden" name="id" value={p.id} />
            <Field label="HR partner"><select name="hrPartnerId" className="input" defaultValue={p.hrPartnerId ?? ""}>{admins.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          </FormModal>}
          <span className="flex-1" />
          {!done && <ActionButton action={completeOnboarding.bind(null, p.id)} label="Mark onboarding complete" className="btn-primary btn-sm" confirmText={pct < 100 ? "Some tasks are still open. Complete anyway?" : undefined} />}
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Checklist">
          <ul className="space-y-1">{tasks.map((t, i) => (
            <li key={i}>{done ? <span className="flex items-center gap-3 px-2 py-2 text-sm">{t.done ? <CheckCircle2 size={18} className="text-emerald-500" /> : <Circle size={18} className="text-muted" />}{t.item}</span>
              : <ActionButton action={toggleOnboardingTask.bind(null, p.id, i)} label={t.item} icon={t.done ? <CheckCircle2 size={18} className="text-emerald-500" /> : <Circle size={18} className="text-muted" />}
                className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm hover:bg-canvas ${t.done ? "text-muted line-through" : ""}`} />}</li>
          ))}</ul>
        </Card>
        <Card title="Forms">
          <ul className="divide-y divide-line">{forms.map((f, i) => (
            <li key={i} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span>{f.name}</span>
              <SelectAction label={`${f.name} status`} action={setOnboardingForm.bind(null, p.id, i)} value={f.status} className="input w-36 py-1.5 text-sm" options={[["PENDING", "Pending"], ["SUBMITTED", "Submitted"], ["VERIFIED", "Verified"]]} />
            </li>
          ))}</ul>
          <p className="mt-3 text-xs text-muted">Identity and bank details live in the employee&apos;s profile (HR only, encrypted).</p>
        </Card>
      </div>
    </div>
  );
}
