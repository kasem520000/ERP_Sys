# PHASE-055 — W-90 THE BI FEEDS — the wave's evidence envelope

**Delivered 2026-12-05** (T-10; the standing order honored — this step
pushed at its own completion, on the W-89 CDC-streams head `1525c26`).

§0a first: the remote verified — `main @ 1525c26` = the W-89 head (local =
remote 0/0 beyond the wave's own WIP; the NINE tag anchors intact).

## THE DELIVERY (T-10 — D-14, acceptance #7's arms)

- **THE BI FEED SURFACE** (`presentation/bi-feeds.controller.ts` — the
  session twin `GET /api/v1/bi/:entity`; the public twin
  `/api/public/v1/bi/:entity` rides the SAME handler through the
  public auth guard): a Power BI / Tableau-style extract client
  presents a SCOPED key holding `bi.read` — the feed surface's OWN
  matrix class.
- **THE ODATA-SUBSET + CSV DUAL FACE** (D-14's letter): `$format=json`
  (the default — the envelope face) or `$format=csv` (the extract face
  — text/csv, RFC 4180's honest core, the @Res() streaming precedent:
  bytes not envelope, the quote-doubling escape proven on a
  quote+comma+newline-hostile fixture value). THE SUBSET: `$filter`
  (a conjunction of `field op value` terms — op ∈ eq · ne · gt · ge ·
  lt · le · contains, the SUBSET'S OWN INFIX shape, never OData's
  function form: the parser's typed refusal names the difference) ·
  `$select` (⊆ the field whitelist) · `$orderby` (≤ 2 fields) ·
  `$top` (1..1000) · `$skip` (0..100000) — honestly documented as a
  subset, never a full OData conformance claim.
- **THE FOUR WHITELISTED ENTITIES** (D-14's "to start"): `partners` ·
  `items` · `invoices` · `journal-lines` (the last a read-only join
  over the posted journal lines + entries — the entry's own date/No/
  status/source axes riding).
- **THE INJECTION FLOOR**: every field validated against the entity's
  frozen whitelist (the field name NEVER reaches the SQL as anything
  but a whitelisted column key — `BI_ENTITIES`' typed maps); every
  value a bound parameter; the STRICT value literal (a quoted literal
  or ONE bare token — an out-of-subset expression — an `or`, a
  function, anything after the literal — fails the anchor and refuses
  typed `BI_FEED_INVALID`, proven by the spec's arms).
- **THE NO-WRITE FLOOR (acceptance #7's arm)**: the write verbs are
  ABSENT from the feed surface by construction — the controller
  registers exactly ONE `@Get`; the registry carries exactly ONE row;
  the mirror carries its twin; every non-GET on the public feed twin
  refuses typed `API_KEY_ROUTE_NOT_PUBLIC` (the spec proves POST · PUT
  · DELETE · PATCH at the HTTP level).
- **MIGRATION 0163 — THE BI-READ SCOPE CLASS** (the drift **401 → 402
  both sides together**, the 0152 §5 precedent + the W-82 law): the
  `bi.read` permission seed + the owner-template grant + the drift
  CLI's seed-migration list + the AUTHORIZATION_MATRIX §3 row + the
  drift unit spec's own list — all in the SAME increment. The chain
  **162 → 163** · the catalog 405 unchanged (zero table delta).

## THE WAVE'S BATTERY (every log this envelope)

| Check | The result |
|---|---|
| THE FAMILY (`__db__/api_platform/`: lifecycle 6 + public-auth 7 + rate-limits 6 + openapi-parity 4 + webhook-engine 11 + cdc-streams 6 + **bi-feeds 8 — the new spec**) | **48/48 GREEN** |
| THE REGISTRY WALKERS (the 1,402nd row): identity-flows 21 + readonly-sweep 6 | **27/27 GREEN** |
| typecheck (api) | clean |
| lint (api) | clean |
| depcruise | **no violations (2,547 modules)** |
| THE API UNIT BATTERY | **99 · 1,250 GREEN** (the drift unit spec's list extended in the same increment) |
| docs:validate | **34/34** |
| permissions drift | **402 = 402** (the bi.read both-sides law) |
| id-ledger | **0 errors — implemented G 72 · INV 39 · BR 108** |
| ROUTE_PERMISSIONS | **1,401 → 1,402** + SESSION_ROUTES 31 + PUBLIC_ROUTES 16 |
| the public mirror | **PUBLIC_ROUTE_TABLE 1,322 → 1,323 · the openapi document 1,069 paths / 1,323 operations · parity OK** |
| the matrix pins (the standing specs) | lifecycle 402 + identity-flows 402 — updated in the same increment |

## THE CONSTANTS (the wave's close)

the chain **163** · the catalog **405** · the drift **402 = 402** ·
ROUTE_PERMISSIONS **1,402** + SESSION_ROUTES 31 · PUBLIC_ROUTES 16 ·
PUBLIC_ROUTE_TABLE **1,323** · the api unit **1,250 standing**. NEXT:
W-91 — the web plane (the D-15 screens: `/settings/api-keys` +
`/settings/webhooks` + the delivery console — the NAV registry + the
⌘K palette + the FALLBACK_CRUMBS + the AR/EN parity by both counts +
the RTL verification; acceptance #6's arm). NOT production approval —
تسليم لا قبول.
