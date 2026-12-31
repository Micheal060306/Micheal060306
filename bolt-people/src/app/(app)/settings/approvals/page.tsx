import { requireAdmin } from "@/lib/auth";
import { approvalRoute, getSettings } from "@/lib/settings";
import { saveApprovalRoutes } from "@/app/actions/ops";
import { ActionForm, Submit } from "@/components/action-form";
import { Card, PageHeader } from "@/components/ui";

const FORMS: [string, string][] = [["LEAVE", "Leave"], ["COMPOFF", "Compensatory request"], ["REGULARIZATION", "Regularization"], ["PERMISSION", "Hourly permission"], ["TIMESHEET", "Timesheet"], ["LETTER", "HR letter"], ["EXIT", "Resignation"]];

export default async function ApprovalSettings() {
  await requireAdmin();
  const route = approvalRoute(await getSettings());
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Approval settings" subtitle="Who approves each request type." />
      <ActionForm action={saveApprovalRoutes}>
        <Card pad={false}>
          <div className="relative overflow-x-auto"><table className="table"><thead><tr><th>Form</th><th>Approver</th></tr></thead><tbody>
            {FORMS.map(([k, l]) => (
              <tr key={k}><td className="font-medium">{l}</td><td>
                {k === "LETTER" || k === "EXIT" ? <span className="text-sm">HR only <span className="text-xs text-muted">(fixed)</span></span> : (
                  <select name={k} defaultValue={route[k]} className="input w-72 py-1.5 text-sm" aria-label={`Approver for ${l}`}><option value="MANAGER">Reporting manager (HR can also approve)</option><option value="HR">HR only</option></select>
                )}
              </td></tr>
            ))}
          </tbody></table></div>
        </Card>
        <p className="mt-3 text-xs text-muted">One approval step per request. Multi-level chains (manager, then HR) are not available yet.</p>
        <div className="mt-4 flex justify-end"><Submit>Save approval settings</Submit></div>
      </ActionForm>
    </div>
  );
}
