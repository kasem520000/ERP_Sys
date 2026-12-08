# PHASE-058 · W-134 (T-02) — THE SSO CORE · evidence envelope

Wave: W-134 (T-02, dated 2026-12-08). Register: CR-28/H-20/IN-28 (Enterprise
Identity & Governance). The standing order honored — this step pushed at its
own completion.

## What shipped (the D-02/D-03/D-04 settled readings, implemented)

- **The domain pair** — `saml-metadata.ts` (samlify 2.15.1: the metadata
  import parsed + shape-validated at save — entityID, signing certificate,
  SSO endpoint; the strict-verification harness constructing the login
  redirect; the bounded + declared 90s clock skew) and `oidc-discovery.ts`
  (openid-client 6.9.1: the discovery fetch + validation at save — https
  only; the MANDATORY S256 PKCE authorization URL; single-use state +
  nonce; the bounded + declared 90s clock tolerance).
- **The typed error family** — `sso-errors.ts` (fifteen codes, ERROR_MODEL
  §4; A7 discipline on every not-found).
- **The store** — `sso.store.ts` (the ONLY writer of `sso_configurations`;
  the read face deliberately omits the sealed-envelope column; NO delete —
  the grants block pins SELECT/INSERT/UPDATE and the honest terminal is
  SUSPENDED).
- **The service** — `sso-config-service.ts` (the CRUD + the status ladder
  DRAFT → VERIFIED → ACTIVE → SUSPENDED with the test-this-configuration
  button as the ladder's ONLY DRAFT → VERIFIED driver; the one-active-per-
  protocol conflict floor; the tested-artifact law — a payload change
  reverts VERIFIED/ACTIVE to DRAFT; the JIT three-way-AND floor at the save
  seam; the client secret sealed through the AES-256-GCM envelope).
- **The controller** — `sso-configs.controller.ts` (`/api/v1/identity/
  federation/sso` — EIGHT routes, every one permission-guarded on
  `identity.sso` (0187-seeded) and feature-gated on `identity.enterprise_sso`;
  ROUTE_PERMISSIONS 1,473 → 1,481; the SSO login redirect + callback are
  the W-135 wave's PUBLIC routes — matrix §3.34's own route-plane reading).
- **The DB spec** — `src/__db__/identity/sso-core.db.spec.ts` (ELEVEN arms
  over real PG16, the chain 187 from zero).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| sso-core.db.spec (the wave's own suite) | 11/11 GREEN | `db-sso-core.log` |
| identity-isolation (the W-133 A1–A10 battery, re-run at the W-134 head) | 2,478/2,478 GREEN | `db-sso-core.log` |
| identity-flows + identity-http (regression + the route × role checklist) | 35/35 GREEN | `db-sso-core.log` |
| drift CLI + the permissions-drift spec (the pin-site fix proof) | 431 = 431 · 14/14 GREEN | `gates-w134.log` |
| docs:validate | 35/35 | `gates-w134.log` |
| typecheck (api) | 0 errors | `gates-w134.log` |
| lint (api) | 0 problems | `gates-w134.log` |
| api unit battery | 107 files · 1,347/1,347 GREEN | `unit-api-w134.log` |

## The honest catches (self-caught, fixed in the same increment)

1. **THE W-133 PIN-SITE RESIDUE** (the W-113/W-129 class): the W-133
   foundation wave extended the drift CLI's own PERMISSION_SEED_MIGRATIONS
   list with 0187 but missed the `permissions-drift.spec.ts` mirror's
   `SEED_PATHS` pin — the CLI was green 431 = 431 while the spec's unit
   gate failed on the 15 seeded-but-not-in-union keys. Caught by this
   wave's first unit run; the pin extends in the SAME increment (the
   0086/0092/0111/0179 lessons' own letter).
2. **THE FRESH-SANDBOX ENVIRONMENTAL PREFLIGHT** (the W-132 §0a disclosure's
   own class): the purged sandbox had no playwright chromium headless-shell
   — the `zatca-qr-decode` suite failed on the missing BINARY (never on
   code). Installed fresh (`npx playwright install chromium --only-shell`);
   the battery then ran GREEN in full. Also: corepack pnpm 9.15.9 enabled
   user-local (`/home/z/.local/bin` — /usr/bin is not writable on this
   container), `pnpm install --frozen-lockfile` clean, the DB suite's
   global-setup needs pnpm on PATH.

## The D-02/D-03 disclosure (this wave's route + permission deltas)

- ROUTE_PERMISSIONS **1,473 → 1,481** (the +8 `identity.sso` rows — the
  register read, create, detail, PATCH, TEST-THIS-CONFIGURATION, activate,
  suspend, resume).
- The permissions drift **431 = 431 UNCHANGED** (zero new keys — the keys
  landed at W-133's 0187; this wave binds them).
- SESSION_ROUTES / PUBLIC_ROUTES **UNCHANGED** (the self plane + the SSO
  login redirect + callback are the W-135…W-139 waves' own rows).

NEXT (W-135, T-03): THE LOGIN INTEGRATION — the tenant-resolved IdP redirect
+ the callback + the JIT provisioning + the account-linking policy + the
domain verification + the two PUBLIC routes. NOT production approval —
تسليم لا قبول.
