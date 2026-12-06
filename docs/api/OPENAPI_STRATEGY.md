# OpenAPI Strategy

> **Status:** STABLE · **Owner:** Offline & API Architecture · **Updated:** 2026-12-06 (PHASE-055 W-94 — the generation pipeline as delivered: the route-registry walk, the served `/api/public/v1/openapi.json`, the parity contract) · 2026-10-27

How the machine-readable API contract is produced, validated, and consumed. The law
stands unchanged: **the spec is generated, never hand-authored**; drift is a failure,
not a state. PHASE-055 delivered the pipeline this document always described — the
generator and the parity contract live in
`apps/api/src/modules/api_platform/` (the `api_platform` module).

## 1. Spec generation — the route-registry walk (as delivered)

- The single source of truth is the **route registry**
  (`apps/api/src/infra/auth/route-permissions.ts` — `ROUTE_PERMISSIONS` 1,402 rows:
  method, path, permission key) plus the wire precision patterns declared in
  `packages/contracts` ([ADR-0002](../architecture/ADR/ADR-0002-typescript-monorepo.md)
  monorepo discipline; [ADR-0009](../architecture/ADR/ADR-0009-money-precision.md) —
  money/quantities/rates travel as JSON strings, never numbers).
- The **public mirror table** (`public-route-table.ts`) derives the public plane from
  the registry walk — deterministic, documented, tested (§2a).
- The **OpenAPI 3.1 generator** (`openapi-generator.ts`) walks the mirror table and
  emits the document: every row becomes exactly one path entry (the `:param` segments
  translated to `{param}`), the method, and the row's permission carried verbatim in
  the `x-required-permission` extension (the matrix twin the key's scope set must
  hold — [AUTHENTICATION.md](AUTHENTICATION.md) §8.2).
- The wire precision patterns from `packages/contracts/src/wire.ts` ride the shared
  component schemas verbatim — the document never invents a precision the transport
  does not carry.
- The **error envelope** ([ERROR_MODEL.md](ERROR_MODEL.md) §1) is a reusable
  component referenced by every operation's typed refusal responses
  (401/403/404/429 — the public plane's own family, [ERROR_MODEL.md](ERROR_MODEL.md)
  §4 "Public API platform").
- Hand-edited `openapi.json` fragments are forbidden; anything not expressible from
  the registry walk is a contracts/registry gap to fix, not a spec patch.

## 2. The public surface (the `/api/public/v1` plane)

### 2a. The mirror table and the eligibility filter

- Every public-plane route is **generated from the registry, never hand-listed**:
  the same path under the versioned public prefix (`/api/v1/X` ⇔ `/api/public/v1/X`),
  the same method, the same permission key (PUBLIC_ROUTE_TABLE — 1,323 routes).
- The **eligibility filter** is deterministic and enumerated as the generated table's
  own documented derivation: the excluded namespaces are `platform.*` (the
  platform-staff plane), `identity.*` (the session plane — sessions are user
  credentials, never key credentials), `tenancy.*` (the tenant lifecycle plane —
  offboarding and export are owner-session acts), and `api.*` (the API-platform
  management plane — a key can never manage keys, the privilege-escalation floor).
- The single documented data-read exception: the CDC streams twin
  `/api/v1/streams/:entity` rides the mirror by explicit route exception (path-pinned,
  never a blanket namespace pass — the delivery ledger's own replay source).
- **The dispatch is the same handlers**: the public middleware rewrites
  `/api/public/v1/...` to `/api/v1/...` and constructs the synthetic key-principal
  ([AUTHENTICATION.md](AUTHENTICATION.md) §8.3); the ordinary controller stack —
  envelope, idempotency law, ERROR_MODEL filter, RLS tenant GUC — serves the call.
  No parallel handlers, no re-implementation.

### 2b. The served document and the published artifact

- The document is **served at `/api/public/v1/openapi.json`** — a pre-auth
  read-only route declared explicitly in `PUBLIC_ROUTES` (the discovery document is
  public; the routes it describes still require a key, and the document itself
  carries no tenant data).
- The document is **published with the docs**: the generated artifact is committed at
  [openapi.json](openapi.json) alongside this strategy (regenerated from the same
  generator — `generateOpenApiDocument()`; the artifact and the served document derive
  from one function, never two authoring paths).
- The document's security declaration carries both presentation forms on every
  operation (`Authorization: Bearer` and `X-API-Key` — [AUTHENTICATION.md](AUTHENTICATION.md) §8.1).

### 2c. The feed faces riding the same discipline

- The **BI feeds** (`/api/public/v1/bi/:entity` — the OData-subset + CSV dual face
  over the whitelisted entities partners · items · invoices · journal-lines, GET
  only, the `bi.read` scoped-key class) and the **CDC streams**
  (`/api/public/v1/streams/:entity?cursor=N&endpoint=…` — the per-endpoint
  monotonic-seq replay over the delivery ledger) ride the same public plane, the
  same key auth, and the same registry-derived scope floor as every other public
  route. They are documented as what they are: an OData **subset** (never a full
  conformance claim) and a cursor replay (never bidirectional sync).

## 3. The parity contract test (the drift breaker)

- `assertOpenApiParity` (exercised by
  `apps/api/src/__db__/api_platform/openapi-parity.db.spec.ts`) asserts the
  three-way derivation: the spec's paths ↔ the public mirror table ↔ the
  `ROUTE_PERMISSIONS` registry walk. Any route or permission drift throws.
- The spec's drift-refusal arms prove it on mutated copies: a route present in the
  spec but absent from the table fails; a permission edited on one side fails; the
  served document and the enforcement table can never diverge.
- This is the delivered shape of the diff gate this document always required:
  baseline drift is a build failure, not a discovery. Within-major additive changes
  follow [API_VERSIONING.md](API_VERSIONING.md) §1–§2; breaking rows follow §3 and
  the deprecation policy §4.

## 4. Consumer policy

| Consumer | Client source | Rationale |
|----------|---------------|-----------|
| Web (BFF) | Shared TS types + fetch client from `packages/contracts` | same-monorepo source of truth; no codegen step needed |
| Desktop (Tauri) | Same shared TS client as web (ADR-0013 reuse) | offline layer wraps it with the sync engine |
| Android (Expo) | Generated from the published OpenAPI document | different language/runtime; regenerating from the artifact keeps the Play-Store-lagging client honest against a frozen spec ([API_VERSIONING.md](API_VERSIONING.md) §5) |
| External/integrators | The published `openapi.json` (self-serve) + the recipes ([integrations/recipes](integrations/recipes/README.md)) | the spec is the product surface; the Zapier/Make/n8n recipes document tested sequences against it — no private contracts |

## 5. Documentation portal (post-MVP — deferred)

A hosted, browsable API reference rendered from the published spec (per-major, with
the changelog, deprecation table, and sandbox examples) remains **planned and
deferred**; until then the served document, the committed artifact, and the recipes
are the developer documentation. The portal will consume the same artifacts — no
parallel authoring path may appear in the meantime (single-source rule).

## 6. Ownership and change process

1. **Owner**: the `api_platform` module + the route registry — every schema or route
   change is a PR to that surface; API-behavior PRs without a registry/contracts
   update fail the parity test by construction.
2. **Review gates** per change class: additive (module owner approval — a new route
   lands in the registry and flows into spec, mirror, and enforcement together) ·
   breaking ([API_VERSIONING.md](API_VERSIONING.md) §3 table — the major-version
   process + deprecation plan) · error-code addition ([ERROR_MODEL.md](ERROR_MODEL.md)
   §4 registry row + client-handling row in the same PR).
3. **Tooling budget**: the generator + the parity test run in the ordinary battery
   (CI and local gates) — no paid spec-management SaaS; the artifacts + git history
   ARE the audit trail.
