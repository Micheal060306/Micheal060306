import { Cake } from "lucide-react";
import { createPost } from "@/app/actions/workspace";
import type { BirthdayPerson } from "@/lib/birthdays";
import { ActionForm } from "./action-form";
import { Avatar } from "./ui";

/** Highlighted card at the top of a wall on staff birthdays. Everyone sees it, the birthday person included. */
export function BirthdayBanner({ people, meId, departmentId }: { people: BirthdayPerson[]; meId: string; departmentId: string | null }) {
  if (!people.length) return null;
  const mine = people.some((p) => p.id === meId);
  return (
    <div className="card relative overflow-hidden border-2 border-sun-300 bg-gradient-to-r from-sun-100 via-surface to-brand-50 p-5" data-testid="birthday-banner">
      <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-sun-300/50 blur-2xl" />
      <div className="flex items-center gap-2 text-sm font-bold text-brand-700"><Cake size={18} /> {people.length === 1 ? "Birthday today" : `${people.length} birthdays today`}</div>
      {mine && <p className="mt-1 font-display text-lg font-bold">Happy birthday to you! 🎉 Wishing you a wonderful year ahead.</p>}
      <ul className="mt-3 space-y-3">
        {people.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3">
            <Avatar name={p.fullName} photo={p.photo} size={44} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{p.id === meId ? `${p.name} (you)` : p.name}</div>
              <div className="truncate text-xs text-muted">{[p.designation, p.department].filter(Boolean).join(" · ")}</div>
            </div>
            {p.id !== meId && (
              <ActionForm action={createPost}>
                <input type="hidden" name="body" value={`Happy birthday @${p.fullName}! 🎂 Have a wonderful year ahead.`} />
                {departmentId && <input type="hidden" name="departmentId" value={departmentId} />}
                <button type="submit" className="btn-sun btn-sm">Send wishes</button>
              </ActionForm>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
