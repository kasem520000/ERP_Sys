/*
 * PHASE-059 · W-169 (T-17 load-test closure, D-20) · k6 smoke-posting — the
 * PERFORMANCE_TEST_PLAN §2 scenario-catalog row 2, quoted verbatim:
 *   "Smoke — posting | 20 VUs posting invoices + receipts against a seeded
 *    mid tenant for 5 min | T-02 p95 < 300 ms; no lock waits | every push
 *    after PHASE-007 (post-merge, staging)"
 *
 * WHAT IT IS
 *   The post-merge staging posting smoke: 20 VUs each posting one sales
 *   invoice per iteration (1 s pacing) via POST /api/v1/sales/sales-invoices
 *   — the T-02 lane on the staged surface. The controller answers 201
 *   Created with the invoice envelope; with the seeded tenant's
 *   sales.cash_autopost on (BR-005) a CASH invoice posts through the engine
 *   (journals + stock + tax) inside the create transaction, which is the
 *   T-02 critical path this Trend measures. Sessions ride the
 *   `x-session-token` header (POST /api/v1/identity/sessions login);
 *   every POST write carries its Idempotency-Key (IDEMPOTENCY §1.1 — a
 *   missing key is a loud 422; each iteration mints a fresh one).
 *
 *   Thresholds (§1): T-02 posting p95 < 300 ms (Trend posting_duration);
 *   zero 5xx — http_req_failed rate == 0 counted among 2xx/expected-4xx
 *   (the anonymous plane's uniform 401s are tagged { expected: "true" }).
 *   "No lock waits" is the run report's §4 baseline reading (posting-engine
 *   serialization per tenant only — no cross-tenant lock waits; the staging
 *   runbook watches the timeout log, this script surfaces it as latency).
 *
 * HONESTY NOTE (the deliverable is the script + the documented procedure)
 *   This sandbox does NOT execute k6 (no k6 binary; the run needs a live
 *   migrated API + provisioned credentials + seeded master data). The
 *   script below plus the STAGED PROCEDURE in this header is the
 *   hosted-tier procedure deliverable (W-169 T-17); syntax is validated
 *   with `node --check` (Node ≥ 22.7 auto-detects the ESM import syntax —
 *   the tests/performance/sync-fleet.js precedent validates the same way).
 *   The standing local evidence base is the in-repo vitest harnesses
 *   (apps/api/src/__db__/performance/*.db.spec.ts); this script is the
 *   HOSTED STAGING tier executed per the staged procedure in k6/README.md.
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
 *   BASE_URL                 default http://localhost:3000
 *   POSTING_VUS              default 20   (§2 row 2: 20 VUs)
 *   POSTING_DURATION         default 5m   (§2 row 2: 5 min)
 *   LOGIN_EMAIL/LOGIN_PASSWORD / CREDENTIALS_FILE
 *                            the seeded mid tenant's owner credential
 *                            (single slot — same shapes as smoke-core.js;
 *                            the file is a JSON array of
 *                            [{ "email": "...", "password": "..." }] and
 *                            lives under the staged .k6/ path, never
 *                            committed).
 *   K6_BRANCH_ID             required for the posting lane: the seeded
 *                            tenant's branch id (the invoice's branchId).
 *   K6_CUSTOMER_ID           required: the seeded AR partner id
 *                            (partners.kind CUSTOMER — the GA-CUST-01
 *                            fixture shape).
 *   K6_ITEM_ID               required: the seeded stock item id.
 *   K6_TAX_CODE_ID           optional: the seeded standard tax code; when
 *                            omitted the line posts untaxed (the schema
 *                            allows a null taxCodeId — the staged
 *                            procedure exports it for the VAT shape).
 *   K6_CASH_ACCOUNT_ID       required for the default CASH kind (the
 *                            service rejects a CASH invoice without the
 *                            G-02 DR leg's cashAccountId); not needed for
 *                            K6_INVOICE_KIND=CREDIT.
 *   K6_INVOICE_KIND          default CASH  (BR-005 cash auto-post = the
 *                            T-02 critical path through the posting
 *                            engine; CREDIT leaves a DRAFT — the report
 *                            notes the posture and the approve→post chain
 *                            is the deeper follow-up).
 *   K6_INVOICE_DATE          default today (ISO yyyy-mm-dd): must fall in
 *                            an OPEN accounting period of the seeded
 *                            tenant (the staged procedure pins it to the
 *                            seeded open period).
 *   K6_CURRENCY              default SAR (must equal the tenant base
 *                            currency for the CASH kind — the W-2 rule).
 *   K6_UNIT_PRICE            default 100.000000  (the fixture item's
 *                            unit price, ≤ 6 dp decimal string)
 *   K6_QTY                   default 1             (≤ 6 dp decimal string)
 *   WITHOUT the credentials AND fixture envs (the seeded-tenant payload
 *   needs master data — items, tax codes, partners — plus an OPEN
 *   accounting period), every VU degrades to the anonymous plane: health
 *   checks plus a bare authenticated-surface request asserting the uniform
 *   401 — tagged expected:"true" (README §e, the degradation law).
 *
 * STAGED PROCEDURE (k6/README.md §c carries the shared steps; the essentials)
 *   1. Bring the API up at BASE_URL (migrations through current; the seeded
 *      mid tenant ACTIVE with an OPEN accounting period covering
 *      K6_INVOICE_DATE).
 *   2. Provision the mid tenant + owner (provisionGATenantWithOwner shape /
 *      scripts/db-dev-credentials.ts), seed master data basics
 *      (seedMasterDataBasics: items, uoms, tax codes, partners + the CoA
 *      template), seed an ACTIVE cash account + on-hand stock for the
 *      fixture item (the CASH flow issues stock at post), and enable
 *      sales.cash_autopost on the tenant.
 *   3. Export the fixture ids from the helper: K6_BRANCH_ID, K6_CUSTOMER_ID,
 *      K6_ITEM_ID, K6_TAX_CODE_ID, K6_CASH_ACCOUNT_ID, K6_INVOICE_DATE.
 *   4. Write the credentials file (.k6/k6-credentials.json — never commit)
 *      or export LOGIN_EMAIL/LOGIN_PASSWORD.
 *   5. Run (repo root):
 *      k6 run -e BASE_URL=https://staging.example.internal:3000 \
 *             -e CREDENTIALS_FILE=.k6/k6-credentials.json \
 *             -e K6_BRANCH_ID=<uuid> -e K6_CUSTOMER_ID=<uuid> \
 *             -e K6_ITEM_ID=<uuid> -e K6_TAX_CODE_ID=<uuid> \
 *             -e K6_CASH_ACCOUNT_ID=<uuid> \
 *             k6/smoke-posting.js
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
var POSTING_VUS = toInt(__ENV.POSTING_VUS, 20);
var POSTING_DURATION = __ENV.POSTING_DURATION || "5m";
var LOGIN_EMAIL = __ENV.LOGIN_EMAIL || "";
var LOGIN_PASSWORD = __ENV.LOGIN_PASSWORD || "";
var CREDENTIALS_FILE = __ENV.CREDENTIALS_FILE || "";

// The posting fixture envs (the seeded tenant's master data — README §d).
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

// The posting lane needs branch + customer + item (and the cash account for
// the CASH kind). Without them each VU degrades to the anonymous plane.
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
    console.log("k6 smoke-posting: cannot read CREDENTIALS_FILE=" + CREDENTIALS_FILE + " (" + openError + ") — degrading to anonymous health/status checks");
  }
}

// -- metrics -------------------------------------------------------------------

// T-02: the invoice posting lane (create→autopost), ms.
var postingDuration = new Trend("posting_duration", false);

// -- options -------------------------------------------------------------------

// T-02's threshold only ships when the posting lane can run (README §e: a
// degraded run must not fail on a metric with no samples).
var THRESHOLDS = {
  // T-07 at smoke scale: zero 5xx / zero unexpected responses among
  // 2xx+expected (the anonymous 401s are expected-tagged).
  http_req_failed: ["rate==0"],
};
if (POSTING_ENABLED) {
  // T-02: invoice posting (approve→post incl. journals, stock, tax)
  // p95 < 300 ms — the critical path through the posting engine.
  THRESHOLDS.posting_duration = ["p(95)<300"];
}

export var options = {
  scenarios: {
    posting_loop: {
      // §2 row 2: 20 VUs posting invoices for 5 min (1 s pacing below).
      executor: "constant-vus",
      exec: "postingLoop",
      vus: POSTING_VUS,
      duration: POSTING_DURATION,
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
          console.log("k6 smoke-posting: credentials entry #" + i + " missing email/password — skipped");
          continue;
        }
        credentials.push({ email: entry.email, password: entry.password });
      }
    } catch (parseError) {
      console.log("k6 smoke-posting: CREDENTIALS_FILE is not a JSON array (" + parseError + ") — degrading to anonymous health/status checks");
    }
  }
  if (credentials.length === 0 && LOGIN_EMAIL !== "" && LOGIN_PASSWORD !== "") {
    credentials.push({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD });
  }
  if (credentials.length === 0 || !POSTING_ENABLED) {
    console.log("k6 smoke-posting: " +
      (POSTING_ENABLED
        ? "no provisioned credentials"
        : "posting fixture envs absent (need K6_BRANCH_ID/K6_CUSTOMER_ID/K6_ITEM_ID" +
          (K6_INVOICE_KIND === "CASH" ? "/K6_CASH_ACCOUNT_ID" : "") + ")" +
          (credentials.length === 0 ? " AND no provisioned credentials" : "")) +
      " — running anonymous health/status checks only (see the STAGED PROCEDURE in the header)");
  }
  return { credentials: credentials };
}

// Guard: with exec set on the scenario the default function never runs —
// if a k6 build ever routes here, fail loudly instead of silently no-oping.
export default function () {
  throw new Error("k6 smoke-posting: default function reached — scenario exec routing is misconfigured");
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

// Anonymous degrade: the sales module's own authenticated surface; the
// uniform 401 is the expected outcome — tagged expected:"true".
function anonymousStatus() {
  var res = http.get(BASE_URL + "/api/v1/sales/sales-invoices?limit=1", { tags: { expected: "true" } });
  check(res, {
    "anonymous sales surface answered the uniform 401 (no oracle)": function (r) {
      return r.status === 401;
    },
  });
}

// The seeded-tenant invoice payload (the controller's createInvoiceSchema):
// money as ≤6dp decimal strings; one line; CASH carries the G-02 DR leg's
// cashAccountId; the Idempotency-Key is unique per iteration.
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

// -- scenario: the §2 row 2 posting loop ------------------------------------------

export function postingLoop(data) {
  if (data.credentials.length === 0 || !POSTING_ENABLED) {
    healthChecks();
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
  var params = sessionHeaders(token);
  params.headers["Content-Type"] = "application/json";
  // IDEMPOTENCY §1.1: every POST /api/v1 write carries a unique key.
  params.headers["Idempotency-Key"] = "k6-inv-" + __VU + "-" + __ITER;

  var started = nowMs();
  var res = http.post(BASE_URL + "/api/v1/sales/sales-invoices", JSON.stringify(invoicePayload()), params);
  postingDuration.add(nowMs() - started);
  check(res, {
    "T-02 sales invoice accepted (201 Created)": function (r) {
      return r.status === 201;
    },
    "created invoice carries an id": function (r) {
      return typeof r.json("data.id") === "string";
    },
  });
  if (res.status === 401) {
    TOKENS[slot] = undefined; // session expired/rotated → re-login next iteration
  }
  // §2 row 2 pacing: one post per VU per second (20 VUs ≈ 20 posts/s — the
  // T-08 floor's smoke-scale neighborhood).
  sleep(1);
}
