/** Exit Details form (General → Exit Details). Answers live as JSON in ExitRequest.exitInterview. */
export const EXIT_QUESTIONS: [key: string, label: string, long?: boolean][] = [
  ["interviewer", "Interviewer"], ["separationDate", "Separation date"], ["reasonForLeaving", "Reason for leaving"],
  ["workAgain", "Would you work for the organization again?"], ["liked", "What did you like most about the organization?", true],
  ["improve", "What could we do to improve?", true], ["manager", "How was your relationship with your manager?", true], ["notes", "HR notes", true],
];
export function parseExitDetails(v: string | null | undefined): Record<string, string> {
  if (!v) return {};
  try { const o = JSON.parse(v); return o && typeof o === "object" ? o : { notes: v }; } catch { return { notes: v }; }
}
export type Clearance = { dept: string; done: boolean; by: string; at: string };
export const parseClearances = (v: string | null | undefined): Clearance[] => { try { return JSON.parse(v || "[]"); } catch { return []; } };
