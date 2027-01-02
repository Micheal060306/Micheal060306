/** `stay`: keep a form's modal open after success, so the message (e.g. an invitation link) can be copied. */
export type Result = { ok?: boolean; error?: string; message?: string; stay?: boolean } | null;
