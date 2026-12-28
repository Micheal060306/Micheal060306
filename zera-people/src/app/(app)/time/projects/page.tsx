import { Pencil } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/roles";
import { fmtDuration } from "@/lib/time";
import { upsertProject } from "@/app/actions/admin";
import { Check, Field, Row } from "@/components/fields";
import { FormModal } from "@/components/request-bits";
import { Badge, Card, PageHeader } from "@/components/ui";

type P = { id?: string; name?: string; client?: string; color?: string; billable?: boolean; status?: string };
function ProjectFields({ p = {} }: { p?: P }) {
  return (
    <>
      {p.id && <input type="hidden" name="id" value={p.id} />}
      <Row><Field label="Project name"><input name="name" className="input" required defaultValue={p.name} /></Field><Field label="Client"><input name="client" className="input" defaultValue={p.client} /></Field></Row>
      <Row>
        <Field label="Status"><select name="status" className="input" defaultValue={p.status ?? "ACTIVE"}><option value="ACTIVE">Active</option><option value="ON_HOLD">On hold</option><option value="COMPLETED">Completed</option></select></Field>
        <Field label="Colour"><input type="color" name="color" className="input h-11 p-1" defaultValue={p.color ?? "#8B3DFF"} /></Field>
      </Row>
      <Check name="billable" label="Billable by default" defaultChecked={p.billable ?? true} />
    </>
  );
}

export default async function Projects() {
  const me = await requireUser();
  const admin = isAdmin(me);
  const [projects, sums, mine] = await Promise.all([
    db.project.findMany({ include: { _count: { select: { jobs: true } } }, orderBy: [{ status: "asc" }, { name: "asc" }] }),
    db.timeLog.groupBy({ by: ["projectId"], _sum: { minutes: true }, where: { timerStartedAt: null } }),
    db.timeLog.groupBy({ by: ["projectId"], _sum: { minutes: true }, where: { userId: me.id, timerStartedAt: null } }),
  ]);
  const sum = (arr: typeof sums, id: string) => arr.find((s) => s.projectId === id)?._sum.minutes ?? 0;
  return (
    <div>
      <PageHeader title="Projects" subtitle="Projects you can log time against."
        actions={admin && <FormModal label="Add project" title="Add a project" action={upsertProject} submitLabel="Save"><ProjectFields /></FormModal>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {projects.map((p) => (
          <Card key={p.id}>
            <div className="flex items-start gap-3">
              <span className="mt-1 h-3 w-3 rounded-full" style={{ background: p.color }} />
              <div className="flex-1"><div className="font-semibold">{p.name}</div><div className="text-xs text-muted">{p.client || "Internal"} · {p._count.jobs} job(s)</div></div>
              <Badge tone={p.status === "ACTIVE" ? "green" : p.status === "ON_HOLD" ? "sun" : "gray"}>{p.status.replace("_", " ").toLowerCase()}</Badge>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><div className="text-xs text-muted">My hours</div><div className="font-semibold">{fmtDuration(sum(mine, p.id))}</div></div>
              {admin && <div><div className="text-xs text-muted">Team hours</div><div className="font-semibold">{fmtDuration(sum(sums, p.id))}</div></div>}
            </div>
            {admin && <div className="mt-3"><FormModal label="Edit" title={`Edit ${p.name}`} action={upsertProject} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><ProjectFields p={p} /></FormModal></div>}
          </Card>
        ))}
        {projects.length === 0 && <p className="text-sm text-muted">No projects yet.</p>}
      </div>
    </div>
  );
}
