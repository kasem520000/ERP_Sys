# Analytics Datasets — The Governed Registry Contract

> **Status:** LIVING · **Owner:** Reporting Architecture (the analytics module) ·
> **Established:** 2026-12-08 (PHASE-057 W-128 — T-13, D-23) ·
> **Code of record:** `apps/api/src/modules/analytics/registry/datasets.ts` (the
> `DATASETS` catalog — reviewed like code, no new table)

The governed-dataset registry is the BI plane's single contribution contract
(PHASE-057, CR-27). Every builder report, every KPI definition, every alert,
and every scheduled delivery assembles its query from a dataset declared
here — and every future dataset addition follows this document's review
contract. The registry IS code: the TypeScript catalog is the reviewed
artifact, and this document is its binding law.

---

## 1. The registry law (D-01)

**A dataset is a frozen, code-level declaration** — never a tenant-authored
query, never a runtime-parsed shape. Each dataset declares:

| Element | Law |
|---|---|
| `id` | kebab/snake stable identifier (`^[a-z][a-z0-9_]{1,63}$` shape-checked at the DB seams) |
| Bilingual title | AR + EN, both present — the registry is bilingual by law |
| `baseFrom` | The root FROM fragment over the OWNING module's canonical register (the DATA-SLOT law — see §3) |
| Joins | An allowed JOIN graph: each join a full clause over composite-tenant-safe business keys; the assembler adds only the joins a pick requires |
| Dimensions | The whitelisted grouping expressions (id → typed SQL expr + bilingual label); may declare a hierarchy group + level (drill-down = level + 1 of the same group, always through the whitelist) and a `drillRoute` (the drill-through landing screen, PP-21) |
| Measures | The whitelisted aggregates (id → aggregate expr); money aggregates cast `::text` — the ADR-0009 wire law (major-unit strings, rendered verbatim, never float) |
| Filters | The whitelisted, typed, operator-scoped parameters (id → column + operator set + value type); a dataset may mark filters required |
| Budget | The OA-06 declaration — see §4 |

**No new table, ever.** The registry reads the owning modules' own registers;
there is no analytics-owned store, no projection table, no materialized cube
([DR-057-01](../decisions/product/DR-057-01-no-olap-server.md) — the
cube-equivalent is the pivot engine over these datasets).

## 2. The assembly law (D-02 — the raw-SQL ban)

The builder API accepts **only structured picks** — `{datasetId,
dimensionIds[], measureIds[], filters[], groupings, orderBy, limit}`:

1. **Every id is validated against the whitelist** — an unknown id fails
   typed (`analytics/unknown-dimension|measure|filter`, a 400); the closed
   catalog at the builder seam re-uses the W-124 law (a view never pins a
   dead dataset).
2. **Every VALUE rides a bound parameter** (`$1…$n` through pg) — a value
   string is never interpolated into SQL text. The raw-SQL ban is proven by
   negative tests: a raw-SQL or expression input is REJECTED.
3. **The server maps whitelisted ids to SQL fragments** — the caller never
   sees or emits SQL; the builder UI is a picker, never an editor.
4. **Tenant scoping is never a parameter** — every query runs inside
   `withTenant` (the RLS session GUC); isolation is the database's (A1–A10).
   Row-scoping refinements (branch/warehouse/status) are declared FILTERS,
   never ambient rewrites.

## 3. The DATA-SLOT law (the BI extension)

Every dataset reads the **owning module's canonical registers verbatim** —
`sales_invoices`, `sales_invoice_lines`, `partner_subledger_entries`,
`stock_moves`, `journal_lines`, `purchase_orders`, `supplier_invoices`,
`receipts`, `payment_links` — never a parallel copy, never a recomputed
contradiction of the reconciliation ledgers (G-73's tie, INV-041's ladder).
The AR/AP open-item expressions reuse the settled `arOpenItemsAsOf` /
`apOpenItemsAsOf` lateral shapes the accounting module itself owns. A BI
surface that would need a figure the registers do not carry is a **new
register on the owning module** — reviewed there, never computed here.

## 4. The OA-06 budget table (D-03)

Each dataset declares `{maxEstimatedCost, statementTimeoutMs}`. The executor
runs `EXPLAIN` (plain, never ANALYZE — no double execution) on the assembled
SQL **first** and fails closed with a typed `analytics/budget-exceeded`
naming the budget when the estimated cost exceeds the declaration; execution
then runs under `SET LOCAL statement_timeout`. The budgets of record:

| Dataset | Title (EN · AR) | Root register | maxEstimatedCost | statementTimeoutMs |
|---|---|---|---|---|
| `sales` | Sales · المبيعات | `sales_invoices` | 4,000 | 15,000 |
| `sales_by_item` | Sales by item · المبيعات حسب الصنف | `sales_invoice_lines` | 6,000 | 15,000 |
| `ar_aging` | AR aging · أعمار الذمم المدينة | `partner_subledger_entries` (the AR open-item lateral) | 25,000 | 20,000 |
| `ap_aging` | AP aging · أعمار الذمم الدائنة | `partner_subledger_entries` (the AP open-item lateral) | 25,000 | 20,000 |
| `inventory_stock` | Inventory stock · المخزون | `stock_moves` | 8,000 | 15,000 |
| `gl_movements` | GL movements · حركات الأستاذ العام | `journal_lines` | 6,000 | 15,000 |
| `pos_sales` | POS sales · مبيعات نقاط البيع | `sales_invoices` (the POS channel) | 4,000 | 15,000 |
| `purchasing` | Purchasing · المشتريات | `purchase_orders` | 4,000 | 15,000 |
| `supplier_invoices` | Supplier invoices · فواتير المورّدين | `supplier_invoices` | 3,000 | 15,000 |
| `treasury_receipts` | Treasury receipts · المقبوضات | `receipts` | 3,000 | 15,000 |
| `payment_links` | Payment links · روابط الدفع | `payment_links` | 2,000 | 10,000 |
| `ops_finops` | Allocated FinOps costs · تكاليف التشغيل المخصصة | `finops_cost_records` (+ the `tenant_quotas` join — PHASE-059 W-167, D-17) | 1,500 | 10,000 |
| `sales_pipeline` | Sales pipeline · خط أنابيب فرص البيع | `opportunities` (+ the STRUCTURAL `sales_pipeline_stages` join in the baseFrom — the ladder's probability default + the OPEN-kind scope ride every measure; PHASE-060 W-185, INV-043's KPI-feed surface) | 1,500 | 10,000 |

The hot-path DB specs assert the budgets hold on seeded data; a budget change
is a review-time change to this table and the code in the same increment
(never a silent loosening — the honest ratchet).

## 5. The contribution contract (every future dataset addition)

A new dataset lands only with ALL of the following, in the same increment:

1. **The registry review** — the declaration as code (dimensions, measures,
   filters, joins, budget), reviewed like code against the owning module's
   canonical register; the DATA-SLOT law re-checked at review (the figure
   must be the register's own, or the addition is a new register on the
   owning module instead).
2. **The review-time EXPLAIN evidence** — a recorded `EXPLAIN` plan of the
   dataset's heaviest legal pick (all dimensions grouped, all measures
   aggregated) on the reference dataset, with the estimated cost against the
   declared budget, attached to the wave's evidence envelope.
3. **The budget declaration** — `maxEstimatedCost` + `statementTimeoutMs`
   justified by the EXPLAIN evidence (not copied from a neighbor); this
   document's §4 table extended in the same change.
4. **The isolation proof** — the assembled query runs inside `withTenant`;
   the RLS matrix row (A1–A10) for the touched registers cited from the
   standing suite.
5. **The DB specs** — the assembler arms over the real register (the
   unknown-id typed refusals, the raw-SQL negative tests, the budget
   fail-closed proof) extended in the same increment.

## 6. The delivery honesty (the scheduled-delivery contract)

The scheduled-delivery engine (the F-7 closure, W-120) renders artifacts over
these datasets and dispatches through the PHASE-041 channels. The standing
honesties this document records on behalf of the delivery plane:

- **The timezone honesty:** schedules carry an IANA timezone validated
  through Intl's own resolver (a malformed zone is refused typed, never
  stored); the default is UTC — the standing sweeps' own convention,
  documented here rather than silently defaulted.
- **The attachment honesty:** the 041 outbox is text/plain single-part (no
  attachment concept) — the honest fallback is the signed artifact URL + the
  summary table in the rendered body, with per-channel capability flags on
  the schedule and the fallback RECORDED in the delivery ledger
  (`report_runs.delivery` — the W-128 audit log `analytics.schedule-deliveries`
  renders it verbatim).
- **The retry honesty:** the outbox owns retries (the 1→5→25min ladder); the
  per-recipient dispatch statuses (`QUEUED` · `SKIPPED_NO_ADDRESS` ·
  `ENQUEUE_FAILED`) are the fire path's own records — a report renders them,
  never recomputes them.

## References

- [PHASE-057](../implementation/phases/PHASE-057.md) — the owning phase (CR-27).
- [REPORT_CATALOG.md](REPORT_CATALOG.md) — the code-level report contracts
  (the analytics pair: `analytics.schedule-deliveries` ·
  `analytics.kpi-snapshot-history`).
- [DR-057-01](../decisions/product/DR-057-01-no-olap-server.md) — no OLAP
  server; this registry is the cube-equivalent's catalog.
- [DR-057-02](../decisions/product/DR-057-02-bi-export-split.md) — the export
  split: artifacts here, live connector feeds with the public-API plane.
- [REPORTING_ARCHITECTURE.md](REPORTING_ARCHITECTURE.md) — the code-defined
  contract registry the governed datasets extend.
