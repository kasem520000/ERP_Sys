/*
 * PHASE-059 · W-169 (T-17 load-test closure, D-20) · k6 soak — the
 * PERFORMANCE_TEST_PLAN §2 scenario-catalog row 4, quoted verbatim:
 *   "Soak | 12 h steady mid-load + nightly job noise (reconciliation,
 *    exports) on staging | no memory drift; no queue runaway; error budget
 *    intact | staging, pre-MVP and pre-GA"
 *
 * WHAT IT IS
 *   The 12 h steady mid-load soak against one seeded mid tenant
 *   (SOAK_SLOT's credential): a constant-arrival-rate executor at
 *   SOAK_RATE iterations/s for SOAK_DURATION (default 20/s, 12 h — both
 *   env-overridable so staging can shorten smoke-shaped runs), each
 *   iteration walking the mixed read plane:
 *     - GET /api/v1/accounting/journal-entries?limit=50   (the T-01 list)
 *     - GET /api/v1/identity/sessions/current             (the shell's
 *       introspection substrate)
 *     - GET /api/v1/reporting/reports                     (the report
 *       catalog — the navigation/command-menu read)
 *   a Trend for each. Sessions ride the `x-session-token` header (login
 *   POST /api/v1/identity/sessions once per VU, cached; a 401 invalidates
 *   the cached token and the next iteration re-logins — a 12 h run may
 *   cross the session lifetime).
 *
 *   NIGHTLY-JOB NOISE (the §2 row's second arm — documented, not driven):
 *   the nightly sweeps (reconciliation, exports, the sync feed-health +
 *   inbox-retention jobs) are SERVER-SIDE pg-boss jobs — this script does
 *   NOT fire them. The staging procedure LEAVES THEM ENABLED during the
 *   soak (that is the point of the noise) and watches queue depth +
 *   process heap externally per the runbook: pg-boss depth stays within
 *   drain capacity (no dead-letter growth attributable to load — §4),
 *   last-third heap mean within first-third mean + 15% (the local
 *   soak-shaped harness's documented tolerance), the 5xx count from THIS
 *   script stays inside the error budget.
 *
 *   Thresholds (§1): zero 5xx — http_req_failed rate < 0.001 counted among
 *   2xx/expected-4xx (the anonymous plane's uniform 401s are tagged
 *   { expected: "true" }); T-01 list p95 < 500 ms and the read-plane
 *   sanity bounds (sessions/current + the reports catalog) at mid-load.
 *   "No memory drift; no queue runaway" are the runbook's external
 *   readings recorded into the §7 report row (this script's request-plane
 *   numbers are the error-budget leg).
 *
 * HONESTY NOTE (the deliverable is the script + the documented procedure)
 *   This sandbox does NOT execute k6 (no k6 binary; the 12 h staging run
 *   needs a live migrated API + a provisioned credential). The script
 *   below plus the STAGED PROCEDURE in this header is the hosted-tier
 *   procedure deliverable (W-169 T-17); syntax is validated with
 *   `node --check` (Node ≥ 22.7 auto-detects the ESM import syntax — the
 *   tests/performance/sync-fleet.js precedent validates the same way).
 *   THE 12 h STAGING SOAK IS THE INFRA-GATED OBLIGATION; the standing
 *   local evidence base is the in-repo vitest harness soak-shaped.db.spec
 *   (compressed window, heap + queue-depth sampling); this script is the
 *   HOSTED STAGING tier executed per k6/README.md.
 *
 * k6 COMPATIBILITY
 *   k6 JavaScript is ES5.1+ (Goja): var/function expressions only — no
 *   template literals, no arrow functions, no destructuring, no let/const.
 *     import http from "k6/http";  check/sleep from "k6";
 *     Trend from "k6/metrics".
 *   The credentials file is read with k6's BUILT-IN open() (init context
 *   only), at module top level, guarded by __ENV — the sync-fleet.js
 *   precedent's exact pattern.
 *
 * CONFIGURATION (all via `k6 -e KEY=value`)
 *   BASE_URL           default http://localhost:3000
 *   SOAK_RATE          default 20  (iterations per second — the steady
 *                      mid-load; the whole iteration = the 3-call read
 *                      plane below)
 *   SOAK_DURATION      default 12h (k6 duration string — §2 row 4; shrink
 *                      for smoke-shaped staging rehearsals)
 *   SOAK_VUS           default 30  (pre-allocated VUs — ≈ rate × the
 *                      iteration wall clock + headroom)
 *   SOAK_MAX_VUS       default 120 (the ceiling for stragglers)
 *   SOAK_SLOT          default 0   (the credentials-file slot of the
 *                      seeded mid tenant to soak)
 *   CREDENTIALS_FILE / LOGIN_EMAIL+LOGIN_PASSWORD
 *                      the staged credentials (same shapes as
 *                      smoke-core.js; the file is a JSON array of
 *                      [{ "email": "...", "password": "..." }] under the
 *                      staged .k6/ path, never committed).
 *   WITHOUT credentials (or unreadable/not JSON/empty) the run degrades
 *   to the anonymous plane: health checks plus a bare authenticated-
 *   surface request asserting the uniform 401 — tagged expected:"true"
 *   (README §e, the degradation law). A degraded "soak" evidences
 *   server-up only; the gate needs the provisioned run.
 *
 * STAGED PROCEDURE (k6/README.md §c carries the shared steps; the essentials)
 *   1. Bring the API up at BASE_URL (migrations through current; the soak
 *      tenant ACTIVE, its volume seeded at the mid tier ≈10k documents).
 *   2. Provision the mid tenant + owner (provisionGATenantWithOwner shape /
 *      scripts/db-dev-credentials.ts) and seed its master data basics +
 *      CoA (seedMasterDataBasics + the FY periods).
 *   3. Write .k6/k6-credentials.json (never commit) with the owner as the
 *      soak slot (slot 0, or export SOAK_SLOT=<n>).
 *   4. Leave the nightly pg-boss sweeps ENABLED (the noise is the point);
 *      start the runbook's external watchers (queue depth, heap, slow-query
 *      log) BEFORE the run.
 *   5. Run (repo root):
 *      k6 run -e BASE_URL=https://staging.example.internal:3000 \
 *             -e SOAK_DURATION=12h -e SOAK_RATE=20 \
 *             -e CREDENTIALS_FILE=.k6/k6-credentials.json \
 *             k6/soak.js
 *   6. Record into the §7 report row: the k6 summary (this script's
 *      thresholds) + the runbook's external readings (heap drift,
 *      queue depth, dead-letter count) — reproducibility over anecdote.
 */

import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";

/* k6 runtime globals (Goja): the injected k6 variables + the built-in file
 * reader, declared right below for the linter's no-undef — this file runs
 * inside k6, it is NOT a Node script. */
/* global __ENV, open, console */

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
var SOAK_RATE = toInt(__ENV.SOAK_RATE, 20);
var SOAK_DURATION = __ENV.SOAK_DURATION || "12h";
var SOAK_VUS = toInt(__ENV.SOAK_VUS, 30);
var SOAK_MAX_VUS = toInt(__ENV.SOAK_MAX_VUS, 120);
var SOAK_SLOT = toInt(__ENV.SOAK_SLOT, 0);
var LOGIN_EMAIL = __ENV.LOGIN_EMAIL || "";
var LOGIN_PASSWORD = __ENV.LOGIN_PASSWORD || "";
var CREDENTIALS_FILE = __ENV.CREDENTIALS_FILE || "";

// The credentials file is read in the INIT context (k6's open() only works
// there, at module top level) and parsed later in setup().
var CREDENTIALS_RAW = "";
if (CREDENTIALS_FILE !== "") {
  try {
    CREDENTIALS_RAW = open(CREDENTIALS_FILE);
  } catch (openError) {
    console.log("k6 soak: cannot read CREDENTIALS_FILE=" + CREDENTIALS_FILE + " (" + openError + ") — degrading to anonymous health/status checks");
  }
}

// -- metrics -------------------------------------------------------------------

// T-01: the interactive document list (accounting journal-entries), ms.
var soakJournalListDuration = new Trend("soak_journal_list_duration", false);
// T-06 substrate: the session introspection read, ms (the shell's first
// authenticated call — its steady-state drift is the soak's canary).
var soakSessionsCurrentDuration = new Trend("soak_sessions_current_duration", false);
// T-04-interactive sanity: the report catalog read, ms.
var soakReportsCatalogDuration = new Trend("soak_reports_catalog_duration", false);

// -- options -------------------------------------------------------------------

export var options = {
  scenarios: {
    soak_loop: {
      // §2 row 4: 12 h steady mid-load — constant arrival at SOAK_RATE/s
      // (the nightly job noise is server-side; see the header note).
      executor: "constant-arrival-rate",
      exec: "soakLoop",
      rate: SOAK_RATE,
      timeUnit: "1s",
      duration: SOAK_DURATION,
      preAllocatedVUs: SOAK_VUS,
      maxVUs: SOAK_MAX_VUS,
    },
  },
  thresholds: {
    // T-07: the error budget intact — < 0.1% 5xx among 2xx+expected over
    // the whole 12 h window (the anonymous 401s are expected-tagged).
    http_req_failed: ["rate<0.001"],
    // T-01: the document list p95 < 500 ms at steady mid-load.
    soak_journal_list_duration: ["p(95)<500"],
    // T-06 substrate sanity: the introspection read p95 < 500 ms.
    soak_sessions_current_duration: ["p(95)<500"],
    // T-04-interactive sanity: the report catalog p95 < 2 s.
    soak_reports_catalog_duration: ["p(95)<2000"],
  },
};

// -- setup: parse the credentials file (or the LOGIN_* env pair) ----------------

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
          console.log("k6 soak: credentials entry #" + i + " missing email/password — skipped");
          continue;
        }
        credentials.push({ email: entry.email, password: entry.password });
      }
    } catch (parseError) {
      console.log("k6 soak: CREDENTIALS_FILE is not a JSON array (" + parseError + ") — degrading to anonymous health/status checks");
    }
  }
  if (credentials.length === 0 && LOGIN_EMAIL !== "" && LOGIN_PASSWORD !== "") {
    credentials.push({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD });
  }
  if (credentials.length === 0) {
    console.log("k6 soak: no provisioned credentials — running anonymous health/status checks only (a degraded soak evidences server-up; the gate needs the provisioned run)");
  }
  return { credentials: credentials };
}

// Guard: with exec set on the scenario the default function never runs —
// if a k6 build ever routes here, fail loudly instead of silently no-oping.
export default function () {
  throw new Error("k6 soak: default function reached — scenario exec routing is misconfigured");
}

// -- shared per-VU state --------------------------------------------------------

var TOKENS = {}; // credential slot → cached x-session-token (per-VU runtime;
                 // a 401 invalidates the slot — a 12 h run may cross the
                 // session lifetime and re-login on the next iteration)

// -- helpers (ES5.1) -----------------------------------------------------------

function toInt(envValue, fallback) {
  var parsed = parseInt(envValue, 10);
  return isNaN(parsed) ? fallback : parsed;
}

function nowMs() {
  return Date.now();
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

// One authenticated GET: measures the given Trend, asserts 200 with a
// per-surface label, and invalidates the cached token on a 401.
function authedGet(path, label, data, slot, trend) {
  var token = tokenForSlot(data, slot);
  if (token === "") {
    return null;
  }
  var started = nowMs();
  var res = http.get(BASE_URL + path, sessionHeaders(token));
  trend.add(nowMs() - started);
  var checks = {};
  checks[label + " 200"] = function (r) {
    return r.status === 200;
  };
  check(res, checks);
  if (res.status === 401) {
    TOKENS[slot] = undefined;
  }
  return res;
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

// Anonymous degrade: the shell introspection surface; the uniform 401 is
// the expected outcome — tagged expected:"true".
function anonymousStatus() {
  var res = http.get(BASE_URL + "/api/v1/identity/sessions/current", { tags: { expected: "true" } });
  check(res, {
    "anonymous identity surface answered the uniform 401 (no oracle)": function (r) {
      return r.status === 401;
    },
  });
}

// -- scenario: the §2 row 4 steady read plane --------------------------------------

export function soakLoop(data) {
  if (data.credentials.length === 0) {
    healthChecks();
    anonymousStatus();
    sleep(1);
    return;
  }
  var slot = SOAK_SLOT;
  var token = tokenForSlot(data, slot);
  if (token === "") {
    anonymousStatus();
    sleep(1);
    return;
  }

  // The mixed read plane, one iteration of the steady mid-load.
  authedGet("/api/v1/accounting/journal-entries?limit=50", "journal-entries list", data, slot, soakJournalListDuration);
  authedGet("/api/v1/identity/sessions/current", "identity sessions/current", data, slot, soakSessionsCurrentDuration);
  authedGet("/api/v1/reporting/reports", "reporting reports catalog", data, slot, soakReportsCatalogDuration);
  sleep(1);
}
