import { Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { dateKey, fmtDate } from "@/lib/time";
import { addHoliday, deleteHoliday } from "@/app/actions/admin";
import { DataTable } from "./data-table";
import { Field, Row } from "./fields";
import { ActionButton, FormModal } from "./request-bits";
import { Badge, PageHeader } from "./ui";

/** Shared by Operations → Holidays and → Exceptional Working Days (classification WORKING). */
export async function HolidayAdmin({ working, year }: { working: boolean; year: number }) {
  const today = dateKey();
  const [locations, list] = await Promise.all([
    db.location.findMany({ orderBy: { name: "asc" } }),
    db.holiday.findMany({ where: { date: { startsWith: String(year) }, classification: working ? "WORKING" : { in: ["HOLIDAY", "RESTRICTED"] } }, include: { location: true }, orderBy: { date: "asc" } }),
  ]);
  const noun = working ? "working day" : "holiday";
  return (
    <div>
      <PageHeader title={working ? `Exceptional working days ${year}` : `Holidays ${year}`}
        subtitle={working ? "Weekly offs that become working days (e.g. a Saturday or Sunday to make up for a holiday). Attendance and leave count them as full days." : "Holidays and restricted (optional) holidays, per location."}
        actions={<form className="flex gap-2"><select name="year" defaultValue={year} className="input w-28">{[year - 1, year, year + 1].map((y) => <option key={y}>{y}</option>)}</select><button className="btn-ghost">View</button></form>} />
      <DataTable id={working ? "ops-working" : "ops-holidays"} exportName={working ? `working-days-${year}` : `holidays-${year}`} logged empty={`No ${noun}s for ${year}.`}
        columns={[{ key: "date", label: "Date" }, { key: "day", label: "Day" }, { key: "name", label: working ? "Reason" : "Holiday" }, ...(working ? [] : [{ key: "cls", label: "Classification" }]), { key: "loc", label: "Location" }, { key: "actions", label: "" }]}
        rows={list.map((h) => ({
          id: h.id,
          values: { date: h.date, day: fmtDate(h.date, { weekday: "long" }), name: h.name, cls: h.classification, loc: h.location?.name ?? "All locations" },
          cells: {
            date: <span className={h.date < today ? "text-muted" : "font-medium"}>{fmtDate(h.date)}</span>,
            cls: <Badge tone={h.classification === "RESTRICTED" ? "blue" : "sun"}>{h.classification === "RESTRICTED" ? "Restricted" : "Holiday"}</Badge>,
            actions: <ActionButton action={deleteHoliday.bind(null, h.id)} label="" icon={<Trash2 size={13} />} confirmText={`Delete ${h.name}?`} />,
          },
        }))}
        toolbar={<FormModal label={`Add ${noun}`} title={`Add ${noun}`} action={addHoliday} className="btn-primary btn-sm" submitLabel="Add">
          <Row><Field label="Date"><input type="date" name="date" className="input" required /></Field><Field label={working ? "Reason" : "Name"}><input name="name" className="input" required placeholder={working ? "Compensation for Diwali" : ""} /></Field></Row>
          <Row>
            {working ? <input type="hidden" name="classification" value="WORKING" /> :
              <Field label="Classification"><select name="classification" className="input"><option value="HOLIDAY">Holiday</option><option value="RESTRICTED">Restricted holiday</option></select></Field>}
            <Field label="Location"><select name="locationId" className="input"><option value="">All locations</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
          </Row>
        </FormModal>} />
    </div>
  );
}
