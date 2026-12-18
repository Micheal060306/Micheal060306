# Zeralytics People

HR, attendance, timesheets and leave for the Zeralytics team. Check-in requires a selfie and the employee's location (geofenced to the office), and it opens the day's timesheet plan.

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
| Admin / HR | admin@zeralytics.in |
| Manager | manager@zeralytics.in |
| Employee | priya@zeralytics.in (also arun@, divya@, santhosh@) |

> The camera and GPS work on `localhost` and on **HTTPS** only. To test on a phone, deploy the app or use an HTTPS tunnel.

## Production checklist
- `DATABASE_URL`: switch `provider` in `prisma/schema.prisma` to `postgresql`, then run `npx prisma db push`.
- `AUTH_SECRET`: a long random value.
- Replace `src/lib/storage.ts` with S3 / Cloudflare R2 for selfies.
- Set the real office pin in **Admin → Settings → Offices & geofences**.

## Project layout
```
prisma/schema.prisma      data model (users, offices, attendance, timesheets, leave…)
prisma/seed.ts            demo data
src/app/(app)/…           employee pages (home, attendance, timesheets, leave, profile, team)
src/app/(app)/admin/…     admin pages (dashboard, employees, attendance log, timesheets, leave, settings)
src/app/actions/…         server actions (check-in/out, leave, admin)
src/components/punch-flow.tsx   the check-in wizard: location → selfie → plan your day
src/lib/leave.ts          leave-day counting and quarterly accrual
```
