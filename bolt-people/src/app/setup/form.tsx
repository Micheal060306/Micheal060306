"use client";
import { createFirstAdmin } from "@/app/actions/setup";
import { ActionForm, Submit } from "@/components/action-form";

export function SetupForm() {
  const f = (id: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label className="label" htmlFor={id}>{label}</label><input id={id} name={id} className="input" {...props} /></div>
  );
  return (
    <ActionForm action={createFirstAdmin} className="mt-6 space-y-4">
      {f("orgName", "Organization name", { required: true, defaultValue: "Bolt Academy" })}
      <div className="grid gap-4 sm:grid-cols-2">
        {f("name", "Your full name", { required: true, autoComplete: "name" })}
        {f("designation", "Designation", { placeholder: "Founder & CEO" })}
        {f("email", "Work email", { required: true, type: "email", autoComplete: "email", placeholder: "you@boltacademy.in" })}
        {f("empCode", "Employee ID", { placeholder: "EMP-001" })}
        {f("password", "Password", { required: true, type: "password", minLength: 8, autoComplete: "new-password" })}
        {f("confirm", "Confirm password", { required: true, type: "password", minLength: 8, autoComplete: "new-password" })}
      </div>
      <Submit className="w-full py-3">Create admin and open the admin panel</Submit>
    </ActionForm>
  );
}
