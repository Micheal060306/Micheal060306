import { ClipboardList } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { EXIT_QUESTIONS, parseExitDetails } from "@/lib/exit";
import { fmtDate } from "@/lib/time";
import { saveExitDetails } from "@/app/actions/ops";
import { DataTable } from "@/components/data-table";
import { Field } from "@/components/fields";
import { FormModal } from "@/components/request-bits";
import { PageHeader, Status } from "@/components/ui";

export default async function GeneralOps() {
  await requireAdmin();
  const exits = await db.exitRequest.findMany({ where: { status: { in: ["APPROVED", "COMPLETED"] } }, include: { user: true }, orderBy: { createdAt: "desc" } });
  return (
    <div>
      <PageHeader title="Exit details" subtitle="The exit interview form for every approved or completed exit." />
      <DataTable id="ops-general" exportName="exit-details" logged empty="No approved exits yet."
        columns={[{ key: "name", label: "Employee" }, { key: "lwd", label: "Last working day" }, { key: "reason", label: "Reason for leaving" }, { key: "again", label: "Would rejoin" }, { key: "status", label: "Status" }, { key: "actions", label: "" }]}
        rows={exits.map((r) => {
          const d = parseExitDetails(r.exitInterview);
          const lwd = r.approvedLwd || r.requestedLwd;
          return {
            id: r.id,
            values: { name: r.user.name, lwd, reason: d.reasonForLeaving || r.reason, again: d.workAgain || "", status: r.status, ...Object.fromEntries(EXIT_QUESTIONS.map(([k]) => [k, d[k] ?? ""])) },
            cells: { name: <span className="font-medium">{r.user.name}</span>, lwd: fmtDate(lwd), status: <Status s={r.status} />,
              actions: <FormModal label={Object.keys(d).length ? "Edit" : "Fill form"} title={`Exit details — ${r.user.name}`} action={saveExitDetails} className="btn-ghost btn-sm" icon={<ClipboardList size={13} />} submitLabel="Save" wide>
                <input type="hidden" name="id" value={r.id} />
                <div className="grid gap-4 sm:grid-cols-2">
                  {EXIT_QUESTIONS.map(([k, label, long]) => (
                    <div key={k} className={long ? "sm:col-span-2" : ""}>
                      <Field label={label}>{k === "separationDate" ? <input type="date" name={k} className="input" defaultValue={d[k] ?? lwd} />
                        : k === "workAgain" ? <select name={k} className="input" defaultValue={d[k] ?? ""}><option value="">—</option><option>Yes</option><option>Maybe</option><option>No</option></select>
                        : long ? <textarea name={k} rows={2} className="input" defaultValue={d[k] ?? ""} /> : <input name={k} className="input" defaultValue={d[k] ?? (k === "reasonForLeaving" ? r.reason : "")} />}</Field>
                    </div>
                  ))}
                </div>
              </FormModal> },
          };
        })} />
    </div>
  );
}
