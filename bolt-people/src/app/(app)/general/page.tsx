import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { EXIT_QUESTIONS, parseExitDetails } from "@/lib/exit";
import { fmtDate } from "@/lib/time";
import { Card, Empty, PageHeader, Status } from "@/components/ui";

export default async function General() {
  const me = await requireUser();
  const ex = await db.exitRequest.findFirst({ where: { userId: me.id, status: { in: ["APPROVED", "COMPLETED"] } }, orderBy: { createdAt: "desc" } });
  const d = parseExitDetails(ex?.exitInterview);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Exit details" subtitle="Your exit interview, filled in with HR during your notice period." />
      {!ex ? <Card><Empty title="Nothing here" hint="This form appears once an exit is approved. To resign, use Offboarding." icon={<ClipboardList size={20} />} />
        <div className="text-center"><Link href="/offboarding" className="btn-ghost btn-sm">Go to Offboarding</Link></div></Card> : (
        <Card>
          <div className="mb-4 flex items-center justify-between text-sm"><span>Last working day <b>{fmtDate(ex.approvedLwd || ex.requestedLwd)}</b></span><Status s={ex.status} /></div>
          <dl className="divide-y divide-line">{EXIT_QUESTIONS.filter(([k]) => k !== "notes").map(([k, label]) => (
            <div key={k} className="grid gap-1 py-3 sm:grid-cols-[16rem_1fr]"><dt className="text-sm text-muted">{label}</dt><dd className="whitespace-pre-wrap text-sm">{d[k] || "—"}</dd></div>
          ))}</dl>
          {!Object.keys(d).length && <p className="mt-2 text-xs text-muted">HR hasn&apos;t filled this in yet.</p>}
        </Card>
      )}
    </div>
  );
}
