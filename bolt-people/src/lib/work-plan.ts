/** Shared by the check-in plan, today's work plan, check-out review, time logs and reports. */
export const WORK_TYPES = [
  { id: "CORE", label: "Core Work" },
  { id: "MEETING", label: "Meeting" },
  { id: "SUPPORT", label: "Support" },
  { id: "LEARNING", label: "Learning" },
  { id: "ADMIN", label: "Admin" },
  { id: "OTHER", label: "Other" },
] as const;
export const PRIORITIES = [
  { id: "LOW", label: "Low" },
  { id: "MEDIUM", label: "Medium" },
  { id: "HIGH", label: "High" },
  { id: "NA", label: "Not Applicable" },
] as const;
/** Outcome chosen at check-out. A note is required for every outcome except Done. */
export const OUTCOMES = [
  { id: "DONE", label: "Done", note: "" },
  { id: "IN_PROGRESS", label: "In progress", note: "What's left, and when will it be done?" },
  { id: "NOT_DONE", label: "Not done", note: "Why wasn't it done?" },
  { id: "DROPPED", label: "Dropped", note: "Why was it dropped, and who decided?" },
] as const;
export const DURATIONS = [15, 30, 45, 60, 75, 90, 105, 120];
export const GENERAL = "__general"; // "General / no department" in the department picker

/** Sales employees check in and out without adding work: any department with the word "Sales" in its name counts
 *  (Sales, Inside Sales, Sales & Admissions). Everyone else must plan at least one work item. */
export const needsWorkPlan = (department?: string | null) => !/\bsales\b/i.test(department ?? "");

export type PlanItem = { departmentId: string | null; category: string; task: string; description: string; priority: string; minutes: number };
export type Outcome = { id: string; status: string; remark: string; minutes: number };

export const workTypeLabel = (id: string) => WORK_TYPES.find((w) => w.id === id)?.label ?? "";
export const priorityLabel = (id: string) => PRIORITIES.find((p) => p.id === id)?.label ?? "Not Applicable";
export const statusLabel = (s: string) => ({ PLANNED: "Planned", DONE: "Done", IN_PROGRESS: "In progress", PARTIAL: "In progress", NOT_DONE: "Not done", DROPPED: "Dropped" } as Record<string, string>)[s] ?? s;
export const durLabel = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`);

/** Server-side check of one work item. Returns an error message, or the cleaned item. */
export function cleanItem(i: Partial<PlanItem>, departmentIds: Set<string>): PlanItem | string {
  const task = String(i.task ?? "").trim();
  if (!task) return "Every work item needs a task.";
  const departmentId = i.departmentId && i.departmentId !== GENERAL ? i.departmentId : null;
  if (departmentId && !departmentIds.has(departmentId)) return `The department for “${task.slice(0, 40)}” no longer exists. Pick another.`;
  const minutes = Math.round(Number(i.minutes));
  if (!Number.isFinite(minutes) || minutes < 5 || minutes > 12 * 60) return `Set a planned duration for “${task.slice(0, 40)}” (5 minutes to 12 hours).`;
  return {
    departmentId, task: task.slice(0, 200), description: String(i.description ?? "").trim().slice(0, 1000), minutes,
    category: WORK_TYPES.some((w) => w.id === i.category) ? String(i.category) : "CORE",
    priority: PRIORITIES.some((p) => p.id === i.priority) ? String(i.priority) : "NA",
  };
}
