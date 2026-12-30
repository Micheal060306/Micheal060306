import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { saveSettingKeys } from "@/app/actions/ops";
import { ActionForm, Submit } from "@/components/action-form";
import { Field, Row } from "@/components/fields";
import { Card, PageHeader } from "@/components/ui";

function Toggle({ name, label, hint, on }: { name: string; label: string; hint: string; on: boolean }) {
  return (
    <label className="flex items-start gap-3 rounded-2xl border border-line p-4">
      <input type="hidden" name={`${name}__checkbox`} value="1" />
      <input type="checkbox" name={name} defaultChecked={on} className="mt-0.5 h-4 w-4 accent-brand-500" />
      <span><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-muted">{hint}</span></span>
    </label>
  );
}

export default async function AttendanceSettings() {
  await requireAdmin();
  const s = await getSettings();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Attendance settings" subtitle="Check-in methods, policy and requests." />
      <ActionForm action={saveSettingKeys} className="space-y-4">
        <Card title="Check-in method">
          <ul className="space-y-2 text-sm">
            <li>✓ Web and mobile check-in with a <b>selfie</b> at check-in and check-out (always on)</li>
            <li>✓ <b>Location</b> saved with every check-in and check-out, for reference only. Nothing is blocked or flagged.</li>
            <li>✓ Biometric device data through <b>Operations → Attendance → Import</b></li>
          </ul>
        </Card>
        <Card title="Check-in policy" className="space-y-3">
          <Toggle name="blockCheckinOnLeave" label="Don't allow check-in on a day of approved full-day leave" hint="Half-day leave still allows check-in." on={s.blockCheckinOnLeave === "1"} />
          <Toggle name="absentOnMissedCheckout" label="Mark the day absent when someone forgets to check out" hint="Applied after the day ends; the employee can raise a regularization to fix it." on={s.absentOnMissedCheckout === "1"} />
          <Field label="Day-plan slot length (minutes)" hint="The ‘plan your day’ timesheet that opens at check-in."><select name="slotMinutes" className="input w-40" defaultValue={s.slotMinutes}>{["30", "45", "60", "90"].map((v) => <option key={v}>{v}</option>)}</select></Field>
        </Card>
        <Card title="Requests" className="space-y-3">
          <Toggle name="regularizationEnabled" label="Allow regularization requests" hint="Employees correct check-in and check-out times." on={s.regularizationEnabled === "1"} />
          <Toggle name="permissionEnabled" label="Allow hourly permission requests" hint="Short time-off within a working day." on={s.permissionEnabled === "1"} />
          <Row>
            <Field label="Regularization allowed for the last (days)"><input type="number" min="1" max="365" name="regularizationWindowDays" className="input" defaultValue={s.regularizationWindowDays} /></Field>
            <Field label="Hourly permission per month (minutes, 0 = no limit)"><input type="number" min="0" name="permissionLimitMinutes" className="input" defaultValue={s.permissionLimitMinutes} /></Field>
          </Row>
          <Field label="Comp-off can be used within (days of the worked date)" hint="After this, an unused comp-off lapses."><input type="number" min="1" max="730" name="compOffExpiryDays" className="input w-40" defaultValue={s.compOffExpiryDays} /></Field>
        </Card>
        <div className="flex justify-end"><Submit>Save attendance settings</Submit></div>
      </ActionForm>
    </div>
  );
}
