// Demo data for Zeralytics People. Run with: npm run db:seed
// Office coordinates are placeholders in Chennai — set the real pin in Admin → Settings.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const db = new PrismaClient();
const TZ = "Asia/Kolkata";
const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const at = (date: string, hm: string) => new Date(`${date}T${hm}:00+05:30`);

async function main() {
  const year = new Date().getFullYear();
  await db.$transaction([
    db.timesheetEntry.deleteMany(), db.attendance.deleteMany(), db.leaveRequest.deleteMany(), db.leaveCredit.deleteMany(),
    db.leaveBalance.deleteMany(), db.user.updateMany({ data: { managerId: null } }),
  ]);
  await db.$transaction([
    db.user.deleteMany(), db.leaveType.deleteMany(), db.office.deleteMany(), db.department.deleteMany(),
    db.project.deleteMany(), db.holiday.deleteMany(), db.announcement.deleteMany(), db.setting.deleteMany(),
  ]);

  const office = await db.office.create({
    data: { name: "Zeralytics HQ, Chennai", address: "Chennai, Tamil Nadu (set exact pin in Settings)", lat: 13.0418, lng: 80.2341, radiusM: 150 },
  });
  const deptNames = ["Digital Marketing", "Design", "Development", "SEO", "HR & Admin"];
  const depts = Object.fromEntries(await Promise.all(deptNames.map(async (n) => [n, (await db.department.create({ data: { name: n } })).id])));

  const hash = await bcrypt.hash("zera@123", 10);
  const joined = new Date(`${year - 1}-06-01T00:00:00Z`);
  const mk = (empCode: string, name: string, email: string, role: string, designation: string, dept: string, managerId?: string, allowRemote = false) =>
    db.user.create({ data: { empCode, name, email, role, designation, departmentId: depts[dept], officeId: office.id, passwordHash: hash, joinDate: joined, managerId, allowRemote } });

  const admin = await mk("ZER-001", "Micheal Praveen", "admin@zeralytics.in", "ADMIN", "Founder & HR Admin", "HR & Admin");
  const manager = await mk("ZER-002", "Karthik Raja", "manager@zeralytics.in", "MANAGER", "Marketing Lead", "Digital Marketing", admin.id);
  const team = [
    await mk("ZER-003", "Priya Sundar", "priya@zeralytics.in", "EMPLOYEE", "Social Media Executive", "Digital Marketing", manager.id),
    await mk("ZER-004", "Arun Kumar", "arun@zeralytics.in", "EMPLOYEE", "SEO Analyst", "SEO", manager.id),
    await mk("ZER-005", "Divya Ramesh", "divya@zeralytics.in", "EMPLOYEE", "UI/UX Designer", "Design", manager.id),
    await mk("ZER-006", "Santhosh M", "santhosh@zeralytics.in", "EMPLOYEE", "Full-Stack Developer", "Development", admin.id, true),
  ];

  await db.leaveType.createMany({
    data: [
      { name: "Casual Leave", code: "CL", color: "#8B3DFF", quarterlyCredit: 3, maxBalance: 0, carryForward: false, paid: true },
      { name: "Sick Leave", code: "SL", color: "#0EA5E9", quarterlyCredit: 2, maxBalance: 0, carryForward: false, paid: true },
      { name: "Earned Leave", code: "EL", color: "#D99A00", quarterlyCredit: 3, maxBalance: 30, carryForward: true, paid: true },
      { name: "Loss of Pay", code: "LOP", color: "#6B6880", quarterlyCredit: 0, paid: false },
    ],
  });

  const projects = await Promise.all([
    ["Internal – Zeralytics brand", "#8B3DFF"], ["Client – Social media retainer", "#EC4899"], ["Client – SEO retainer", "#10B981"],
    ["Client – Website build", "#0EA5E9"], ["Sales & proposals", "#D99A00"],
  ].map(([name, color]) => db.project.create({ data: { name, color } })));

  const holidays: [string, string][] = [
    ["01-01", "New Year's Day"], ["01-15", "Pongal"], ["01-16", "Thiruvalluvar Day"], ["01-26", "Republic Day"],
    ["04-14", "Tamil New Year"], ["05-01", "May Day"], ["08-15", "Independence Day"], ["10-02", "Gandhi Jayanti"],
    ["11-08", "Deepavali"], ["12-25", "Christmas"],
  ];
  for (const y of [year, year + 1]) await db.holiday.createMany({ data: holidays.map(([d, name]) => ({ date: `${y}-${d}`, name })) });

  await db.announcement.createMany({
    data: [
      { title: "Welcome to Zeralytics People 🎉", body: "Check in with a selfie, plan your day in the timesheet, and apply for leave — all from here." },
      { title: "Quarterly leave credited", body: "Casual, sick and earned leave are credited automatically at the start of each quarter." },
    ],
  });

  // ~2 weeks of attendance history so dashboards have data
  const storage = path.join(process.cwd(), "storage", "selfies", "seed");
  await mkdir(storage, { recursive: true });
  for (let i = 0; i < 5; i++) await copyFile(path.join(__dirname, "seed-assets", `selfie-${i}.jpg`), path.join(storage, `selfie-${i}.jpg`));
  const tasks = ["Daily stand-up & planning", "Instagram creatives", "Keyword research", "Client call", "Landing page design", "Reporting & analytics", "Content calendar"];
  const people = [manager, ...team];
  const today = key(new Date());
  for (let back = 14; back >= 1; back--) {
    const d = new Date(Date.now() - back * 86400000);
    const date = key(d);
    const dow = new Date(date + "T00:00:00Z").getUTCDay();
    if (dow === 0 || date >= today) continue;
    for (const [idx, u] of people.entries()) {
      if ((back + idx) % 9 === 0) continue; // occasional absence
      const lateMin = (back * 7 + idx * 5) % 40;
      const inAt = at(date, `10:${String(lateMin).padStart(2, "0")}`);
      const outAt = at(date, `18:${String(30 + ((idx * 3) % 25)).padStart(2, "0")}`);
      const far = u.allowRemote && back % 3 === 0;
      const att = await db.attendance.create({
        data: {
          userId: u.id, date, checkInAt: inAt, checkInSelfie: `selfies/seed/selfie-${idx % 5}.jpg`,
          checkInLat: office.lat + (far ? 0.03 : 0.0003), checkInLng: office.lng + (far ? 0.02 : 0.0002), checkInAccuracy: 18,
          checkInDistanceM: far ? 3870 : 40, checkInInFence: true,
          checkOutAt: outAt, checkOutSelfie: `selfies/seed/selfie-${idx % 5}.jpg`, checkOutLat: office.lat, checkOutLng: office.lng,
          checkOutAccuracy: 20, checkOutDistanceM: 12, checkOutInFence: true,
          status: lateMin > 15 ? "LATE" : "PRESENT", workMinutes: Math.round((outAt.getTime() - inAt.getTime()) / 60000),
        },
      });
      const slots = [["10:00", "11:00"], ["11:00", "13:00"], ["14:00", "16:00"], ["16:00", "18:30"]];
      await db.timesheetEntry.createMany({
        data: slots.map(([s, e], j) => ({
          userId: u.id, date, attendanceId: att.id, startTime: s, endTime: e, projectId: projects[(idx + j) % projects.length].id,
          task: tasks[(idx + j + back) % tasks.length], status: j === 3 && back % 4 === 0 ? "PARTIAL" : "DONE",
        })),
      });
    }
  }
  console.log("Seeded. Log in with admin@zeralytics.in / zera@123");
}

main().finally(() => db.$disconnect());
