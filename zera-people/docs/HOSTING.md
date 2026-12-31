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
  - The database is **Hostinger MySQL** (included in the plan). The app is built for MySQL/MariaDB.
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

## Going live on Hostinger (Business plan), step by step

**1. Subdomain.** hPanel → Domains → Subdomains → create `people` (gives `people.zeralytics.in`).

**2. Database.** hPanel → Databases → MySQL Databases → create one. Note the database name, user and password (they start with `u123456789_`).

**3. Files folder.** hPanel → File Manager → in your home folder (one level above `domains`) create a folder `zera-people-files`. Its full path looks like `/home/u123456789/zera-people-files`.

**4. Add the app.** hPanel → Websites → Add website → Node.js app (“Push your code, we host it”) → choose the `people` subdomain.
- Source: upload the `zera-people` zip, or connect GitHub (repository `Micheal060306/Micheal060306`; if it asks for a root folder, enter `zera-people`).
- Application type: `next`. Build script: `build`. Node version: 22.

**5. Environment variables** (same screen, or the site's Environment variables page):

| Key | Value |
|---|---|
| `DATABASE_URL` | `mysql://DBUSER:DBPASSWORD@127.0.0.1:3306/DBNAME` (use `127.0.0.1`, not `localhost`) |
| `AUTH_SECRET` | a long random text (64 characters) |
| `DATA_KEY` | 64 hex characters. Keep a copy in a safe place: without it the saved ID and bank details can't be read |
| `STORAGE_DIR` | the folder from step 3, e.g. `/home/u123456789/zera-people-files` |

**Email reminders (optional).** Create a mailbox such as `noreply@zeralytics.in` in hPanel → Emails, then add:

| Key | Value |
|---|---|
| `SMTP_HOST` | `smtp.hostinger.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | `noreply@zeralytics.in` |
| `SMTP_PASS` | that mailbox's password |
| `MAIL_FROM` | `Zera People <noreply@zeralytics.in>` |

Restart the app, then use **Settings → Attendance → Email → Send me a test email**. Without these the app works with in-app notifications only.

If the password has special characters (`@ : / # ?`), replace them in the URL: `@`→`%40`, `:`→`%3A`, `/`→`%2F`, `#`→`%23`, `?`→`%3F`.

**6. Deploy.** The build creates the tables automatically. Later deploys update the tables but never delete data.

**7. SSL.** hPanel → Security → SSL → install for `people.zeralytics.in`, then turn on Force HTTPS.

**8. First admin.** Open `https://people.zeralytics.in`. A new installation shows the **setup page**: enter the organization name and your details. That account is the super admin. The page closes for good once it's used.

After setup, a short welcome tour plays once, and the admin panel shows a **setup checklist** (company details, locations, departments, working hours, holidays, leave, approvals, employees, invites, app install). Steps tick themselves as you complete them.

**9. Add your team.** Admin panel → Operations → Employees → Add, or Import CSV. Then Settings → Users → Send invite and share each link. Add holidays (Operations → Time Off → Holidays) and office locations (Settings → Organization).

**Backups:** hPanel → Databases and Files → Backups covers both the database and the files folder.
