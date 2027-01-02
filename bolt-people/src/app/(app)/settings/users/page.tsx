import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { AccountActions } from "@/components/account-actions";
import { WorkPlanAll, WorkPlanSwitch } from "@/components/work-plan-toggle";
import { needsWorkPlan } from "@/lib/work-plan";
import { DataTable } from "@/components/data-table";
import { Avatar, Badge, Card, PageHeader, Segmented } from "@/components/ui";

const VIEWS = { all: "All", ENABLED: "Login enabled", DISABLED: "Login disabled", INVITED: "Invited" } as const;

export default async function Users({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const view = (sp.view && sp.view in VIEWS ? sp.view : "all") as keyof typeof VIEWS;
  const [users, s, counts, asked] = await Promise.all([
    db.user.findMany({ where: { active: true, ...(view === "all" ? {} : { loginStatus: view }) }, include: { department: true }, orderBy: { name: "asc" } }),
    getSettings(),
    db.user.groupBy({ by: ["loginStatus"], where: { active: true }, _count: true }),
    db.user.count({ where: { active: true, workPlan: true } }),
  ]);
  const n = (k: string) => counts.find((c) => c.loginStatus === k)?._count ?? 0;
  const total = counts.reduce((a, c) => a + c._count, 0);
  return (
    <div>
      <PageHeader title="Users" subtitle={`Who can sign in. ${total} of ${s.licenceCount} licences in use. Disabling sign-in keeps all records.`}
        actions={<Segmented active={VIEWS[view]} items={Object.entries(VIEWS).map(([k, l]) => ({ label: k === "all" ? `${l} (${total})` : `${l} (${n(k)})`, href: `?view=${k}` }))} />} />
      <Card className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold">Asks for work at check-in: {asked} of {total} people</h2>
            <p className="mt-0.5 text-sm text-muted">On: they add work at check-in and review it at check-out. Off: only location and selfie.{me.role === "SUPER_ADMIN" ? "" : " Only a super admin can change this."}</p>
          </div>
          {me.role === "SUPER_ADMIN" && <WorkPlanAll on={asked} total={total} />}
        </div>
      </Card>
      <DataTable id="settings-users" exportName="users" logged
        columns={[{ key: "name", label: "User" }, { key: "email", label: "Email" }, { key: "department", label: "Department", hidden: true }, { key: "role", label: "Role" }, { key: "login", label: "Sign-in" }, { key: "work", label: "Asks for work" }, { key: "actions", label: "" }]}
        rows={users.map((u) => ({
          id: u.id,
          values: { name: `${u.name} (${u.empCode})`, email: u.email, department: u.department?.name ?? "", role: u.role, login: u.loginStatus, work: needsWorkPlan(u) ? "On" : "Off" },
          cells: {
            name: <div className="flex items-center gap-2.5"><Avatar name={u.name} photo={u.photo} size={30} /><div><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.empCode}</div></div></div>,
            role: <Badge tone={u.role.includes("ADMIN") ? "brand" : u.role === "MANAGER" ? "blue" : "gray"}>{u.role.replace("_", " ").toLowerCase()}</Badge>,
            login: <Badge tone={u.loginStatus === "ENABLED" ? "green" : u.loginStatus === "INVITED" ? "sun" : "red"}>{VIEWS[u.loginStatus as keyof typeof VIEWS] ?? u.loginStatus}</Badge>,
            work: me.role === "SUPER_ADMIN" ? <WorkPlanSwitch id={u.id} name={u.name} on={needsWorkPlan(u)} /> : <Badge tone={needsWorkPlan(u) ? "green" : "gray"}>{needsWorkPlan(u) ? "On" : "Off"}</Badge>,
            actions: <AccountActions id={u.id} status={u.loginStatus} self={u.id === me.id} />,
          },
        }))} />
      <p className="mt-3 text-xs text-muted">Invitation links are valid for 7 days. Share the link with the employee yourself; it is also emailed when email is set up (Settings → Attendance → Email).</p>
    </div>
  );
}
