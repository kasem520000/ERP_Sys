# External Integrations — Adapter Catalog & Authoring Guide

> **Status:** STABLE · **Owner:** Offline & API Architecture · **Updated:** 2026-12-05
>
> **[Dated 2026-12-05 (PHASE-055 W-92 — T-12):** the integration recipes joined as
> §5 — the TESTED Zapier/Make/n8n/CRM recipes.**]**
>
> **[Dated 2026-11-19 (PHASE-047 W-4 — T-10):** the HR export/import bridges joined as
> **§3.10** — the documented file-contract surface (DF-51/N-14): three export contracts +
> two import paths over the existing machinery, **no live connectors** (the PHASE-055
> public API platform is the live-connector substrate). The registry table below carries
> the row.**]
>
> **[Dated 2026-12-07 (PHASE-056 W-112 — T-16):** the payments & commerce
> integrations delivered their adapter set — the registry rows below flipped to
> the DELIVERED record and §3.3/§3.6/§3.7/§3.8 carry the per-adapter delivery
> notes (the DR-002 resolution's four payment adapters · the W-109 aggregator
> bank feeds · the W-104/W-105 sealed-token commerce connectors + staging ·
> the W-108 carriers behind the PHASE-023 ShippingPort).]**
>
> **[Dated 2026-12-06 (PHASE-056 W-107 — T-12, IN-08):** the marketplace SP-API
> documented paths joined as **§3.11** — the Amazon SP-API + Noon partner-API
> connection models, order-ingestion paths, and limitation notes (D-14's
> documented paths; the placeholder-port law until verified partner
> credentials exist — no live connectors, no fabricated endpoints). The
> registry table below carries the row.**]

The registry of external integration adapters and the rules for authoring them. An
**adapter** is a versioned implementation of a **port** (a module-owned interface),
isolated from the core per the integration discipline of
[ADR-0010](../../architecture/ADR/ADR-0010-tax-jurisdiction-packs.md) §4: the core never
imports adapter details; adapters read domain data and write their own records (e.g.,
`e_invoicing_submissions`, [../../database/ENTITY_CATALOG.md](../../database/ENTITY_CATALOG.md)).
Status legend: **PLANNED** = specified in this blueprint, not implemented. Nothing here is
implemented against unverified assumptions (§4, the NO-FABRICATION rule).

## 1. Adapter authoring rules (normative)

1. **Port first**: the owning module defines a versioned port interface + typed results +
   error taxonomy; the adapter implements it. Ports live in `packages/contracts`-adjacent
   module code, never inside `apps/`.
2. **Isolation**: core code never references adapter classes, provider names, or wire
   formats. Adapters never write business tables directly — only via domain services or
   their own registry tables.
3. **Credentials**: all secrets via the platform secrets store —
   [../../security/SECRETS_MANAGEMENT.md](../../security/SECRETS_MANAGEMENT.md)
   (encryption at rest, scoped access, usage audit, expiry monitoring); never in job
   payloads ([ADR-0008](../../architecture/ADR/ADR-0008-jobs-redis.md) §5), never in
   tenant settings plaintext.
4. **Retry & idempotency contract**: outbound calls are executed by pg-boss jobs —
   idempotent handlers, exponential backoff with cap, dead-letter with alerting
   ([ADR-0008](../../architecture/ADR/ADR-0008-jobs-redis.md)). Every adapter declares its
   (a) natural idempotency key (provider request id / our submission id), (b) retry
   safety (is a duplicate call harmless? if not, provider dedupe token is mandatory),
   (c) timeout budget, and (d) circuit-breaker policy (failures degrade the feature, not
   the platform).
5. **Observability**: every adapter emits per-call metrics (latency, outcome), structured
   logs with correlation ids, and state-machine transitions on its registry rows
   ([../../architecture/OBSERVABILITY.md](../../architecture/OBSERVABILITY.md)).
6. **Contract tests**: each adapter ships a sandbox/mock contract test (recorded
   interactions); live-provider tests are gated on credentials in staging only.

## 2. Registry

| Adapter | Purpose | Phase | Status | Port / owner |
|---------|---------|-------|--------|--------------|
| **ZATCA e-invoicing** (KSA clearance/reporting) | Regulatory e-invoice generation/signing/submission | PHASE-023 | PLANNED (gated on verified official specs) | `EInvoicingAdapter` · tax module · architecture: [../../localization/E_INVOICING_ARCHITECTURE.md](../../localization/E_INVOICING_ARCHITECTURE.md) |
| **Egypt ETA** (e-invoice/e-receipt) | Regulatory submission | PHASE-023 (evaluation track) | PLANNED — begins only after official-doc review + decision record | `EInvoicingAdapter` · tax module |
| **Payment provider** (the invoice payment-links rail: hosted checkout + refunds + the reconciliation webhooks) | Tenant invoice collection — the payer completes on the provider's hosted page; the platform reconciles the callbacks to receipts | PHASE-014 (port + billing webhook precedent) → PHASE-056 | **DELIVERED (W-99, 2026-12-06 — DR-002 RESOLVED: Moyasar the production candidate; HyperPay/Tap/PayTabs sandboxed; the sandbox harness)** | `PaymentsProviderPort` · payments module (§3.3) |
| **Email (SMTP)** + mailpit (dev) | Invitations, notifications, login alerts | PHASE-003 | PLANNED | `MailerPort` · notifications module ([A-008](../../ASSUMPTIONS_AND_OPEN_QUESTIONS.md)) |
| **SMS / push (FCM)** | Outbound SMS; Android push notifications | PHASE-022+ | PLANNED | `NotificationChannelPort` · notifications module ([ADR-0014](../../architecture/ADR/ADR-0014-android-expo.md) §4) |
| **Bank statement format** adapters | Parse downloaded statements into `bank_statement_lines` | PHASE-008 | PLANNED (CSV/Excel families first; bank-specific parsers additive) | `StatementParserPort` · treasury module |
| **E-commerce platform** adapters (order/channel import + fulfillment write-back) | Pull orders, push stock/prices | PHASE-023+ | **DELIVERED (W-104/W-105, 2026-12-06 — Salla/Zid/Shopify/WooCommerce behind the existing commerce-port; the sealed-token store + the staging rail)** | `CommerceChannelPort` · integrations/sales module (§3.7) |
| **Shipping providers** | Rate quotes, label printing, tracking | post-MVP → PHASE-056 | **DELIVERED (W-108, 2026-12-07 — Aramex/SMSA/DHL behind the PHASE-023 ShippingPort: quote/label/milestones + the 041-channel notifications — S-13 closed; the unvalidated-wire honest limits)** | `ShippingPort` · integrations module (§3.8) |
| **Bank feed aggregators** (statement fetch/import) | The aggregator statement import into the EXISTING bank reconciliation | PHASE-056 | **DELIVERED (W-109, 2026-12-07 — the file-hash dedup; the lines land in the EXISTING bank_statements/bank_statement_lines through the EXISTING parser surfaces — no new engine)** | `StatementParserPort` (the existing surface) · integrations/treasury module (§3.6) |
| **HR export/import bridges** (employee master, employment + org snapshot, appraisal results; appraisal + training-completions imports) | The external-HR data exchange (DF-51/N-14): documented CSV/JSON file contracts with row-level validation reports — **NOT live connectors** | PHASE-047 | **DELIVERED (W-4, 2026-11-19)** | `TalentBridgesService` · hr module (§3.10) |
| **Marketplace SP-API paths** (Amazon Selling Partner API · Noon partner API) | The marketplace order ingestion's documented paths (IN-08): the connection models + the order-ingestion paths + the limitation notes — **documented paths only, no live connectors** (the ingestion follows the staging pipeline where the API permits, gated on the owner's partner credentials) | PHASE-056 | **DOCUMENTED (W-107, 2026-12-06)** | docs only (§3.11; the placeholder-port law) |
| **Barcode / scale device interfaces** (POS) | Scanner/scale input at the terminal | PHASE-016 | PLANNED | device-side (not a server port — see note §3.9) |

## 3. Per-adapter contracts (sketch + rules)

### 3.1 ZATCA e-invoicing — `EInvoicingAdapter`

```ts
interface EInvoicingAdapter {
  readonly id: 'zatca';  readonly supportedDocTypes: readonly DocumentType[];
  generate(doc: PostedDocumentRef): Promise<GeneratedPayload>;   // payload + hash + QR
  sign(payload: GeneratedPayload, ctx: TenantContext): Promise<SignedPayload>;
  submit(signed: SignedPayload): Promise<SubmissionRef>;          // clearance | reporting
  poll(ref: SubmissionRef): Promise<SubmissionOutcome>;           // ACCEPTED(uuid) | REJECTED(codes)
}
```

Credential handling: authority-issued certificates/CSRs are highest-sensitivity — signing
job access only, usage audited, expiry monitored
([../../localization/E_INVOICING_ARCHITECTURE.md](../../localization/E_INVOICING_ARCHITECTURE.md) §3).
Retries: submission jobs retry with provider request dedupe; authority status is written
to `e_invoicing_submissions` only. **Authority acceptance is NEVER inferred from local
state** — the registry status is the sole source of truth (directive §12).

### 3.2 Egypt ETA — `EInvoicingAdapter` (second implementation)

Same port, same rules. **Evaluation gate**: official API documentation review, enrollment
process confirmation, and an approving decision record BEFORE any implementation
([RISK-007](../../planning/RISK_REGISTER.md),
[../../localization/E_INVOICING_ARCHITECTURE.md](../../localization/E_INVOICING_ARCHITECTURE.md) §4).

### 3.3 Payment provider — `PaymentsProviderPort`

**DELIVERED (PHASE-056 W-99, 2026-12-06 — DR-002 RESOLVED).** The port as
the invoice-collection plane: `createPaymentLink` · `refundPayment` ·
`fetchPaymentLink` (the callback-verification floor: the AUTHORITATIVE
re-fetch — never trust the callback alone) + the fake authority (the
documented-shape harness — the fake-eta pattern). The adapter set per
[DR-002](../../decisions/product/DR-002-payment-provider-selection.md)
(Moyasar the production candidate: the documented REST — `POST /v1/invoices`
with the smallest-currency-unit convention + the callback/success/back URL
shapes + the basic-auth convention; the refund; the re-fetch) · Tap (the
sandboxed Charges API with the bearer `sk_test` convention + the hosted
`transaction.url` page + the refunds API) · HyperPay + PayTabs (the sandboxed
hosted-checkout pattern behind env-configured bases — the placeholder-port
law: NO fabricated wire endpoints; the unconfigured base refuses typed
naming the DR-002 pre-production checklist) + the sandbox harness. The
reconciliation rides INV-041's ingestion ledger (§3.3's original
signature-verification discipline delivered as the platform's documented
HMAC scheme — `t={unix},v1=HMAC-SHA256(secret, "{t}.{rawBody}")` + the ±300s
tolerance + the S-11 dual-secret rotation window); the refunds carry the
explicit major-unit amounts; the BNPL capture records the provider's plan
+ fee VERBATIM (G-74 — the honesty floor: the fee exists ONLY as the
provider's response or a documented fixture, never a claimed tariff). The
manual-invoice fallback stands ([A-009](../../ASSUMPTIONS_AND_OPEN_QUESTIONS.md))
— the rail is additive to the existing collections plane.

### 3.4 Email — `MailerPort`

`send(message: TemplatedEmail): Promise<DeliveryReceipt>` — template ids versioned in the
notifications module; failures retry (backoff), then dead-letter + alert. Dev
environment: **mailpit** container; production: SMTP provider via secrets store. Emails
carry no secrets (single-use links only).

### 3.5 SMS / push FCM — `NotificationChannelPort`

`deliver(notification: ChannelMessage): Promise<DeliveryReceipt>` — FCM device tokens come
from the device registry (opt-in per device); SMS providers TBD per market. Delivery is
best-effort with retry + per-tenant quota; template + locale (ar/en) resolved before the
call. Phase-gated with the Android app (PHASE-022+).

PHASE-022 status: the skeleton landed — `NotificationChannelPort`
(`send(request): Promise<{ok, providerMessageId?, error?}>`, the SmtpTransport seam
convention) + `FcmChannelAdapter` in `apps/api/src/modules/notifications/` (disabled
unless `FCM_CREDENTIALS` is set — the DisabledSmtpTransport pattern), the device-token
opt-in surface `PUT /api/v1/devices/:id/push-token` (default OFF), and the fake-FCM
contract tests (locale resolution, opt-in, quota, retry, no financial payloads).

### 3.6 Bank statement formats — `StatementParserPort`

`parse(file: StatementFileRef): ParsedStatement` — pure functions per format family
(CSV/Excel), idempotent per (statement, checksum); unknown/unparseable lines park for
manual mapping (never guessed amounts into `bank_statement_lines`). Format registry grows
per bank; each parser declares columns it requires.

**DELIVERED (PHASE-056 W-109, 2026-12-07 — the bank feeds).** The aggregator
statement import rides this existing surface: `bank_feed_imports` (the
BF- register with the `(tenant, file_hash)` dedup — the same file re-fetched
is INERT) + the lines land in the EXISTING
`bank_statements`/`bank_statement_lines` through the EXISTING
`StatementImportService` (the 053 parser surfaces — NO new engine); a
malformed file marks the feed FAILED with the honest error detail (never a
fabricated success).

### 3.7 E-commerce platforms — `CommerceChannelPort`

`pullOrders(cursor) / pushPrice(list) / pushStock(levels)` — per-channel credentials
tenant-scoped; import is upsert-by-natural-key (channel order id) + `Idempotency-Key` per
batch; conflict policy for imported orders is **server-decision** (same as any financial
document — no LWW, [ADR-0012](../../architecture/ADR/ADR-0012-offline-sync.md)).

**DELIVERED (PHASE-056 W-104/W-105, 2026-12-06 — the sealed-token connections +
the staging rail).** The four platforms (Salla · Zid · Shopify ·
WooCommerce) behind the unchanged PHASE-023 port: the OAuth exchanges
(Salla/Zid/Shopify through the authorization code; WooCommerce through the
admin-created consumer key + secret) with the tokens SEALED at rest (the
AES-256-GCM envelope — the 055 webhook-secret pattern; shown once at
connect and rotation, never a plain credential column); the documented
refresh grant rotating the sealed triples in ONE write (the honest
per-platform refusals where no refresh exists — Shopify's offline tokens ·
WooCommerce's admin keys); the health floor (the REAL last-call outcome
recorded verbatim — never a fabricated healthy face); the deliberate
disconnect with its stamps. The staging rail (W-105): the item match rules
(SKU exact 1.0 · barcode exact 0.9 · name+price 0.6 at the floor · the
drift 0.4 below) + **the NEVER-AUTO-POST law** (any below-floor line lands
the row REVIEW — the mapping refuses until a human decides; the financial
drift ⇒ CONFLICT with the previous payload preserved — the server-decision
letter above, delivered); the draft mapping rides the EXISTING
sales-invoice service (a DRAFTED row is still a DRAFT — posting a human
act); the fulfillment write-back (W-106) rides the same connection (the
round trip: the pull → the staging → the draft → the post → the push).

### 3.8 Shipping providers — `ShippingPort` (the PHASE-023 reserved port, delivered at PHASE-056)

Same discipline — the port boundary reserved since PHASE-023, implemented at
W-108: the Aramex/SMSA/DHL adapters (the rate quotes · the label creation ·
the milestone tracking) with the carrier's OWN response figures preserved
VERBATIM on the CS- shipment register rows (never a fabricated tariff — a
fixture is required, the same honesty floor as the payment fees); the
append-only milestone ledger (a re-poll never duplicates; the 041-channel
milestone notifications with the notified-at stamps — S-13 closed); the
invoice shipment panel (the "where is my order" answer's data). The honest
limits: the Aramex/SMSA wire shapes are NOT validated against live
endpoints (the unvalidated-wire refusals — typed 422s, never a fabricated
SOAP envelope) until the owner's carrier credentials exist; DHL rides the
documented fixture surface (the fake-carrier harness — the fake-eta
pattern).

### 3.9 Barcode / scale interfaces (POS, PHASE-016)

Not a server adapter: scanner/scale input is **device-side** (Tauri plugin /
keyboard-wedge handling in the POS client). It appears in this registry to keep the
"peripheral integration" decision visible: no server round-trip may sit in the scanning
hot path; scale formats are validated client-side against item UoM data from the pulled
cache ([../../offline/OFFLINE_CAPABILITIES_MATRIX.md](../../offline/OFFLINE_CAPABILITIES_MATRIX.md) row 4).

### 3.10 HR export/import bridges — the documented file contracts (PHASE-047, T-10)

The external-HR data exchange (DF-51/N-14): **documented file bridges over the existing
machinery — no live connectors ship here.** The exports ride the 046 remittance-export
precedent (read-only + audited, the file streams under `@Res()` — bytes not envelope); the
imports ride the attendance-import precedent (row-level validation reports, typed reasons).
The PHASE-055 public API platform is the live-connector substrate. All five surfaces are
tenant-RLS'd; every export generation and import run is audited (`hr.bridge_exported` /
`hr.bridge_import_run`).

**THE A-4 PII CROSS-CHECK (binding, structural):** every contract's field list was checked
against the PII inventory ([../../security/DATA_PROTECTION.md](../../security/DATA_PROTECTION.md) §3)
at implementation — the payslips/remittance precedent governs: **employee code + name;
never national_id / bank fields / document numbers / nationality / probation end; no
free-form notes/comments; no payroll money axes.** The forbidden list is a typed constant
(`hr/domain/talent-bridge.ts`) and the unit spec walks every contract column against it —
a future column that smuggles a PII axis fails the suite before it can fail an audit.

#### 3.10.1 The export contracts (CSV/JSON)

Query parameters: `format=csv|json` (default `csv`) · `locale=ar|en` (default `ar`, the
header language). CSV = UTF-8 with BOM (Excel Arabic), RFC 4180 quoting, CRLF, the header
row in the locale. JSON = the same rows under a self-describing envelope
(`{contract, version, generatedAt, locale, columns, rowCount, rows}`). The bounded-row
ceiling is 10,000 per export (a bigger pull is a deliberate migration, not a bridge).

**`hr.employee-master` v1** — `GET /api/v1/hr/bridges/exports/employee-master`
(`payroll.employees.view`). One row per employee:

| Field | Type | Notes |
|---|---|---|
| `employeeCode` | text | the printed code — the exchange's person axis |
| `employeeName` / `employeeNameAr` | text | both names always ship (the master data) |
| `contractType` | text | FULL_TIME / PART_TIME / … |
| `employmentStatus` | text | ACTIVE / TERMINATED |
| `hireDate` / `terminationDate` | date | ISO-8601, `.` separator |

**`hr.employment-org-snapshot` v1** — `GET /api/v1/hr/bridges/exports/employment-org-snapshot`
(`payroll.employees.view`). One row per employee: the employment record enriched with the
D-01 placement extension + the org snapshot axes. Fields: the five employment columns above
plus `positionCode`, `positionTitle`, `positionTitleAr`, `positionGrade`, `positionStatus`,
`orgUnitCode`, `orgUnitName`, `orgUnitNameAr`, `orgUnitPath` (the materialized path — the
tree position), `orgUnitActive`, `reportsToPositionCode`. A position-less employee ships
with empty placement columns (the master stays valid — D-01's own law); an org unit with no
holders is the org plane's own surface (the snapshot is the *employment view* of the org —
the documented boundary).

**`hr.appraisal-results` v1** — `GET /api/v1/hr/bridges/exports/appraisal-results`
(`hr.performance.view`, optional `cycleId` filter — the typed 404 for an unknown id). One
row per (cycle × reviewee) MANAGER review in SUBMITTED/CALIBRATED state:
`cycleId`, `cycleName`, `cyclePeriodStart`, `cyclePeriodEnd`, `cycleStatus`,
`employeeCode`, `employeeName`, `overallScore`, `goalRollup`, `reviewStatus`.
**BR-090's posture holds at the bridge by construction:** the 360 input rows (SELF/PEER/
SUBORDINATE) never ship and no reviewer column exists — an attributed source never leaves
the platform through the bridge. The per-competency scorecard detail stays in-app (the v1
boundary).

#### 3.10.2 The import paths (row-level validation reports)

**Appraisal results** — `POST /api/v1/hr/bridges/imports/appraisal-results`
(`hr.performance.manage`). Body: `{cycleId, rows: […]}` where each row is
`{revieweeCode, reviewerCode, kind (MANAGER/SELF/PEER/SUBORDINATE), overallScore
(2-dp string, required on the 360 kinds), competencyScores ({competencyCode: level 1–5}),
comments?}` — external files speak CODES; the service translates (employee codes → ids,
competency codes → ids) then rides the SAME submission machinery the in-app surface rides
(validation-first, the scorecard law, BR-089's weight-sum gate, the draft upsert + submit
CAS). File-level refusals: unknown cycle → 404; a non-ACTIVE cycle → 409; a malformed /
empty / >5,000-row batch → 422 (`BRIDGE_IMPORT_INVALID`).

**Training completions** — `POST /api/v1/hr/bridges/imports/training-completions`
(`hr.training.manage`). Body: `{rows: […]}` where each row is `{programCode, employeeCode,
attendancePct?, completionPct? (2-dp strings), result (PENDING/PASSED/FAILED), notes?}`.
A row without an enrollment ENROLLS then COMPLETES; an ENROLLED/IN_PROGRESS row COMPLETES;
a COMPLETED row rejects `ALREADY_COMPLETED` (the compliance record's `completed_at` is
never re-stamped); a WITHDRAWN row rejects (terminal); a RETIRED program rejects.

**The report** (both imports): `{kind, totalCount, acceptedCount, rejectedCount, rows:
[{index, status: ACCEPTED|REJECTED, reason?, detail?, row (the raw evidence),
reviewId?|enrollmentId? (traceability)}]}`. The rejection vocabulary:
`INVALID_FIELD` · `SELF_KIND_MISMATCH` · `DUPLICATE_IN_FILE` (the first occurrence of a
natural key proceeds, the rest reject — the attendance import's collapse law) ·
`UNKNOWN_REVIEWEE` / `UNKNOWN_REVIEWER` / `UNKNOWN_EMPLOYEE` / `UNKNOWN_PROGRAM` (unknown
and foreign codes render identically — A7 parity) · `UNKNOWN_COMPETENCY` ·
`NOT_IN_CYCLE_SCOPE` · `ALREADY_SUBMITTED` (the submitted review's immutability) ·
`GOAL_WEIGHTS_INVALID` (BR-089 at the bridge) · `LEVEL_INVALID` · `PROGRAM_RETIRED` ·
`ALREADY_COMPLETED` · `ENROLLMENT_WITHDRAWN`. A rejected row never aborts the file.

#### 3.10.3 The Workday / BambooHR reference maps (documented profiles — no live connector)

The reference maps below are **field-mapping documentation for integrators building the
file exchange by hand**; they make no claim about any provider's API (the NO-FABRICATION
rule §4 governs — nothing here is implemented against an unverified assumption, and no
live Workday/BambooHR connector exists in this codebase).

| Our contract field | Workday reference (their inbound/load axes) | BambooHR reference (their CSV import axes) |
|---|---|---|
| `employeeCode` | Worker ID / Employee ID | Employee # (Employee ID) |
| `employeeName` / `employeeNameAr` | Preferred Name / (locale name fields) | First Name + Last Name (preferred display) |
| `contractType` | Worker Type (contingent vs employee is their model; ours is the contract kind) | Employment Type (custom field mapping) |
| `employmentStatus` | Active / Terminated (Worker Status) | Status (Active/Terminated) |
| `hireDate` / `terminationDate` | Hire Date / Termination Date | Hire Date / Termination Date |
| `positionCode` / `positionTitle` / `positionGrade` | Position ID / Job Title / Job Level (profile) | Job Title / custom grade field |
| `orgUnitCode` / `orgUnitName` / `orgUnitPath` | Organization / supervisory org hierarchy | Location / Division / Department chain |
| `reportsToPositionCode` | Manager (their person-axis; ours is the position axis — resolve via the holder) | Reporting To (manager email/person — resolve via the holder) |
| `cycleName` / `cyclePeriodStart/End` | Review period (their review-cycle model) | Review period name / dates |
| `overallScore` / `goalRollup` / `reviewStatus` | Overall rating / goal score / review status | Review rating fields (custom) |

The import side maps symmetrically: an external appraisal export (their per-worker rating
rows) maps to our `{revieweeCode, reviewerCode, kind, overallScore, competencyScores}`
with the reviewer resolved from their manager field; an external training-completion
export maps to `{programCode, employeeCode, result, completionPct}` with the program code
the integrator's own stable key. The row-level report is the reconciliation artifact both
directions.

### 3.11 Marketplace SP-API documented paths (PHASE-056 W-107, IN-08 — no live connector)

The marketplace ingestion paths are **documented integration guides** (D-14): the
connection model, the order ingestion, and the limitation notes for the two the canon
names (Amazon SP-API · Noon partner API). **No live connector ships this wave** — the
placeholder-port law (the AS2/SFTP precedent): a marketplace connector ships only
when the owner's partner credentials exist and the wire is validated against the
provider's sandbox, through the SAME staging pipeline the commerce connectors ride
(§3.7 — the `store_order_staging` rail: the natural-key upsert, the item match
rules, the never-auto-post review queue).

#### 3.11.1 Amazon Selling Partner API — the documented connection model

Evidence base (cited per §4): the SP-API developer documentation
(`developer-docs.amazon.com/sp-api/docs/registering-your-application` — fetched
2026-12-06, the LWA credential model) + the Orders v0 reference
(`developer-docs.amazon.com/sp-api/docs/orders-api-v0-reference` — fetched
2026-12-06, the operations list).

- **Authorization**: Login with Amazon (LWA) — the seller authorizes the
  developer app in Seller Central; the app exchanges the authorization code for
  the LWA access + refresh tokens (`grant_type=authorization_code`, later
  `grant_type=refresh_token`; the tokens are the connection's sealed credential
  — the same AES-256-GCM envelope law as §3.7's commerce connections).
- **Credential set**: the LWA client id + client secret (the developer app) +
  the per-seller refresh token + the AWS IAM credentials (the SP-API request
  signing — the SigV4 class) + the marketplace ids (the seller's marketplaces).
- **Rate limits**: the SP-API's own per-operation rate plans (the
  `x-amzn-RateLimit-Limit` response headers + the 429/quota discipline) — the
  connector's backoff MUST respect the provider's own plan (the §1 rule 4
  law; a refused pull surfaces on the connection health floor, the same
  D-10 law as the commerce connections).

#### 3.11.2 Amazon SP-API — the order ingestion path

The Orders v0 reference (fetched 2026-12-06) documents the operations the
connector maps onto the staging pipeline:

| The staging pipeline's step | The documented SP-API operation |
|---|---|
| The pull (the connection's cursor) | `getOrders` (Orders v0 — the paginated order list, the created-after window the cursor carries) |
| The order detail | `getOrder` (the single order's status + totals) |
| The buyer surface (the customer name) | `getOrderBuyerInfo` (the PII-restricted surface — the connector requests the PII role) |
| The line items (the item match rules' input) | `getOrderItems` (the SKU + quantity + price per line) |

The mapping onto `store_order_staging`: the Amazon order id is the channel order
id (the natural key); the `getOrderItems` lines carry the seller SKUs (the D-11
SKU-exact match rule's direct input); the marketplace's currency + totals map to
the staging row's financial shape; the item-match review queue + the
never-auto-post law apply verbatim (a marketplace order NEVER auto-posts).

#### 3.11.3 Noon partner API — the connection model + the honest-limit record

**The honest limit (§4's rule 2 class):** Noon's partner/seller API portals are
not statically fetchable (the seller portal blocks unauthenticated probes; the
developer portals return no static surface — probed 2026-12-06, the wave's own
evidence file `audit-evidence/phase056-w107/marketplaces-probe-evidence.md`).
The connection model is documented at the pattern level — the seller-partner
authorization (the partner account's API credentials through Noon's partner
portal) + the order ingestion (the seller's order list surface) — and the
exact wire validation rides the owner's partner credentials (the DR-002
pre-production checklist class): **no Noon endpoint is committed as verified,
and no fabricated wire ships** (the AS2/SFTP placeholder-port law verbatim).

Where the API permits, the Noon ingestion follows the SAME staging pipeline
(the natural-key upsert on the Noon order id, the item match rules, the review
queue, the never-auto-post law).

#### 3.11.4 The marketplace limitation notes (binding)

1. **No live connector ships this wave** — the registry row stays
   `DOCUMENTED` until the owner's partner credentials exist and the wire is
   sandbox-validated (§4's rule 1: the decision record cites the official
   source + the sandbox evidence BEFORE any implementation).
2. **The PII roles**: Amazon's buyer-info surfaces are PII-role-gated (the
   connector's role grant is a pre-production checklist item; without it the
   customer name stays null — the staging row's nullable column, never a
   fabricated buyer).
3. **The rate plans**: both marketplaces throttle (Amazon's per-operation
   rate plans + Noon's partner quotas) — the connector's backoff respects the
   provider's own plan, never an aggressive polling loop (the §1 rule 4 law).
4. **The fulfillment write-back**: the marketplaces' own shipment-update
   surfaces (Amazon's `updateShipmentStatus` class · Noon's shipment
   confirmation) ride the SAME write-back discipline as §3.7's connections
   (the REAL outcome on the connection health floor) — again gated on the
   partner credentials.

## 4. NO-FABRICATION rule (binding)

1. **No adapter is implemented against unverified assumptions about a provider's API.**
   Before implementation, the adapter's decision record must cite: the official
   documentation source + version + date ([../../localization/official-sources/](../../localization/official-sources/README.md)),
   sandbox evidence, and for regulatory adapters the compliance-matrix entry
   ([../../localization/compliance-matrix/](../../localization/compliance-matrix/README.md)).
2. Anything unverifiable ships as an explicit `UNVERIFIED` stub that **refuses to
   execute** real submissions (RISK-005 discipline) — never a guessed wire format.
3. The platform never claims external acceptance (authority certification, provider
   approval) from local state: acceptance is exactly what the provider/authority said,
   recorded in the registry — nothing else.

## 5. The integration recipes (PHASE-055 — W-92, IN-22/N-12/N-15)

**[Dated 2026-12-05 (PHASE-055 W-92 — T-12):** the integration recipes joined as
**[recipes/](recipes/README.md)** — the documented, TESTED connection recipes for
Zapier · Make · n8n (the invoice-created · payment-received · partner-updated
flows) + the CRM sync recipe pattern riding the public API. Every recipe's
platform-side steps are asserted by
[`ipaas-recipes.db.spec.ts`](../../../apps/api/src/__db__/api_platform/ipaas-recipes.db.spec.ts)
against the fake delivery harness — the vendor-side steps are the platforms'
definitional webhook/HTTP capabilities, never a fabricated vendor API surface
(§4's rule governs).**]

