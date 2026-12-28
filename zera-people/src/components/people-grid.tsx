import { Mail, Phone } from "lucide-react";
import { Avatar, Badge } from "./ui";

export type Person = { id: string; name: string; empCode: string; designation: string; email: string; phone: string; photo: string | null; department?: string | null; location?: string | null; status?: "In" | "Out" | "Yet" };

export function PeopleGrid({ people }: { people: Person[] }) {
  if (!people.length) return <p className="py-8 text-center text-sm text-muted">No one here yet.</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {people.map((p) => (
        <div key={p.id} className="card flex flex-col items-center p-5 text-center">
          <Avatar name={p.name} photo={p.photo} size={64} />
          <div className="mt-3 text-xs text-muted">{p.empCode}</div>
          <div className="font-semibold">{p.name}</div>
          <div className="text-sm text-muted">{p.designation}</div>
          {(p.department || p.location) && <div className="mt-1 text-xs text-muted">{[p.department, p.location].filter(Boolean).join(" · ")}</div>}
          {p.status && <div className="mt-2"><Badge tone={p.status === "In" ? "green" : p.status === "Out" ? "gray" : "sun"}>{p.status === "Yet" ? "Yet to check-in" : p.status}</Badge></div>}
          <div className="mt-3 flex gap-2">
            <a href={`mailto:${p.email}`} className="rounded-lg border border-line p-2 text-muted hover:text-brand-500" aria-label={`Email ${p.name}`}><Mail size={15} /></a>
            {p.phone && <a href={`tel:${p.phone}`} className="rounded-lg border border-line p-2 text-muted hover:text-brand-500" aria-label={`Call ${p.name}`}><Phone size={15} /></a>}
          </div>
        </div>
      ))}
    </div>
  );
}
