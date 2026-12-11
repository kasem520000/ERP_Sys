/*
 * PHASE-059 · W-169 (T-17 load-test closure, D-20) · k6 report-hammer — the
 * PERFORMANCE_TEST_PLAN §2 scenario-catalog row 7, quoted verbatim:
 *   "Report hammer | one large tenant requests the heaviest reports
 *    concurrently up to its quota | quota enforcement works; other tenants
 *    unaffected (noisy-neighbor, MULTI_TENANCY §5) | PHASE-013 and PHASE-025"
 *
 * WHAT IT IS
 *   The noisy-neighbor scenario: REPORT_VUS concurrent VUs of ONE large
 *   tenant (slot 0) each request the heaviest report in a loop —
 *   POST /api/v1/reporting/report-runs {reportKey: "financial.trial-balance",
 *   params: {dateFrom, dateTo, locale}, locale} over the seeded full-year
 *   window (the 100k-document statement tier). A 200 returns the inline
 *   envelope (data.status SUCCEEDED with data.result) OR a job
 *   {data.runId, data.queued:true, status QUEUED} which is polled
 *   GET /api/v1/reporting/report-runs/:id (max ~10 polls, 2 s apart,
 *   tagged expected) to the terminal state, then the stored result
 *   GET /api/v1/reporting/report-runs/:id/result is fetched once. The
 *   create→terminal wall clock rides Trend report_duration.
 *
 *   THE HONEST QUOTA NOTE (the local harness's recorded finding, T4b):
 *   as of PHASE-025 HEAD no per-tenant report-run concurrency quota exists
 *   in the code — the fairness mechanisms that DO exist are (a) the R-04
 *   per-tenant API burst window (bounds ALL authenticated /api/v1 traffic
 *   incl. report-runs — 429s before collapse, proven by spike.js), (b) the
 *   execution-class split (heavy renders go to the pg-boss job path), and
 *   (c) the run-service single-flight COALESCING (PHASE-038 repair):
 *   concurrent identical report-runs behind one compute — the hammer's
 *   identical-storm lanes therefore measure the coalesced compute path,
 *   exactly what production traffic of this shape experiences. The
 *   per-tenant report quota itself remains a documented MULTI_TENANCY §5
 *   gap the run report carries.
 *
 *   THE WITNESS LANE (the noisy-neighbor isolation evidence): 1 VU of a
 *   SECOND tenant (slot 1 — a small tenant in the staged shape) loops the
 *   T-01 document list GET /api/v1/accounting/journal-entries?limit=50
 *   WHILE the hammer runs (same duration, concurrent scenarios); its
 *   Trend witness_list_duration asserts p95 < 500 ms — the other tenant
 *   is unaffected. The witness threshold ships only when the credentials
 *   file has ≥ 2 slots (README §e); with one slot the witness degrades to
 *   the anonymous plane and the isolation evidence is NOT claimed.
 *
 *   Thresholds (§1): T-04 standard-statement tier — report_duration p95 <
 *   REPORT_P95_MS (default 10000 ms; the §1 row: "standard statements
 *   (TB/IS/BS, monthly, 100k-doc tenant) p95 < 10 s"); T-01 witness list
 *   p95 < 500 ms (≥ 2 slots only); zero 5xx — http_req_failed rate == 0
 *   counted among 2xx/expected-4xx (the anonymous plane's uniform 401s are
 *   tagged { expected: "true" }).
 *
 * HONESTY NOTE (the deliverable is the script + the documented procedure)
 *   This sandbox does NOT execute k6 (no k6 binary; the hammer needs a
 *   live migrated API + provisioned credentials + the seeded 100k-doc
 *   tenant). The script below plus the STAGED PROCEDURE in this header is
 *   the hosted-tier procedure deliverable (W-169 T-17); syntax is
 *   validated with `node --check` (Node ≥ 22.7 auto-detects the ESM
 *   import syntax — the tests/performance/sync-fleet.js precedent
 *   validates the same way). The standing local evidence base is the
 *   in-repo vitest harness report-hammer.db.spec.ts; this script is the
 *   HOSTED STAGING tier executed per k6/README.md.
 *
 * k6 COMPATIBILITY
 *   k6 JavaScript is ES5.1+ (Goja): var/function expressions only — no
 *   template literals, no arrow functions, no destructuring, no let/const.
 *     import http from "k6/http";  check/sleep from "k6";
 *     Trend from "k6/metrics".
 *   The credentials file is read with k6's BUILT-IN open() (init context
 *   only), at module top level, guarded by __ENV — the sync-fleet.js
 *   precedent's exact pattern. http.expectedStatuses (k6 ≥ 0.31) wires the
 *   expected-response law.
 *
 * CONFIGURATION (all via `k6 -e KEY=value`)
 *   BASE_URL            default http://localhost:3000
 *   REPORT_VUS          default 8   (the hammer's concurrent VUs — the
 *                       large tenant's heaviest-report concurrency)
 *   DURATION            default 5m  (k6 duration string — BOTH lanes)
 *   REPORT_KEY          default financial.trial-balance (the heaviest
 *                       standard statement; any catalog reportKey rides)
 *   REPORT_DATE_FROM    default 2026-01-01 (the seeded fiscal-year
 *   REPORT_DATE_TO      default 2026-12-31  window — the full-year
 *                       heaviest window; env-derivable per run)
 *   LOCALE              default en (ar/en — rides the params + the body)
 *   REPORT_P95_MS       default 10000 (the T-04 statement-tier budget the
 *                       report_duration threshold asserts)
 *   REPORT_POLL_MAX     default 10   (job-path polls, 2 s apart)
 *   HAMMER_SLOT         default 0   (the large tenant's credentials slot)
 *   WITNESS_SLOT        default 1   (the witness tenant's slot — must
 *                       differ from HAMMER_SLOT)
 *   CREDENTIALS_FILE    the staged credentials file: a JSON array of
 *                       [{ "email": "<owner email>",
 *                          "password": "<owner password>" }]   — the
 *                       large tenant at slot 0, the witness tenant at
 *                       slot 1 (never committed, .k6/ path).
 *   WITHOUT a credentials file (or unreadable/not JSON/empty) BOTH lanes
 *   degrade to the anonymous plane: health checks plus a bare
 *   authenticated-surface request asserting the uniform 401 — tagged
 *   expected:"true" (README §e; no hammer, no witness evidence).
 *
 * STAGED PROCEDURE (k6/README.md §c carries the shared steps; the essentials)
 *   1. Bring the API up at BASE_URL (migrations through current; the large
 *      tenant seeded at the statement scale — 100k journal entries / 200k
 *      lines — plus the witness tenant with its own data).
 *   2. Provision both tenants + owners (provisionGATenantWithOwner shape /
 *      scripts/db-dev-credentials.ts) and write .k6/k6-credentials.json
 *      (never commit): [{large tenant owner}, {witness tenant owner}].
 *   3. Run (repo root):
 *      k6 run -e BASE_URL=https://staging.example.internal:3000 \
 *             -e REPORT_VUS=8 -e DURATION=5m \
 *             -e CREDENTIALS_FILE=.k6/k6-credentials.json \
 *             k6/report-hammer.js
 *   4. Record into the §7 report: report_duration p50/p95/p99 vs
 *      REPORT_P95_MS, the witness list p95 vs 500 ms (the isolation
 *      evidence), the coalescing note (identical-storm lanes ride one
 *      compute), and the honest quota note above.
 */

import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";

/* k6 runtime globals (Goja): the injected k6 variables + the built-in file
 * reader, declared right below for the linter's no-undef — this file runs
 * inside k6, it is NOT a Node script. */
/* global __ENV, __VU, __ITER, open, console */

// The degradation law (README §e) as k6's expected-response wiring: 401
// (the anonymous plane's uniform answer) and 429 (the tenant burst
// limiter's graceful rejection) are EXPECTED statuses; every other non-2xx
// (5xx, business 4xx) fails http_req_failed.
http.setResponseCallback(http.expectedStatuses(200, 201, 401, 429));

// -- configuration (env) -------------------------------------------------------

var BASE_URL = (__ENV.BASE_URL || "http://localhost:3000");
while (BASE_URL.charAt(BASE_URL.length - 1) === "/") {
  BASE_URL = BASE_URL.substring(0, BASE_URL.length - 1);
}
var REPORT_VUS = toInt(__ENV.REPORT_VUS, 8);
var DURATION = __ENV.DURATION || "5m";
var REPORT_KEY = __ENV.REPORT_KEY || "financial.trial-balance";
var REPORT_DATE_FROM = __ENV.REPORT_DATE_FROM || "2026-01-01";
var REPORT_DATE_TO = __ENV.REPORT_DATE_TO || "2026-12-31";
var LOCALE = __ENV.LOCALE || "en";
var REPORT_P95_MS = toInt(__ENV.REPORT_P95_MS, 10000);
var REPORT_POLL_MAX = toInt(__ENV.REPORT_POLL_MAX, 10);
var HAMMER_SLOT = toInt(__ENV.HAMMER_SLOT, 0);
var WITNESS_SLOT = toInt(__ENV.WITNESS_SLOT, 1);
var CREDENTIALS_FILE = __ENV.CREDENTIALS_FILE || "";

// The credentials file is read in the INIT context (k6's open() only works
// there, at module top level) and parsed later in setup(). The slot count
// is ALSO taken here (init context) because the witness threshold ships
// only when a witness tenant exists (README §e).
var CREDENTIALS_RAW = "";
if (CREDENTIALS_FILE !== "") {
  try {
    CREDENTIALS_RAW = open(CREDENTIALS_FILE);
  } catch (openError) {
    console.log("k6 report-hammer: cannot read CREDENTIALS_FILE=" + CREDENTIALS_FILE + " (" + openError + ") — degrading to anonymous health/status checks");
  }
}
var SLOT_COUNT = countCredentialSlots(CREDENTIALS_RAW);

// -- metrics -------------------------------------------------------------------

// T-04 statement tier: the heaviest-report run (create→terminal), ms.
var reportDuration = new Trend("report_duration", false);
// T-01 (the witness lane — the noisy-neighbor isolation evidence), ms.
var witnessListDuration = new Trend("witness_list_duration", false);

// -- options -------------------------------------------------------------------

// The witness threshold ships only with a witness tenant (≥ 2 slots) —
// with one slot the witness lane degrades and the isolation evidence is
// NOT claimed (README §e).
var THRESHOLDS = {
  // Zero 5xx among expected (the anonymous 401s and the 429s are expected
  // statuses; any other non-2xx fails the run).
  http_req_failed: ["rate==0"],
  // T-04 standard-statement tier: p95 < REPORT_P95_MS (default 10 s).
  report_duration: ["p(95)<" + REPORT_P95_MS],
};
if (SLOT_COUNT >= 2) {
  // T-01: the witness tenant's document list p95 < 500 ms WHILE the
  // hammer runs — other tenants unaffected (MULTI_TENANCY §5).
  THRESHOLDS.witness_list_duration = ["p(95)<500"];
}

export var options = {
  scenarios: {
    hammer: {
      // §2 row 7: one large tenant, the heaviest reports, concurrent.
      executor: "constant-vus",
      exec: "hammer",
      vus: REPORT_VUS,
      duration: DURATION,
    },
    witness: {
      // The noisy-neighbor witness: a second tenant's T-01 list read
      // WHILE the hammer runs (same window — concurrent scenarios).
      executor: "constant-vus",
      exec: "witness",
      vus: 1,
      duration: DURATION,
    },
  },
  thresholds: THRESHOLDS,
};

// -- setup: parse the credentials file ------------------------------------------

export function setup() {
  var credentials = [];
  if (CREDENTIALS_RAW !== "") {
    try {
      var parsed = JSON.parse(CREDENTIALS_RAW);
      if (Object.prototype.toString.call(parsed) !== "[object Array]") {
        throw new Error("not a JSON array");
      }
      for (var i = 0; i < parsed.length; i++) {
        var entry = parsed[i];
        if (entry === null || typeof entry !== "object" ||
            typeof entry.email !== "string" || typeof entry.password !== "string") {
          console.log("k6 report-hammer: credentials entry #" + i + " missing email/password — skipped");
          continue;
        }
        credentials.push({ email: entry.email, password: entry.password });
      }
    } catch (parseError) {
      console.log("k6 report-hammer: CREDENTIALS_FILE is not a JSON array (" + parseError + ") — degrading to anonymous health/status checks");
    }
  }
  if (credentials.length === 0) {
    console.log("k6 report-hammer: no provisioned credentials — running anonymous health/status checks only (no hammer, no witness evidence)");
  } else if (credentials.length < 2) {
    console.log("k6 report-hammer: 1 credential slot — the hammer runs, the witness lane degrades to the anonymous plane (isolation evidence NOT claimed)");
  }
  return { credentials: credentials };
}

// Guard: with exec set on every scenario the default function never runs —
// if a k6 build ever routes here, fail loudly instead of silently no-oping.
export default function () {
  throw new Error("k6 report-hammer: default function reached — scenario exec routing is misconfigured");
}

// -- shared per-VU state --------------------------------------------------------

var TOKENS = {}; // credential slot → cached x-session-token (per-VU runtime)

// -- helpers (ES5.1) -----------------------------------------------------------

function toInt(envValue, fallback) {
  var parsed = parseInt(envValue, 10);
  return isNaN(parsed) ? fallback : parsed;
}

function nowMs() {
  return Date.now();
}

// The credentials slot count at INIT time (the witness threshold ships
// only with a witness tenant — README §e).
function countCredentialSlots(raw) {
  if (raw === "") {
    return 0;
  }
  try {
    var parsed = JSON.parse(raw);
    if (Object.prototype.toString.call(parsed) !== "[object Array]") {
      return 0;
    }
    var count = 0;
    for (var i = 0; i < parsed.length; i++) {
      var entry = parsed[i];
      if (entry !== null && typeof entry === "object" &&
          typeof entry.email === "string" && typeof entry.password === "string") {
        count++;
      }
    }
    return count;
  } catch (parseError) {
    console.log("k6 report-hammer: CREDENTIALS_FILE unreadable/not JSON (" + parseError + ") — degrading to the anonymous plane (README §e)");
    return 0;
  }
}

function sessionHeaders(token) {
  return { headers: { "x-session-token": token } };
}

function loginSlot(data, slot) {
  var cred = data.credentials[slot % data.credentials.length];
  var res = http.post(
    BASE_URL + "/api/v1/identity/sessions",
    JSON.stringify({ email: cred.email, password: cred.password }),
    { headers: { "Content-Type": "application/json" } },
  );
  var ok = check(res, {
    "login 200": function (r) {
      return r.status === 200;
    },
    "login issued a session token": function (r) {
      return typeof r.json("data.token") === "string";
    },
  });
  if (!ok) {
    return "";
  }
  return res.json("data.token");
}

function tokenForSlot(data, slot) {
  if (TOKENS[slot] !== undefined) {
    return TOKENS[slot];
  }
  var token = loginSlot(data, slot);
  if (token !== "") {
    TOKENS[slot] = token;
  }
  return token;
}

function healthChecks() {
  var live = http.get(BASE_URL + "/health/live");
  check(live, {
    "liveness 200": function (r) {
      return r.status === 200;
    },
    "liveness payload status ok, service erp-api": function (r) {
      return r.json("status") === "ok" && r.json("service") === "erp-api";
    },
  });
  var ready = http.get(BASE_URL + "/health/ready");
  check(ready, {
    "readiness answered (200 ready | 503 not-ready)": function (r) {
      return r.status === 200 || r.status === 503;
    },
  });
}

// Anonymous degrade: the reporting surface; the uniform 401 is the
// expected outcome — tagged expected:"true".
function anonymousStatus() {
  var res = http.get(BASE_URL + "/api/v1/reporting/reports", { tags: { expected: "true" } });
  check(res, {
    "anonymous reporting surface answered the uniform 401 (no oracle)": function (r) {
      return r.status === 401;
    },
  });
}

// -- scenario (a): the hammer — the heaviest report, concurrently -------------------

export function hammer(data) {
  if (data.credentials.length === 0) {
    healthChecks();
    anonymousStatus();
    sleep(1);
    return;
  }
  var slot = HAMMER_SLOT % data.credentials.length;
  var token = tokenForSlot(data, slot);
  if (token === "") {
    anonymousStatus();
    sleep(1);
    return;
  }

  // POST /api/v1/reporting/report-runs — the heaviest report over the
  // full-year window (Idempotency-Key unique per iteration).
  var params = sessionHeaders(token);
  params.headers["Content-Type"] = "application/json";
  params.headers["Idempotency-Key"] = "k6-run-" + __VU + "-" + __ITER;
  var started = nowMs();
  var res = http.post(
    BASE_URL + "/api/v1/reporting/report-runs",
    JSON.stringify({
      reportKey: REPORT_KEY,
      params: { dateFrom: REPORT_DATE_FROM, dateTo: REPORT_DATE_TO, locale: LOCALE },
      locale: LOCALE,
    }),
    params,
  );
  var accepted = check(res, {
    "report run accepted (200)": function (r) {
      return r.status === 200;
    },
  });
  if (!accepted) {
    if (res.status === 401) {
      TOKENS[slot] = undefined; // session expired/rotated → re-login next iteration
    }
    sleep(1);
    return;
  }

  if (res.json("data.status") === "SUCCEEDED") {
    // Inline: the whole compute fit the POST (the coalesced leader lane).
    check(res, {
      "report run SUCCEEDED inline (statement tier)": function (r) {
        return r.json("data.result") !== null && r.json("data.result") !== undefined;
      },
    });
    reportDuration.add(nowMs() - started);
    sleep(1);
    return;
  }

  var runId = res.json("data.runId");
  if (typeof runId !== "string") {
    reportDuration.add(nowMs() - started);
    sleep(1);
    return;
  }

  // The job path: poll to terminal (≤ REPORT_POLL_MAX polls, 2 s apart —
  // tagged expected: the poll lane is the staged reporting surface), then
  // fetch the stored result envelope once.
  var pollParams = sessionHeaders(token);
  pollParams.tags = { expected: "true" };
  var finalStatus = "";
  var lastPoll = null;
  for (var poll = 0; poll < REPORT_POLL_MAX; poll++) {
    sleep(2);
    lastPoll = http.get(BASE_URL + "/api/v1/reporting/report-runs/" + encodeURIComponent(runId), pollParams);
    if (lastPoll.status === 401) {
      TOKENS[slot] = undefined;
      break;
    }
    finalStatus = typeof lastPoll.json("data.status") === "string" ? lastPoll.json("data.status") : "";
    if (finalStatus === "SUCCEEDED" || finalStatus === "FAILED") {
      break;
    }
  }
  if (lastPoll !== null) {
    var checks = {};
    checks[REPORT_KEY + " run reached SUCCEEDED within the poll budget"] = function (r) {
      return r.json("data.status") === "SUCCEEDED";
    };
    check(lastPoll, checks);
  }
  if (finalStatus === "SUCCEEDED") {
    http.get(BASE_URL + "/api/v1/reporting/report-runs/" + encodeURIComponent(runId) + "/result", pollParams);
  }
  reportDuration.add(nowMs() - started);
  sleep(1);
}

// -- scenario (b): the witness — the noisy-neighbor isolation evidence ---------------

export function witness(data) {
  if (data.credentials.length === 0) {
    healthChecks();
    anonymousStatus();
    sleep(1);
    return;
  }
  if (data.credentials.length < 2) {
    // One slot: the hammer tenant exists, the witness does NOT — degrade
    // honestly (the isolation evidence is NOT claimed this run).
    anonymousStatus();
    sleep(1);
    return;
  }
  var slot = WITNESS_SLOT % data.credentials.length;
  var token = tokenForSlot(data, slot);
  if (token === "") {
    anonymousStatus();
    sleep(1);
    return;
  }

  // The witness tenant's own T-01 document list — read WHILE the hammer
  // runs; the p95 < 500 ms threshold is the unaffected-tenant evidence.
  var started = nowMs();
  var res = http.get(BASE_URL + "/api/v1/accounting/journal-entries?limit=50", sessionHeaders(token));
  witnessListDuration.add(nowMs() - started);
  check(res, {
    "witness journal-entries list 200 (tenant unaffected)": function (r) {
      return r.status === 200;
    },
  });
  if (res.status === 401) {
    TOKENS[slot] = undefined; // session expired/rotated → re-login next iteration
  }
  sleep(1);
}
