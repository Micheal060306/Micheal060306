# One-time 2027 policy update

On the first daily job after this version is deployed, the app switches an **existing** organisation to the 2027
attendance and leave policy, once. New installations (created with `/setup`) already use the 2027 values.

## What it changes

- **Shifts:** only a shift that is exactly the old built-in default — 10:00–18:30, Saturday "half day", no Saturday end
  time — becomes 10:00–19:00 with Saturday "full day" until 15:00. A shift already on those values is left alone.
- **Leave types:** adds Annual Leave (credits from 1 January 2027), Marriage Leave, Bereavement Leave and Restricted
  Holiday if missing. Casual, Sick and Earned Leave (codes CL, SL, EL) are set **inactive**. Nothing is deleted;
  history, balances and requests are kept, and HR can re-activate a type.
- Leave balances, leave requests, attendance and employee records are never touched.

## When it changes nothing

If any other shift starts at 10:00 (a custom shift), or there is no shift with either the old default or the 2027
values, **nothing at all** is changed. HR admins get one notification listing the shifts and the 2027 values, to apply
by hand in Settings → Shifts.

## Safety

- All changes, a before/after snapshot (Setting `migration:policy-2027:snapshot`), the audit entries and the
  completion flag (`migration:policy-2027`) are saved in one database transaction. If anything fails, nothing is saved,
  HR admins get one notice that day, and it tries again after an hour.
- Simultaneous runs wait on a lock; only one applies.
- A completion flag left by the earlier version without its audit entry ("Applied the 2027 attendance and leave
  policy") is treated as an interrupted run: HR admins are told what looks missing; nothing is repaired automatically.

## Before deploying to the live site

Check the live shifts (Settings → Shifts) and leave types, and take a database backup. If the live database already has
the flag `migration:policy-2027` (written by the earlier version), the update will not run again.

## Rollback

With the app's environment variables available (for example in the hosting terminal, in the app folder):

    node scripts/policy-2027-rollback.mjs            # dry run: lists what would change
    node scripts/policy-2027-rollback.mjs --apply    # makes the changes, in one transaction, with an audit entry

It restores a shift only if it still has the 2027 values the update gave it, re-activates the leave types it set
inactive, and sets the leave types it added inactive only if no request or balance uses them. Anything changed since
is skipped and listed. Take a backup first.
