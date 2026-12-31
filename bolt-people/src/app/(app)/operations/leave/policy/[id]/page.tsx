import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { DEFAULT_POLICY, parsePolicy } from "@/lib/policy";
import { PolicyWizard, type WizardType } from "@/components/policy-wizard";
import { PageHeader } from "@/components/ui";

const BLANK: WizardType = { name: "", code: "", color: "#FF7F00", unit: "DAY", description: "", validFrom: "", validTo: "", paid: true, quarterlyCredit: 0, halfYearlyCredit: 0, maxBalance: 0, carryForward: true, isCompOff: false, restrictedOnly: false, active: true };

export default async function PolicyEditor({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const t = id === "new" ? null : await db.leaveType.findUnique({ where: { id } });
  if (id !== "new" && !t) notFound();
  const [depts, people] = await Promise.all([
    db.department.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/operations/leave/policy" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={14} /> Leave types & policies</Link>
      <PageHeader title={t ? `${t.name} policy` : "New leave type"} subtitle="Details → Entitlement → Applicability → Restrictions" />
      <PolicyWizard t={t ?? BLANK} p={t ? parsePolicy(t.policy) : DEFAULT_POLICY} depts={depts} people={people} />
    </div>
  );
}
