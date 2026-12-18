# Datablist Instagram followers client

A small Python client and command-line tool for Datablist's
[Instagram Followers/Following Scraper API](https://platform.datablist.com/docs/sources/tools/instagram-source).
It uses only the standard library and runs on Python 3.8 or later.

It calls Datablist's paid, documented Sources API with your own API key. It
does not use the free web tool's private endpoints and does not get around its
captcha.

## Setup

Make a personal API key in Datablist, then:

```bash
export DATABLIST_API_KEY=your-key
```

## Command line

```bash
# Followers of one account, at most 500, as CSV
python datablist_instagram.py scrape gymshark -n 500 -o gymshark.csv

# Several accounts from a file, following instead of followers, with a credit budget
python datablist_instagram.py scrape -f profiles.txt --following -n 1000 --max-credits 30 -o out.jsonl

# Manage tasks
python datablist_instagram.py list --status running
python datablist_instagram.py status <task-id>
python datablist_instagram.py results <task-id> -o results.csv
python datablist_instagram.py stop <task-id>
python datablist_instagram.py source        # schemas and cost
```

Profiles can be usernames, `@handles`, numeric user IDs or profile URLs. The
output format follows the file extension: `.csv`, `.json` or `.jsonl`. With no
`-o`, CSV goes to stdout. Pressing Ctrl-C while a task runs asks Datablist to
stop it.

## Python

```python
from datablist_instagram import DatablistClient, TaskFailed

client = DatablistClient()  # reads DATABLIST_API_KEY
try:
    for f in client.scrape(["gymshark"], limit_per_profile=500, max_credits="10"):
        print(f["instagramUsername"], f["instagramVerified"])
except TaskFailed as e:
    print("stopped early:", e.reason)  # partial results were already yielded
```

You can also call each step yourself: `create_task`, `wait`, `iter_results`,
`get_task`, `stop_task`, `list_tasks` / `iter_tasks`.

## Behavior

- **Cost:** 0.01 credits per follower returned, plus profile lookups.
  `limit_per_profile` caps how many rows you ask for but does not cap the
  price. `max_credits` is a best-effort budget. The CLI warns when you leave
  out `-n`.
- **Retries:** 429 and 5xx responses are retried with backoff, and
  `Retry-After` is honored.
- **Task creation is never sent twice.** A creation request costs money, so it
  is only retried after a 429, which means no task was made. If the response is
  lost, the client looks for the `uniqueId` in task history before it tries
  again.
- **Failures:** a `failed` task (for example `credits_error`) yields its
  partial results first, then raises `TaskFailed`.
- **CSV safety:** cells that start with `= + - @` get a leading `'`, so scraped
  names can't run as spreadsheet formulas.
- **Limits from the docs:** 20 active tasks per account, 120 requests per
  minute per operation, a 24-hour task deadline, and results kept for 90 days.

## Tests

```bash
python -m unittest test_datablist_instagram -v
```

The tests run against a local mock built from the documented API behavior. No
request goes to Datablist.

Scraping and storing Instagram users' data may be subject to Instagram's terms
and to privacy laws such as GDPR and CCPA. Make sure your use is allowed.
