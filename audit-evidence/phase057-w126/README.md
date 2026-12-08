# PHASE-057 W-126 (T-11) — THE EXPORT + SHARES — evidence envelope

Delivered 2026-12-08 (the standing order honored — this step pushed at
its own commit).

## The delivery — the artifact exports + the scoped share tokens (the
acceptance #7 demo-of-record: "Share links issue scoped, expiring,
read-only tokens (report_shares); a revoked or expired token returns
404"; PP-26/PP-27)

- **The migration 0181** (`0181_analytics_share_public_resolution.sql` —
  the in-flight addition law's own dated slot, the 0170 payment-link
  precedent verbatim): `erp.report_share_by_token(p_token_hash)` — the
  pre-GUC SECURITY DEFINER projection on the 0176 register (the NOLOGIN
  BYPASSRLS erp_definer owner; EXECUTE granted to erp_app only; one
  presented hash resolves to exactly one row — the globally-unique
  token_hash). ZERO table delta (a function — ENTITY_CATALOG stays 420;
  the Drizzle mirror unchanged); the chain 180 → 181; the journal +
  migrations.ts + the migrations spec's dated note together.
- **The store** (`analytics.store.ts` §W-126): the report_shares rows —
  insertShare (the at-rest SHA-256 hash), listShares, findShareById,
  revokeShare (the idempotent COALESCE terminal), and
  resolveShareByTokenHash (the pre-GUC projection call — the
  snake_case→camelCase mapping at the one seam).
- **The export service** (`application/report-export-service.ts` — NEW):
  THE RE-RUN LAW (the DATA-SLOT law): the export runs through the SAME
  `runDefinition` the builder board rides (the run ledger row + the
  whitelisted assembly + the OA-06 budget); THE ARTIFACT IS THE W-120
  ARTIFACT (the pure projection `builderResultToEnvelope` + the reporting
  module's own renderers — CSV/XLSX + the `@erp/ui/print` PDF pipeline);
  the stored object's sha256 + bytes + the SIGNED download URL ride the
  response verbatim (the same files-store seam the scheduled delivery
  rides — never a parallel render path).
- **The share service** (`application/share-service.ts` — NEW):
  - THE SEALED-TOKEN LAW (the 055/056 discipline): the plaintext token is
    a fresh 256-bit random hex (never a guessable sequence), stored ONLY
    as its SHA-256 hash; the plaintext rides EXACTLY ONCE on the issuance
    response — no register read ever carries it (the metadata projection
    strips even the hash — not exposable material);
  - THE PUBLIC RESOLVE (acceptance #7): the presented token IS the
    credential — the service hashes it, the 0181 projection resolves it
    pre-GUC, the floors (revoked/expired/unknown/malformed) render the
    IDENTICAL 404 (A7 parity — no existence oracle; the EXPIRED reading is
    runtime, never a stored transition), then the definition's READ-ONLY
    render runs under the SHARE'S OWN tenant (RLS) through the SAME
    runDefinition with the FROZEN params — no share ever mutates anything;
  - THE REVOKE: the honest terminal (idempotent; the register grants NO
    DELETE — an access artifact is frozen evidence);
  - THE FROZEN PARAMS (D-11): the share freezes the parameter overrides
    at creation; the resolve re-runs with the frozen set — the rendering
    stays stable as the tenant re-runs the live report.
- **The error filter**: ShareNotFoundError → 404 (the A7-parity class —
  the dated W-126 row at the mapping).
- **The controllers** (THREE, NEW):
  - `export.controller.ts`: POST /api/v1/analytics/reports/:id/export
    (analytics.report_builder + the feature flag);
  - `share.controller.ts`: POST/GET /api/v1/analytics/shares +
    POST /:id/revoke (analytics.shares — the 0179-seeded owner-template
    class: the shares create access tokens, the riskiest act on the
    plane);
  - `public-share.controller.ts`: GET /api/v1/public/analytics/shares/:token
    — PUBLIC (PUBLIC_ROUTES 18 → 19 — the registry-declared surface, never
    an implicit exemption; the token IS the credential).
  ROUTE_PERMISSIONS 1,469 → 1,473 (verified programmatically).
- **The module wiring**: ReportExportService on (BuilderService,
  FilesService); ShareService on (NumberingService, BuilderService) —
  the SAME executors, never parallel paths.
- **The board** (`analytics-builder-board.tsx`): the register rows gain
  THE EXPORT act (the format dialog — CSV/XLSX/PDF; the SIGNED URL opens
  in a new tab) + THE SHARE act (the expiry-days + locale form → the
  issuance → THE SEALED TOKEN RENDERS EXACTLY ONCE — mono dir=ltr + the
  public read URL hint + the copy act; the dialog's close clears it
  forever); the share act gates on canShare (analytics.shares).
- **The page** (`builder/page.tsx`): the canShare pass-through (the
  session's own permissions).
- **The api-types** (`apps/web/lib/api-types.ts`): ReportExportView +
  ReportShareRowView + ShareIssuanceView + SharedSnapshotView.
- **The i18n** (`apps/web/i18n/dictionaries.ts`): the
  `analyticsExport*`/`analyticsShare*` blocks — 22 keys × AR/EN, parity
  by both counts (8,773 → 8,795 = 8,795).
- **The DB spec** (`src/__db__/analytics/shares-exports.db.spec.ts` — the
  acceptance #7 demo-of-record, FIVE specs): (a) THE SEALED-TOKEN LAW —
  the DB's own row carries the SHA-256 of the shown-once plaintext; the
  register read carries neither the token nor the hash; the RS-
  numbering; (b) THE PUBLIC RESOLVE — the pre-GUC resolution with NO
  ambient tenant, the read-only render under the share's OWN tenant with
  the FROZEN January window, the run ledger row written; (c) THE 404 LAWS
  — revoked (idempotent) / expired (the forced runtime reading over the
  constraint-preserving shape) / unknown / malformed ALL render the
  IDENTICAL typed refusal; (d) THE EXPORT — the CSV's BOM + the ar
  labels + the stored bytes verify (the W-120 assertions' own class) +
  the XLSX + the PDF + the typed format refusal; (e) THE ISSUANCE FLOOR
  — the typed definition-not-found.

## The honest catches (self-caught, fixed in the SAME increment, disclosed
at the claim site)

- The share resolve's first run RED: the 0181 projection's columns are
  the DB's own snake_case — the store's typed cast returned them
  unmapped (tenantId undefined → every resolve refused). The mapping
  landed at the ONE seam (the store's projection call); the spec's (b)
  re-run GREEN.
- The forced-expiry test's first shape violated the register's own
  ck_report_shares_expiry_future (expires_at must stay > created_at):
  the honest forced reading shifts BOTH columns back (the constraint
  holds; the row reads expired at runtime) — the register's own law
  preserved, never a constraint dropped.
- The export filename's first shape carried the builder:{id} key's colon
  — the files store's [A-Za-z0-9._-] floor refused it; the plain
  definition id rides the name.

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| the analytics DB specs (the standing six + the shares demo-of-record) | 7 files · 38/38 GREEN | `gates-w126.log` |
| the migration manifest spec (the 0181 chain + the journal mirror) | 4/4 GREEN | `gates-w126.log` |
| the identity-flows suite (the route × role checklist over the new routes) | 21/21 GREEN | `gates-w126.log` |
| the api unit battery | 107 files · 1,347/1,347 GREEN | `gates-w126.log` |
| typecheck + lint @erp/api (forced) | GREEN + GREEN | `gates-w126.log` |
| the builder board's component tests (the export + the share acts) | 9/9 GREEN | `gates-w126.log` |
| the full web suite | 82 files · 456/456 GREEN | `gates-w126.log` |
| typecheck + lint @erp/web (forced) | GREEN + GREEN | `gates-w126.log` |
| the standing i18n parity check | ar=8,795 = en=8,795 | `gates-w126.log` |
| the standing permissions-drift check | matrix 416 = seed 416 | `gates-w126.log` |
| ROUTE_PERMISSIONS + PUBLIC_ROUTES (verified programmatically) | 1,469 → 1,473 · 18 → 19 | `gates-w126.log` |

## The scope's honest edges (disclosed, never silent)

- The public resolve re-runs the definition at READ time (the frozen
  params' fresh render over the CURRENT register) — a true point-in-time
  frozen RESULT snapshot (the artifact at issuance) rides a later wave if
  the owner asks; the params are frozen, the render is live-read-only.
- The shares' register surface on the web ships the issuance + the
  shown-once token (the builder board's share act); the full shares
  register board (the list + the revoke acts) rides the W-127 boards
  wave with the schedules/alerts boards.
- The public share URL renders the platform's own relative path hint
  (`/api/v1/public/analytics/shares/{token}`) — the absolute origin
  composes at render time (the deployment's own host).

NEXT (W-127, T-12): THE SAVED VIEWS + THE SCHEDULES/ALERTS BOARDS —
report_views on 3+ surfaces + the two boards + NAV_ITEMS 151 → 156 + ⌘K +
FALLBACK_CRUMBS.

NOT production approval — تسليم لا قبول.
