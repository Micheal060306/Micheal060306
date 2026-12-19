// Demo data for Zeralytics People. Run with: npm run db:seed  (wipes and recreates everything)
import { PrismaClient } from "@prisma/client";
import { encryptJson } from "../src/lib/crypto";
import { startOnboarding } from "../src/lib/onboarding";
import bcrypt from "bcryptjs";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const db = new PrismaClient();
const TZ = "Asia/Kolkata";
const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const at = (date: string, hm: string) => new Date(`${date}T${hm}:00+05:30`);
const addDays = (k: string, n: number) => { const d = new Date(k + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const LETTERS = {
  ADDRESS_PROOF: { title: "Address Proof", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) is working with {{orgName}} as {{designation}} in the {{department}} department since {{joinDate}}.\n\nAs per our records, the residential address of the employee is:\n{{address}}\n\nThis letter is issued on the employee's request for submission to {{purpose}}." },
  BONAFIDE: { title: "Bonafide Certificate", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) is a bonafide employee of {{orgName}}, working as {{designation}} in the {{department}} department since {{joinDate}}.\n\nThis certificate is issued on the employee's request for submission to {{purpose}}." },
  EXPERIENCE: { title: "Experience Letter", body: "TO WHOMSOEVER IT MAY CONCERN\n\nThis is to certify that {{title}} {{name}} (Employee ID {{empCode}}) worked with {{orgName}} as {{designation}} in the {{department}} department from {{joinDate}} to {{lastWorkingDate}}.\n\nDuring this tenure we found the employee sincere, hardworking and professional. We wish them success in their future endeavours." },
};

async function main() {
  try { process.loadEnvFile(); } catch { /* no .env: the app falls back the same way */ }
  const today = key(new Date());
  const year = Number(today.slice(0, 4));
  // wipe (children first)
  for (const m of ["workflowRun", "workflow", "dataJob", "candidate", "onboardingProcess", "employeeSensitive", "designation", "like", "comment", "post", "notification", "auditLog", "announcementAck", "announcement", "fileAck", "fileDoc", "task", "checklist",
    "letterRequest", "letterTemplate", "exitRequest", "timeLog", "timesheet", "job", "project", "attendance", "regularization", "hourlyPermission",
    "compOff", "leaveRequest", "leaveCredit", "leaveBalance", "leaveType", "holiday", "setting"] as const) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (db as any)[m].deleteMany();
  }
  await db.user.updateMany({ data: { managerId: null } });
  await db.department.updateMany({ data: { parentId: null, headId: null } });
  await db.user.deleteMany(); await db.department.deleteMany(); await db.location.deleteMany(); await db.shift.deleteMany();

  const general = await db.shift.create({ data: { name: "General", start: "10:00", end: "18:30", graceMinutes: 15, halfDayMinutes: 270, saturday: "HALF", sundayOff: true } });
  await db.shift.create({ data: { name: "Early", start: "09:00", end: "17:30", graceMinutes: 10, halfDayMinutes: 270, saturday: "ALT", sundayOff: true } });
  const chennai = await db.location.create({ data: { name: "Chennai HQ", state: "Tamil Nadu", address: "Chennai, Tamil Nadu", lat: 13.0418, lng: 80.2341 } });
  const coimbatore = await db.location.create({ data: { name: "Coimbatore", state: "Tamil Nadu", address: "Coimbatore, Tamil Nadu" } });

  const dn = ["Management", "Digital Marketing", "SEO", "Design", "Development", "HR & Admin"];
  const D: Record<string, string> = {};
  for (const n of dn) D[n] = (await db.department.create({ data: { name: n, email: `${n.split(" ")[0].toLowerCase()}@zeralytics.in` } })).id;
  await db.department.update({ where: { id: D["SEO"] }, data: { parentId: D["Digital Marketing"] } });

  const hash = await bcrypt.hash("zera@123", 10);
  const mk = (empCode: string, name: string, email: string, role: string, designation: string, dept: string, o: { managerId?: string; joined?: string; dob?: string; gender?: string; loc?: string; type?: string } = {}) =>
    db.user.create({ data: {
      empCode, name, email, role, designation, departmentId: D[dept], locationId: o.loc ?? chennai.id, shiftId: general.id, passwordHash: hash,
      joinDate: new Date(`${o.joined ?? `${year - 1}-06-01`}T00:00:00Z`), managerId: o.managerId, dob: o.dob, gender: o.gender ?? "", employeeType: o.type ?? "PERMANENT",
      phone: "+91 98" + empCode.slice(-3).padStart(8, "4"), address: "Anna Nagar, Chennai 600040",
    } });
  const md = today.slice(5);
  const admin = await mk("ZER-001", "Micheal Praveen", "admin@zeralytics.in", "SUPER_ADMIN", "Founder & CEO", "Management", { joined: `${year - 3}-01-10`, dob: "1994-03-06", gender: "Male" });
  const hr = await mk("ZER-007", "Meena Lakshmi", "hr@zeralytics.in", "ADMIN", "HR Manager", "HR & Admin", { managerId: admin.id, joined: `${year - 2}-04-01`, dob: `1992-${addDays(today, 3).slice(5)}`, gender: "Female" });
  const manager = await mk("ZER-002", "Karthik Raja", "manager@zeralytics.in", "MANAGER", "Marketing Lead", "Digital Marketing", { managerId: admin.id, joined: `${year - 2}-${today.slice(5, 7)}-02`, dob: "1990-08-21", gender: "Male" });
  const team = [
    await mk("ZER-003", "Priya Sundar", "priya@zeralytics.in", "EMPLOYEE", "Social Media Executive", "Digital Marketing", { managerId: manager.id, dob: `1998-${md}`, gender: "Female" }),
    await mk("ZER-004", "Arun Kumar", "arun@zeralytics.in", "EMPLOYEE", "SEO Analyst", "SEO", { managerId: manager.id, dob: "1997-11-02", gender: "Male", loc: coimbatore.id }),
    await mk("ZER-005", "Divya Ramesh", "divya@zeralytics.in", "EMPLOYEE", "UI/UX Designer", "Design", { managerId: manager.id, dob: "1999-05-14", gender: "Female" }),
    await mk("ZER-006", "Santhosh M", "santhosh@zeralytics.in", "EMPLOYEE", "Full-Stack Developer", "Development", { managerId: admin.id, dob: "1996-01-30", gender: "Male" }),
    await mk("ZER-008", "Nisha Varghese", "nisha@zeralytics.in", "EMPLOYEE", "Content Writer (Intern)", "Digital Marketing", { managerId: manager.id, joined: addDays(today, -6), gender: "Female", type: "INTERN" }),
  ];
  await db.department.update({ where: { id: D["Digital Marketing"] }, data: { headId: manager.id } });
  await db.department.update({ where: { id: D["HR & Admin"] }, data: { headId: hr.id } });
  await db.department.update({ where: { id: D["Management"] }, data: { headId: admin.id } });

  await db.leaveType.createMany({ data: [
    { name: "Casual Leave", code: "CL", color: "#8B3DFF", quarterlyCredit: 2, carryForward: false },
    { name: "Sick Leave", code: "SL", color: "#0EA5E9", quarterlyCredit: 1.5, carryForward: false },
    { name: "Earned Leave", code: "EL", color: "#D99A00", quarterlyCredit: 3, maxBalance: 30, carryForward: true },
    { name: "Compensatory Off", code: "CO", color: "#10B981", isCompOff: true, carryForward: false },
    { name: "Loss of Pay", code: "LOP", color: "#6B6880", paid: false, carryForward: false },
  ] });

  const holidays: [string, string, string?][] = [
    ["01-01", "New Year's Day"], ["01-15", "Pongal"], ["01-16", "Thiruvalluvar Day"], ["01-26", "Republic Day"], ["03-31", "Ramzan", "RESTRICTED"],
    ["04-14", "Tamil New Year"], ["05-01", "May Day"], ["08-15", "Independence Day"], ["09-14", "Vinayakar Chathurthi", "RESTRICTED"], ["10-02", "Gandhi Jayanti"],
    ["11-08", "Deepavali"], ["12-25", "Christmas"],
  ];
  for (const y of [year, year + 1]) await db.holiday.createMany({ data: holidays.map(([d, name, c]) => ({ date: `${y}-${d}`, name, classification: c ?? "HOLIDAY" })) });
  await db.holiday.create({ data: { date: `${year}-12-19`, name: "Coimbatore Day (local)", locationId: coimbatore.id } });

  const projects: { id: string }[] = [];
  for (const [name, client, color, billable] of [["Zeralytics brand", "", "#8B3DFF", false], ["Social media retainer", "Aroma Foods", "#EC4899", true], ["SEO retainer", "Trendz Apparel", "#10B981", true], ["Website build", "Nova Clinics", "#0EA5E9", true]] as const)
    projects.push(await db.project.create({ data: { name, client, color, billable } }));
  const jobs = [
    await db.job.create({ data: { name: "Monthly content calendar", projectId: projects[1].id, hours: 40, startDate: addDays(today, -20), endDate: addDays(today, 10), assigneeIds: [team[0].id, team[4].id].join(",") } }),
    await db.job.create({ data: { name: "Technical SEO audit", projectId: projects[2].id, hours: 24, startDate: addDays(today, -10), endDate: addDays(today, 5), assigneeIds: team[1].id } }),
    await db.job.create({ data: { name: "Homepage design", projectId: projects[3].id, hours: 30, startDate: addDays(today, -15), endDate: addDays(today, -2), status: "COMPLETED", assigneeIds: team[2].id } }),
    await db.job.create({ data: { name: "Next.js development", projectId: projects[3].id, hours: 80, startDate: addDays(today, -3), endDate: addDays(today, 25), assigneeIds: team[3].id } }),
  ];

  for (const [type, t] of Object.entries(LETTERS)) await db.letterTemplate.create({ data: { type, title: t.title, body: t.body, signatory: "Meena Lakshmi, HR Manager" } });
  const onboarding = await db.checklist.create({ data: { name: "New joiner onboarding", assignOnJoin: true, items: "Submit ID and address proof\nRead and acknowledge the leave policy\nSet up your profile photo\nMeet your reporting manager\nComplete tool access (email, Drive, Slack)" } });
  await db.checklist.create({ data: { name: "Quarterly self review", items: "Update your goals\nList key achievements\nShare feedback for your manager" } });
  for (const [i, title] of onboarding.items.split("\n").entries())
    await db.task.create({ data: { title, assigneeId: team[4].id, createdById: hr.id, checklistId: onboarding.id, status: i < 2 ? "COMPLETED" : "OPEN", dueDate: addDays(today, 7) } });
  await db.task.create({ data: { title: "Prepare December performance report", assigneeId: team[0].id, createdById: manager.id, priority: "HIGH", dueDate: addDays(today, 2), description: "Instagram + Facebook insights for Aroma Foods." } });
  await db.task.create({ data: { title: "Fix broken backlinks list", assigneeId: team[1].id, createdById: manager.id, dueDate: addDays(today, -1) } });

  await db.announcement.create({ data: { title: "Updated leave policy for " + (year + 1), body: "Leave is credited every quarter: CL 2, SL 1.5 and EL 3 days. Saturdays are a 0.5 weekend. Please read and acknowledge the policy in Organization → Policies.", ackRequired: true } });
  await db.announcement.create({ data: { title: "Welcome to Zeralytics People 🎉", body: "Check in with a selfie, plan your day, log time and apply for leave — all in one place." } });

  // a sample policy document
  const docs = path.join(process.env.STORAGE_DIR || path.join(process.cwd(), "storage"), "docs");
  await mkdir(docs, { recursive: true });
  await copyFile(path.join(__dirname, "seed-assets", "leave-policy.pdf"), path.join(docs, "seed-leave-policy.pdf")).catch(() => undefined);
  await db.fileDoc.create({ data: { title: "Leave Policy " + (year + 1), description: "Quarterly credits, comp-off and Saturday rules", folder: "Policies", key: "docs/seed-leave-policy.pdf", fileName: "leave-policy.pdf", mime: "application/pdf", size: 2048, isPolicy: true, ackRequired: true, uploadedById: hr.id } });
  await db.fileDoc.create({ data: { title: "Brand guidelines", folder: "Brand", key: "docs/seed-leave-policy.pdf", fileName: "brand.pdf", mime: "application/pdf", size: 2048, uploadedById: admin.id } });

  // walls
  const p1 = await db.post.create({ data: { authorId: manager.id, departmentId: D["Digital Marketing"], body: "Great work on the Aroma Foods campaign, team! Reach is up 38% this month. @Priya Sundar the reels were 🔥" } });
  await db.comment.create({ data: { postId: p1.id, authorId: team[0].id, body: "Thank you! Planning two more for next week." } });
  await db.like.create({ data: { postId: p1.id, userId: team[1].id } });
  await db.post.create({ data: { authorId: hr.id, body: "Please welcome Nisha Varghese, who joins us as a content writing intern. Say hi! 👋" } });

  // ~3 weeks of attendance and time logs
  const sel = path.join(process.env.STORAGE_DIR || path.join(process.cwd(), "storage"), "selfies", "seed");
  await mkdir(sel, { recursive: true });
  for (let i = 0; i < 5; i++) await copyFile(path.join(__dirname, "seed-assets", `selfie-${i}.jpg`), path.join(sel, `selfie-${i}.jpg`));
  const tasks = ["Stand-up & planning", "Instagram creatives", "Keyword research", "Client call", "Landing page design", "Reporting", "Content calendar", "Code review"];
  const people = [admin, hr, manager, ...team.slice(0, 4)];
  const holidaySet = new Set(holidays.map(([d]) => `${year}-${d}`));
  for (let back = 21; back >= 1; back--) {
    const date = addDays(today, -back);
    const dow = new Date(date + "T00:00:00Z").getUTCDay();
    if (dow === 0 || holidaySet.has(date)) continue;
    for (const [idx, u] of people.entries()) {
      if ((back + idx) % 11 === 0) continue; // occasional absence
      const late = (back * 7 + idx * 5) % 35;
      const inAt = at(date, `10:${String(late).padStart(2, "0")}`);
      const outAt = dow === 6 ? at(date, `14:${String(10 + idx * 3).padStart(2, "0")}`) : at(date, `18:${String(30 + ((idx * 3) % 25)).padStart(2, "0")}`);
      const remote = u.id === team[3].id && back % 3 === 0;
      const work = Math.round((outAt.getTime() - inAt.getTime()) / 60000);
      await db.attendance.create({ data: {
        userId: u.id, date, checkInAt: inAt, checkInSelfie: `selfies/seed/selfie-${idx % 5}.jpg`, checkInLat: 13.0418 + (remote ? 0.03 : 0.0003), checkInLng: 80.2341 + (remote ? 0.02 : 0.0002), checkInAccuracy: 18,
        checkOutAt: outAt, checkOutSelfie: `selfies/seed/selfie-${idx % 5}.jpg`, checkOutLat: 13.0418, checkOutLng: 80.2341, checkOutAccuracy: 20,
        source: idx % 2 ? "MOBILE" : "WEB", status: dow === 6 ? "PRESENT" : work < 270 ? "HALF_DAY" : late > 15 ? "LATE" : "PRESENT", workMinutes: work,
      } });
      const slots = dow === 6 ? [["10:00", "12:00"], ["12:00", "14:00"]] : [["10:00", "11:00"], ["11:00", "13:00"], ["14:00", "16:00"], ["16:00", "18:30"]];
      const mine = jobs.filter((j) => j.assigneeIds.includes(u.id));
      await db.timeLog.createMany({ data: slots.map(([s, e], j) => {
        const job = mine[j % Math.max(1, mine.length)];
        const [sh, sm] = s.split(":").map(Number), [eh, em] = e.split(":").map(Number);
        return { userId: u.id, date, startTime: s, endTime: e, minutes: eh * 60 + em - sh * 60 - sm, projectId: job?.projectId ?? projects[0].id, jobId: job?.id ?? null,
          task: tasks[(idx + j + back) % tasks.length], billable: !!job, planned: true, status: j === slots.length - 1 && back % 4 === 0 ? "PARTIAL" : "DONE" };
      }) });
    }
  }
  // Arun forgot to check out on his last working day: the missed-checkout rule marks it absent on first page load
  const forgot = await db.attendance.findFirst({ where: { userId: team[1].id }, orderBy: { date: "desc" } });
  if (forgot) await db.attendance.update({ where: { id: forgot.id }, data: { checkOutAt: null, checkOutSelfie: null, checkOutLat: null, checkOutLng: null, workMinutes: 0, status: "PRESENT" } });
  // someone worked last Sunday → eligible for comp-off
  const lastSunday = addDays(today, -((new Date(today + "T00:00:00Z").getUTCDay() || 7)));
  await db.attendance.create({ data: { userId: team[0].id, date: lastSunday, checkInAt: at(lastSunday, "11:00"), checkOutAt: at(lastSunday, "16:00"), workMinutes: 300, source: "MOBILE", checkInSelfie: "selfies/seed/selfie-0.jpg" } });

  // requests waiting for approval
  const CL = await db.leaveType.findUniqueOrThrow({ where: { code: "CL" } });
  const SL = await db.leaveType.findUniqueOrThrow({ where: { code: "SL" } });
  const nextWorkday = (k: string) => { let d = addDays(k, 1); while (new Date(d + "T00:00:00Z").getUTCDay() % 6 === 0 || holidaySet.has(d) || holidaySet.has(`${year}-${d.slice(5)}`)) d = addDays(d, 1); return d; };
  const lv = nextWorkday(addDays(today, 6));
  await db.leaveRequest.create({ data: { userId: team[1].id, leaveTypeId: CL.id, fromDate: lv, toDate: lv, days: 1, reason: "Family function in Madurai" } });
  await db.leaveRequest.create({ data: { userId: team[2].id, leaveTypeId: SL.id, fromDate: addDays(today, -8), toDate: addDays(today, -8), days: 1, reason: "Fever", status: "APPROVED", approverId: manager.id, decidedAt: new Date() } });
  await db.regularization.create({ data: { userId: team[0].id, date: addDays(today, -2), inTime: "10:05", outTime: "18:45", reason: "Forgot to check out — was on a client call" } });
  await db.hourlyPermission.create({ data: { userId: team[2].id, date: nextWorkday(today), fromTime: "16:30", toTime: "18:30", minutes: 120, reason: "Bank visit" } });
  await db.compOff.create({ data: { userId: team[0].id, workedDate: lastSunday, duration: 0.5, fromTime: "11:00", toTime: "16:00", expiryDate: addDays(lastSunday, 90), reason: "Weekend campaign launch" } });
  await db.letterRequest.create({ data: { userId: team[3].id, type: "ADDRESS_PROOF", data: JSON.stringify({ reason: "Bank account / loan", purpose: "The Manager, HDFC Bank, Anna Nagar", address: "12, 3rd Street, Anna Nagar, Chennai 600040", addressChanged: "No" }) } });

  // ── HR panel (spec v2) demo data ──
  for (const [name, level] of [["Founder & CEO", 1], ["HR Manager", 3], ["Marketing Lead", 3], ["SEO Analyst", 5], ["Social Media Executive", 5], ["UI/UX Designer", 5], ["Full-Stack Developer", 5], ["Content Writer (Intern)", 8]] as const)
    await db.designation.create({ data: { name, level } });
  await db.user.update({ where: { id: team[0].id }, data: { firstName: "Priya", lastName: "Sundar", biometricId: "1003", maritalStatus: "Single", personalEmail: "priya.s@example.com", sourceOfHire: "Referral", addedBy: "Meena Lakshmi" } });
  await db.employeeSensitive.create({ data: { userId: team[0].id, data: encryptJson({ pan: "ABCPS1234K", aadhaar: "123412341234", uan: "100200300400", bankName: "HDFC Bank", accountNo: "50100123456789", ifsc: "HDFC0001234", branch: "Anna Nagar" }) } });
  // Nisha joined last week: onboarding in progress with HR partner Meena
  await startOnboarding(team[4].id, hr.id);
  const ob = await db.onboardingProcess.findUniqueOrThrow({ where: { userId: team[4].id } });
  const obTasks = JSON.parse(ob.tasks) as { item: string; done: boolean }[]; obTasks[0].done = obTasks[1].done = true;
  const obForms = JSON.parse(ob.forms) as { name: string; status: string }[]; obForms[0].status = "VERIFIED"; obForms[2].status = "SUBMITTED";
  await db.onboardingProcess.update({ where: { id: ob.id }, data: { tasks: JSON.stringify(obTasks), forms: JSON.stringify(obForms) } });
  // candidates: one invited, one has submitted the portal form
  await db.candidate.create({ data: { firstName: "Rahul", lastName: "Dev", email: "rahul.dev@example.com", officialEmail: "rahul@zeralytics.in", departmentId: D["Development"], designation: "Full-Stack Developer", joinDate: addDays(today, 14), token: "demo-rahul-portal-link", hrPartnerId: hr.id } });
  await db.candidate.create({ data: { firstName: "Keerthana", lastName: "S", email: "keerthana@example.com", officialEmail: "keerthana@zeralytics.in", departmentId: D["Design"], designation: "UI/UX Designer", joinDate: addDays(today, 7), token: "demo-keerthana-portal", hrPartnerId: hr.id, status: "SUBMITTED", submittedAt: new Date(), phone: "+91 9876500011",
    sensitive: encryptJson({ pan: "BCDKS5678L", aadhaar: "567856785678", bankName: "ICICI Bank", accountNo: "001234567890", ifsc: "ICIC0000123" }) } });
  // workflows
  const wf = await db.workflow.create({ data: { name: "Welcome new joiners", trigger: "EMPLOYEE_CREATED", action: "CREATE_TASK", target: "Submit your joining documents", message: "Welcome {name}! Please upload your documents in the first week." } });
  await db.workflowRun.create({ data: { workflowId: wf.id, status: "OK", detail: "Welcome Nisha Varghese! Please upload your documents in the first week." } });
  await db.workflow.create({ data: { name: "Tell HR about approved resignations", trigger: "EXIT_APPROVED", action: "NOTIFY_HR", message: "{name}'s resignation was approved. Start clearances." } });
  await db.dataJob.create({ data: { kind: "IMPORT", module: "Employees", fileName: "employees-batch-1.csv", rows: 6, errors: 1, log: "Row 8: duplicate Employee ID or email.", actorName: "Meena Lakshmi" } });

  console.log("Seeded. Sign in with admin@zeralytics.in / zera@123 (also hr@, manager@, priya@ …)");
}

main().finally(() => db.$disconnect());
