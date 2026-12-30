import { dateKey } from "./time";

/** A year from the URL: any year from 1900 to 2200, otherwise the current year. */
export function pickYear(v: string | undefined) {
  const y = Number(v);
  return Number.isInteger(y) && y >= 1900 && y <= 2200 ? y : Number(dateKey().slice(0, 4));
}
