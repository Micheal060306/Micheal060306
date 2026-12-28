# Zera People: hosting, data and how it works

## How the app works

```
 Phone / laptop browser (or the installed app)
        │  HTTPS  people.zeralytics.in
        ▼
 Zera People app (Next.js, Node.js)   ← one program: pages + backend together
        │                    │
        ▼                    ▼
   Database             Files folder
 (employees, attendance,  (check-in selfies, profile photos,
  leave, settings, logs)   uploaded documents)
```

- There is **one app** with **two panels**:
  - **Employee panel**: `https://people.zeralytics.in/login`. Everyone: check-in with selfie, timesheet, leave, letters, tasks, profile.
  - **Admin panel**: `https://people.zeralytics.in/admin`. HR and admins only: Operations (13 services), Settings, approvals. Employees are refused at this sign-in. Admins switch between the two panels from the left menu or the profile menu.
- The backend is inside the same app (Next.js server actions). There is no separate API server.
- PAN, Aadhaar, UAN and bank details are encrypted (AES-256-GCM) with `DATA_KEY` before they are saved.

## Where the data is stored

| Data | Where | How you see it |
|---|---|---|
| Employees, attendance, leave, approvals, settings, activity log | The **database** | In the admin panel; exports to CSV (Operations → Data Administration); raw tables in **phpMyAdmin** (hPanel → Databases) |
| Selfies, photos, documents | The **files folder** (`STORAGE_DIR`) | In the admin panel (attendance log, employee profile); raw files in hPanel **File Manager** |
| Secrets (`AUTH_SECRET`, `DATA_KEY`, database password) | Hostinger **Environment variables** (encrypted by Hostinger) | hPanel → your site → Environment variables. Never in the code or GitHub |

## Hostinger (your plan) — what to know

From Hostinger's Node.js docs (checked December 2026):
- Node.js / Next.js apps run on the **Business web hosting** and **Cloud** plans (hPanel → Websites → Add website → Node.js app). Deploy from GitHub or by uploading a zip. Application type `next`, build script `build`, Node 20 or 22.
- Free SSL on your domain and subdomains, so camera, GPS and "Install app" work.
- **Important:** files inside the app folder are **replaced on every deploy**. So:
  - The database must be **Hostinger MySQL** (included in the plan), not the SQLite file used for local testing.
  - Selfies must be saved **outside** the app folder: set `STORAGE_DIR` to a folder in your home directory, for example `/home/<your-user>/zera-people-files` (or use Cloudflare R2, below).
- MySQL connection from a Node.js app uses host **`127.0.0.1`** (not `localhost`), port 3306:
  `DATABASE_URL="mysql://USER:PASSWORD@127.0.0.1:3306/DBNAME"`
- Apps sleep after a period without visits and wake on the next request (a few seconds' delay the first time).

## Free options

| Need | Free option | Limit on the free plan | Notes |
|---|---|---|---|
| Database | **Hostinger MySQL** | Included in your plan | Recommended. Daily backups by Hostinger, phpMyAdmin access |
| Database (alternative) | Supabase or Neon (PostgreSQL) | About 0.5 GB | Free projects may pause when unused |
| Selfies / files | **Hostinger disk** (folder outside the app) | Your plan's disk space | Recommended to start |
| Selfies / files (alternative) | Cloudflare R2 | 10 GB storage free | Good once you have many years of selfies |
| SSL (HTTPS) | Hostinger | Free | Needed for camera, GPS and app install |
| Invite / reminder emails | Your Hostinger email (SMTP) or Brevo | Brevo: 300 emails/day | Not connected yet: invite links are copied and shared by HR |
| Hosting outside Hostinger | Oracle Cloud Always Free VM | Free | Only if you ever leave Hostinger |

Rough size: one selfie is about 100 KB. 25 people × 2 selfies × 250 working days ≈ **1.25 GB a year**.

## Going live checklist
1. hPanel → Domains → add subdomain `people.zeralytics.in`.
2. hPanel → Databases → create a MySQL database and user.
3. Switch the app to MySQL (`provider = "mysql"` in `prisma/schema.prisma`, long text fields marked `@db.Text`) and create the tables (`npx prisma db push`).
4. hPanel → Websites → Add website → Node.js app → connect the GitHub repo (or upload the zip), application type `next`.
5. Environment variables: `DATABASE_URL`, `AUTH_SECRET` (long random text), `DATA_KEY` (`openssl rand -hex 32`), `STORAGE_DIR`.
6. Create the first admin account (do **not** load the demo data on the live site: the demo accounts share one known password).
7. Install SSL and turn on Force HTTPS.
8. Sign in at `/admin`, add employees (Operations → Employees → Import CSV), send invite links.
