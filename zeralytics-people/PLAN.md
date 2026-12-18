# Zeralytics People: build plan

An HRMS for the Zeralytics team, modelled on the module set of Zoho People, with three extras:

1. **Selfie attendance.** Every check-in and check-out needs a live camera selfie.
2. **Location and geofence.** GPS is captured on every punch and compared with the office pin and radius.
3. **Timesheet at check-in.** Check-in is not finished until the employee plans the day (10:00 to 18:30 by default), either in time slots or as typed lines. At check-out they mark each task Done, Partial or Not done.

---

## 1. What is built (v1, in this folder)

| Area | Employee panel | Admin / HR panel |
|---|---|---|
| **Attendance** | 3-step check-in: location → selfie → plan day. Check-out: location → selfie → close tasks. Monthly calendar, daily log with selfies. | Live check-ins with selfie, map link, distance, in/out-of-fence flag. Daily log for every employee (absent and on-leave included). CSV export per month. |
| **Geofence** | Distance to office shown before check-in, with a warning when outside it | Offices with lat/lng/radius ("use my current location" sets the pin). Policy: *flag* or *block* outside fence. Per-employee "allow remote" for field staff. |
| **Timesheets** | Day plan created at check-in (slots or free text such as `10:00-11:30 Client call`); add, edit and delete entries; 7-day project split | All employees' plans and completion per day, with employee filter |
| **Leave** | Balances, apply (full or half day, skips holidays and weekly-offs), cancel, quarterly credit history | Approve or reject with remark, leave types (credit per quarter, max balance, carry forward, paid/unpaid), run quarter credit manually |
| **Quarterly leave** | Balances grow at the start of each quarter, automatically | Automatic and idempotent, so nobody is credited twice. Default policy: CL 3/qtr, SL 2/qtr, EL 3/qtr (cap 30, carries forward), LOP unpaid |
| **Team** | Managers get "Team & approvals" for their direct reports | — |
| **Org** | Profile, announcements, holidays, who's on leave | Employees (roles, manager, department, office), departments, projects, holidays, announcements, shift and grace time, half-day rule, working days |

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
| **Phase 1 (done)** | Core HR records, attendance (selfie + geo + timesheet), timesheets, leave with quarterly accrual, approvals, holidays, admin settings |
| **Phase 2** | Attendance regularisation requests (forgot to check out), comp-off, shift rosters and multiple shifts, auto-absent job, notifications (email/WhatsApp), profile photos and face match, map view, PWA install |
| **Phase 3** | Onboarding checklists, document management (offer letter, ID proofs, with expiry reminders), employee self-service edits with approval, org chart, bulk employee import (CSV) |
| **Phase 4** | Performance (goals/KRAs, appraisal cycles, 360° feedback), training/LMS, exit/offboarding, expense claims, HR helpdesk / case management |
| **Phase 5** | Analytics dashboards (attendance trends, productivity by project, leave liability), payroll integration, native mobile app |

---

## 4. What I need from you
1. **Office pin:** the exact latitude/longitude of the Zeralytics office and an allowed radius (150 m is the default). The seed uses a placeholder Chennai location.
2. **Working days:** are Saturdays working days? (Seeded as Mon–Sat; change it in Settings.)
3. **Leave policy:** confirm the quarterly numbers per leave type, carry-forward rules and caps.
4. **Holiday list** for the year (Tamil Nadu holidays are pre-filled; verify the dates).
5. **Employee list:** name, email, employee ID, designation, department and manager, for bulk import.
6. **Hosting choice and domain** (e.g. `people.zeralytics.in`), plus who owns the DNS.
7. **Data privacy:** selfies and GPS are personal data under India's **DPDP Act 2023**. Add a consent line in the offer letter or policy, and decide a retention period (e.g. delete selfies after 12 months).
