import { Megaphone, Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/roles";
import { deleteAnnouncement, postAnnouncement } from "@/app/actions/admin";
import { AckButton } from "@/components/ack-button";
import { Check, Field } from "@/components/fields";
import { ActionButton, FormModal } from "@/components/request-bits";
import { Card, Empty, PageHeader } from "@/components/ui";

export default async function Announcements() {
  const me = await requireUser();
  const admin = isAdmin(me);
  const [list, total] = await Promise.all([
    db.announcement.findMany({ orderBy: { createdAt: "desc" }, include: { acks: { select: { userId: true } } } }),
    db.user.count({ where: { active: true } }),
  ]);
  return (
    <div>
      <PageHeader title="Announcements" subtitle="Company-wide news from HR. Some need your acknowledgement."
        actions={admin && (
          <FormModal label="New announcement" title="Post an announcement" action={postAnnouncement} submitLabel="Publish">
            <Field label="Title"><input name="title" className="input" required maxLength={150} /></Field>
            <Field label="Message"><textarea name="body" className="input min-h-32" required /></Field>
            <Check name="ackRequired" label="Employees must acknowledge this" />
          </FormModal>
        )} />
      {list.length === 0 ? <Card><Empty icon={<Megaphone size={20} />} title="No announcements yet" /></Card> : (
        <div className="space-y-4">
          {list.map((a) => {
            const acked = a.acks.some((x) => x.userId === me.id);
            return (
              <Card key={a.id}>
                <div className="flex items-start gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sun-100 text-amber-700"><Megaphone size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{a.title}</h3>{a.ackRequired && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-600">Acknowledgement required</span>}</div>
                    <div className="text-xs text-muted">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(a.createdAt)}</div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-ink/80">{a.body}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      {a.ackRequired && <AckButton kind="announcement" id={a.id} done={acked} />}
                      {admin && a.ackRequired && <span className="text-xs text-muted">{a.acks.length}/{total} acknowledged</span>}
                      {admin && <ActionButton action={deleteAnnouncement.bind(null, a.id)} label="Delete" confirmText="Delete this announcement?" icon={<Trash2 size={14} />} />}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
