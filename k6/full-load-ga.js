/*
 * PHASE-059 · W-169 (T-17 load-test closure, D-20) · k6 full-load-ga — the
 * PERFORMANCE_TEST_PLAN §2 scenario-catalog row 5, quoted verbatim:
 *   "Full load — GA (PHASE-025) | 10× projected traffic with the tenant
 *    mix §3, business-hours profile + a 30-minute peak multiplier | all §1
 *    targets under 10× | PHASE-025 gate"
 *
 * WHAT IT IS
 *   The 10× GA full-load shape over the §3 tenant mix as THREE arrival
 *   lanes (share-derived, raw float arithmetic — the §3 derivation below,
 *   never a round number from thin air):
 *     - large_lane  : the 1 large tenant (≈100k documents, 50 users) —
 *                     credential slot 0;
 *     - mid_lane    : the 50 mid tenants (≈10k docs, 5–10 users) — slots
 *                     1..50;
 *     - small_lane  : the 500 small tenants (≈1k docs, 1–2 users) — slots
 *                     51..550 (modulo reuse when fewer slots are
 *                     provisioned — the staged .k6 file says how many
 *                     actually exist; the §2 cohort is the scaled target).
 *   Lane rates: FULLLOAD_BASE_RATE × the tier's share of the §3 user mix
 *   (50 large : 375 mid (50×7.5 avg) : 750 small (500×1.5 avg) = 1175
 *   users → ~4.3% / ~32% / ~64%), each lane staged as §3's traffic
 *   profile: ramp to base over FULLLOAD_RAMP (5m), hold 30m, ramp to the
 *   1.5× peak over 10m, hold the peak 15m, down 5m — ~65m total
 *   (env-compressible for staging rehearsals).
 *
 *   THE 10× RULE (§3): projected traffic is derived from design-partner
 *   telemetry × the adoption forecast at GA, and THE DERIVATION IS WRITTEN
 *   INTO THE RUN REPORT. FULLLOAD_BASE_RATE's default (100 it/s) is a
 *   staging-smoke placeholder ONLY — the production-class run passes the
 *   derived number via env; the script never hard-codes the 10× traffic
 *   level.
 *
 *   Traffic per iteration (the §3 document mix 60/25/15 by iteration
 *   counter — the ga-fixtures distribution): sales (0..11 of 20) → the
 *   invoice list GET /api/v1/sales/sales-invoices?limit=50 + the T-01
 *   document list GET /api/v1/accounting/journal-entries?limit=50;
 *   purchases (12..16) → GET /api/v1/purchasing/supplier-invoices?limit=50
 *   + GET /api/v1/purchasing/purchase-orders?limit=50; treasury (17..19)
 *   → the journal-entries list. POSTING LANES: when the K6_* posting
 *   fixture envs are present the LARGE lane also posts invoices on its
 *   sales iterations (POST /api/v1/sales/sales-invoices — the staged
 *   convention: the fixture envs describe credential slot 0's tenant; the
 *   large tenant is the day-end drain T-08 cares about).
 *
 *   Thresholds (§1, per the §2 row): T-01 document/invoice/purchase lists
 *   p95 < 500 ms; T-02 posting p95 < 300 ms (Trend posting_duration —
 *   ships only when the posting lane is enabled); T-07 5xx < 0.1% —
 *   http_req_failed rate < 0.001 counted among 2xx/expected-4xx (the
 *   anonymous plane's uniform 401s are tagged { expected: "true" }).
 *   The remaining §1 targets under 10× (T-04/T-05/T-06/T-08, the DB
 *   baselines §4) are the run report's rows carried by the other catalog
 *   scenarios + the runbook's external readings.
 *
 * HONESTY NOTE (the deliverable is the script + the documented procedure)
 *   This sandbox does NOT execute k6 (no k6 binary; the 10× run needs a
 *   live migrated API at production-class hardware §6 + the full §3
 *   cohort provisioned). The script below plus the STAGED PROCEDURE in
 *   this header is the hosted-tier procedure deliverable (W-169 T-17);
 *   syntax is validated with `node --check` (Node ≥ 22.7 auto-detects the
 *   ESM import syntax — the tests/performance/sync-fleet.js precedent
 *   validates the same way). The standing local evidence base is the
 *   in-repo vitest harness ga-full-load.db.spec.ts (the recorded
 *   local-harness tier); the production-class 10× k6 run is the
 *   infra-gated GA obligation — passing on weaker hardware does NOT
 *   close the gate (§6/§8).
 *
 * k6 COMPATIBILITY
 *   k6 JavaScript is ES5.1+ (Goja): var/function expressions only — no
 *   template literals, no arrow functions, no destructuring, no let/const
 *   (bitwise |0 truncates the integer lane rates — VU arithmetic, never
 *   money math). Imports:
 *     import http from "k6/http";  check/sleep from "k6";
 *     Trend from "k6/metrics".
 *   The credentials file is read with k6's BUILT-IN open() (init context
 *   only), at module top level, guarded by __ENV — the sync-fleet.js
 *   precedent's exact pattern.
 *
 * CONFIGURATION (all via `k6 -e KEY=value`)
 *   BASE_URL                 default http://localhost:3000
 *   FULLLOAD_BASE_RATE       default 100 (total iterations/s at base — the
 *                            STAGING PLACEHOLDER; the production-class run
 *                            passes the §3-derived number, see the 10× RULE)
 *   FULLLOAD_PEAK_MULT       default 1.5 (§3: the 30-minute peak multiplier)
 *   FULLLOAD_LARGE_USERS     default 50   (the §3 user counts that derive
 *   FULLLOAD_MID_USERS       default 375   the lane shares: 1 large tenant
 *   FULLLOAD_SMALL_USERS     default 750   × 50 users, 50 mid × 5–10 (7.5
 *                            avg), 500 small × 1–2 (1.5 avg) = 1175 users)
 *   FULLLOAD_RAMP            default 5m    (ramp to base)
 *   FULLLOAD_HOLD            default 30m   (hold at base)
 *   FULLLOAD_PEAK_RAMP       default 10m   (ramp to the 1.5× peak)
 *   FULLLOAD_PEAK_HOLD       default 15m   (hold the peak — §3's 30-minute
 *                                            peak window, compressed)
 *   FULLLOAD_DOWN            default 5m    (ramp down; ~65m total)
 *   LARGE_VUS                default 10   (pre-allocated VUs per lane,
 *   MID_VUS                  default 40    scaled to staging capacity —
 *   SMALL_VUS                default 80    maxVUs is 3× each; the §6
 *                                            profile documents the pools)
 *   CREDENTIALS_FILE         the staged credentials file: a JSON array of
 *                            [{ "email": "<owner email>",
 *                               "password": "<owner password>" }]   —
 *                            slot 0 = the large tenant, 1..50 mid,
 *                            51..550 small (modulo reuse when fewer;
 *                            never committed, .k6/ path).
 *   K6_BRANCH_ID / K6_CUSTOMER_ID / K6_ITEM_ID / K6_TAX_CODE_ID /
 *   K6_CASH_ACCOUNT_ID / K6_INVOICE_KIND / K6_INVOICE_DATE / K6_CURRENCY /
 *   K6_UNIT_PRICE / K6_QTY
 *                            optional; slot 0's posting fixture envs (same
 *                            meanings as smoke-posting.js). Absent → no
 *                            posting lane, reads only.
 *   WITHOUT a credentials file (or unreadable/not JSON/empty) every lane
 *   degrades to the anonymous plane: health checks plus a bare
 *   authenticated-surface request asserting the uniform 401 — tagged
 *   expected:"true" (README §e, the degradation law).
 *
 * STAGED PROCEDURE (k6/README.md §c carries the shared steps; the essentials)
 *   1. Bring the API up at BASE_URL on the §6 PRODUCTION-CLASS profile
 *      (the 10× gate run must pass HERE — §8: passing on weaker hardware
 *      does not close the gate); migrations through current; RLS on.
 *   2. Seed the §3 load model with the deterministic volume generator
 *      (the T1 tier: 1 large ≈100k docs + 50 mid ≈10k + 500 small ≈1k,
 *      the 60/25/15 mix asserted at every tier, realistic index bloat —
 *      no freshly-vacuumed utopia).
 *   3. Provision the tenant owners (provisionGATenantWithOwner shape) for
 *      the cohort and write .k6/k6-credentials.json (never commit) in
 *      §3 order: the large tenant first (slot 0), then the mids, then the
 *      smalls.
 *   4. Export slot 0's posting fixture ids (see smoke-posting.js
 *      CONFIGURATION) when the posting lane should ship.
 *   5. Derive the 10× base rate from the design-partner telemetry × the
 *      adoption forecast (§3) and write the derivation into the run
 *      report; pass it as FULLLOAD_BASE_RATE.
 *   6. Run (repo root):
 *      k6 run -e BASE_URL=https://prod-class.example.internal:3000 \
 *             -e FULLLOAD_BASE_RATE=<the §3-derived rate> \
 *             -e CREDENTIALS_FILE=.k6/k6-credentials.json \
 *             k6/full-load-ga.js
 *   7. Record the §7 report row: every target (p50/p95/p99), the lane
 *      rates, the DB baselines §4 (EXPLAIN top-10 appendix), the 10×
 *      derivation, hardware profile, commit SHA, k6 version.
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
var BASE_RATE = toInt(__ENV.FULLLOAD_BASE_RATE, 100);
var PEAK_MULT = toFloat(__ENV.FULLLOAD_PEAK_MULT, 1.5);

// The §3 tenant mix — user counts derive the lane shares (raw float).
var LARGE_USERS = toInt(__ENV.FULLLOAD_LARGE_USERS, 50);
var MID_USERS = toInt(__ENV.FULLLOAD_MID_USERS, 375);
var SMALL_USERS = toInt(__ENV.FULLLOAD_SMALL_USERS, 750);
var TOTAL_USERS = LARGE_USERS + MID_USERS + SMALL_USERS;
var LARGE_SHARE = LARGE_USERS / TOTAL_USERS;
var MID_SHARE = MID_USERS / TOTAL_USERS;
var SMALL_SHARE = SMALL_USERS / TOTAL_USERS;

// The §3 traffic profile (business-hours curve, peak window compressed).
var STAGE_RAMP = __ENV.FULLLOAD_RAMP || "5m";
var STAGE_HOLD = __ENV.FULLLOAD_HOLD || "30m";
var STAGE_PEAK_RAMP = __ENV.FULLLOAD_PEAK_RAMP || "10m";
var STAGE_PEAK_HOLD = __ENV.FULLLOAD_PEAK_HOLD || "15m";
var STAGE_DOWN = __ENV.FULLLOAD_DOWN || "5m";

// The lane VU pools, scaled to staging capacity (maxVUs = 3× below).
var LARGE_VUS = toInt(__ENV.LARGE_VUS, 10);
var MID_VUS = toInt(__ENV.MID_VUS, 40);
var SMALL_VUS = toInt(__ENV.SMALL_VUS, 80);

var CREDENTIALS_FILE = __ENV.CREDENTIALS_FILE || "";

// Slot 0's posting fixture envs (absent → reads only; see CONFIGURATION).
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
// there, at module top level) and parsed later in setup().
var CREDENTIALS_RAW = "";
if (CREDENTIALS_FILE !== "") {
  try {
    CREDENTIALS_RAW = open(CREDENTIALS_FILE);
  } catch (openError) {
    console.log("k6 full-load-ga: cannot read CREDENTIALS_FILE=" + CREDENTIALS_FILE + " (" + openError + ") — degrading to anonymous health/status checks");
  }
}

// -- metrics -------------------------------------------------------------------

// T-01: the interactive document list (accounting journal-entries), ms.
var docListDuration = new Trend("doc_list_duration", false);
// T-01 (sales arm): the sales invoice list, ms.
var invoiceListDuration = new Trend("invoice_list_duration", false);
// T-01 (purchases arm): the purchase document lists, ms.
var purchaseListDuration = new Trend("purchase_list_duration", false);
// T-02: the large-tenant posting lane (create→autopost), ms.
var postingDuration = new Trend("posting_duration", false);

// -- options -------------------------------------------------------------------

// The lane's §3 traffic-profile stages: ramp to the lane's base share over
// STAGE_RAMP, hold, ramp to the 1.5× peak, hold, down (integer truncation
// with |0 — VU arithmetic, never money math).
function laneStages(share) {
  var base = Math.max(1, (BASE_RATE * share) | 0);
  var peak = Math.max(base + 1, ((BASE_RATE * PEAK_MULT) * share) | 0);
  return [
    { duration: STAGE_RAMP, target: base },
    { duration: STAGE_HOLD, target: base },
    { duration: STAGE_PEAK_RAMP, target: peak },
    { duration: STAGE_PEAK_HOLD, target: peak },
    { duration: STAGE_DOWN, target: 0 },
  ];
}

// T-02's threshold only ships when the posting lane can run (README §e).
var THRESHOLDS = {
  // T-07: API error-rate under target load — < 0.1% 5xx among
  // 2xx+expected (the anonymous 401s are expected-tagged).
  http_req_failed: ["rate<0.001"],
  // T-01: the interactive document list p95 < 500 ms @ the seeded volumes.
  doc_list_duration: ["p(95)<500"],
  // T-01 (sales arm): invoice list p95 < 500 ms.
  invoice_list_duration: ["p(95)<500"],
  // T-01 (purchases arm): the purchase document lists p95 < 500 ms.
  purchase_list_duration: ["p(95)<500"],
};
if (POSTING_ENABLED) {
  // T-02: invoice posting p95 < 300 ms under 10× load.
  THRESHOLDS.posting_duration = ["p(95)<300"];
}

export var options = {
  scenarios: {
    large_lane: {
      // §3: the 1 large tenant (slot 0) — 50 users ≈ 4.3% of the traffic.
      executor: "ramping-arrival-rate",
      exec: "largeLane",
      timeUnit: "1s",
      stages: laneStages(LARGE_SHARE),
      preAllocatedVUs: LARGE_VUS,
      maxVUs: LARGE_VUS * 3,
    },
    mid_lane: {
      // §3: the 50 mid tenants (slots 1..50) — ≈ 32% of the traffic.
      executor: "ramping-arrival-rate",
      exec: "midLane",
      timeUnit: "1s",
      stages: laneStages(MID_SHARE),
      preAllocatedVUs: MID_VUS,
      maxVUs: MID_VUS * 3,
    },
    small_lane: {
      // §3: the 500 small tenants (slots 51..550) — ≈ 64% of the traffic.
      executor: "ramping-arrival-rate",
      exec: "smallLane",
      timeUnit: "1s",
      stages: laneStages(SMALL_SHARE),
      preAllocatedVUs: SMALL_VUS,
      maxVUs: SMALL_VUS * 3,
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
          console.log("k6 full-load-ga: credentials entry #" + i + " missing email/password — skipped");
          continue;
        }
        credentials.push({ email: entry.email, password: entry.password });
      }
    } catch (parseError) {
      console.log("k6 full-load-ga: CREDENTIALS_FILE is not a JSON array (" + parseError + ") — degrading to anonymous health/status checks");
    }
  }
  if (credentials.length === 0) {
    console.log("k6 full-load-ga: no provisioned credentials — running anonymous health/status checks only (the 10× gate needs the provisioned cohort)");
  } else if (credentials.length < 551) {
    console.log("k6 full-load-ga: " + credentials.length + " credential slots for the §3 cohort (large slot 0, mid 1..50, small 51..550) — slots reuse modulo (documented)");
  }
  return { credentials: credentials };
}

// Guard: with exec set on every scenario the default function never runs —
// if a k6 build ever routes here, fail loudly instead of silently no-oping.
export default function () {
  throw new Error("k6 full-load-ga: default function reached — scenario exec routing is misconfigured");
}

// -- shared per-VU state --------------------------------------------------------

var TOKENS = {}; // credential slot → cached x-session-token (per-VU runtime)

// -- helpers (ES5.1) -----------------------------------------------------------

function toInt(envValue, fallback) {
  var parsed = parseInt(envValue, 10);
  return isNaN(parsed) ? fallback : parsed;
}

function toFloat(envValue, fallback) {
  var parsed = parseFloat(envValue);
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

// Anonymous degrade: the T-01 document-list surface; the uniform 401 is
// the expected outcome — tagged expected:"true".
function anonymousStatus() {
  var res = http.get(BASE_URL + "/api/v1/accounting/journal-entries?limit=1", { tags: { expected: "true" } });
  check(res, {
    "anonymous accounting surface answered the uniform 401 (no oracle)": function (r) {
      return r.status === 401;
    },
  });
}

// Slot 0's seeded-tenant invoice payload (createInvoiceSchema shape; the
// Idempotency-Key is unique per iteration).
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

// The T-02 posting lane (large tenant only, when the fixture envs ride).
function postInvoice(data, slot) {
  var token = tokenForSlot(data, slot);
  if (token === "") {
    return;
  }
  var params = sessionHeaders(token);
  params.headers["Content-Type"] = "application/json";
  params.headers["Idempotency-Key"] = "k6-inv-" + __VU + "-" + __ITER;
  var started = nowMs();
  var res = http.post(BASE_URL + "/api/v1/sales/sales-invoices", JSON.stringify(invoicePayload()), params);
  postingDuration.add(nowMs() - started);
  check(res, {
    "T-02 sales invoice accepted (201 Created)": function (r) {
      return r.status === 201;
    },
  });
  if (res.status === 401) {
    TOKENS[slot] = undefined;
  }
}

// The §3 document mix (60/25/15 by iteration counter — the ga-fixtures
// distribution) for one tenant slot. slotKey is the §3 slot (large=0,
// mid=1..50, small=51..550); the actual credential is slotKey modulo the
// provisioned slots (documented reuse).
function runMix(data, slotKey, allowPosting) {
  if (data.credentials.length === 0) {
    healthChecks();
    anonymousStatus();
    sleep(1);
    return;
  }
  var slot = slotKey % data.credentials.length;
  var token = tokenForSlot(data, slot);
  if (token === "") {
    anonymousStatus();
    sleep(1);
    return;
  }

  var bucket = __ITER % 20;
  if (bucket < 12) {
    // Sales (60%): the invoice list + the T-01 document list.
    authedGet("/api/v1/sales/sales-invoices?limit=50", "sales invoice list", data, slot, invoiceListDuration);
    authedGet("/api/v1/accounting/journal-entries?limit=50", "journal-entries list", data, slot, docListDuration);
    if (allowPosting) {
      postInvoice(data, slot); // the large-tenant posting lane (T-02/T-08)
    }
  } else if (bucket < 17) {
    // Purchases (25%): the supplier-invoice + PO document lists.
    authedGet("/api/v1/purchasing/supplier-invoices?limit=50", "supplier-invoice list", data, slot, purchaseListDuration);
    authedGet("/api/v1/purchasing/purchase-orders?limit=50", "purchase-order list", data, slot, purchaseListDuration);
  } else {
    // Treasury (15%): the journal-entries list (§3's read arm).
    authedGet("/api/v1/accounting/journal-entries?limit=50", "journal-entries list", data, slot, docListDuration);
  }
  sleep(1);
}

// -- scenarios: the three §3 lanes -------------------------------------------------

export function largeLane(data) {
  // The 1 large tenant — §3 slot 0 (the posting fixtures' tenant).
  runMix(data, 0, POSTING_ENABLED);
}

export function midLane(data) {
  // The 50 mid tenants — §3 slots 1..50.
  runMix(data, 1 + (__VU % 50), false);
}

export function smallLane(data) {
  // The 500 small tenants — §3 slots 51..550.
  runMix(data, 51 + (__VU % 500), false);
}
