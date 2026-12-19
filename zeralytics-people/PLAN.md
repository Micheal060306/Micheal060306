# Zeralytics People: build plan

An HRMS for the Zeralytics team, modelled on the module set of Zoho People, with three extras:

1. **Selfie attendance.** Every check-in and check-out needs a live camera selfie.
2. **Location (reference only).** GPS is saved with every punch and shown with a map link. Nothing is blocked or flagged.
3. **Timesheet at check-in.** Check-in is not finished until the employee plans the day (10:00 to 18:30 by default), either in time slots or as typed lines. At check-out they mark each task Done, Partial or Not done.

---

## 1. What is built (v2, rebuilt to match the Zoho People spec)

Navigation follows Zoho People: a dark left rail (Home, Leave Tracker, Attendance, Time Tracker, Files, HR Letters, More → Tasks and Offboarding, Reports, HR Admin), two levels of tabs, a **Quick Actions** menu, global search and a notification bell.

| Module | What employees get | What managers and HR get |
|---|---|---|
| **Home → My Space** | Overview with check-in card (live timer, selfie + location + day plan), reporting manager, department members, week schedule, today's plan, activities and feeds. Customisable dashboard widgets (birthdays, new hires, leave, announcements, quick links). Calendar. Profile with photo upload and editable personal details. | — |
| **Home → Team** | Team Space (department wall with @mentions, likes and comments, availability, location diversity, recent check-ins, anniversaries, new hires). Members (department / peers). | **Approvals**: one inbox for leave, comp-off, regularization, hourly permission, timesheets, HR letters and resignations, with comments. |
| **Home → Organization** | Overview and org wall, announcements (with acknowledgement), policies (with acknowledgement), employee tree, department directory, birthday folks. | Post announcements, upload policies, see who has acknowledged. |
| **Leave Tracker** | Summary by year, apply (full day / first half / second half), leave requests with filters, compensatory-off requests from holiday/weekend attendance, team leave week view, holidays (holiday vs restricted, per location). | Leave types, quarterly credits (automatic, idempotent, can be run manually), holiday management. |
| **Attendance** | Weekly timeline against the shift band, monthly calendar, expected vs worked hours with running balance, regularization, hourly permission (monthly limit). | Team attendance board (In / Checked out / On leave / Yet to check-in), daily attendance log with selfies and location links. |
| **Time Tracker** | Time logs with a live timer or manual entry, billable flag, projects and jobs; submit timesheets for approval; job schedule. | Projects and jobs with budgets, rates and assignees. |
| **Files** | Organization files (folders) and department files. | Upload, scope to a department, require acknowledgement. |
| **HR Letters** | Request Address Proof, Bonafide or Experience letters; download the approved letter as PDF. | Approve requests; edit the letter templates (merge fields). |
| **Tasks** | My tasks, tasks I assigned, checklists. | Checklists that auto-assign to new joiners (onboarding). |
| **Offboarding** | Submit a resignation and follow progress (review → last working day → clearance → relieved). | Clearance checklist, exit interview, reconsider (retain), complete (deactivates sign-in). |
| **Reports** | Own data. Managers see their reports. | All-org reports: attendance log, regularization, permission, leave requests, leave balance, time logs, headcount, exits. Every report exports to CSV. |
| **HR Admin** | — | Dashboard, employees (roles incl. super admin, location, shift, type, DOB), attendance log, leave settings, offboarding, settings (organization, shifts, locations, departments with heads and parents, letter templates) and the audit log. |

**Rules built in:** shifts with grace time and a half-day threshold; Saturday can be a working day, a **0.5 weekend** (default), off, or 2nd and 4th off; Sunday off. Leave counts skip holidays and weekly offs, and a half Saturday counts 0.5. Comp-off is credited on approval and lapses on its expiry date. **Forgot to check out:** once the day is over, a check-in with no check-out is marked Absent (0 hours) and the employee is notified with a link to raise a regularization; approving it restores the day. HR can switch this off in Settings → Organization. Location is captured for reference only: nothing is blocked or flagged.

**Stack:** Next.js 15 (App Router, server actions), TypeScript, Prisma, Tailwind CSS v4. It uses SQLite locally; for production, change one line to PostgreSQL. Brand colours and fonts come from zeralytics.in: yellow `#FFC93C`, purple `#8B3DFF` and `#C9A6FF`, near-black `#07050D`, Sora and Plus Jakarta Sans.

**Security already in place:** HTTP-only signed session cookie, role checks on every server action, and selfies served only to the employee, their manager or an admin. Check-in time is set by the server; the phone's clock is not trusted. Lateness and half days are computed on the server.

---

## 2. External services you need to connect

### Must have before going live
| Need | Why | Options (India-friendly) |
|---|---|---|
| **Hosting + HTTPS domain** | Browsers allow camera and GPS **only on HTTPS** | Vercel, Railway, or a VPS (DigitalOcean / AWS Lightsail / Hostinger VPS) on e.g. `people.zeralytics.in` |
| **PostgreSQL database** | SQLite is for development only | Neon, Supabase, Railway Postgres, AWS RDS |
| **Object storage for selfies** | Selfies grow every day, so keep them off the app server. Swap `src/lib/storage.ts` (2 functions). | Cloudflare R2 (cheapest), AWS S3 (Mumbai region), Supabase Storage |
| **Scheduled jobs (cron)** | Quarterly leave credit (already auto-runs on page load, but a cron is cleaner), auto-mark absent, auto check-out reminders | Vercel Cron, GitHub Actions schedule, or `node-cron` on a VPS |
| **Transactional email** | Leave approved/rejected, password reset, daily "you didn't check in" reminders | Zoho ZeptoMail, Amazon SES, Resend, Brevo |

### Strongly recommended
| Need | Why | Options |
|---|---|---|
| **Face match on selfie** | Stops one person checking in for another (proxy attendance). Compares the selfie with the profile photo and adds a liveness check. | AWS Rekognition `CompareFaces` + Face Liveness, Azure Face API, or the open-source face-api.js |
| **WhatsApp / SMS alerts** | Indian teams respond faster on WhatsApp: check-in reminders at 10:15, approval requests to managers | Interakt, Gupshup, WATI, MSG91, Twilio |
| **Maps** | Show check-in points on a map, and drag a pin to set the office | Google Maps JavaScript API, or free Leaflet + OpenStreetMap |
| **Google Workspace SSO** | One-click login if the team uses Google accounts | Google OAuth (via Auth.js) |
| **Error monitoring and backups** | Know when check-ins fail; nightly DB backup | Sentry (free tier), provider's automated backups |

### Later / optional
- **Payroll:** export LOP days and attendance to Zoho Payroll, RazorpayX Payroll or Keka, or build a payroll module.
- **Biometric devices** (eSSL / ZKTeco), if the office installs one: pull punches through their SDK or ADMS push.
- **Google Calendar sync** of approved leave and holidays.
- **Native mobile app** (React Native / Expo): detects **mock GPS apps**, which a website cannot. Also enables push notifications (Firebase Cloud Messaging) and Play Store / App Store distribution. Until then the site works on mobile and can be installed to the home screen as a PWA.

---

## 3. Roadmap to full Zoho People parity

| Phase | Modules |
|---|---|
| **Done** | Everything in section 1: core HR, selfie attendance, day plan, time tracker and timesheets, leave with quarterly accrual and comp-off, regularization, hourly permission, shifts, approvals inbox, walls, files and policies, HR letters, tasks and checklists, offboarding, reports with CSV, audit log |
| **Next** | Email/WhatsApp notifications, a check-out reminder before shift end, a nightly cron for the missed-check-out rule (it now runs when anyone opens the app), face match on selfies, map view, PWA install, bulk employee import (CSV), document expiry reminders |
| **Later** | Performance (goals/KRAs, appraisal cycles, 360° feedback), training/LMS, expense claims, HR helpdesk / case management |
| **Phase 5** | Analytics dashboards (attendance trends, productivity by project, leave liability), payroll integration, native mobile app |

---

## 4. What I need from you
1. **Locations (optional pin):** add each office in HR Admin → Settings → Locations. A pin only shows the approximate distance on check-ins.
2. **Saturday rule:** the General shift uses a 0.5 weekend on Saturday (from your Zoho view). Change it in HR Admin → Settings → Shifts if needed.
3. **Leave policy:** confirm the quarterly numbers per leave type, carry-forward rules and caps.
4. **Holiday list** for the year (Tamil Nadu holidays are pre-filled; verify the dates).
5. **Employee list:** name, email, employee ID, designation, department and manager, for bulk import.
6. **Hosting choice and domain** (e.g. `people.zeralytics.in`), plus who owns the DNS.
7. **Data privacy:** selfies and GPS are personal data under India's **DPDP Act 2023**. Add a consent line in the offer letter or policy, and decide a retention period (e.g. delete selfies after 12 months).
