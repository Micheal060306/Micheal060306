"""Tests against a local mock of the documented Datablist Sources API.

Run: python -m unittest test_datablist_instagram -v
"""

import io
import json
import os
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

import datablist_instagram as dbi

KEY = "test-key"
TASK_ID = "0123456789abcdef0123456789abcdef"


def row(i, source="example_profile"):
    return {
        "instagramUserId": str(1000 + i), "instagramUsername": "user{}".format(i),
        "instagramProfileUrl": "https://www.instagram.com/user{}/".format(i),
        "instagramFullName": "=HYPERLINK(\"x\")" if i == 0 else "User {}".format(i),
        "instagramPicture": "https://example.com/{}.jpg".format(i),
        "instagramPrivate": False, "instagramVerified": i % 2 == 0,
        "followerSourceProfileId": "1", "followerSourceProfileUsername": source,
        "followerSourceProfileUrl": "https://www.instagram.com/{}/".format(source),
    }


class MockState:
    def __init__(self):
        self.reset()

    def reset(self):
        self.created = []
        self.polls_before_done = 2
        self.polls = 0
        self.final_status = "completed"
        self.rows = [row(i) for i in range(7)]
        self.rate_limit_creates = 0
        self.drop_create_response = False
        self.stopped = False
        self.requests = []


STATE = MockState()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, code, body, headers=None):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("X-Request-ID", "req-123")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _task(self, status):
        return {
            "@id": TASK_ID, "@type": "SourceTask",
            "uniqueId": STATE.created[-1]["uniqueId"] if STATE.created else "x",
            "status": status, "createdAt": "2026-12-18T00:00:00Z",
            "startedAt": None, "finishedAt": None,
            "progress": {"results": len(STATE.rows) if status in dbi.TERMINAL else 0},
            "credits": {"used": "0.07", "max": None},
            "links": {"self": "/v1/sources/tasks/" + TASK_ID,
                      "results": "/v1/sources/tasks/{}/results".format(TASK_ID)},
            "kind": "source", "sourceId": "instagram-source",
            "error": ({"reason": "credits_error", "code": "InsufficientCredits",
                       "message": "out of credits", "traceId": "t1"}
                      if status == "failed" else None),
        }

    def _auth(self):
        if self.headers.get("X-API-Key") != KEY:
            self._json(401, {"error": {"code": "Unauthorized", "message": "bad key"}})
            return False
        return True

    def do_GET(self):
        STATE.requests.append(("GET", self.path))
        if not self._auth():
            return
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if u.path == "/v1/sources/tasks":
            tasks = [self._task("running")] if STATE.created else []
            return self._json(200, {"tasks": tasks, "nextCursor": None})
        if u.path == "/v1/sources/tasks/" + TASK_ID:
            STATE.polls += 1
            done = STATE.polls > STATE.polls_before_done
            return self._json(200, self._task(STATE.final_status if done else "running"))
        if u.path == "/v1/sources/tasks/{}/results".format(TASK_ID):
            if STATE.polls <= STATE.polls_before_done:
                return self._json(409, {"error": {"code": "TaskNotFinished", "message": "wait"}})
            limit = int(q.get("limit", ["500"])[0])
            start = int(q.get("cursor", ["0"])[0])
            chunk = STATE.rows[start:start + limit]
            nxt = start + limit
            return self._json(200, {"taskId": TASK_ID, "results": chunk,
                                    "nextCursor": str(nxt) if nxt < len(STATE.rows) else None})
        self._json(404, {"error": {"code": "NotFound", "message": u.path}})

    def do_POST(self):
        STATE.requests.append(("POST", self.path))
        if not self._auth():
            return
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"null")
        if self.path == "/v1/sources/tasks":
            if STATE.rate_limit_creates > 0:
                STATE.rate_limit_creates -= 1
                return self._json(429, {"error": {"code": "RateLimitExceeded", "message": "slow"}},
                                  {"Retry-After": "0.01"})
            STATE.created.append(body)
            if STATE.drop_create_response:
                STATE.drop_create_response = False
                return self._json(502, {"error": {"code": "BadGateway", "message": "lost"}})
            return self._json(202, self._task("queued"))
        if self.path == "/v1/sources/tasks/{}/stop".format(TASK_ID):
            STATE.stopped = True
            return self._json(202, self._task("stop_asked"))
        self._json(404, {"error": {"code": "NotFound", "message": self.path}})


class ClientTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.base = "http://127.0.0.1:{}".format(cls.server.server_address[1])
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        dbi._backoff = lambda attempt, ra: 0.01  # keep tests fast

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()

    def setUp(self):
        STATE.reset()
        self.client = dbi.DatablistClient(KEY, base_url=self.base)

    def test_scrape_end_to_end_with_paging(self):
        rows = list(self.client.scrape(["@example_profile", "another"], limit_per_profile=100,
                                       poll_interval=0.01))
        self.assertEqual(len(rows), 7)
        sent = STATE.created[0]
        self.assertEqual(sent["sourceId"], "instagram-source")
        self.assertEqual(sent["settings"], {"profiles": ["@example_profile", "another"],
                                            "scrapingType": "followers", "limitPerProfile": 100})
        self.assertRegex(sent["uniqueId"], r"^[A-Za-z0-9_-]{1,128}$")

    def test_results_page_size_follows_cursor(self):
        STATE.polls = 99
        rows = list(self.client.iter_results(TASK_ID, page_size=3))
        self.assertEqual([r["instagramUserId"] for r in rows], [str(1000 + i) for i in range(7)])
        pages = [p for m, p in STATE.requests if "/results" in p]
        self.assertEqual(len(pages), 3)

    def test_create_retries_on_429(self):
        STATE.rate_limit_creates = 2
        task = self.client.create_task(["a"])
        self.assertEqual(task["@id"], TASK_ID)
        self.assertEqual(len(STATE.created), 1)

    def test_lost_create_response_is_not_resent(self):
        STATE.drop_create_response = True
        task = self.client.create_task(["a"], unique_id="my-run-1")
        self.assertEqual(task["uniqueId"], "my-run-1")
        self.assertEqual(len(STATE.created), 1, "paid task must not be created twice")

    def test_failed_task_yields_partial_then_raises(self):
        STATE.final_status = "failed"
        got = []
        with self.assertRaises(dbi.TaskFailed) as ctx:
            for r in self.client.scrape(["a"], poll_interval=0.01):
                got.append(r)
        self.assertEqual(len(got), 7)
        self.assertEqual(ctx.exception.reason, "credits_error")

    def test_auth_error_has_request_id(self):
        bad = dbi.DatablistClient("wrong", base_url=self.base)
        with self.assertRaises(dbi.DatablistError) as ctx:
            bad.get_task(TASK_ID)
        self.assertEqual(ctx.exception.status, 401)
        self.assertEqual(ctx.exception.request_id, "req-123")

    def test_stop(self):
        self.assertEqual(self.client.stop_task(TASK_ID)["status"], "stop_asked")
        self.assertTrue(STATE.stopped)

    def test_validation(self):
        with self.assertRaises(ValueError):
            self.client.create_task([])
        with self.assertRaises(ValueError):
            self.client.create_task(["a"], scraping_type="likes")
        with self.assertRaises(ValueError):
            self.client.create_task(["a"], limit_per_profile=0)

    def test_cli_csv_export_escapes_formulas(self):
        os.environ["DATABLIST_API_KEY"] = KEY
        orig = dbi.DEFAULT_BASE_URL
        dbi.DatablistClient.__init__.__defaults__ = (None, self.base, 60.0, 5)
        try:
            with tempfile.TemporaryDirectory() as d:
                out = os.path.join(d, "f.csv")
                code = dbi.main(["scrape", "example_profile", "-n", "10", "--poll", "0.01",
                                 "-o", out])
                self.assertEqual(code, 0)
                with io.open(out, encoding="utf-8") as fh:
                    text = fh.read()
        finally:
            dbi.DatablistClient.__init__.__defaults__ = (None, orig, 60.0, 5)
        lines = text.splitlines()
        self.assertTrue(lines[0].startswith("instagramUserId,instagramUsername"))
        self.assertEqual(len(lines), 8)
        self.assertIn("'=HYPERLINK", text)


if __name__ == "__main__":
    unittest.main()
