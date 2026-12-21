# PHASE-068 W-319 (T-01 — the foundation) — the evidence envelope

The foundation wave of PHASE-068 (CR-44 — the Accrual Engine, Revenue
Recognition & Recurring Commerce; the master plan
`agent-ctx/PHASE-068-MASTER-PLAN.md`'s W-319 row — the D-01 envelope + the
D-02…D-10 floors; the 066 W-286/067 W-302 foundation precedent).

## The delivery

- **Migrations `0267`…`0270`** (the FOUR-slot 068 tail, the grants ALWAYS last):
  - `0267_allocation_engine.sql` — `allocation_schedules` (the multi-consumer
    register: DEFERRED_REVENUE / REVENUE_RECOGNITION / PREPAID_EXPENSE /
    SBP_VESTING / GRANT_TIME_RELEASE / PROVISION_TIME_RELEASE — the D-14
    066/067 interfaces' writer side) + `allocation_schedule_lines` (the period
    grid with the partial-unique exactly-once guard + the posted-shape CHECKs)
    + the `recurring_journals` AUTO-REVERSAL ADDITIVE COLUMNS (reversal_mode
    NONE/AT_CLOSE + accrual_kind + the accrual/reversal journal pair links —
    all existing rows land NONE) + the INVOICE-LINE DEFERRAL FLAGS
    (`sales_invoice_lines.is_deferred` + `deferral_schedule_id` ·
    `supplier_invoice_lines.is_prepaid` + `prepaid_schedule_id` — the additive
    family, all landing false/NULL).
  - `0268_recurring_commerce.sql` — `recurring_invoice_templates` +
    `recurring_invoice_runs` (the append-only idempotent run ledger) +
    `standing_orders` (the blanket_orders discipline mirrored — NO eighth
    release-register, the fences §8 law).
  - `0269_usage_balances.sql` — `subscription_usage_events` (THE HONEST NAMING
    DEVIATION, disclosed: the plan's "usage_events" is already the 065 growth
    telemetry register [0237 §2, its own structural privacy law] — the
    subscription metering register is subscription_usage_events, the
    seven-table D-02 count UNCHANGED) + `contract_balances` (the append-only
    IFRS-15 derived register).
  - `0270_accrual_recurring_grants.sql` — the data-only grants block (the
    0215/0228/0231/0234/0239/0253/0265 pattern verbatim): the NINE keys + the
    THREE underscore-clean feature flags (business + enterprise) + the
    role-template grants (OWNER ALL NINE · ACCOUNTANT ALL NINE — no SoD key
    this family · SALES the FOUR sales.* manage keys · VIEWER the TWO read
    keys) — the drift 503 → 512.
- **The parity chain** (CR-36 a/b/f, the same increment): `_journal.json`
  idx 267…270 + the `infra/db/migrations.ts` manifest pin + the pin-site spec
  re-anchored to `0270_accrual_recurring_grants` IN THIS INCREMENT + the
  Drizzle mirrors (the SEVEN pgTables + the three additive-column families in
  schema.ts) + ENTITY_CATALOG 528 → 535 (the §"accrual & recurring commerce
  (PHASE-068)" section) + TENANT_TABLES_REGISTRY 490 → 497 + the drift CLI
  list + the spec mirror (both sides together) + the feature-catalog closed
  registration (the three flags, F1-clean at the entitlements floor BEFORE
  the grants) + AUTHORIZATION_MATRIX §3.44 + SUBSCRIPTION_AND_ENTITLEMENTS +
  the ID_LEDGER 068-row reservation (the claims G-89…G-93 + BR-117…BR-120
  binding ATOMIC with the W-329 goldens writer — implemented stays
  G 87 · INV 45 · BR 116).
- **The A1–A10 extension at the new head**: the registry-driven sweep covers
  the SEVEN; the NO_UPDATE_GRANT set extended with `recurring_invoice_runs` +
  `contract_balances`; the fixture triple (seed + OWN_ROW + MISMATCHED_INSERT,
  the 6800000N id block) shipped same-increment — the missed-triple lesson
  honored FROM THE FIRST increment.

## The files

- `gates-w319.log` — the fast gates + the unit plane + the SQL sanity fold +
  the final parsed verdict + the honesty record (four catches, each
  disclosed + repaired + re-proven in the same increment).
- `chain-from-zero-1.log` / `chain-from-zero-2.log` — THE MIGRATION-APPLY
  PROOF ×2: the scratch embedded PG from zero applies ALL 270 slots cleanly,
  twice — `CHAIN_270_APPLIED` both runs, with the 0270 grants block verified
  live (permissions_total=512, the role grants, the three flags), the SEVEN
  tables live 7/7, the additive columns live (4/4 + 2/2 + 2/2), the catalog
  535, check-rls OK.
- `chain-from-zero-w319.mjs` — the proof harness (the W-302 harness adapted:
  the 270 pin, the 068 verification block, the port base 16105).
- `db-rls-attack-suite.log` — the A1–A10 family at the 535-catalog head: the
  identity-isolation file 2,999 passed + the FULL 3-file suite (the W-302
  invocation) 3,018 passed — 2,976 standing + 42 new teeth (7 tables × 6
  arms) = 3,018, EXACT.

## The honest landing vs the plan's band

The catalog **528 → 535** (the plan's D-02 number, EXACT — the SEVEN tables;
the `subscription_usage_events` naming deviation carries the count);
TENANT_TABLES_REGISTRY **490 → 497** (EXACT); the drift **503 → 512**
(zero-drift from the first increment, seed = matrix, both sides together);
the chain **266 → 270**; ROUTE_PERMISSIONS **1,973 UNCHANGED**
(keys-seed-first — the routes bind at the W-330 band).

NEXT: W-320 (T-02 — the allocation-schedule engine: the register + the
RATABLY_OVER_PERIODS/BY_MILESTONES/BY_DELIVERABLES/STRAIGHT_LINE_UNITS rules
+ the future-only amendments [D-05] + the period-run job with exactly-once
idempotency [D-06] + the API + the specs). NOT production approval — تسليم لا
قبول.
