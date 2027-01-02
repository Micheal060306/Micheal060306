# Bolt People: hosting, data and how it works

## How the app works

```
 Phone / laptop browser (or the installed app)
        │  HTTPS  people.boltacademy.in
        ▼
 Bolt People app (Next.js, Node.js)   ← one program: pages + backend together
        │                    │
        ▼                    ▼
   Database             Files folder
 (employees, attendance,  (check-in selfies, profile photos,
  leave, settings, logs)   uploaded documents)
```

- There is **one app** with **two panels**:
  - **Employee panel**: `https://people.boltacademy.in/login`. Everyone: check-in with selfie, timesheet, leave, letters, tasks, profile.
  - **Admin panel**: `https://people.boltacademy.in/admin`. HR and admins only: Operations (13 services), Settings, approvals. Employees are refused at this sign-in. Admins switch between the two panels from the left menu or the profile menu.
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
  - Selfies must be saved **outside** the app folder: set `STORAGE_DIR` to a folder in your home directory, for example `/home/<your-user>/bolt-people-files`. (The app stores files on this disk folder only; cloud storage such as Cloudflare R2 or S3 is not built in.)
- MySQL connection from a Node.js app uses host **`127.0.0.1`** (not `localhost`), port 3306:
  `DATABASE_URL="mysql://USER:PASSWORD@127.0.0.1:3306/DBNAME"`
- Apps sleep after a period without visits and wake on the next request (a few seconds' delay the first time).

## Free options

| Need | Free option | Limit on the free plan | Notes |
|---|---|---|---|
| Database | **Hostinger MySQL** | Included in your plan | Recommended. Daily backups by Hostinger, phpMyAdmin access |
| Database (alternative) | Supabase or Neon (PostgreSQL) | About 0.5 GB | Free projects may pause when unused |
| Selfies / files | **Hostinger disk** (folder outside the app) | Your plan's disk space | Recommended to start |
| SSL (HTTPS) | Hostinger | Free | Needed for camera, GPS and app install |
| Invite, request, approval and reminder emails | A mailbox you already have (SMTP, e.g. Zoho Mail or Hostinger) | The provider's daily sending limit | Optional: set the SMTP variables below. Invite links are still copied and shared by HR |
| Hosting outside Hostinger | Oracle Cloud Always Free VM | Free | Only if you ever leave Hostinger |

Rough size: one selfie is about 100 KB. 25 people × 2 selfies × 250 working days ≈ **1.25 GB a year**.

## Going live on Hostinger (Business plan), step by step

> Bolt People is a separate system. If another HR system runs on the same Hostinger account, give Bolt its **own** subdomain, database, files folder, `AUTH_SECRET` and `DATA_KEY`. Never point it at another system's database: the table layout is different. `people.boltacademy.in` below is an example; use the address you want.

**1. Subdomain.** hPanel → Domains → Subdomains → create `people` (gives `people.boltacademy.in`).

**2. Database.** hPanel → Databases → MySQL Databases → create one. Note the database name, user and password (they start with `u123456789_`).

**3. Files folder.** hPanel → File Manager → in your home folder (one level above `domains`) create a folder `bolt-people-files`. Its full path looks like `/home/u123456789/bolt-people-files`.

**4. Add the app.** hPanel → Websites → Add website → Node.js app (“Push your code, we host it”) → choose the `people` subdomain.
- Source: upload the `bolt-people` zip, or connect GitHub (repository `Micheal060306/Micheal060306`; if it asks for a root folder, enter `bolt-people`).
- Application type: `next`. Build script: `build`. Node version: 22 (tested with Node 22.23 and npm 10.9).
- The build needs the development packages too (Prisma command-line tool, Tailwind, TypeScript). Use a normal install (`npm ci` or `npm install`), **not** a "production only" install, and don't set `NODE_ENV=production` for the install step, or the build fails.

**5. Environment variables** (same screen, or the site's Environment variables page):

| Key | Value |
|---|---|
| `DATABASE_URL` | `mysql://DBUSER:DBPASSWORD@127.0.0.1:3306/DBNAME` (use `127.0.0.1`, not `localhost`) |
| `AUTH_SECRET` | a long random text (64 characters) |
| `DATA_KEY` | 64 hex characters. Keep a copy in a safe place: without it the saved ID and bank details can't be read |
| `STORAGE_DIR` | the folder from step 3, e.g. `/home/u123456789/bolt-people-files` |

**Email reminders (optional).** Emails go out through a mailbox you already have. Nothing is needed on Hostinger.

Use an existing mailbox, e.g. `hr@boltacademy.in`. If it is on **Zoho Mail** with two-factor sign-in on (recommended), create an **application-specific password** in Zoho: My Account → Security → App passwords, named "Bolt People". Then add:

| Key | Value |
|---|---|
| `SMTP_HOST` | `smtp.zoho.in` (accounts on zoho.com: `smtp.zoho.com`) |
| `SMTP_PORT` | `465` (if it doesn't connect, try `587`) |
| `SMTP_USER` | `hr@boltacademy.in` (the full address) |
| `SMTP_PASS` | the application-specific password (or the mailbox password if two-factor sign-in is off) |
| `MAIL_FROM` | `Bolt People <hr@boltacademy.in>`: the same address as `SMTP_USER`, or an alias of that mailbox (e.g. add `noreply@boltacademy.in` as an alias in Zoho Mail Admin, free) |

Zoho only sends as the signed-in mailbox or its aliases; the Email card warns if `MAIL_FROM` is different. Mail providers limit how many emails a mailbox sends a day (lower on free plans). Check that your domain's mail records (SPF and DKIM) are set up for the provider you use, so Gmail and Outlook trust the emails.

*A mailbox on Hostinger instead:* `SMTP_HOST=smtp.hostinger.com`, port `465`, the mailbox address and password.

Restart the app, then use **Settings → Attendance → Email → Send me a test email**. If it fails, the card explains the error in plain words (wrong password, From address not allowed, server not reachable). Failed emails are retried 3 times and can be retried from the card. Without these settings the app works with in-app notifications only.

If the password has special characters (`@ : / # ?`), replace them in the URL: `@`→`%40`, `:`→`%3A`, `/`→`%2F`, `#`→`%23`, `?`→`%3F`.

**Scheduled jobs (recommended).** Daily jobs (missed check-outs, reminders, birthdays, emails, clean-up) also run on visits, but an app that sleeps may miss a day. To run them reliably, add:

| Key | Value |
|---|---|
| `CRON_SECRET` | a long random text (at least 16 characters) |
| `APP_URL` | `https://people.boltacademy.in` (used in email links) |

Then hPanel → Advanced → Cron Jobs → every day at, say, 00:45, command:
`curl -fsS -H "Authorization: Bearer YOUR_CRON_SECRET" https://people.boltacademy.in/api/cron`
Running it more than once a day is safe: each job runs once per day. Without `CRON_SECRET` the address answers "not found".

**6. Deploy.** The build creates the tables automatically (`prisma db push`, on **every** build). Later deploys update the tables but `db push` refuses changes that would delete data. Take a database backup before every deploy (see Backups below).

> **Before the first deploy of this version on an existing database, read [POLICY-2027.md](./POLICY-2027.md).** A one-time automatic 2027 policy update runs on the first daily job.

**7. SSL.** hPanel → Security → SSL → install for `people.boltacademy.in`, then turn on Force HTTPS.

**8. First admin.** Open `https://people.boltacademy.in`. A new installation shows the **setup page**: enter the organization name and your details. That account is the super admin. The page closes for good once it's used.

After setup, a short welcome tour plays once, and the admin panel shows a **setup checklist** (company details, locations, departments, working hours, holidays, leave, approvals, employees, invites, app install). Steps tick themselves as you complete them.

**9. Add your team.** Admin panel → Operations → Employees → Add, or Import CSV. Then open each employee (or Settings → Users) → **Send invite**: the full link is copied, with Copy and WhatsApp buttons, and emailed too when SMTP is set. Or skip invitations: fill in **Initial password** when adding the employee and they sign in straight away with their work email and that password (setting a password on an *Invited* employee also works). Everyone can change their own password later from the account menu → **Change password**. Employees imported from CSV wait as *Invited* until you send their link. A super admin can permanently delete an employee at the bottom of the employee's page (type the employee ID to confirm); for people who leave, set them to Exited instead so their history stays. New employees check in with only location and selfie; to ask someone for work at check-in, a super admin turns on "Asks for work" in Settings → Users. Add holidays (Operations → Time Off → Holidays) and office locations (Settings → Organization).

**Backups:** hPanel → Databases and Files → Backups covers both the database and the files folder. Before each deploy also export the database (phpMyAdmin → Export, or `mysqldump --single-transaction DBNAME > backup.sql`) and keep a copy of the `STORAGE_DIR` folder. Keep `DATA_KEY` and `AUTH_SECRET` somewhere safe: a backup restored without the same `DATA_KEY` can't show ID and bank details.

**Restore / roll back a deploy:** redeploy the previous version (GitHub: the previous commit), then, only if the tables or data need it, import the backup (phpMyAdmin → Import, or `mysql DBNAME < backup.sql`). Files in `STORAGE_DIR` are never touched by a deploy.

## Environment variables (names only)

Required: `DATABASE_URL`, `AUTH_SECRET`, `DATA_KEY`, `STORAGE_DIR`.
Optional: `APP_URL`, `CRON_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`.
Build/Docker only: `SKIP_DB_PUSH` (skips the table step), `SEED_DEMO` (Docker start only; never on a real installation).
Never change `DATA_KEY` or `AUTH_SECRET` on a live installation: a new `DATA_KEY` makes saved ID and bank details unreadable; a new `AUTH_SECRET` signs everyone out.

## Other deploy files in this folder

- `Dockerfile`, `scripts/start.sh` and `railway.json` are for Docker / Railway hosting. Hostinger doesn't use them. `railway.json` does nothing unless a Railway project is linked to this repository; check in Railway that none is, or the Docker start runs `prisma db push` on every start.
- If Hostinger is connected to GitHub with automatic deployment, **every push to the connected branch deploys and runs `prisma db push`**. Check in hPanel which branch is connected before pushing.
