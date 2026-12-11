/*
 * PHASE-059 · W-169 (T-17 load-test closure, D-20) · k6 spike — the
 * PERFORMANCE_TEST_PLAN §2 scenario-catalog row 6, quoted verbatim:
 *   "Spike | 5× jump in 2 min (month-end posting storm) | graceful
 *    degradation: 429s before collapse; recovery < 5 min | with full load
 *    at PHASE-025"
 *
 * WHAT IT IS
 *   The month-end posting storm against one tenant (SPIKE_SLOT's
 *   credential): a ramping-arrival-rate `storm` that starts AT the base
 *   rate (startRate) and holds it steady 3 m, jumps to 5× the base over
 *   2 m (the spike), holds the storm 5 m, then comes back down to base —
 *   followed by a dedicated `recovery_probe` scenario (constant-arrival-
 *   rate at the base rate, startTime = the storm's total wall time, 3 m
 *   — inside the < 5 min recovery budget) asserting the storm traffic is
 *   served 200/201 again: THE RECOVERY EVIDENCE (the R-04 window slides
 *   — the mechanism — and the probe's 200-rate is the observable).
 *
 *   Storm traffic: with the posting fixture envs present, each iteration
 *   POSTs one sales invoice (POST /api/v1/sales/sales-invoices — the
 *   posting storm); without them the storm rides the T-01 read plane
 *   (GET /api/v1/accounting/journal-entries?limit=50) — the R-04 tenant
 *   burst limiter bounds ALL authenticated /api/v1 traffic, so the
 *   429-before-collapse contract is exercised on either plane (the
 *   posting storm shape is the documented default).
 *
 *   GRACEFUL DEGRADATION asserts (§2 row):
 *     - 429s BEFORE collapse: the limiter's saturation 429s answer the
 *       storm FIRST (Rate rate_limited = the 429 fraction; typed
 *       TENANT_RATE_LIMITED envelope + Retry-After checked on every
 *       429), and http_req_failed rate < 0.05 counted among
 *       2xx/expected-4xx — 429s (and the anonymous plane's 401s) are
 *       expected-response statuses (k6's expectedStatuses wiring, the
 *       README §e law);
 *     - ZERO 5xx: Rate no_five_xx ("rate>0.999" — ≥99.9% of storm
 *       requests are NOT 5xx; a single sustained 5xx fails the run —
 *       collapse never arrives);
 *     - recovery < 5 min: the recovery probe's 200-rate (Rate
 *       recovery_ok, "rate>0.99") — ships only when credentials are
 *       provisioned (a degraded run cannot evidence recovery; README §e).
 *   The X-RateLimit-Limit/X-RateLimit-Remaining (and Retry-After) quota
 *   headers are READ on every 429 — log-only at the FIRST 429 per VU (no
 *   assert on exact values; no hot-loop console spam).
 *
 *   HONEST SF-025-002 CAVEAT (recorded by the local harness): under
 *   loopback-speed storms the DB pool — not the limiter — can be the
 *   first ceiling; production-class runs carry real network latency and
 *   pool sizing is the O-4 ladder. If this k6 run sees 5xx INSTEAD of
 *   429s, that finding routes through §8 — never a silent pass.
 *
 * HONESTY NOTE (the deliverable is the script + the documented procedure)
 *   This sandbox does NOT execute k6 (no k6 binary; the spike run needs a
 *   live migrated API + provisioned credentials). The script below plus
 *   the STAGED PROCEDURE in this header is the hosted-tier procedure
 *   deliverable (W-169 T-17); syntax is validated with `node --check`
 *   (Node ≥ 22.7 auto-detects the ESM import syntax — the
 *   tests/performance/sync-fleet.js precedent validates the same way).
 *   The standing local evidence base is the in-repo vitest harness
 *   ga-spike.db.spec.ts (the A/B isolation + window-slide recovery at
 *   local-harness tier); this script is the HOSTED STAGING tier executed
 *   per k6/README.md.
 *
 * k6 COMPATIBILITY
 *   k6 JavaScript is ES5.1+ (Goja): var/function expressions only — no
 *   template literals, no arrow functions, no destructuring, no let/const
 *   (bitwise |0 truncates the integer rates). Imports:
 *     import http from "k6/http";  check/sleep from "k6";
 *     Rate, Trend from "k6/metrics".
 *   http.setResponseCallback/http.expectedStatuses (k6 ≥ 0.31) wires the
 *   expected-response law in the init context.
 *
 * CONFIGURATION (all via `k6 -e KEY=value`)
 *   BASE_URL           default http://localhost:3000
 *   SPIKE_BASE_RATE    default 10 (iterations/s — the steady base the 5×
 *                      jump multiplies; keep the derived month-end rate in
 *                      the run report, not a round number from thin air)
 *   SPIKE_STEADY       default 3m (steady at base before the jump)
 *   SPIKE_RAMP         default 2m (§2: the 5× jump in 2 min)
 *   SPIKE_HOLD         default 5m (hold the 5× storm)
 *   SPIKE_DOWN         default 2m (back down to base — the storm's last
 *                      stage also doubles as the window-slide observation)
 *   RECOVERY_START     default 12m (the recovery probe's startTime = the
 *                      storm's total wall time 3m+2m+5m+2m — KEEP IN
 *                      LOCKSTEP when the stage durations are overridden)
 *   RECOVERY_DURATION  default 3m (< the 5-min recovery budget §2 row 6)
 *   SPIKE_VUS          default 20  (the storm's pre-allocated VUs)
 *   SPIKE_MAX_VUS      default 200 (the storm's ceiling)
 *   SPIKE_SLOT         default 0   (the storming tenant's credentials slot)
 *   CREDENTIALS_FILE / LOGIN_EMAIL+LOGIN_PASSWORD
 *                      the staged credentials (same shapes as
 *                      smoke-core.js; the file is a JSON array of
 *                      [{ "email": "...", "password": "..." }] under the
 *                      staged .k6/ path, never committed).
 *   K6_BRANCH_ID / K6_CUSTOMER_ID / K6_ITEM_ID / K6_TAX_CODE_ID /
 *   K6_CASH_ACCOUNT_ID / K6_INVOICE_KIND / K6_INVOICE_DATE / K6_CURRENCY /
 *   K6_UNIT_PRICE / K6_QTY
 *                      optional; the storming tenant's posting fixture
 *                      envs (same meanings as smoke-posting.js). Absent →
 *                      the read-plane storm (see WHAT IT IS).
 *   WITHOUT credentials (or unreadable/not JSON/empty) BOTH scenarios
 *   degrade to the anonymous plane: health checks plus a bare
 *   authenticated-surface request asserting the uniform 401 — tagged
 *   expected:"true" (README §e; the recovery_ok threshold is omitted — a
 *   degraded run cannot evidence recovery). Lower SPIKE_BASE_RATE for
 *   smoke-sized degrade rehearsals (the degrade plane's health checks are
 *   real readiness round trips).
 *
 * STAGED PROCEDURE (k6/README.md §c carries the shared steps; the essentials)
 *   1. Bring the API up at BASE_URL (migrations through current; the storm
 *      tenant ACTIVE with an OPEN accounting period covering the posting
 *      date).
 *   2. Provision the storm tenant + owner (provisionGATenantWithOwner
 *      shape / scripts/db-dev-credentials.ts), seed its master data basics
 *      (seedMasterDataBasics), an ACTIVE cash account + on-hand stock for
 *      the fixture item, and sales.cash_autopost on (the T-02 posture).
 *   3. Export the posting fixture ids (see smoke-posting.js
 *      CONFIGURATION); write .k6/k6-credentials.json (never commit) with
 *      the storming owner at SPIKE_SLOT.
 *   4. Verify the tenant burst limiter's live ceiling (the R-04 window:
 *      limit/window read from the environment, never assumed) and pick
 *      SPIKE_BASE_RATE so the 5× stage lands past the ceiling — the 429s
 *      must arrive BEFORE any collapse.
 *   5. Run (repo root):
 *      k6 run -e BASE_URL=https://staging.example.internal:3000 \
 *             -e SPIKE_BASE_RATE=10 \
 *             -e CREDENTIALS_FILE=.k6/k6-credentials.json \
 *             -e K6_BRANCH_ID=<uuid> -e K6_CUSTOMER_ID=<uuid> \
 *             -e K6_ITEM_ID=<uuid> -e K6_CASH_ACCOUNT_ID=<uuid> \
 *             k6/spike.js
 *   6. Record into the §7 report: the 429 counts (rate_limited), the 5xx
 *      count (no_five_xx — must be 0), the recovery probe's 200-rate +
 *      the wall-clock from storm end to first 200 (the < 5 min budget),
 *      the observed X-RateLimit-* quota headers.
 */

import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

/* k6 runtime globals (Goja): the injected k6 variables + the built-in file
 * reader, declared right below for the linter's no-undef — this file runs
 * inside k6, it is NOT a Node script. */
/* global __ENV, __VU, __ITER, open, console */

// The degradation law (README §e) as k6's expected-response wiring: 401
// (the anonymous plane's uniform answer) and 429 (the tenant burst
// limiter's graceful rejection) are EXPECTED statuses — http_req_failed
// counts 2xx/401/429 as non-failures; every other non-2xx (5xx, business
// 4xx) fails. The Rate metrics below carry the per-status asserts.
http.setResponseCallback(http.expectedStatuses(200, 201, 401, 429));

// -- configuration (env) -------------------------------------------------------

var BASE_URL = (__ENV.BASE_URL || "http://localhost:3000");
while (BASE_URL.charAt(BASE_URL.length - 1) === "/") {
  BASE_URL = BASE_URL.substring(0, BASE_URL.length - 1);
}
var SPIKE_BASE_RATE = toInt(__ENV.SPIKE_BASE_RATE, 10);
var SPIKE_STEADY = __ENV.SPIKE_STEADY || "3m";
var SPIKE_RAMP = __ENV.SPIKE_RAMP || "2m";
var SPIKE_HOLD = __ENV.SPIKE_HOLD || "5m";
var SPIKE_DOWN = __ENV.SPIKE_DOWN || "2m";
var RECOVERY_START = __ENV.RECOVERY_START || "12m";
var RECOVERY_DURATION = __ENV.RECOVERY_DURATION || "3m";
var SPIKE_VUS = toInt(__ENV.SPIKE_VUS, 20);
var SPIKE_MAX_VUS = toInt(__ENV.SPIKE_MAX_VUS, 200);
var SPIKE_SLOT = toInt(__ENV.SPIKE_SLOT, 0);
var LOGIN_EMAIL = __ENV.LOGIN_EMAIL || "";
var LOGIN_PASSWORD = __ENV.LOGIN_PASSWORD || "";
var CREDENTIALS_FILE = __ENV.CREDENTIALS_FILE || "";

// The storming tenant's posting fixture envs (absent → the read-plane
// storm; see WHAT IT IS).
var K6_BRANCH_ID = __ENV.K6_BRANCH_ID || "";
var K6_CUSTOMER_ID = __ENV.K6_CUSTOMER_ID || "";
var K6_ITEM_ID = __ENV.K6_ITEM_ID || "";
var K6_TAX_CODE_ID = __ENV.K6_TAX_CODE_ID || "";
var K6_CASH_ACCOUNT_ID = __ENV.K6_CASH_ACCOUNT_ID || "";
var K6_INVOICE_KIND = __ENV.K6_INVOICE_KIND || "CASH";
var K6_INVOICE_DATE = __ENV.K6_INVOICE_DATE || new Date().toISOString().substring(0, 10);
var K6_CURRENCY = __ENV.K6_CURRENCY || "SAR";
var K6_UNIT_PRICE = __ENV.K6_UNIT_PRICE || "100.000000";
var K6_QTY = __ENV.K6_QTY || "1";

var POSTING_ENABLED =
  K6_BRANCH_ID !== "" && K6_CUSTOMER_ID !== "" && K6_ITEM_ID !== "" &&
  (K6_INVOICE_KIND !== "CASH" || K6_CASH_ACCOUNT_ID !== "");

// The credentials file is read in the INIT context (k6's open() only works
// there, at module top level) and parsed later in setup(). The slot count
// is ALSO taken here (init context) because the recovery_ok threshold
// ships only for provisioned runs (README §e — a degraded run cannot
// evidence recovery).
var CREDENTIALS_RAW = "";
if (CREDENTIALS_FILE !== "") {
  try {
    CREDENTIALS_RAW = open(CREDENTIALS_FILE);
  } catch (openError) {
    console.log("k6 spike: cannot read CREDENTIALS_FILE=" + CREDENTIALS_FILE + " (" + openError + ") — degrading to anonymous health/status checks");
  }
}
var SLOT_COUNT = countCredentialSlots(CREDENTIALS_RAW);
if (SLOT_COUNT === 0 && LOGIN_EMAIL !== "" && LOGIN_PASSWORD !== "") {
  SLOT_COUNT = 1;
}

// -- metrics -------------------------------------------------------------------

// The 429 fraction of storm/probe requests (the graceful-degradation
// observable: 429s BEFORE collapse).
var rateLimited = new Rate("rate_limited");
// >= 99.9% of storm/probe requests are NOT 5xx (zero collapse).
var noFiveXx = new Rate("no_five_xx");
// The recovery probe's 200/201 fraction (provisioned runs only).
var recoveryOk = new Rate("recovery_ok");
// The storm's posting lane latency, ms — report evidence (§7 quotes
// p50/p95/p99); NO threshold here: storm-peak latency chaos is the
// finding, not the gate.
var postingDuration = new Trend("posting_duration", false);

// -- options -------------------------------------------------------------------

var THRESHOLDS = {
  // §2 row 6: graceful degradation — http_req_failed counts only
  // 5xx/business-4xx here (429s and 401s are expected statuses): fewer
  // than 5% of storm requests may collapse past the limiter.
  http_req_failed: ["rate<0.05"],
  // ZERO 5xx: the storm must never surface server errors (429s BEFORE
  // collapse — a single sustained 5xx drops this below 0.999).
  no_five_xx: ["rate>0.999"],
};
if (SLOT_COUNT > 0) {
  // §2 row 6: recovery < 5 min — the probe runs 3 m at base rate and must
  // serve ≥ 99% 200/201s (the R-04 window slide is the mechanism).
  THRESHOLDS.recovery_ok = ["rate>0.99"];
}

export var options = {
  scenarios: {
    storm: {
      // §2 row 6: steady at base, the 5× jump in 2 min, hold, back down.
      executor: "ramping-arrival-rate",
      exec: "storm",
      startRate: SPIKE_BASE_RATE,
      timeUnit: "1s",
      stages: [
        { duration: SPIKE_STEADY, target: SPIKE_BASE_RATE },
        { duration: SPIKE_RAMP, target: SPIKE_BASE_RATE * 5 },
        { duration: SPIKE_HOLD, target: SPIKE_BASE_RATE * 5 },
        { duration: SPIKE_DOWN, target: SPIKE_BASE_RATE },
      ],
      preAllocatedVUs: SPIKE_VUS,
      maxVUs: SPIKE_MAX_VUS,
    },
    recovery_probe: {
      // The recovery evidence: the storm traffic again, at base rate,
      // starting AFTER the storm (RECOVERY_START = its total wall time)
      // and running 3 m — inside the < 5 min budget.
      executor: "constant-arrival-rate",
      exec: "recoveryProbe",
      startTime: RECOVERY_START,
      rate: SPIKE_BASE_RATE,
      timeUnit: "1s",
      duration: RECOVERY_DURATION,
      preAllocatedVUs: 10,
      maxVUs: 50,
    },
  },
  thresholds: THRESHOLDS,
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
          console.log("k6 spike: credentials entry #" + i + " missing email/password — skipped");
          continue;
        }
        credentials.push({ email: entry.email, password: entry.password });
      }
    } catch (parseError) {
      console.log("k6 spike: CREDENTIALS_FILE is not a JSON array (" + parseError + ") — degrading to anonymous health/status checks");
    }
  }
  if (credentials.length === 0 && LOGIN_EMAIL !== "" && LOGIN_PASSWORD !== "") {
    credentials.push({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD });
  }
  if (credentials.length === 0) {
    console.log("k6 spike: no provisioned credentials — running anonymous health/status checks only (a degraded spike cannot evidence 429-before-collapse or recovery)");
  }
  return { credentials: credentials };
}

// Guard: with exec set on every scenario the default function never runs —
// if a k6 build ever routes here, fail loudly instead of silently no-oping.
export default function () {
  throw new Error("k6 spike: default function reached — scenario exec routing is misconfigured");
}

// -- shared per-VU state --------------------------------------------------------

var TOKENS = {}; // credential slot → cached x-session-token (per-VU runtime)
var SAW_FIRST_429 = false; // per-VU: the one-time quota-header disclosure

// -- helpers (ES5.1) -----------------------------------------------------------

function toInt(envValue, fallback) {
  var parsed = parseInt(envValue, 10);
  return isNaN(parsed) ? fallback : parsed;
}

function nowMs() {
  return Date.now();
}

// The credentials slot count at INIT time (the recovery_ok threshold
// ships only for provisioned runs — README §e).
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
    console.log("k6 spike: CREDENTIALS_FILE unreadable/not JSON (" + parseError + ") — degrading to the anonymous plane (README §e)");
    return 0;
  }
}

function sessionHeaders(token) {
  return { headers: { "x-session-token": token } };
}

// A response header by name (k6 exposes headers with the wire's casing —
// probe both spellings; log-only use, no assert on exact values).
function headerOf(res, name) {
  if (typeof res.headers[name] === "string") {
    return res.headers[name];
  }
  if (typeof res.headers[name.toLowerCase()] === "string") {
    return res.headers[name.toLowerCase()];
  }
  return "";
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

// Anonymous degrade: the storm tenant's document-list surface; the uniform
// 401 is the expected outcome — tagged expected:"true".
function anonymousStatus() {
  var res = http.get(BASE_URL + "/api/v1/accounting/journal-entries?limit=1", { tags: { expected: "true" } });
  check(res, {
    "anonymous accounting surface answered the uniform 401 (no oracle)": function (r) {
      return r.status === 401;
    },
  });
}

// The one-time quota-header disclosure at the VU's first 429 (log-only,
// no assert on exact values — the run report carries the observed
// X-RateLimit-Limit/Remaining + Retry-After).
function first429Disclosure(res) {
  if (SAW_FIRST_429) {
    return;
  }
  SAW_FIRST_429 = true;
  console.log("k6 spike: VU " + __VU + " hit the tenant burst window — 429 TENANT_RATE_LIMITED" +
    "; X-RateLimit-Limit=" + headerOf(res, "X-RateLimit-Limit") +
    "; X-RateLimit-Remaining=" + headerOf(res, "X-RateLimit-Remaining") +
    "; Retry-After=" + headerOf(res, "Retry-After") +
    " (log-only, no assert on exact values)");
}

// The storming tenant's invoice payload (createInvoiceSchema shape; the
// Idempotency-Key is unique per iteration — a 429'd request never reached
// the write, so the next attempt mints a fresh key).
function invoicePayload() {
  var payload = {
    branchId: K6_BRANCH_ID,
    customerId: K6_CUSTOMER_ID,
    kind: K6_INVOICE_KIND,
    invoiceDate: K6_INVOICE_DATE,
    currencyCode: K6_CURRENCY,
    lines: [
      {
        itemId: K6_ITEM_ID,
        qty: K6_QTY,
        unitPrice: K6_UNIT_PRICE,
      },
    ],
  };
  if (K6_TAX_CODE_ID !== "") {
    payload.lines[0].taxCodeId = K6_TAX_CODE_ID;
  }
  if (K6_INVOICE_KIND === "CASH") {
    payload.cashAccountId = K6_CASH_ACCOUNT_ID;
  }
  return payload;
}

// One storm iteration: the posting storm when the fixture envs ride, else
// the T-01 read storm. Records the graceful-degradation Rates and asserts
// the 429 shape. Returns the response status (the recovery probe keys on
// it), or 0 when the iteration degraded to the anonymous plane.
function stormRequest(data, slot) {
  var token = tokenForSlot(data, slot);
  if (token === "") {
    anonymousStatus();
    return 0;
  }
  var res;
  if (POSTING_ENABLED) {
    var params = sessionHeaders(token);
    params.headers["Content-Type"] = "application/json";
    params.headers["Idempotency-Key"] = "k6-inv-" + __VU + "-" + __ITER;
    var started = nowMs();
    res = http.post(BASE_URL + "/api/v1/sales/sales-invoices", JSON.stringify(invoicePayload()), params);
    postingDuration.add(nowMs() - started);
    check(res, {
      "storm post accepted (201) or rate-limited (429)": function (r) {
        return r.status === 201 || r.status === 429;
      },
      "429 is the typed limiter rejection (TENANT_RATE_LIMITED + Retry-After)": function (r) {
        if (r.status !== 429) {
          return true; // vacuous when not limited
        }
        var raw = typeof r.body === "string" ? r.body : "";
        return raw.indexOf("TENANT_RATE_LIMITED") >= 0 && headerOf(r, "Retry-After") !== "";
      },
    });
  } else {
    res = http.get(BASE_URL + "/api/v1/accounting/journal-entries?limit=50", sessionHeaders(token));
    check(res, {
      "storm read served (200) or rate-limited (429)": function (r) {
        return r.status === 200 || r.status === 429;
      },
      "429 is the typed limiter rejection (TENANT_RATE_LIMITED + Retry-After)": function (r) {
        if (r.status !== 429) {
          return true; // vacuous when not limited
        }
        var raw = typeof r.body === "string" ? r.body : "";
        return raw.indexOf("TENANT_RATE_LIMITED") >= 0 && headerOf(r, "Retry-After") !== "";
      },
    });
  }
  if (res.status === 429) {
    first429Disclosure(res);
  }
  if (res.status === 401) {
    TOKENS[slot] = undefined; // session expired/rotated → re-login next iteration
  }
  rateLimited.add(res.status === 429 ? 1 : 0);
  noFiveXx.add(res.status < 500 ? 1 : 0);
  return res.status;
}

// -- scenario (a): the §2 row 6 storm ---------------------------------------------

export function storm(data) {
  if (data.credentials.length === 0) {
    healthChecks();
    anonymousStatus();
    sleep(1);
    return;
  }
  stormRequest(data, SPIKE_SLOT);
  sleep(1);
}

// -- scenario (b): the recovery probe (the < 5 min recovery evidence) --------------

export function recoveryProbe(data) {
  if (data.credentials.length === 0) {
    healthChecks();
    anonymousStatus();
    sleep(1);
    return;
  }
  var status = stormRequest(data, SPIKE_SLOT);
  if (status === 0) {
    return; // degraded this iteration — no recovery sample (README §e)
  }
  // The recovery evidence: the storm traffic serves 200/201s again at the
  // base rate (the R-04 window slid — 429s are gone).
  recoveryOk.add(status === 200 || status === 201 ? 1 : 0);
  sleep(1);
}
