"""Client for Datablist's Instagram Followers/Following Scraper (Sources API).

Built from Datablist's public API documentation:
https://platform.datablist.com/docs/sources/tools/instagram-source

Standard library only. Python 3.8+.

    from datablist_instagram import DatablistClient
    client = DatablistClient(api_key="...")          # or set DATABLIST_API_KEY
    for row in client.scrape(["gymshark"], limit_per_profile=500):
        print(row["instagramUsername"])

Cost (per Datablist docs): 0.01 credits per follower/following returned, plus
profile lookups. A result limit is not a price cap; use max_credits for a
best-effort budget.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import random
import sys
import time
import uuid
from typing import Any, Dict, Iterable, Iterator, List, Optional
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

__all__ = ["DatablistClient", "DatablistError", "TaskFailed"]

DEFAULT_BASE_URL = "https://api.datablist.com"
SOURCE_ID = "instagram-source"
ACTIVE = {"queued", "running", "stop_asked"}
TERMINAL = {"completed", "failed", "stopped"}
RETRYABLE_STATUS = {429, 500, 502, 503, 504}

# Column order for CSV export. Unknown extra fields are appended after these.
FOLLOWER_FIELDS = [
    "instagramUserId", "instagramUsername", "instagramProfileUrl",
    "instagramFullName", "instagramPicture", "instagramPrivate",
    "instagramVerified", "followerSourceProfileId",
    "followerSourceProfileUsername", "followerSourceProfileUrl",
]
FOLLOWING_FIELDS = FOLLOWER_FIELDS[:7] + [
    "followingSourceProfileId", "followingSourceProfileUsername",
    "followingSourceProfileUrl",
]


class DatablistError(Exception):
    """An HTTP or network error from the Datablist API."""

    def __init__(self, message: str, status: Optional[int] = None,
                 code: Optional[str] = None, request_id: Optional[str] = None,
                 body: Any = None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.request_id = request_id  # X-Request-ID: keep it for support
        self.body = body


class TaskFailed(DatablistError):
    """The task ended as `failed`. `task` holds the final task object."""

    def __init__(self, task: Dict[str, Any]):
        err = task.get("error") or {}
        super().__init__(
            "task {} failed: {} ({})".format(
                task.get("@id"), err.get("message"), err.get("reason")),
            code=err.get("code"), body=task)
        self.task = task
        self.reason = err.get("reason")  # e.g. "credits_error"
        self.trace_id = err.get("traceId")


class DatablistClient:
    def __init__(self, api_key: Optional[str] = None,
                 base_url: str = DEFAULT_BASE_URL, timeout: float = 60.0,
                 max_retries: int = 5):
        self.api_key = api_key or os.environ.get("DATABLIST_API_KEY")
        if not self.api_key:
            raise ValueError("pass api_key or set DATABLIST_API_KEY")
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.max_retries = max_retries

    # ------------------------------------------------------------------ HTTP

    def _send(self, method: str, path: str, body: Any = None,
              query: Optional[Dict[str, Any]] = None) -> Any:
        """One HTTP request, no retries. Raises DatablistError."""
        url = self.base_url + path
        if query:
            q = {k: v for k, v in query.items() if v is not None}
            if q:
                url += "?" + urlencode(q)
        data = json.dumps(body).encode() if body is not None else None
        req = Request(url, data=data, method=method, headers={
            "X-API-Key": self.api_key,
            "Accept": "application/json",
            "Content-Type": "application/json",
            "User-Agent": "datablist-instagram-client/1.0",
        })
        try:
            with urlopen(req, timeout=self.timeout) as resp:
                raw = resp.read()
                return json.loads(raw) if raw else None
        except HTTPError as e:
            raw = e.read()
            try:
                payload = json.loads(raw) if raw else None
            except ValueError:
                payload = raw.decode(errors="replace")
            code = msg = None
            if isinstance(payload, dict):
                inner = payload.get("error") if isinstance(
                    payload.get("error"), dict) else payload
                code = inner.get("code") or inner.get("type")
                msg = inner.get("message") or inner.get("detail")
            err = DatablistError(
                "HTTP {} {}: {}".format(e.code, code or "", msg or payload),
                status=e.code, code=code,
                request_id=e.headers.get("X-Request-ID"), body=payload)
            err.retry_after = _parse_retry_after(e.headers.get("Retry-After"))
            raise err from None
        except (URLError, TimeoutError, ConnectionError) as e:
            raise DatablistError("network error: {}".format(e)) from None

    def _request(self, method: str, path: str, body: Any = None,
                 query: Optional[Dict[str, Any]] = None) -> Any:
        """Request with retries on 429/5xx/network errors (safe calls only)."""
        attempt = 0
        while True:
            try:
                return self._send(method, path, body, query)
            except DatablistError as e:
                retryable = e.status is None or e.status in RETRYABLE_STATUS
                if not retryable or attempt >= self.max_retries:
                    raise
                time.sleep(_backoff(attempt, getattr(e, "retry_after", None)))
                attempt += 1

    # ------------------------------------------------------------- endpoints

    def get_source(self) -> Dict[str, Any]:
        """The source definition: settings schema, output schema, cost."""
        return self._request("GET", "/v1/sources/" + SOURCE_ID)

    def create_task(self, profiles: Iterable[str], scraping_type: str = "followers",
                    limit_per_profile: Optional[int] = None,
                    unique_id: Optional[str] = None,
                    max_credits: Optional[str] = None) -> Dict[str, Any]:
        """Start a scrape. Returns the task (202 Accepted).

        profiles: usernames, numeric user ID strings or profile URLs.
        unique_id: 1-128 chars of [A-Za-z0-9_-]; must differ from any active
            task. Generated if omitted.
        max_credits: decimal string, best-effort budget (not a hard cap).

        Creation is paid work, so it is never blindly re-sent. A 429 means no
        task was made and is retried. If the response is lost (network error
        or 5xx), task history is checked for the unique_id before trying again.
        """
        profiles = [p.strip() for p in profiles if p and p.strip()]
        if not profiles:
            raise ValueError("at least one profile is required")
        if scraping_type not in ("followers", "following"):
            raise ValueError("scraping_type must be 'followers' or 'following'")
        settings: Dict[str, Any] = {"profiles": profiles, "scrapingType": scraping_type}
        if limit_per_profile is not None:
            if limit_per_profile <= 0:
                raise ValueError("limit_per_profile must be positive")
            settings["limitPerProfile"] = int(limit_per_profile)
        unique_id = unique_id or "ig-{}".format(uuid.uuid4().hex)
        body: Dict[str, Any] = {"sourceId": SOURCE_ID, "uniqueId": unique_id,
                                "settings": settings}
        if max_credits is not None:
            body["maxCredits"] = str(max_credits)

        attempt = 0
        while True:
            try:
                return self._send("POST", "/v1/sources/tasks", body)
            except DatablistError as e:
                if attempt >= self.max_retries:
                    raise
                if e.status == 429:
                    # RateLimitExceeded or ActiveTaskLimitExceeded: not created.
                    time.sleep(_backoff(attempt, getattr(e, "retry_after", None)))
                elif e.status is None or e.status >= 500:
                    # Outcome unknown: the task may exist. Look before resending.
                    time.sleep(_backoff(attempt, None))
                    found = self.find_task_by_unique_id(unique_id)
                    if found:
                        return found
                else:
                    raise
                attempt += 1

    def get_task(self, task_id: str) -> Dict[str, Any]:
        return self._request("GET", "/v1/sources/tasks/" + quote(task_id, safe=""))

    def stop_task(self, task_id: str) -> Dict[str, Any]:
        """Ask a task to stop (asynchronous; safe to repeat). Spent credits
        and already generated results are kept."""
        return self._request(
            "POST", "/v1/sources/tasks/{}/stop".format(quote(task_id, safe="")))

    def list_tasks(self, status: Optional[str] = None, source_id: Optional[str] = SOURCE_ID,
                   limit: int = 50, cursor: Optional[str] = None) -> Dict[str, Any]:
        """One page of task history, newest first: {"tasks": [...], "nextCursor": ...}."""
        return self._request("GET", "/v1/sources/tasks", query={
            "status": status, "sourceId": source_id, "limit": limit, "cursor": cursor})

    def iter_tasks(self, **kwargs: Any) -> Iterator[Dict[str, Any]]:
        cursor = None
        while True:
            page = self.list_tasks(cursor=cursor, **kwargs)
            for task in page.get("tasks", []):
                yield task
            cursor = page.get("nextCursor")
            if not cursor:
                return

    def find_task_by_unique_id(self, unique_id: str, max_pages: int = 3) -> Optional[Dict[str, Any]]:
        """Search recent history (there is no uniqueId filter on the API)."""
        cursor = None
        for _ in range(max_pages):
            page = self.list_tasks(limit=100, cursor=cursor)
            for task in page.get("tasks", []):
                if task.get("uniqueId") == unique_id:
                    return task
            cursor = page.get("nextCursor")
            if not cursor:
                break
        return None

    def wait(self, task_id: str, poll_interval: float = 5.0,
             timeout: Optional[float] = None,
             on_progress=None) -> Dict[str, Any]:
        """Poll until completed/failed/stopped. Returns the final task.

        Does not raise on `failed`: failed and stopped tasks can still hold
        partial results. Check task["status"] / task["error"].
        """
        deadline = time.monotonic() + timeout if timeout else None
        while True:
            task = self.get_task(task_id)
            if on_progress:
                on_progress(task)
            if task.get("status") in TERMINAL:
                return task
            if deadline and time.monotonic() >= deadline:
                raise TimeoutError("task {} still {} after {}s".format(
                    task_id, task.get("status"), timeout))
            time.sleep(poll_interval)

    def iter_results(self, task_id: str, page_size: int = 500) -> Iterator[Dict[str, Any]]:
        """Yield every result object, following nextCursor until null.

        Only call after the task is terminal; earlier calls return 409.
        """
        if not 1 <= page_size <= 1000:
            raise ValueError("page_size must be 1-1000")
        path = "/v1/sources/tasks/{}/results".format(quote(task_id, safe=""))
        cursor, seen = None, set()
        while True:
            page = self._request("GET", path, query={"limit": page_size, "cursor": cursor})
            for row in page.get("results", []):
                yield row
            cursor = page.get("nextCursor")
            if not cursor:
                return
            if cursor in seen:
                raise DatablistError("API repeated a results cursor")
            seen.add(cursor)

    # ----------------------------------------------------------- convenience

    def scrape(self, profiles: Iterable[str], scraping_type: str = "followers",
               limit_per_profile: Optional[int] = None,
               max_credits: Optional[str] = None, poll_interval: float = 5.0,
               timeout: Optional[float] = None, on_progress=None,
               raise_on_failure: bool = True) -> Iterator[Dict[str, Any]]:
        """Create a task, wait for it, and yield its results.

        If the task fails (e.g. reason "credits_error"), partial results are
        yielded first, then TaskFailed is raised unless raise_on_failure=False.
        Interrupting with Ctrl-C asks Datablist to stop the task.
        """
        task = self.create_task(profiles, scraping_type, limit_per_profile,
                                max_credits=max_credits)
        task_id = task["@id"]
        try:
            final = self.wait(task_id, poll_interval, timeout, on_progress)
        except (KeyboardInterrupt, TimeoutError):
            try:
                self.stop_task(task_id)
            finally:
                raise
        for row in self.iter_results(task_id):
            yield row
        if final.get("status") == "failed" and raise_on_failure:
            raise TaskFailed(final)


def _parse_retry_after(value: Optional[str]) -> Optional[float]:
    try:
        seconds = float(value) if value else None
    except ValueError:
        return None
    return seconds if seconds and seconds > 0 else None


def _backoff(attempt: int, retry_after: Optional[float]) -> float:
    if retry_after:
        return retry_after
    return min(60.0, 2 ** attempt) + random.uniform(0, 0.5)


# ------------------------------------------------------------------- CLI

def _write_csv(rows: Iterable[Dict[str, Any]], fh, base_fields: List[str]) -> int:
    rows = list(rows)
    fields = list(base_fields)
    for row in rows:
        for k in row:
            if k not in fields:
                fields.append(k)
    writer = csv.DictWriter(fh, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow({k: _csv_cell(v) for k, v in row.items()})
    return len(rows)


def _csv_cell(value: Any) -> Any:
    if isinstance(value, (dict, list)):
        value = json.dumps(value, ensure_ascii=False)
    # Neutralise spreadsheet formula injection from scraped names.
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@"):
        value = "'" + value
    return value


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(
        prog="datablist_instagram",
        description="Export Instagram followers/following via Datablist's API. "
                    "Reads the key from DATABLIST_API_KEY.")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("scrape", help="create a task, wait, and export results")
    s.add_argument("profiles", nargs="*", help="usernames, numeric IDs or profile URLs")
    s.add_argument("-f", "--file", help="read profiles from a file, one per line")
    s.add_argument("--following", action="store_true", help="scrape following instead of followers")
    s.add_argument("-n", "--limit", type=int, help="max results per profile (recommended)")
    s.add_argument("--max-credits", help="best-effort credit budget, e.g. 25")
    s.add_argument("-o", "--out", help="output file (.csv, .json or .jsonl); default stdout CSV")
    s.add_argument("--poll", type=float, default=5.0, help="seconds between status checks")

    st = sub.add_parser("status", help="show a task")
    st.add_argument("task_id")
    r = sub.add_parser("results", help="export results of a finished task")
    r.add_argument("task_id")
    r.add_argument("-o", "--out")
    r.add_argument("--following", action="store_true", help="CSV column order for following tasks")
    sp = sub.add_parser("stop", help="ask a task to stop")
    sp.add_argument("task_id")
    ls = sub.add_parser("list", help="recent Instagram tasks")
    ls.add_argument("--status", choices=sorted(ACTIVE | TERMINAL))
    sub.add_parser("source", help="print the source definition (schemas, cost)")

    args = p.parse_args(argv)
    try:
        client = DatablistClient()
    except ValueError as e:
        p.error(str(e))

    try:
        if args.cmd == "scrape":
            profiles = list(args.profiles)
            if args.file:
                with open(args.file, encoding="utf-8") as fh:
                    profiles += [ln.strip() for ln in fh if ln.strip() and not ln.startswith("#")]
            if not profiles:
                p.error("give at least one profile or --file")
            if args.limit is None:
                print("warning: no --limit; large accounts can use many credits",
                      file=sys.stderr)

            def progress(task):
                print("\r{:<10} results={} credits={}".format(
                    task.get("status"), task.get("progress", {}).get("results"),
                    task.get("credits", {}).get("used")), end="", file=sys.stderr)

            kind = "following" if args.following else "followers"
            failure = None
            rows: List[Dict[str, Any]] = []
            try:
                for row in client.scrape(profiles, kind, args.limit, args.max_credits,
                                         args.poll, on_progress=progress):
                    rows.append(row)
            except TaskFailed as e:
                failure = e
            print(file=sys.stderr)
            n = _export(rows, args.out, FOLLOWING_FIELDS if args.following else FOLLOWER_FIELDS)
            print("exported {} rows".format(n), file=sys.stderr)
            if failure:
                print("task failed: {} (partial results exported)".format(failure),
                      file=sys.stderr)
                return 2
        elif args.cmd == "status":
            print(json.dumps(client.get_task(args.task_id), indent=2))
        elif args.cmd == "results":
            fields = FOLLOWING_FIELDS if args.following else FOLLOWER_FIELDS
            n = _export(client.iter_results(args.task_id), args.out, fields)
            print("exported {} rows".format(n), file=sys.stderr)
        elif args.cmd == "stop":
            print(json.dumps(client.stop_task(args.task_id), indent=2))
        elif args.cmd == "list":
            for t in client.iter_tasks(status=args.status):
                print("{}  {:<10} results={:<8} credits={:<8} {}".format(
                    t.get("@id"), t.get("status"), t.get("progress", {}).get("results"),
                    t.get("credits", {}).get("used"), t.get("createdAt")))
        elif args.cmd == "source":
            print(json.dumps(client.get_source(), indent=2))
    except KeyboardInterrupt:
        print("\ninterrupted; stop requested for the running task", file=sys.stderr)
        return 130
    except DatablistError as e:
        extra = " (X-Request-ID {})".format(e.request_id) if e.request_id else ""
        print("error: {}{}".format(e, extra), file=sys.stderr)
        return 1
    return 0


def _export(rows: Iterable[Dict[str, Any]], out: Optional[str], fields: List[str]) -> int:
    if not out:
        return _write_csv(rows, sys.stdout, fields)
    with open(out, "w", newline="", encoding="utf-8") as fh:
        if out.endswith(".jsonl"):
            n = 0
            for row in rows:
                fh.write(json.dumps(row, ensure_ascii=False) + "\n")
                n += 1
            return n
        if out.endswith(".json"):
            rows = list(rows)
            json.dump(rows, fh, ensure_ascii=False, indent=2)
            return len(rows)
        return _write_csv(rows, fh, fields)


if __name__ == "__main__":
    sys.exit(main())
