/*
 * PHASE-059 · W-169 (T-17 load-test closure, D-20) · k6 mvp-candidate — the
 * PERFORMANCE_TEST_PLAN §2 scenario-catalog row 3, quoted verbatim:
 *   "MVP candidate load | Simulated day for the design-partner cohort:
 *    20 tenants, business-hours profile (8h compressed to 30 min), document
 *    mix 60/25/15 (§3) | T-01/T-02/T-04-interactive/T-07 | pre-MVP
 *    (PHASE-014) on staging"
 *
 * WHAT IT IS
 *   The simulated business day for the design-partner cohort: a ramping-VUs
 *   day profile (morning ramp → the midday double peak → afternoon → close,
 *   8h compressed to ~30 min) over 20 tenant credential slots
 *   (__VU % 20 picks the slot; CREDENTIALS_FILE supplies the logins —
 *   modulo reuse when fewer are provisioned), with the §3 document mix
 *   driven by the iteration counter (the ga-fixtures §3 distribution:
 *   iteration%20 → 0..11 sales 60%, 12..16 purchases 25%, 17..19
 *   treasury 15%):
 *     - sales:   GET /api/v1/sales/sales-invoices?limit=50 (invoice list)
 *                + GET /api/v1/accounting/journal-entries?limit=50 (the
 *                T-01 document list); every 20th sales iteration also
 *                runs the interactive-tier report
 *                POST /api/v1/reporting/report-runs {reportKey:
 *                "sales.daily-revenue", params, locale} (T-04-interactive
 *                — inline SUCCEEDED envelope, or the job {runId} polled
 *                max 10× / 2 s apart, tagged expected).
 *     - purchases: GET /api/v1/purchasing/supplier-invoices?limit=50 +
 *                GET /api/v1/purchasing/purchase-orders?limit=50.
 *     - treasury: GET /api/v1/treasury/expenses?limit=50 +
 *                GET /api/v1/treasury/cash-transfers?limit=50.
 *   The POST payload fixture envs are per-tenant, so the posting lane rides
 *   credential slot 0 only (the staged procedure's convention — the K6_*
 *   envs describe slot 0's seeded tenant) and fires on slot 0's sales
 *   iterations when present: POST /api/v1/sales/sales-invoices (T-02).
 *   When the fixture envs are absent the mix is READ-ONLY (documented —
 *   the read endpoints above are the complete read plane; the dedicated
 *   posting scenario is smoke-posting.js).
 *
 *   Thresholds (§1): T-01 document/invoice lists p95 < 500 ms; T-02 posting
 *   p95 < 300 ms (only when the posting lane ships); T-04-interactive
 *   p95 < 2 s; T-07 5xx < 0.1% — http_req_failed rate < 0.001 counted among
 *   2xx/expected-4xx (the anonymous plane's uniform 401s are tagged
 *   { expected: "true" }).
 *
 * HONESTY NOTE (the deliverable is the script + the documented procedure)
 *   This sandbox does NOT execute k6 (no k6 binary; the run needs a live
 *   migrated API + provisioned 20-tenant credentials + seeded data).
 *   The script below plus the STAGED PROCEDURE in this header is the
 *   hosted-tier procedure deliverable (W-169 T-17); syntax is validated
 *   with `node --check` (Node ≥ 22.7 auto-detects the ESM import syntax —
 *   the tests/performance/sync-fleet.js precedent validates the same way).
 *   The standing local evidence base is the in-repo vitest harness
 *   mvp-candidate.local.spec.ts (the recorded PHASE-014 local substitute);
 *   this script is the HOSTED STAGING tier executed per k6/README.md.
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
 *   BASE_URL              default http://localhost:3000
 *   MVP_TENANTS           default 20   (§2 row 3: the cohort size — the
 *                         __VU % MVP_TENANTS slot picker)
 *   CREDENTIALS_FILE      the staged credentials file: a JSON array of
 *                         [{ "email": "<tenant owner email>",
 *                            "password": "<owner password>" }]   — 20
 *                         slots (slot 0 = the posting tenant when the K6_*
 *                         fixture envs ride; modulo reuse when fewer
 *                         slots are provisioned). Never committed (.k6/).
 *   MVP_REPORT_KEY        default sales.daily-revenue (the interactive
 *                         dashboard tier — WINDOW_PARAMS dateFrom/dateTo)
 *   REPORT_DATE_FROM      default 2026-01-01 (the seeded fiscal-year
 *   REPORT_DATE_TO        default 2026-12-31  window)
 *   LOCALE                default en (ar/en — the report params carry it)
 *   K6_BRANCH_ID / K6_CUSTOMER_ID / K6_ITEM_ID / K6_TAX_CODE_ID /
 *   K6_CASH_ACCOUNT_ID / K6_INVOICE_KIND / K6_INVOICE_DATE / K6_CURRENCY /
 *   K6_UNIT_PRICE / K6_QTY
 *                         optional; slot 0's posting fixture envs (same
 *                         meanings as smoke-posting.js). Absent → the mix
 *                         is read-only and the T-02 threshold is omitted.
 *   WITHOUT a credentials file (or unreadable/not JSON/empty) the run
 *   degrades to the anonymous plane: health checks plus a bare
 *   authenticated-surface request asserting the uniform 401 — tagged
 *   expected:"true" (README §e, the degradation law).
 *
 * STAGED PROCEDURE (k6/README.md §c carries the shared steps; the essentials)
 *   1. Bring the API up at BASE_URL (migrations through current; every
 *      cohort tenant ACTIVE with an OPEN accounting period; the §3 volume
 *      generator seeded — realistic distributions, RLS on).
 *   2. Provision the 20 design-partner tenants + owners
 *      (provisionGATenantWithOwner shape / scripts/db-dev-credentials.ts)
 *      and seed each tenant's master data basics (items, uoms, tax codes,
 *      partners + the CoA template — seedMasterDataBasics).
 *   3. Write .k6/k6-credentials.json (never commit): a JSON array, one
 *      {email, password} per tenant owner, 20 entries (slot 0 first —
 *      the posting tenant when the fixture envs ride).
 *   4. Export slot 0's posting fixture ids from the helper (see
 *      smoke-posting.js CONFIGURATION) when the T-02 lane should ship.
 *   5. Run (repo root):
 *      k6 run -e BASE_URL=https://staging.example.internal:3000 \
 *             -e CREDENTIALS_FILE=.k6/k6-credentials.json \
 *             k6/mvp-candidate.js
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
var MVP_TENANTS = toInt(__ENV.MVP_TENANTS, 20);
var CREDENTIALS_FILE = __ENV.CREDENTIALS_FILE || "";
var MVP_REPORT_KEY = __ENV.MVP_REPORT_KEY || "sales.daily-revenue";
var REPORT_DATE_FROM = __ENV.REPORT_DATE_FROM || "2026-01-01";
var REPORT_DATE_TO = __ENV.REPORT_DATE_TO || "2026-12-31";
var LOCALE = __ENV.LOCALE || "en";

// Slot 0's posting fixture envs (absent → read-only mix; see CONFIGURATION).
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
    console.log("k6 mvp-candidate: cannot read CREDENTIALS_FILE=" + CREDENTIALS_FILE + " (" + openError + ") — degrading to anonymous health/status checks");
  }
}

// -- metrics -------------------------------------------------------------------

// T-01: the interactive document list (accounting journal-entries), ms.
var docListDuration = new Trend("doc_list_duration", false);
// T-01: the sales invoice list, ms.
var invoiceListDuration = new Trend("invoice_list_duration", false);
// T-01 (the purchases arm of the §3 mix): supplier-invoice + PO lists, ms.
var purchaseListDuration = new Trend("purchase_list_duration", false);
// T-01 (the treasury arm of the §3 mix): expense + cash-transfer lists, ms.
var treasuryListDuration = new Trend("treasury_list_duration", false);
// T-04 interactive: the dashboard-tier report run (create→terminal), ms.
var interactiveReportDuration = new Trend("interactive_report_duration", false);
// T-02: the slot-0 posting lane (create→autopost), ms.
var postingDuration = new Trend("posting_duration", false);

// -- options -------------------------------------------------------------------

// T-02's threshold only ships when the posting lane can run (README §e).
var THRESHOLDS = {
  // T-07: API error-rate under target load — < 0.1% 5xx among
  // 2xx+expected (the anonymous 401s are expected-tagged).
  http_req_failed: ["rate<0.001"],
  // T-01: interactive document list p95 < 500 ms.
  doc_list_duration: ["p(95)<500"],
  // T-01 (sales arm): invoice list p95 < 500 ms.
  invoice_list_duration: ["p(95)<500"],
  // T-01 (purchases arm): the purchase document lists p95 < 500 ms.
  purchase_list_duration: ["p(95)<500"],
  // T-01 (treasury arm): the treasury lists p95 < 500 ms.
  treasury_list_duration: ["p(95)<500"],
  // T-04 interactive tier: report generation p95 < 2 s.
  interactive_report_duration: ["p(95)<2000"],
};
if (POSTING_ENABLED) {
  // T-02: invoice posting p95 < 300 ms (the slot-0 lane's sample count —
  // the dedicated posting scenario is smoke-posting.js).
  THRESHOLDS.posting_duration = ["p(95)<300"];
}

export var options = {
  scenarios: {
    mvp_day: {
      // §2 row 3: the business-hours day (8 h compressed to 30 min) —
      // steady morning low, the midday double peak, the afternoon lull,
      // close-of-business decay (the month-end storm itself is the spike
      // scenario, §2 row 6).
      executor: "ramping-vus",
      exec: "mvpDay",
      stages: [
        { duration: "5m", target: 10 },
        { duration: "10m", target: 20 },
        { duration: "10m", target: 10 },
        { duration: "5m", target: 0 },
      ],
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
          console.log("k6 mvp-candidate: credentials entry #" + i + " missing email/password — skipped");
          continue;
        }
        credentials.push({ email: entry.email, password: entry.password });
      }
    } catch (parseError) {
      console.log("k6 mvp-candidate: CREDENTIALS_FILE is not a JSON array (" + parseError + ") — degrading to anonymous health/status checks");
    }
  }
  if (credentials.length === 0) {
    console.log("k6 mvp-candidate: no provisioned credentials — running anonymous health/status checks only (see the STAGED PROCEDURE in the header)");
  } else if (credentials.length < MVP_TENANTS) {
    console.log("k6 mvp-candidate: " + credentials.length + " credential slots for a " + MVP_TENANTS + "-tenant cohort — slots reuse modulo (documented)");
  }
  return { credentials: credentials };
}

// Guard: with exec set on the scenario the default function never runs —
// if a k6 build ever routes here, fail loudly instead of silently no-oping.
export default function () {
  throw new Error("k6 mvp-candidate: default function reached — scenario exec routing is misconfigured");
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

// One authenticated GET: measures the given Trend (when non-null), asserts
// 200 with a per-surface label, and invalidates the cached token on a 401
// (expired/rotated session → re-login next iteration).
function authedGet(path, label, data, slot, trend) {
  var token = tokenForSlot(data, slot);
  if (token === "") {
    return null;
  }
  var started = nowMs();
  var res = http.get(BASE_URL + path, sessionHeaders(token));
  if (trend !== null) {
    trend.add(nowMs() - started);
  }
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

// Anonymous degrade: the accounting document-list surface; the uniform 401
// is the expected outcome — tagged expected:"true".
function anonymousStatus() {
  var res = http.get(BASE_URL + "/api/v1/accounting/journal-entries?limit=1", { tags: { expected: "true" } });
  check(res, {
    "anonymous accounting surface answered the uniform 401 (no oracle)": function (r) {
      return r.status === 401;
    },
  });
}

// The interactive-tier report run: POST /api/v1/reporting/report-runs
// {reportKey, params, locale} — inline returns data.status SUCCEEDED with
// data.result; the job path returns {runId, queued:true, status:"QUEUED"}
// and is polled (≤ pollMax polls, 2 s apart — tagged expected) to the
// terminal state, then the stored result envelope is fetched once. Returns
// the create→terminal wall-clock ms, or -1 when the run did not answer.
function runInteractiveReport(data, slot, pollMax) {
  var token = tokenForSlot(data, slot);
  if (token === "") {
    return -1;
  }
  var params = sessionHeaders(token);
  params.headers["Content-Type"] = "application/json";
  params.headers["Idempotency-Key"] = "k6-run-" + __VU + "-" + __ITER;
  var started = nowMs();
  var res = http.post(
    BASE_URL + "/api/v1/reporting/report-runs",
    JSON.stringify({
      reportKey: MVP_REPORT_KEY,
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
      TOKENS[slot] = undefined;
    }
    return -1;
  }
  if (res.json("data.status") === "SUCCEEDED") {
    check(res, {
      "report run SUCCEEDED inline (T-04 interactive tier)": function (r) {
        return r.json("data.result") !== null && r.json("data.result") !== undefined;
      },
    });
    return nowMs() - started;
  }
  var runId = res.json("data.runId");
  if (typeof runId !== "string") {
    return -1;
  }
  // The job path: poll to terminal (≤ pollMax polls, 2 s apart, tagged
  // expected — the poll lane is the staged reporting surface).
  var pollParams = sessionHeaders(token);
  pollParams.tags = { expected: "true" };
  var finalStatus = "";
  var lastPoll = null;
  for (var poll = 0; poll < pollMax; poll++) {
    sleep(2);
    lastPoll = http.get(BASE_URL + "/api/v1/reporting/report-runs/" + encodeURIComponent(runId), pollParams);
    if (lastPoll.status === 401) {
      TOKENS[slot] = undefined;
      return -1;
    }
    finalStatus = typeof lastPoll.json("data.status") === "string" ? lastPoll.json("data.status") : "";
    if (finalStatus === "SUCCEEDED" || finalStatus === "FAILED") {
      break;
    }
  }
  if (lastPoll === null) {
    return -1;
  }
  var checks = {};
  checks[MVP_REPORT_KEY + " run reached SUCCEEDED within the poll budget"] = function (r) {
    return r.json("data.status") === "SUCCEEDED";
  };
  check(lastPoll, checks);
  if (finalStatus === "SUCCEEDED") {
    // The stored result envelope (the export source of truth).
    http.get(BASE_URL + "/api/v1/reporting/report-runs/" + encodeURIComponent(runId) + "/result", pollParams);
  }
  return nowMs() - started;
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

// The slot-0 posting lane (T-02). Returns the posting wall-clock ms, or -1.
function postInvoice(data, slot) {
  var token = tokenForSlot(data, slot);
  if (token === "") {
    return -1;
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
    return -1;
  }
  return nowMs() - started;
}

// -- scenario: the §2 row 3 simulated day -----------------------------------------

export function mvpDay(data) {
  if (data.credentials.length === 0) {
    healthChecks();
    anonymousStatus();
    sleep(1);
    return;
  }
  var slot = __VU % MVP_TENANTS; // the per-VU tenant picker (§2: 20 tenants)
  var token = tokenForSlot(data, slot);
  if (token === "") {
    anonymousStatus();
    sleep(1);
    return;
  }

  // The §3 document mix by iteration counter (the ga-fixtures
  // distribution): 0..11 sales (60%), 12..16 purchases (25%),
  // 17..19 treasury (15%).
  var bucket = __ITER % 20;
  if (bucket < 12) {
    // Sales (60%): the invoice list + the T-01 document list.
    authedGet("/api/v1/sales/sales-invoices?limit=50", "sales invoice list", data, slot, invoiceListDuration);
    authedGet("/api/v1/accounting/journal-entries?limit=50", "journal-entries list", data, slot, docListDuration);
    if (bucket === 0) {
      // Every 20th sales iteration: the T-04-interactive report sample.
      var reportMs = runInteractiveReport(data, slot, 10);
      if (reportMs >= 0) {
        interactiveReportDuration.add(reportMs);
      }
    }
    if (POSTING_ENABLED && slot === 0) {
      // The slot-0 posting lane (the staged convention: the K6_* fixture
      // envs describe credential slot 0's tenant).
      postInvoice(data, slot);
    }
  } else if (bucket < 17) {
    // Purchases (25%): the supplier-invoice + PO document lists.
    authedGet("/api/v1/purchasing/supplier-invoices?limit=50", "supplier-invoice list", data, slot, purchaseListDuration);
    authedGet("/api/v1/purchasing/purchase-orders?limit=50", "purchase-order list", data, slot, purchaseListDuration);
  } else {
    // Treasury (15%): the expense + cash-transfer lists.
    authedGet("/api/v1/treasury/expenses?limit=50", "treasury expense list", data, slot, treasuryListDuration);
    authedGet("/api/v1/treasury/cash-transfers?limit=50", "treasury cash-transfer list", data, slot, treasuryListDuration);
  }
  sleep(1);
}
