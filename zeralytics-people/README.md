# Zeralytics People

An HRMS for the Zeralytics team, modelled on Zoho People: Home (My Space, Team, Organization), Leave Tracker, Attendance, Time Tracker, Files, HR Letters, Tasks, Offboarding, Reports and HR Admin. Check-in requires a selfie, saves the location for reference only, and opens the day's plan.

See **[PLAN.md](./PLAN.md)** for the feature list, the external services to connect, and the roadmap.

## Run locally

```bash
cd zeralytics-people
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

## Production checklist
- `DATABASE_URL`: switch `provider` in `prisma/schema.prisma` to `postgresql`, then run `npx prisma db push`.
- `AUTH_SECRET`: a long random value.
- Replace `src/lib/storage.ts` with S3 / Cloudflare R2 for selfies, photos and documents.
- Add your offices in **HR Admin → Settings → Locations** and check the shift in **Settings → Shifts**.

## Project layout
```
prisma/schema.prisma      data model (users, shifts, locations, attendance, time logs, leave, files, letters, tasks, exits…)
prisma/seed.ts            demo data (wipes the database)
src/lib/nav.ts            modules, tabs and Quick Actions
src/app/(app)/…           one folder per module (home, leave, attendance, time, files, letters, tasks, offboarding, reports, admin)
src/app/actions/…         server actions (attendance, leave, approvals, workspace, admin)
src/components/punch-flow.tsx   the check-in wizard: location → selfie → plan your day
src/lib/shift.ts          shifts, Saturday rule, holidays
src/lib/leave.ts          leave-day counting, quarterly accrual, comp-off
src/lib/approvals.ts      the unified approvals inbox
src/lib/reports.ts        reports and CSV export
```
