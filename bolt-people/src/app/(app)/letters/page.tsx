import Link from "next/link";
import { FileText, Printer } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { letterName } from "@/lib/approvals";
import { dateKey, fmtDate } from "@/lib/time";
import { requestLetter } from "@/app/actions/workspace";
import { Field, Row } from "@/components/fields";
import { FormModal, WithdrawButton } from "@/components/request-bits";
import { Card, PageHeader, Status } from "@/components/ui";

const TYPES = [
  { type: "ADDRESS_PROOF", desc: "Confirms your residential address, for banks, rentals and KYC." },
  { type: "BONAFIDE", desc: "Certifies that you are a current employee." },
  { type: "EXPERIENCE", desc: "States your role and tenure. Usually issued at exit." },
];
const REASONS = ["Bank account / loan", "Visa / passport", "Rental agreement", "Higher studies", "Government ID", "Others"];

function LetterFields({ type, address }: { type: string; address: string }) {
  return (
    <>
      <input type="hidden" name="type" value={type} />
      <Row>
        <Field label="Reason"><select name="reason" className="input" required defaultValue=""><option value="" disabled>Choose…</option>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></Field>
        <Field label="If others, specify"><input name="otherReason" className="input" /></Field>
      </Row>
      <Field label="Addressed to / purpose" hint="e.g. The Manager, HDFC Bank, Anna Nagar"><input name="purpose" className="input" /></Field>
      {type === "ADDRESS_PROOF" && <>
        <Field label="Has your address changed?"><select name="addressChanged" className="input"><option>No</option><option>Yes</option></select></Field>
        <Field label="Address to print"><textarea name="address" className="input" defaultValue={address} /></Field>
      </>}
    </>
  );
}

export default async function Letters({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const me = await requireUser();
  const sp = await searchParams;
  const rows = await db.letterRequest.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" } });
  return (
    <div className="space-y-5">
      <PageHeader title="HR Letters" subtitle="Request official letters. Once HR approves, download a signed copy as PDF." />
      <div className="grid gap-4 md:grid-cols-3">
        {TYPES.map((t) => (
          <Card key={t.type}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-500"><FileText size={18} /></span>
            <div className="mt-3 font-semibold">{letterName(t.type)}</div>
            <p className="mt-1 min-h-10 text-sm text-muted">{t.desc}</p>
            <div className="mt-4"><FormModal label="Request" title={`${letterName(t.type)} request`} action={requestLetter} initiallyOpen={sp.new === t.type} className="btn-ghost btn-sm">
              <LetterFields type={t.type} address={me.address} />
            </FormModal></div>
          </Card>
        ))}
      </div>
      <Card title="My requests" pad={false}>
        {rows.length === 0 ? <p className="p-8 text-center text-sm text-muted">No letter requests yet.</p> : (
          <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Letter</th><th>Reason</th><th>Requested</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
            {rows.map((r) => {
              const d = JSON.parse(r.data) as { reason?: string; otherReason?: string };
              return (
                <tr key={r.id}><td className="font-medium">{letterName(r.type)}</td><td className="text-muted">{d.reason === "Others" ? d.otherReason : d.reason}{r.remark && <div className="text-xs">HR: {r.remark}</div>}</td>
                  <td className="text-muted">{fmtDate(dateKey(r.createdAt))}</td><td><Status s={r.status} /></td>
                  <td className="text-right">{r.status === "APPROVED" ? <Link href={`/letters/${r.id}`} className="btn-primary btn-sm"><Printer size={13} />View / PDF</Link> : r.status === "PENDING" ? <WithdrawButton kind="LETTER" id={r.id} /> : null}</td></tr>
              );
            })}
          </tbody></table></div>
        )}
      </Card>
    </div>
  );
}
