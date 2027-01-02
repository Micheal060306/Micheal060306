import { db } from "./db";
import { dateKey } from "./time";

/** Month-day keys celebrated on a date: 29 Feb birthdays are celebrated on 28 Feb in other years. */
export function birthdayKeys(date: string) {
  const md = date.slice(5);
  const y = Number(date.slice(0, 4));
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return md === "02-28" && !leap ? ["02-28", "02-29"] : [md];
}

/** Active employees whose birthday (from the date of birth in their profile) is on this date. */
export async function birthdaysOn(date = dateKey()) {
  const keys = birthdayKeys(date);
  const users = await db.user.findMany({
    where: { active: true, dob: { not: null } },
    select: { id: true, name: true, preferredName: true, dob: true, photo: true, designation: true, departmentId: true, department: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
  return users.filter((u) => keys.includes(u.dob!.slice(5))).map((u) => ({
    id: u.id, name: u.preferredName || u.name, fullName: u.name, photo: u.photo, designation: u.designation, departmentId: u.departmentId, department: u.department?.name ?? "",
  }));
}
export type BirthdayPerson = Awaited<ReturnType<typeof birthdaysOn>>[number];
