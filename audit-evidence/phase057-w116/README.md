# PHASE-057 W-116 (T-01) — the DATASETS governed registry — evidence envelope

Delivered 2026-12-07 (the standing order honored — this step pushed at its own
commit). The first implementation wave on the W-115 plan.

## The delivery

- `apps/api/src/modules/analytics/registry/datasets.ts` — THE REGISTRY: 11
  core datasets (sales · sales_by_item · ar_aging · ap_aging ·
  inventory_stock · gl_movements · pos_sales · purchasing ·
  supplier_invoices · treasury_receipts · payment_links), each with the
  bilingual title/description, the FROM fragment + join graph, the dimension
  whitelist (with time/item drill hierarchies + drill-through routes), the
  measure whitelist (money as `::text` — the ADR-0009 wire law), the typed
  filter whitelist, the MANDATORY scopeConditions (the AR_CONTROL/AP_CONTROL
  purpose pins + open-only rows + the POS channel pin), and the OA-06 budget
  declaration (maxEstimatedCost + statementTimeoutMs).
- `apps/api/src/modules/analytics/application/query-assembler.ts` — THE
  ASSEMBLY ENGINE (D-02): structured picks → parameterized SQL. Every id
  validated against the whitelist (typed errors), every VALUE bound as $1…$n
  (never interpolated), the `$<filterId>` named-param rewrite (the aging
  bucket's `$as_of`), scope conditions always applied, only required joins
  included, GROUP BY on the dimension aliases, LIMIT parameterized.
- `apps/api/src/modules/analytics/__tests__/datasets-assembler.spec.ts` — 18
  specs: the registry shape laws (uniqueness, join resolution, budgets,
  bilingual labels, the aging faithfulness, the POS pin) + the assembly
  whitelist/binding laws + **THE RAW-SQL BAN negative proofs**: unknown ids
  fail typed (including injection-shaped ids like `1; DROP TABLE
  sales_invoices`), an injection-shaped VALUE rides a parameter and never
  reaches SQL text, disallowed operators / wrong value shapes fail typed,
  required filters enforced, order fields must be chosen.

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| the wave's own unit spec | 18/18 GREEN | `assembler-unit-w116.log` |
| the api battery | 106 files · 1,341/1,341 GREEN (1,323 standing + 18 new) | `assembler-unit-w116.log` |
| typecheck @erp/api (forced) | GREEN | `typecheck-lint-w116.log` |
| lint @erp/api | GREEN | `typecheck-lint-w116.log` |

The honest notes: the AR/AP aging expressions reuse the `arOpenItemsAsOf`
settled-lateral shape VERBATIM (the DATA-SLOT law — no parallel formula); the
aging buckets recompute per the bound `$as_of` (the as-of law); the executor
(EXPLAIN + statement timeout + the budget gate) lands with the builder
executor wave (W-118) — this wave is PURE (no database access).
