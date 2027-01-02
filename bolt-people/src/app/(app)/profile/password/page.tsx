import { requireUser } from "@/lib/auth";
import { changeOwnPassword } from "@/app/actions/auth";
import { ActionForm, Submit } from "@/components/action-form";
import { Field } from "@/components/fields";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Change password" };

export default async function ChangePassword() {
  const me = await requireUser();
  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Change password" subtitle={`You sign in with ${me.email}`} />
      <Card>
        <ActionForm action={changeOwnPassword} resetOnSuccess className="space-y-4">
          <Field label="Current password"><input type="password" name="current" className="input" required autoComplete="current-password" /></Field>
          <Field label="New password" hint="At least 8 characters."><input type="password" name="password" className="input" required minLength={8} autoComplete="new-password" /></Field>
          <Field label="Confirm new password"><input type="password" name="confirm" className="input" required minLength={8} autoComplete="new-password" /></Field>
          <div className="flex justify-end"><Submit>Change password</Submit></div>
        </ActionForm>
      </Card>
    </div>
  );
}
