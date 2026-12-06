# PHASE-056 W-107 — THE MARKETPLACE PATHS — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 173-chain from zero — run 1 | **CHAIN_173_APPLIED — schema_version=173 · journal=173 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 173-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_173_APPLIED — schema_version=173 · journal=173 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| check:rls standalone | **OK — 412 catalog tables** | `check-rls.log` |
| The TEN standing isolates standalone (the pre-isolation mandate, honored FIRST) | **10/10 GREEN** (soak · fcm · email · the cmms sweep · the quality calibration sweep · the trade expiry sweep · the workflow escalation sweep · the treasury guarantees sweep · the tax obligation-reminder sweep · the webhook delivery retry sweep) | `db-isolate-*.log` |
| The integrations family (zero code changes — the family re-proven) | **30/30 GREEN** | `db-integrations-family.log` |
| The api unit battery | **105 files · 1,323/1,323 GREEN** (zero delta — the wave is docs-only) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| depcruise | **clean — 2,601 modules · 19,713 dependencies** (zero delta — the wave is docs-only) | `depcruise.log` |
| permissions drift | **410 = 410** | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger + self-test | **0 errors — implemented G 74 · INV 41 · BR 108** (unchanged — no canon identifier this wave) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (no delta — the web plane is W-110) | `i18n-parity.log` |
| manifests | **13/13 valid** | `manifests.log` |

Scope-label law note: the route-registry-affected folders are NOT re-run this
wave — zero route-registry changes and zero code changes (the wave is
docs-only: §3.11 + the registry row + the probe evidence); the standing DB
family re-proven above.

## THE WAVE'S DELIVERY (T-12 — D-14's documented paths)

- **§3.11 — the marketplace SP-API documented paths**
  (`docs/api/integrations/README.md` — the dated banner + the registry row +
  the four subsections):
  - **3.11.1 Amazon's connection model**: the LWA (Login with Amazon)
    authorization-code exchange + refresh (`grant_type` verbatim), the
    credential set (the LWA client id/secret + the per-seller refresh token +
    the AWS IAM SigV4 signing + the marketplace ids), the SP-API's own
    per-operation rate plans (the §1 rule 4 law; the connection health floor
    discipline);
  - **3.11.2 the order ingestion path**: the Orders v0 operations mapped onto
    the staging pipeline (getOrders → the pull cursor · getOrder → the detail ·
    getOrderBuyerInfo → the PII-role-gated buyer surface · getOrderItems →
    the D-11 SKU-exact match rules' input) + the mapping onto
    `store_order_staging` (the natural key on the Amazon order id; a
    marketplace order NEVER auto-posts);
  - **3.11.3 Noon's connection model + THE HONEST LIMIT**: the partner portals
    are not statically fetchable (the seller portal blocks probes; the
    developer portals return no static surface — the probe evidence below) —
    the connection model documented at the pattern level, the exact wire
    validation rides the owner's partner credentials; **no Noon endpoint is
    committed as verified and no fabricated wire ships** (the AS2/SFTP
    placeholder-port law verbatim);
  - **3.11.4 the limitation notes (binding)**: no live connector ships this
    wave (the registry row stays DOCUMENTED until the partner credentials +
    the sandbox validation exist) · the PII roles · the rate plans · the
    fulfillment write-back discipline.
- **The probe evidence** (`marketplaces-probe-evidence.md` — this session's
  own probes): Amazon's registering-your-application page fetched whole
  (810,959 bytes — the LWA model) + the Orders v0 reference fetched whole
  (942,406 bytes — the operations list) + the live SP-API EU endpoint probe
  (the timestamp envelope); Noon's four portal probes (the gated-portal
  honest limit).

NOT production approval — تسليم لا قبول.
