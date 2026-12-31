import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdmin } from "@/lib/roles";
import { addDays, dateKey, eachDay, fmtDate, weekday } from "@/lib/time";
import { Avatar, Card, PageHeader } from "@/components/ui";

export default async function TeamLeave({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const me = await requireUser();
  const today = dateKey();
  const base = (await searchParams).week ?? today;
  const start = addDays(base, -((weekday(base) + 6) % 7)); // Monday
  const end = addDays(start, 6);
  const scope = isAdmin(me) ? {} : me.role === "MANAGER" ? { OR: [{ managerId: me.id }, { id: me.id }] } : { departmentId: me.departmentId ?? "__none__" };
  const users = await db.user.findMany({ where: { active: true, ...scope }, select: { id: true, name: true, photo: true, designation: true }, orderBy: { name: "asc" } });
  const [leaves, hols] = await Promise.all([
    db.leaveRequest.findMany({ where: { userId: { in: users.map((u) => u.id) }, status: { in: ["APPROVED", "PENDING"] }, fromDate: { lte: end }, toDate: { gte: start } }, include: { leaveType: true } }),
    db.holiday.findMany({ where: { date: { gte: start, lte: end }, classification: "HOLIDAY" } }),
  ]);
  const days = eachDay(start, end);
  const onLeaveToday = leaves.filter((l) => l.status === "APPROVED" && l.fromDate <= today && l.toDate >= today).length;
  return (
    <div>
      <PageHeader title="Team Leave" subtitle={`${onLeaveToday} on leave today · ${fmtDate(start, { day: "numeric", month: "short" })} – ${fmtDate(end)}`}
        actions={<div className="flex gap-2"><a href={`?week=${addDays(start, -7)}`} className="btn-ghost btn-sm">‹ Prev</a><a href="?" className="btn-ghost btn-sm">This week</a><a href={`?week=${addDays(start, 7)}`} className="btn-ghost btn-sm">Next ›</a></div>} />
      <Card pad={false}>
        <div className="relative overflow-x-auto">
          <table className="table table-grid min-w-[760px]">
            <thead><tr><th className="w-56">Employee</th>{days.map((d) => <th key={d} className={`text-center ${d === today ? "text-brand-600" : ""}`}>{fmtDate(d, { weekday: "short" })}<div className="font-display text-sm normal-case">{d.slice(8)}</div></th>)}</tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><div className="flex items-center gap-2"><Avatar name={u.name} photo={u.photo} size={28} /><div><div className="text-sm font-medium">{u.name}</div><div className="text-[11px] text-muted">{u.designation}</div></div></div></td>
                  {days.map((d) => {
                    const l = leaves.find((x) => x.userId === u.id && x.fromDate <= d && x.toDate >= d);
                    const h = hols.find((x) => x.date === d);
                    const wk = weekday(d) === 0;
                    return (
                      <td key={d} className={`text-center ${wk || h ? "bg-canvas" : ""}`}>
                        {l ? <span title={`${l.leaveType.name}${l.status === "PENDING" ? " (pending)" : ""}`} className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white ${l.status === "PENDING" ? "opacity-50" : ""}`} style={{ background: l.leaveType.color }}>{l.leaveType.code}{l.session !== "FULL" && "½"}</span>
                          : h ? <span className="text-[10px] text-muted" title={h.name}>Holiday</span> : wk ? <span className="text-[10px] text-muted">Off</span> : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="mt-3 text-xs text-muted">Faded chips are pending approval.</p>
    </div>
  );
}
