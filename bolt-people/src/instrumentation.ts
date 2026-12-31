import type { Instrumentation } from "next";

export function register() {}

/** Server errors go to STORAGE_DIR/logs/errors.log, readable from the host's file manager. */
export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logError } = await import("./lib/error-log");
    await logError(err, request.method, request.path);
  }
};
