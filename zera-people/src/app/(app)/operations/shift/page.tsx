import { Pencil } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { upsertShift } from "@/app/actions/admin";
import { DataTable } from "@/components/data-table";
import { SAT, ShiftFields } from "@/components/org-fields";
import { FormModal } from "@/components/request-bits";
import { PageHeader } from "@/components/ui";

export default async function ManageShifts() {
  await requireAdmin();
  const shifts = await db.shift.findMany({ include: { _count: { select: { users: { where: { active: true } } } } }, orderBy: { name: "asc" } });
  const unmapped = await db.user.count({ where: { active: true, shiftId: null } });
  return (
    <div>
      <PageHeader title="Manage shifts" subtitle={`Employees without a shift use the first shift in this list. ${unmapped} employee(s) have no shift today.`} />
      <DataTable id="ops-shifts" exportName="shifts" logged
        columns={[{ key: "name", label: "Shift" }, { key: "timing", label: "Timing" }, { key: "grace", label: "Grace" }, { key: "half", label: "Half day below" }, { key: "sat", label: "Saturday" }, { key: "sun", label: "Sunday" }, { key: "count", label: "Employees", align: "right" }, { key: "actions", label: "" }]}
        rows={shifts.map((x) => ({
          id: x.id,
          values: { name: x.name, timing: `${x.start}–${x.end}${x.satEnd ? ` (Sat ${x.start}–${x.satEnd})` : ""}`, grace: x.graceMinutes, half: x.halfDayMinutes, sat: SAT[x.saturday], sun: x.sundayOff ? "Off" : "Working", count: x._count.users },
          cells: { name: <span className="font-medium">{x.name}</span>, grace: `${x.graceMinutes} min`, half: `${Math.floor(x.halfDayMinutes / 60)}h ${x.halfDayMinutes % 60}m`,
            actions: <FormModal label="" title={`Edit ${x.name}`} action={upsertShift} className="btn-ghost btn-sm" icon={<Pencil size={13} />} submitLabel="Save"><ShiftFields s={x} /></FormModal> },
        }))}
        toolbar={<FormModal label="Add shift" title="Add shift" action={upsertShift} className="btn-primary btn-sm" submitLabel="Save"><ShiftFields /></FormModal>} />
    </div>
  );
}
