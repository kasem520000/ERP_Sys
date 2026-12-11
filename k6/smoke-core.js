/*
 * PHASE-059 · W-169 (T-17 load-test closure, D-20) · k6 smoke-core — the
 * PERFORMANCE_TEST_PLAN §2 scenario-catalog row 1, quoted verbatim:
 *   "Smoke — core API | 5 VUs / 1 min: health, login, list, one posting per
 *    module shipped so far | T-01/T-02 at trivial scale; zero 5xx |
 *    Every phase ≥ PHASE-007 (part of CI; ≤ 20 min budget, TEST_STRATEGY §6)"
 *
 * WHAT IT IS
 *   The per-phase CI smoke against the staged API surface: GET /health/live
 *   + GET /health/ready (public), POST /api/v1/identity/sessions {email,
 *   password} → 200 {data:{token}} (login; the token rides the
 *   `x-session-token` header on every authenticated call — NOT Authorization
 *   Bearer), the T-01 document list GET /api/v1/accounting/journal-entries
 *   ?limit=50, and one light authenticated read per core module shipped so
 *   far (identity GET /api/v1/identity/sessions/current + the accounting
 *   journal-entries list itself). The row's "one posting per module shipped
 *   so far" arm is carried by smoke-posting.js (§2 row 2 — posting needs the
 *   seeded master-data fixture envs; the split is documented in k6/README.md).
 *
 *   Thresholds (§1 budgets at trivial scale): T-01 document list p95 < 500 ms
 *   (Trend doc_list_duration); T-06 login p95 < 1.5 s (login_duration); the
 *   light module-read sanity p95 < 500 ms (module_read_duration); the
 *   overall http_req_duration p95 < 500 ms sanity; zero 5xx —
 *   http_req_failed rate == 0 counted among 2xx/expected-4xx (the anonymous
 *   plane's uniform 401s are tagged { expected: "true" } and 401/429 are
 *   expected-response statuses, so the built-in failure metric excludes
 *   them; any 5xx or business 4xx fails the run).
 *
 * HONESTY NOTE (the deliverable is the script + the documented procedure)
 *   This sandbox does NOT execute k6 (no k6 binary; the run needs a live
 *   migrated API + provisioned credentials). The script below plus the
 *   STAGED PROCEDURE in this header is the hosted-tier procedure deliverable
 *   (W-169 T-17); syntax is validated with `node --check` (Node ≥ 22.7
 *   auto-detects the ESM import syntax — the precedent
 *   tests/performance/sync-fleet.js validates the same way). The standing
 *   local evidence base is the in-repo vitest harnesses
 *   (apps/api/src/__db__/performance/*.db.spec.ts); this script is the
 *   HOSTED STAGING tier executed per the staged procedure in k6/README.md.
 *
 * k6 COMPATIBILITY
 *   k6 JavaScript is ES5.1+ (Goja): this file sticks to var/function
 *   expressions — no template literals, no arrow functions, no
 *   destructuring, no let/const. Imports follow the k6 conventions:
 *     import http from "k6/http";  check/sleep from "k6";
 *     Rate/Trend from "k6/metrics".
 *   The credentials file is read with k6's BUILT-IN open() (init context
 *   only), which is why the read happens at module top level, guarded by
 *   __ENV — the sync-fleet.js precedent's exact pattern.
 *
 * CONFIGURATION (all via `k6 -e KEY=value`)
 *   BASE_URL                default http://localhost:3000   (the API origin)
 *   SMOKE_VUS               default 5     (§2 row 1: 5 VUs)
 *   SMOKE_DURATION          default 1m    (§2 row 1: 1 min; k6 duration
 *                           string — CI keeps the run inside the ≤ 20 min
 *                           smoke budget of TEST_STRATEGY §6)
 *   LOGIN_EMAIL/LOGIN_PASSWORD
 *                           optional; the single-tenant smoke credential
 *                           (one owner session). Mutually optional with
 *                           CREDENTIALS_FILE; together they form slot 0.
 *   CREDENTIALS_FILE        optional; a JSON array of
 *                           [{ "email": "<owner email>",
 *                              "password": "<owner password>" }]   — one
 *                           login-able tenant owner per slot (the staged
 *                           procedure's .k6/ file — see README §c). WITHOUT
 *                           it (or if unreadable/not JSON/empty) the run
 *                           degrades to the anonymous plane: health checks
 *                           plus one bare authenticated-surface request
 *                           (GET /api/v1/identity/sessions/current, no
 *                           token) asserting the uniform 401 — server
 *                           alive, no existence oracle — tagged
 *                           expected:"true".
 *
 * STAGED PROCEDURE (k6/README.md §c carries the shared steps; the essentials)
 *   1. Bring the API up at BASE_URL (migrations through current, an OPEN
 *      accounting period covering today, tenants.status ACTIVE).
 *   2. Provision the tenant + an owner actor with an ACTIVE membership (the
 *      tenancy-provisioning flow / scripts/db-dev-credentials.ts) and seed
 *      the tenant's master data basics (items, uoms, tax codes, partners +
 *      the CoA template — seedMasterDataBasics) so the journal-entries list
 *      answers with real tenant data.
 *   3. Write the credentials file, e.g. .k6/k6-credentials.json:
 *      [{ "email": "smoke-owner@fixture.test", "password": "<strong pass>" }]
 *      (never commit it — .k6/ is the staged procedure's untracked
 *      credentials path; see README §c/§d), or export LOGIN_EMAIL /
 *      LOGIN_PASSWORD instead.
 *   4. Run (repo root):
 *      k6 run -e BASE_URL=https://staging.example.internal:3000 \
 *             -e CREDENTIALS_FILE=.k6/k6-credentials.json \
 *             k6/smoke-core.js
 */

import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";

/* k6 runtime globals (Goja): the injected k6 variables + the built-in file
 * reader, declared right below for the linter's no-undef — this file runs
 * inside k6, it is NOT a Node script. */
/* global __ENV, open, console */

// The degradation law (README §e) as k6's expected-response wiring: 401 (the
// anonymous plane's uniform answer — never an oracle) and 429 (the tenant
// burst limiter's graceful rejection) are EXPECTED statuses, so http_req_failed
// counts them as non-failures; every other non-2xx (5xx, business 4xx) fails.
http.setResponseCallback(http.expectedStatuses(200, 201, 401, 429));

// -- configuration (env) -------------------------------------------------------

var BASE_URL = (__ENV.BASE_URL || "http://localhost:3000");
while (BASE_URL.charAt(BASE_URL.length - 1) === "/") {
  BASE_URL = BASE_URL.substring(0, BASE_URL.length - 1);
}
var SMOKE_VUS = toInt(__ENV.SMOKE_VUS, 5);
var SMOKE_DURATION = __ENV.SMOKE_DURATION || "1m";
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
    console.log("k6 smoke-core: cannot read CREDENTIALS_FILE=" + CREDENTIALS_FILE + " (" + openError + ") — degrading to anonymous health/status checks");
  }
}

// -- metrics -------------------------------------------------------------------

// T-01: the interactive document list (journal-entries, limit=50), ms.
var docListDuration = new Trend("doc_list_duration", false);
// T-06: the login round trip (POST /identity/sessions), ms.
var loginDuration = new Trend("login_duration", false);
// Light module-read sanity (identity sessions/current — the shell substrate).
var moduleReadDuration = new Trend("module_read_duration", false);

// -- options -------------------------------------------------------------------

export var options = {
  scenarios: {
    smoke_core: {
      // §2 row 1: 5 VUs / 1 min, constant.
      executor: "constant-vus",
      exec: "smokeCore",
      vus: SMOKE_VUS,
      duration: SMOKE_DURATION,
    },
  },
  thresholds: {
    // T-07 at smoke scale: zero 5xx / zero unexpected responses among
    // 2xx+expected (the anonymous 401s are expected-tagged).
    http_req_failed: ["rate==0"],
    // Trivial-scale sanity for the whole run (§2 row 1: "T-01/T-02 at
    // trivial scale").
    http_req_duration: ["p(95)<500"],
    // T-01: interactive document list p95 < 500 ms.
    doc_list_duration: ["p(95)<500"],
    // T-06: login p95 < 1.5 s.
    login_duration: ["p(95)<1500"],
    // Light authenticated module read sanity at trivial scale.
    module_read_duration: ["p(95)<500"],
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
          console.log("k6 smoke-core: credentials entry #" + i + " missing email/password — skipped");
          continue;
        }
        credentials.push({ email: entry.email, password: entry.password });
      }
    } catch (parseError) {
      console.log("k6 smoke-core: CREDENTIALS_FILE is not a JSON array (" + parseError + ") — degrading to anonymous health/status checks");
    }
  }
  if (credentials.length === 0 && LOGIN_EMAIL !== "" && LOGIN_PASSWORD !== "") {
    credentials.push({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD });
  }
  if (credentials.length === 0) {
    console.log("k6 smoke-core: no provisioned credentials — running anonymous health/status checks only (see the STAGED PROCEDURE in the header)");
  }
  return { credentials: credentials };
}

// Guard: with exec set on the scenario the default function never runs —
// if a k6 build ever routes here, fail loudly instead of silently no-oping.
export default function () {
  throw new Error("k6 smoke-core: default function reached — scenario exec routing is misconfigured");
}

// -- shared per-VU state --------------------------------------------------------

var TOKENS = {}; // credential slot → cached x-session-token (per-VU runtime;
                 // a 401 from an authenticated call invalidates the slot)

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

// Login a credential slot once per VU and cache the token; "" on failure
// (the check below already flagged it — the iteration then degrades to the
// anonymous plane instead of cascading unauthenticated calls).
function loginSlot(data, slot) {
  var cred = data.credentials[slot % data.credentials.length];
  var started = nowMs();
  var res = http.post(
    BASE_URL + "/api/v1/identity/sessions",
    JSON.stringify({ email: cred.email, password: cred.password }),
    { headers: { "Content-Type": "application/json" } },
  );
  loginDuration.add(nowMs() - started);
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

// Health checks (public routes — DEVELOPMENT_SETUP §2 verification steps):
// liveness is build info only; readiness is a real DB + queue round trip
// (503 with the per-check report when anything is down).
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
    "readiness 200 (DB + queue up)": function (r) {
      return r.status === 200;
    },
  });
}

// Anonymous degrade: one unauthenticated call on the authenticated surface;
// the uniform 401 is the expected outcome (server alive, no existence
// oracle) — tagged expected:"true" (the sync-fleet precedent's pattern).
function anonymousStatus() {
  var res = http.get(BASE_URL + "/api/v1/identity/sessions/current", { tags: { expected: "true" } });
  check(res, {
    "anonymous identity surface answered the uniform 401 (no oracle)": function (r) {
      return r.status === 401;
    },
  });
}

// -- scenario: the §2 row 1 smoke loop -------------------------------------------

export function smokeCore(data) {
  healthChecks();
  if (data.credentials.length === 0) {
    anonymousStatus();
    sleep(1);
    return;
  }
  var slot = 0;
  var token = tokenForSlot(data, slot);
  if (token === "") {
    anonymousStatus();
    sleep(1);
    return;
  }

  // T-01: the interactive document list (accounting journal-entries).
  var listStarted = nowMs();
  var listRes = http.get(BASE_URL + "/api/v1/accounting/journal-entries?limit=50", sessionHeaders(token));
  docListDuration.add(nowMs() - listStarted);
  check(listRes, {
    "T-01 journal-entries list 200": function (r) {
      return r.status === 200;
    },
  });
  if (listRes.status === 401) {
    TOKENS[slot] = undefined; // session expired/rotated → re-login next iteration
  }

  // One light authenticated read per core module shipped so far — identity:
  // the session introspection surface (the shell's first authenticated call).
  var readStarted = nowMs();
  var readRes = http.get(BASE_URL + "/api/v1/identity/sessions/current", sessionHeaders(token));
  moduleReadDuration.add(nowMs() - readStarted);
  check(readRes, {
    "identity sessions/current 200": function (r) {
      return r.status === 200;
    },
    "sessions/current carries an active tenant": function (r) {
      return typeof r.json("data.activeTenantId") === "string";
    },
  });
  if (readRes.status === 401) {
    TOKENS[slot] = undefined;
  }
  sleep(1);
}
