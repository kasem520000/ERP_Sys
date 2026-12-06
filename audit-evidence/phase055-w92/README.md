# PHASE-055 — W-92 THE iPaaS + CRM RECIPES — the wave's evidence envelope

**Delivered 2026-12-06** (T-12; the standing order honored — this step pushed
at its own completion, on the W-91 web-plane head `b6f5052`).

§0a first: the remote verified — `main @ b6f5052` = the W-91 head (local =
remote `0 0`; the working tree clean; the NINE tag anchors intact —
`phase/046`…`phase/054`, the fetch re-brought them, all walked by this
envelope's history-secrets run). The pnpm shim re-provisioned per the
standing law (corepack resolves 9.15.9 inside the project, matching
`packageManager`).

## THE DELIVERY (T-12 — D-17, the recipe arms)

- **THE RECIPE DOCS** (`docs/api/integrations/recipes/` — the §5 row of the
  integrations catalog, dated):
  - **THE INDEX** (`README.md`): the common contract every recipe rides
    ([README.md](README.md) §1: the eleven-type event surface + the
    eligibility floor · the delivered envelope + the HMAC-SHA256 signature
    formula (`X-ERP-Signature: sha256=<hex>` over `timestamp + "." + rawBody`)
    · the `(endpoint, seq)` reconciliation law + the retry ladder + the
    attempt-cap-EIGHT auto-disable · the catch-up replay) + the
    tested-sequence law (§3) + the honest disclosure of the key-actor audit
    floor (§3's closing paragraph).
  - **THE ZAPIER RECIPE** (`zapier.md`): the catch-hook subscription (steps
    1–2: the eligibility floor + the show-once secret) · the signature verify
    in a code step (step 3) · the envelope parse + the dedupe-by-`id` law
    (step 4) · **THE PAYLOAD TABLES** (step 5: `invoice.created`'s twelve
    fields · `payment.received`'s nine — money-as-string, ADR-0009) · the
    catch-up replay (step 6) · the recovery story (the ladder + the console).
  - **THE MAKE RECIPE** (`make.md`): the scenario subscription (steps 1–2) ·
    the trust floor's verification routing (step 2: a failed verification
    routes to the error handler, never the flow) · the idempotency-by-`id`
    requirement on the retry ladder (step 4 — one `id`, two attempts, one
    business event) · the recovery hop + the console path (steps 5–6).
  - **THE N8N RECIPE** (`n8n.md`): the webhook-node subscription (step 1) ·
    the signature + envelope (step 2) · **the `partner.updated` payload table
    (step 3 — the REAL-seam arm's eight fields)** · the dedupe + ordering law
    (step 4) · the catch-up replay (step 5).
  - **THE CRM RECIPE PATTERN** (`crm-sync.md`): the pattern's five-plane
    shape (bootstrap pulls · near-real-time · recovery · lead intake —
    **event-carried state export ONLY, never bidirectional sync**) · the
    scoped key's exact scope set (§2: `partners.view` · `sales.invoices.view`
    · `crm.leads.manage` · `api.deliveries.view` — the least-privilege
    floor) · the tested sequence (steps 1–5) · the deliberately-NOT-here
    boundary (§4: no per-vendor connector, no bidirectional partner sync, no
    lead pull-back).
- **THE TESTED SEQUENCE** (the recipe is a documented, TESTED sequence —
  never prose-only): `apps/api/src/__db__/api_platform/ipaas-recipes.db.spec`
  (13 arms, all four recipes' platform-side steps asserted verbatim as the
  docs number them):
  - **THE ZAPIER ARMS**: the subscription through the management route (the
    eligibility floor + the show-once `whsec_` secret) · the invoice-created
    delivery (the HMAC recomputed with the show-once secret and compared
    byte for byte + the envelope + **the twelve-field payload table
    VERBATIM**) · the payment-received flow (seq 2 on the same endpoint +
    the nine-field table VERBATIM) · the catch-up replay through the public
    streams twin (the `api.deliveries.view`-scoped key · the no-gaps resume
    from cursor 1 · the exhausted-cursor law · the per-entity stream split).
  - **THE MAKE ARMS**: the trust floor's BOTH arms (the delivered signature
    verifies with the show-once secret; a WRONG secret never verifies) ·
    the retry ladder's first hop (attempts 1, `next_retry` = base × 2^1,
    asserted within the pass's own window) + **the recovery on the SAME row**
    (the scenario answers 2xx again — the SAME `id`, the SAME `seq`, two
    POSTs through the harness: the idempotency-by-`id` law the recipe's
    error-handler path rides).
  - **THE N8N ARMS (the REAL-seam arm)**: a partner created through the
    REAL `PartnerService` fires `partner.updated` at the seam — the
    delivered payload equals the ledger row's own payload VERBATIM
    (`toMatchObject` on the partner table's fields, derived from the
    returned row) · the update seam re-fires it carrying the entity's
    CURRENT state (the new name) · the mirror's catch-up replay (both
    events in seq order · the exhausted cursor · the A7
    `STREAM_ENDPOINT_NOT_FOUND` floor).
  - **THE CRM ARMS**: the bootstrap pull through the public twins (the
    fixture partner visible through the recipe's key on
    `/api/public/v1/partners/partners` + the paginated envelope's shape ·
    the invoices listing answering 200 the same way) · **the lead intake
    write** (`POST /api/public/v1/crm/leads` through the public twin → 201,
    the lead's id + NEW status — `crm.leads` granted MANUAL, BR-039's own
    gate) · the near-real-time + recovery arms (the CRM key reads the
    streams — its `api.deliveries.view` scope) · **the scope floors** (the
    narrow key's positive control · the missing-`sales.invoices.view` and
    missing-`crm.leads.manage` refusals typed with the scope NAMED · the
    recipe's key READ-ONLY on the partner master — the PATCH refusal naming
    `partners.update`).
- **THE SEAM DISCLOSURE** (the spec's own header): the partner flow rides
  the REAL service seams; the invoice/payment arms drive the seams' own
  emitter (`emitCdcEvent`) with the payload shapes the seams themselves pass
  (the W-88 precedent); the vendor-side steps of every recipe are the
  platforms' definitional webhook/HTTP capabilities — nothing vendor-specific
  is claimed or tested (the NO-FABRICATION rule, integrations README §4).

## THE HONEST CATCH (migration 0164 — the key-actor audit floor)

**The CRM pattern's tested write surfaced a REAL platform defect, fixed in
this same increment:** the lead-intake arm — the FIRST public-plane audited
WRITE ever exercised (the W-84 guard's public plane had only ever been read:
the same-handler proofs, the streams, the BI feeds are all GETs) — found
that the W-84 synthetic key-principal's `userId` (the KEY's id, per the
guard's own letter: «the audit trails on the public plane carry the KEY,
never a user») **violated the `audit_events.actor_id` FK to `users`**: every
audited public-plane write 500'd. THE FIX: `audit_events` gains its OWN
key-actor axis — `actor_api_key_id` + the composite `(id, tenant_id)` FK to
`api_keys` (the `fk_leads_partner` precedent) + the per-key trail index —
and the store's ONE append statement resolves the actor (a user uuid rides
`actor_id`, the users FK holds; a key uuid rides `actor_api_key_id`; garbage
keeps riding `actor_api_key_id` so the FK still refuses — the floor never
silently drops an actor). The fix is pinned at the very arm that found it
(the lead-intake arm asserts `actor_id` IS NULL + `actor_api_key_id` = the
CRM key's own id). **THE SECOND CATCH inside the catch** (the first
post-fix run, disclosed): drizzle binds the actor parameter as text — PG's
CASE inferred text and refused the uuid column («column "actor_id" is of
type uuid but expression is of type text»); the explicit `::uuid` casts on
both the comparison and the branch result are load-bearing (commented at the
store's own head).

## THE WIRING (the constants)

- **MIGRATION 0164** (`0164_key_actor_audit.sql` — the journal + `migrations.ts`
  + the spec's last-tag pin + the drizzle mirror + `AuditEventRow`/`toRow`,
  all in the same increment): the chain **163 → 164** · the catalog **405
  unchanged** (an ALTER, not a CREATE — `check:rls` OK at 405 on a fresh
  chain-from-zero boot) · the drift **402 = 402** unchanged (zero permission
  delta).
- `ROUTE_PERMISSIONS 1,402` UNCHANGED (a docs+spec wave — the recipes ride
  the W-83…W-90 session/public routes) · `SESSION_ROUTES 31` ·
  `PUBLIC_ROUTES 16` · `PUBLIC_ROUTE_TABLE 1,323` unchanged (the family's
  openapi-parity spec green — the parity untouched) · `NAV_ITEMS 147`
  unchanged (zero nav delta).

## THE BATTERY (every log in this envelope, this session's own runs)

- §0a: the remote verified (`b6f5052` = `origin/main`, `0 0`, tree clean;
  the NINE anchors walked by the history-secrets run).
- **THE FAMILY** (`__db__/api_platform/`: lifecycle 6 + public-auth 7 +
  rate-limits 6 + openapi-parity 4 + webhook-engine 11 + cdc-streams 6 +
  bi-feeds 8 + **ipaas-recipes 13 — the new spec**) — **8 files · 61 GREEN**
  (`api-platform-family-w92.log`; a fresh embedded-PG boot = the full
  164-chain from zero).
- **THE RECIPE SPEC ISOLATED** (the pre-isolation mandate): **13/13 GREEN**
  (`recipe-spec-standalone-w92.log`; another fresh chain-from-zero boot).
- **THE REGISTRY WALKERS** (the 1,402nd row rides the checklists):
  identity-flows 21 + readonly-sweep 6 — **27/27 GREEN**
  (`registry-walkers-w92.log`).
- **THE AUDIT-AFFECTED DB SET** (the store change touches every audit
  write — the family + walkers above already exercised many): rls-attacks +
  identity-http + the partners family — **3 files · 36 GREEN**
  (`audit-affected-w92.log`).
- **check:rls — OK, 405 catalog tables** on a fresh embedded chain-from-zero
  boot (`check-rls-w92.log`; the standalone runner over the migrated
  schema).
- **typecheck 8/8 clean — the FORCED re-run, 0 cached**
  (`typecheck-w92.log`) · **lint 8/8 clean — the forced re-run**
  (`lint-w92.log`).
- **unit 8/8 — 230 files · 2,487 tests** (api **99 · 1,250** standalone +
  web **72 · 397** standalone + mobile 27 · 393 + desktop 16 · 274 + ui 3 ·
  43 + contracts 2 · 56 + domain-core 6 · 38 + sync-core 5 · 36 — the
  arithmetic EXACT, the standing count, zero unit delta this wave: the
  recipe spec is a DB spec). **THE ONE HONEST CATCH disclosed** (the same
  class W-91 disclosed): the FORCED parallel battery
  (`unit-parallel-forced-w92.log`) hit ONE 5,330ms timeout on
  `depreciation-math.spec.ts` (the fixed-assets property test — UNRELATED
  to this wave's surfaces) under the 8-workspace turbo parallel load. Both
  heads re-proven per the standing law: the spec standalone **17/17**
  (`depreciation-standalone-w92.log`) + the full api suite standalone
  **99 · 1,250 GREEN** (`unit-api-w92.log`; both logs kept).
- **i18n AR/EN parity 8,436 = 8,436, no empty values** (zero delta — a
  docs wave; `i18n-parity-w92.log`) + mobile **371 = 371** standing
  (`mobile-i18n-w92.log`).
- **depcruise clean — 2,555 modules · 19,370 dependencies**
  (`depcruise-w92.log`; +1 module from W-91's 2,554 — the new spec file).
- **docs:validate 34/34** (`docs-validate-w92.log`; the recipe docs' links
  ride the checker — the first capture's six broken links (the recipes
  folder is one level deeper than the integrations README: `../../../apps`
  → `../../../../apps`) fixed in the same session, the checker green on the
  re-run).
- **id-ledger 0 errors** (implemented G 72 · INV 39 · BR 108 — no flip this
  wave; the INV-040 flip is the closure W-96's own act) + **the self-test
  all-probes OK** (`id-ledger-w92.log` + `id-ledger-selftest-w92.log`).
- **drift 402 = 402** (`permissions-drift-w92.log`) · capabilities agree
  (`capabilities-w92.log`) · **tokens 50/50 + the §16 contrast AA floor**
  (`tokens-w92.log`) · **manifests 13/13** (`manifests-w92.log`) ·
  **shells PASS/PASS** (`shells-w92.log`) · **boundary PASS + the negative
  proofs** (i18n + the four UI rules — `boundary-w92.log`) ·
  **history-secrets 0 violations** (203/433 commits — last 200 + the NINE
  tag anchors walked; `history-secrets-w92.log`).
- **registry counts** (`registry-counts-w92.log`): ROUTE_PERMISSIONS
  1,402 · SESSION_ROUTES 31 · PUBLIC_ROUTES 16 · PUBLIC_ROUTE_TABLE 1,323 ·
  NAV_ITEMS 147 — every count unchanged (a docs+spec wave).

## THE CONSTANTS (the wave's close)

the chain **163 → 164** · the catalog **405** · the drift **402 = 402** ·
ROUTE_PERMISSIONS **1,402** + SESSION_ROUTES 31 · PUBLIC_ROUTES 16 ·
PUBLIC_ROUTE_TABLE **1,323** · NAV_ITEMS **147** · i18n **8,436 = 8,436** ·
the api unit **1,250 standing**. NEXT: W-93 — the reports + the proof pack
(D-16's TWO report contracts `platform.api-usage` ·
`platform.webhook-deliveries` — the registry 141 → 143, ALL PIN SITES
TOGETHER + the INV-040 attack pack + the RLS matrix A1–A10 over the FIVE
new tables + the cross-phase gate pack). NOT production approval — تسليم
لا قبول.
