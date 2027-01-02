# Bolt People

An HRMS for the Bolt Academy team, modelled on Zoho People: Home (My Space, Team, Organization), Leave Tracker, Attendance, Time Tracker, Files, HR Letters, Tasks, Offboarding, Reports, an **Operations** console (13 HR services) and a **Settings** console for HR admins. Check-in requires a selfie, saves the location for reference only, and opens the day's plan.

See **[PLAN.md](./PLAN.md)** for the feature list, the external services to connect, and the roadmap.

## What is different from Zera People

- **Departments instead of projects.** Work items, jobs, time logs and reports use the organization's departments (Operations → Employee Information → Departments). A new work item starts on the employee's own department.
- **Work at check-in is a switch per person.** Settings → Users → "Asks for work" (super admin). On: the person plans at least one work item at check-in and reviews it at check-out. Off (the default for a new employee): location and selfie only. Stored in `User.workPlan`; the rule is `needsWorkPlan` in `src/lib/work-plan.ts`.
- **Bolt branding.** The logo is drawn in `src/components/bolt-logo.tsx`; the check-in and check-out animations are made from the same shapes (`bolt-moment.tsx` and the `.bm-*` rules in `globals.css`).

## Run locally

Needs Node.js 20+ and a MySQL or MariaDB database.

```bash
cd bolt-people
npm install
cp .env.example .env     # set DATABASE_URL, AUTH_SECRET and DATA_KEY
npm run setup            # creates the tables and loads demo data
npm run dev              # http://localhost:3000
```

Skip `npm run setup` for a real installation: open the app and `/setup` creates your first admin.

Demo logins (password `bolt@123`):

| Role | Email |
|---|---|
| Super admin | admin@boltacademy.in |
| HR admin | hr@boltacademy.in |
| Manager | manager@boltacademy.in |
| Employee | priya@boltacademy.in (also arun@, divya@, santhosh@, nisha@) |

> The camera and GPS work on `localhost` and on **HTTPS** only. To test on a phone, deploy the app or use an HTTPS tunnel.

## First run
A new installation has no data. `/setup` creates the first super admin and the essentials (General shift, leave types, letter templates). Everyone sees a one-time welcome tour on their first sign-in, and admins get a setup checklist on the Operations page that ticks itself as each step is done.

## Two panels
- **Employee panel**: `/login`, for everyone.
- **Admin panel**: `/admin`, HR and admins only (Operations, Settings). Switch between panels from the left menu or the profile menu.

## Hosting and data
See **[docs/HOSTING.md](./docs/HOSTING.md)**: where data is stored, how to see it, Hostinger setup and free options.

## Production
Follow **[docs/HOSTING.md](./docs/HOSTING.md)** (Hostinger step by step). In short: MySQL `DATABASE_URL`, `AUTH_SECRET`, `DATA_KEY`, and `STORAGE_DIR` outside the app folder. `npm run build` also creates or updates the tables (it never deletes data). A new installation opens `/setup` to create the first admin; demo data is never loaded in production.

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
