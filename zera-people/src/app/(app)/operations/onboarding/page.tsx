import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Form, Step } from "@/lib/onboarding";
import { dateKey, fmtDate } from "@/lib/time";
import { DataTable } from "@/components/data-table";
import { Avatar, Badge, PageHeader, Segmented } from "@/components/ui";

const VIEWS = { active: "In progress", completed: "Completed", all: "All" } as const;

export default async function TrackOnboarding({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const view = (sp.view && sp.view in VIEWS ? sp.view : "active") as keyof typeof VIEWS;
  const [list, users] = await Promise.all([
    db.onboardingProcess.findMany({
      where: view === "active" ? { status: { not: "COMPLETED" } } : view === "completed" ? { status: "COMPLETED" } : {},
      include: { user: { include: { department: true } } }, orderBy: { createdAt: "desc" },
    }),
    db.user.findMany({ select: { id: true, name: true } }),
  ]);
  const uname = (id: string | null) => users.find((u) => u.id === id)?.name ?? "—";
  return (
    <div>
      <PageHeader title="Track onboarding" subtitle="New joiners, their HR partner and progress through tasks and forms."
        actions={<Segmented active={VIEWS[view]} items={Object.entries(VIEWS).map(([k, l]) => ({ label: l, href: `?view=${k}` }))} />} />
      <DataTable id="ops-onboarding" exportName="onboarding" logged empty="No one is onboarding right now. Add an employee with “Start onboarding”, or convert a candidate."
        columns={[{ key: "name", label: "Employee" }, { key: "department", label: "Department" }, { key: "joined", label: "Joining date" }, { key: "partner", label: "HR partner" }, { key: "progress", label: "Progress" }, { key: "forms", label: "Forms" }, { key: "status", label: "Status" }]}
        rows={list.map((p) => {
          const tasks = JSON.parse(p.tasks) as Step[], forms = JSON.parse(p.forms) as Form[];
          const pct = tasks.length ? Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100) : 0;
          const verified = forms.filter((f) => f.status === "VERIFIED").length;
          return {
            id: p.id,
            values: { name: p.user.name, department: p.user.department?.name ?? "", joined: dateKey(p.user.joinDate), partner: uname(p.hrPartnerId), progress: pct, forms: `${verified}/${forms.length}`, status: p.status },
            cells: {
              name: <Link href={`/operations/onboarding/${p.id}`} className="flex items-center gap-3"><Avatar name={p.user.name} photo={p.user.photo} size={32} /><div><div className="font-medium text-brand-700">{p.user.name}</div><div className="text-xs text-muted">{p.user.empCode} · {p.user.designation}</div></div></Link>,
              joined: fmtDate(dateKey(p.user.joinDate)),
              progress: <div className="flex items-center gap-2"><span className="h-2 w-24 overflow-hidden rounded-full bg-canvas"><span className="block h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} /></span><span className="text-xs tabular-nums">{pct}%</span></div>,
              forms: `${verified}/${forms.length} verified`,
              status: <Badge tone={p.status === "COMPLETED" ? "green" : "sun"}>{p.status.replace("_", " ").toLowerCase()}</Badge>,
            },
          };
        })} />
    </div>
  );
}
