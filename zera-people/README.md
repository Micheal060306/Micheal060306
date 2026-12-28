# Zera People

An HRMS for the Zeralytics team, modelled on Zoho People: Home (My Space, Team, Organization), Leave Tracker, Attendance, Time Tracker, Files, HR Letters, Tasks, Offboarding, Reports, an **Operations** console (13 HR services) and a **Settings** console for HR admins. Check-in requires a selfie, saves the location for reference only, and opens the day's plan.

See **[PLAN.md](./PLAN.md)** for the feature list, the external services to connect, and the roadmap.

## Run locally

```bash
cd zera-people
npm install
cp .env.example .env     # set AUTH_SECRET to a long random string
npm run setup            # creates the SQLite DB and loads demo data
npm run dev              # http://localhost:3000
```

Demo logins (password `zera@123`):

| Role | Email |
|---|---|
| Super admin | admin@zeralytics.in |
| HR admin | hr@zeralytics.in |
| Manager | manager@zeralytics.in |
| Employee | priya@zeralytics.in (also arun@, divya@, santhosh@, nisha@) |

> The camera and GPS work on `localhost` and on **HTTPS** only. To test on a phone, deploy the app or use an HTTPS tunnel.

## Two panels
- **Employee panel**: `/login`, for everyone.
- **Admin panel**: `/admin`, HR and admins only (Operations, Settings). Switch between panels from the left menu or the profile menu.

## Hosting and data
See **[docs/HOSTING.md](./docs/HOSTING.md)**: where data is stored, how to see it, Hostinger setup and free options.

## Production checklist
- `DATABASE_URL`: switch `provider` in `prisma/schema.prisma` to `postgresql`, then run `npx prisma db push`.
- `AUTH_SECRET`: a long random value.
- `DATA_KEY`: 64 hex characters (`openssl rand -hex 32`). Encrypts Aadhaar, PAN, UAN and bank details. Keep it safe and out of database backups: losing it makes those fields unreadable. Without it the key is derived from `AUTH_SECRET`, so changing `AUTH_SECRET` later would also make them unreadable.
- Replace `src/lib/storage.ts` with S3 / Cloudflare R2 for selfies, photos and documents.
- Add your offices in **Settings → Organization → Locations** and check shifts in **Operations → Shift**.
- Serve over **HTTPS**: camera, GPS and "Install app" only work there.

## Install as an app (PWA)
On Chrome or Edge (desktop): the install icon in the address bar, or **⋮ → Cast, save and share → Install page as app** (or **Create shortcut**). On Android Chrome: **⋮ → Add to Home screen / Install app**. On iPhone Safari: **Share → Add to Home Screen**. The avatar menu has an **Install app / create shortcut** item with these steps, and Home shows a one-time install banner. The app opens full-screen with shortcuts for Check in, Apply leave and Approvals.

## HR panel
- **Operations** (left rail, admins only): Employee Information, Onboarding (with candidate portal `/candidate/<token>`), Time Off (requests, balances, 4-step policy wizard, holidays, exceptional working days), Attendance (regularization, permission, log, biometric ID mapping, CSV import/export), Shift, Timesheet, Files, HR Letters, Tasks, General (exit details), Offboarding (track, requests, clearances), Approvals (bulk), Data Administration (import/export/activity logs).
- **Settings** (gear icon): Users (enable, disable, invite: `/invite/<token>`), Organization setup, Roles & permissions, Attendance, Time off, Approval routing, Workflows.

## Project layout
```
prisma/schema.prisma      data model (users, shifts, locations, attendance, time logs, leave, files, letters, tasks, exits…)
prisma/seed.ts            demo data (wipes the database)
src/lib/nav.ts            modules, tabs and Quick Actions
src/app/(app)/…           one folder per module (home, leave, attendance, time, …, operations/*, settings/*)
src/app/actions/…         server actions (attendance, leave, approvals, workspace, admin, ops)
src/lib/crypto.ts         AES-256-GCM for identity and bank details
src/lib/policy.ts         leave policy rules (applicability, restrictions)
src/lib/workflows.ts      automation triggers and actions
src/components/data-table.tsx   the shared list screen (search, sort, columns, pagination, CSV export)
src/components/punch-flow.tsx   the check-in wizard: location → selfie → plan your day
src/lib/shift.ts          shifts, Saturday rule, holidays
src/lib/leave.ts          leave-day counting, quarterly accrual, comp-off
src/lib/approvals.ts      the unified approvals inbox
src/lib/reports.ts        reports and CSV export
```
