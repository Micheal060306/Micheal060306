import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { letterName } from "@/lib/approvals";
import { isAdmin } from "@/lib/roles";
import { getSettings } from "@/lib/settings";
import { dateKey, fmtDate } from "@/lib/time";
import { PrintButton } from "@/components/print-button";

export default async function LetterView({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  const r = await db.letterRequest.findUnique({ where: { id }, include: { user: { include: { department: true } } } });
  if (!r || (r.userId !== me.id && !isAdmin(me)) || r.status !== "APPROVED") notFound();
  const [tpl, s, exit] = await Promise.all([
    db.letterTemplate.findUnique({ where: { type: r.type } }),
    getSettings(),
    db.exitRequest.findFirst({ where: { userId: r.userId, status: { in: ["APPROVED", "COMPLETED"] } }, orderBy: { createdAt: "desc" } }),
  ]);
  const data = JSON.parse(r.data) as Record<string, string>;
  const u = r.user;
  const vars: Record<string, string> = {
    name: u.name, empCode: u.empCode, designation: u.designation, department: u.department?.name ?? "", joinDate: fmtDate(dateKey(u.joinDate)),
    today: fmtDate(dateKey(r.decidedAt ?? new Date())), address: data.address || u.address, purpose: data.purpose || "whomsoever it may concern",
    lastWorkingDate: exit?.approvedLwd ? fmtDate(exit.approvedLwd) : u.exitDate ? fmtDate(dateKey(u.exitDate)) : "date",
    orgName: s.orgName, title: u.gender === "Female" ? "Ms." : u.gender === "Male" ? "Mr." : "",
  };
  const body = (tpl?.body ?? "This is to certify that {{name}} ({{empCode}}) is employed with {{orgName}} as {{designation}} since {{joinDate}}.").replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "");
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between print:hidden"><h1 className="text-xl font-bold">{letterName(r.type)}</h1><PrintButton /></div>
      <article className="letter card bg-surface p-12 text-[15px] leading-7 text-ink print:shadow-none print:ring-0">
        <header className="mb-10 flex items-center justify-between border-b-4 border-brand-500 pb-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.webp" alt={s.orgName} className="h-9" />
          <div className="text-right text-xs text-muted">{s.orgName}<br />{s.website?.replace(/^https?:\/\//, "")}</div>
        </header>
        <div className="mb-8 flex justify-between text-sm"><span>Ref: ZP/{r.type.slice(0, 3)}/{r.id.slice(-6).toUpperCase()}</span><span>{vars.today}</span></div>
        <h2 className="mb-8 text-center font-display text-lg font-bold uppercase tracking-widest">{tpl?.title ?? letterName(r.type)}</h2>
        <div className="whitespace-pre-wrap">{body}</div>
        <footer className="mt-16"><div>For {s.orgName}</div><div className="mt-12 font-semibold">{tpl?.signatory ?? "HR Manager"}</div></footer>
      </article>
    </div>
  );
}
