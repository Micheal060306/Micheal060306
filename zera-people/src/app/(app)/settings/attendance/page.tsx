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
        <Card title="Working day" className="space-y-3">
          <p className="text-xs text-muted">Shift timings (for example 10:00–19:00 on weekdays and 10:00–15:00 on Saturdays) are set in <b>Operations → Shifts</b>.</p>
          <Row>
            <Field label="Check-in closes at" hint="After this, check-in is closed and the day counts as leave unless regularized. Empty = no cutoff."><input type="time" name="checkInCutoff" className="input" defaultValue={s.checkInCutoff} /></Field>
            <Field label="Check-out closes at" hint="A day not checked out by this time lapses and counts as leave."><input type="time" name="checkOutCutoff" className="input" defaultValue={s.checkOutCutoff} /></Field>
          </Row>
          <Toggle name="strictHours" label="Strict working hours" hint="The full shift (e.g. 9 hours) must be worked. A shortfall needs an approved hourly permission; otherwise the day counts as half-day leave (or full-day leave if less than half was worked)." on={s.strictHours === "1"} />
          <Toggle name="absentOnMissedCheckout" label="Count the day as leave when someone doesn't check out" hint="Applied at the check-out cutoff. The employee can raise a regularization to fix it." on={s.absentOnMissedCheckout === "1"} />
          <Toggle name="blockCheckinOnLeave" label="Don't allow check-in on a day of approved full-day leave" hint="Half-day leave still allows check-in." on={s.blockCheckinOnLeave === "1"} />
        </Card>
        <Card title="Requests" className="space-y-3">
          <Row>
            <Field label="Requests allowed for the last (days)" hint="Leave, regularization, permission and comp-off."><input type="number" min="0" max="365" name="requestPastDays" className="input" defaultValue={s.requestPastDays} /></Field>
            <Field label="…and the next (days)" hint="Leave and permission. 0 = no limit."><input type="number" min="0" max="365" name="requestFutureDays" className="input" defaultValue={s.requestFutureDays} /></Field>
          </Row>
          <Toggle name="regularizationEnabled" label="Allow regularization requests" hint="Employees correct check-in and check-out times." on={s.regularizationEnabled === "1"} />
          <Field label="Regularizations per month (0 = no limit)"><input type="number" min="0" max="31" name="regularizationMonthlyLimit" className="input w-40" defaultValue={s.regularizationMonthlyLimit} /></Field>
          <Toggle name="permissionEnabled" label="Allow hourly permission requests" hint="Short time-off within a working day; covers a shortfall in strict hours." on={s.permissionEnabled === "1"} />
          <Row>
            <Field label="Longest single permission (minutes)"><input type="number" min="0" max="600" name="permissionMaxMinutes" className="input" defaultValue={s.permissionMaxMinutes} /></Field>
            <Field label="Permission per month (minutes, 0 = no limit)"><input type="number" min="0" name="permissionLimitMinutes" className="input" defaultValue={s.permissionLimitMinutes} /></Field>
          </Row>
          <Field label="Comp-off can be used within (days of the worked date)" hint="After this, an unused comp-off lapses."><input type="number" min="1" max="730" name="compOffExpiryDays" className="input w-40" defaultValue={s.compOffExpiryDays} /></Field>
        </Card>
        <Card title="Reminders" className="space-y-3">
          <Row>
            <Field label="Remind employees on day" hint="To regularize and apply pending leave for the month. 0 = off."><input type="number" min="0" max="28" name="monthlyReminderDay" className="input" defaultValue={s.monthlyReminderDay} /></Field>
            <Field label="Managers approve by day" hint="Managers with pending requests are reminded. Shorter months use their last day. 0 = off."><input type="number" min="0" max="31" name="approvalDeadlineDay" className="input" defaultValue={s.approvalDeadlineDay} /></Field>
          </Row>
          <Toggle name="birthdayWishes" label="Birthday notifications" hint="Everyone gets a notification on each colleague&apos;s birthday. The walls always show a highlighted birthday card, from the date of birth in each profile." on={s.birthdayWishes === "1"} />
        </Card>
        <div className="flex justify-end"><Submit>Save attendance settings</Submit></div>
      </ActionForm>
    </div>
  );
}
