import { CheckCircle2, Circle, Rocket } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Form, Step } from "@/lib/onboarding";
import { Avatar, Card, Empty, PageHeader, Status } from "@/components/ui";

export default async function MyOnboarding() {
  const me = await requireUser();
  const p = await db.onboardingProcess.findUnique({ where: { userId: me.id } });
  const partner = p?.hrPartnerId ? await db.user.findUnique({ where: { id: p.hrPartnerId }, select: { name: true, email: true, photo: true } }) : null;
  if (!p) return <div><PageHeader title="My onboarding" /><Card><Empty title="No onboarding for you" hint="Onboarding appears here when HR starts it for a new joiner." icon={<Rocket size={20} />} /></Card></div>;
  const tasks = JSON.parse(p.tasks) as Step[], forms = JSON.parse(p.forms) as Form[];
  const pct = tasks.length ? Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100) : 0;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="My onboarding" subtitle={p.status === "COMPLETED" ? "All done. Welcome to the team!" : "Your first steps at Bolt Academy. HR ticks items off as they're done."} />
      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex-1"><div className="label">Progress</div>
            <div className="flex items-center gap-3"><span className="h-3 flex-1 overflow-hidden rounded-full bg-canvas"><span className="block h-full rounded-full bg-gradient-to-r from-brand-500 to-sun-400" style={{ width: `${pct}%` }} /></span><b>{pct}%</b></div></div>
          {partner && <div className="flex items-center gap-3 rounded-2xl bg-canvas px-4 py-2.5"><Avatar name={partner.name} photo={partner.photo} size={36} /><div><div className="text-xs text-muted">Your HR partner</div><div className="text-sm font-semibold">{partner.name}</div><a href={`mailto:${partner.email}`} className="text-xs text-brand-600">{partner.email}</a></div></div>}
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Checklist"><ul className="space-y-2">{tasks.map((t, i) => <li key={i} className="flex items-center gap-3 text-sm">{t.done ? <CheckCircle2 size={18} className="text-emerald-500" /> : <Circle size={18} className="text-muted" />}<span className={t.done ? "text-muted line-through" : ""}>{t.item}</span></li>)}</ul></Card>
        <Card title="Forms & documents">
          <ul className="divide-y divide-line">{forms.map((f, i) => <li key={i} className="flex items-center justify-between py-2.5 text-sm">{f.name}<Status s={f.status === "VERIFIED" ? "COMPLETED" : f.status === "SUBMITTED" ? "IN_PROGRESS" : "PENDING"} /></li>)}</ul>
          <p className="mt-3 text-xs text-muted">Share documents with your HR partner. Update personal and contact details from your <a href="/profile" className="text-brand-600">profile</a>.</p>
        </Card>
      </div>
    </div>
  );
}
