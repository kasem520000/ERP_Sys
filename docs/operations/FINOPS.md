# FinOps — the Billing Ingestion & the Allocation Views

> **Status:** STABLE · **Owner:** Platform Operations · **Updated:** 2026-12-11 (PHASE-059 W-167 — T-15)

The FinOps plane (CR-29/PL-12; migration 0194's §3 register): `finops_cost_records`
ingests cloud billing exports and serves the per-tenant/module cost-allocation
views. The register is **append-only evidence** (INSERT + SELECT only — a cost
line is never edited; corrections arrive as new lines), with the idempotent
natural key `uq_finops_ingest_natural_key` (UNIQUE NULLS NOT DISTINCT over
`(source, billing_period, service, tenant_id, module)`).

Surfaces: the operator console at `/{locale}/platform/finops`
(`platform.finops`, platform_admin only — the 0060 law) · the tenant-facing
allocation analytics through the governed `ops_finops` dataset in the BI
registry ([../reporting/ANALYTICS_DATASETS.md](../reporting/ANALYTICS_DATASETS.md)
§4 — structured picks, never raw SQL at the builder surface).

## 1. The register axes

| Axis | Shape | Meaning |
|---|---|---|
| `billing_period` | `YYYY-MM` (CHECK `^[0-9]{4}-[0-9]{2}$`) | The month the cost belongs to |
| `service` | 1..80 chars | The provider's own service label (e.g. `compute`, `storage`) |
| `module` | NULL or 1..60 chars | The platform module the cost is attributed to (the operator's labeling); NULL = unallocated |
| `tenant_id` | NULL or a tenants FK | **NULL = the platform-shared line** — visible behind the platform GUC only (the audit-ledger platform-rows shape, migration 0194 §4's RLS policy) |
| `cost_amount` | `numeric(18,4)`, CHECK ≥ 0 | The money discipline: storage numeric, math through domain-core (ADR-0009) |
| `currency` | `char(3)` (default SAR) | The supported set only |
| `source` | 1..40 chars | The export provider's label (the dedupe axis) |
| `raw_line` | jsonb object | **The billing export's own row preserved verbatim** — the evidence discipline |

## 2. The documented CSV shape (the ingestion contract)

`POST /api/v1/platform/finops/ingest` with `{ source, csv }`. The CSV's first
line is the **exact header** (machine-compared; quoted header fields refuse):

```csv
billing_period,service,module,tenant_id,cost_amount,currency
2026-11,compute,api,018f3a6c-1c2b-7d3e-8f4a-5b6c7d8e9f0a,120.5000,SAR
2026-11,storage,,,80.0000,SAR
2026-11,network,wms,,12.2500,SAR
```

Field rules (every refusal is **typed with the line number** —
`platform/finops-line-invalid` — and the whole import refuses BEFORE any row
lands; a half-import never reaches the register):

- `billing_period` — `YYYY-MM` with a calendar-honest month 01..12.
- `service` — 1..80 chars; RFC4180-lite quoting supported (`"…"`, `""` escapes).
- `module` — **empty = unallocated**; else 1..60 chars.
- `tenant_id` — **empty = the platform-shared line**; else a UUID that must
  exist in the live tenants register (a dead tenant id refuses the import).
- `cost_amount` — the money wire shape: non-negative, ≤ 4 decimal places,
  ≤ 15 integer digits (`^\d{1,15}(\.\d{1,4})?$`).
- `currency` — the supported currency set only.
- Line cap: **5,000 data lines per act** — a bigger export arrives as
  multiple acts (one UoW stays honest); the CSV body caps at 2 MB.

**Idempotency:** re-ingesting the same export (same `source` + the natural-key
axes) **skips** the already-seen lines — the response counts them honestly
(`inserted` vs `skipped`), never a re-doubled sum. The ingestion act is audited
on the platform ledger (`platform.finops.ingested`).

## 3. THE ALLOCATION FORMULA — the four-axis mean share

The shared (NULL-tenant) lines form the **shared pool** per currency. The
allocation board (`GET /api/v1/platform/finops/allocation?period=YYYY-MM`)
splits each pool across the **allocation fleet** — every ACTIVE tenant — by
the documented formula:

1. **The evidence** — each fleet member's quota counters (the W-157
   `tenant_quotas` row, the four canon axes: `storage_bytes_used` ·
   `document_count_used` · `api_calls_monthly_used` · `report_runs_monthly_used`).
   A member with **no quota row carries no evidence → no share** (the honest
   floor, never a fabricated one).
2. **The axis shares** — for each axis: the member's `used / the fleet's
   total` for that axis (computed over the fleet's counters at read time).
   A silent axis (fleet total 0) contributes no evidence.
3. **The weight** — the **mean of the counted axis shares**. The
   **all-zero fleet splits EVENLY** (every member weight 1 — never a
   zero-division); a member with zero counted axes carries weight 0.
4. **The split** — per currency pool, in **exact minor-unit integer math**:
   `share_i = round_half_up(pool_minor × w_i / Σw)` (domain-core Decimal —
   never a JS float on a money axis). The **rounding residue lands on the
   highest-weight member** so Σ allocated = the pool **exactly**. An empty
   fleet (or a zero-weight fleet) leaves the pool **unsplit** — the board's
   honest UNSPLIT verdict, never a fabricated share.

The board self-documents: `formula: "four-axis-mean"`, the fleet size, the
normalized per-member weight, the per-currency direct/allocated/total folds,
and the shared pools. The **module fold is the export's own attribution** (the
tenant-labeled lines grouped by module) — the allocated shared axis renders as
its own fold, never smeared across modules.

The tenant-facing analytics (the BI builder) read ONLY the tenant's own
labeled lines through the governed `ops_finops` dataset (the RLS session GUC
scopes them; the platform-shared lines are invisible to the tenant plane by
the register's own policy) — the shared pool's split is the operator console's
own documented formula, never a dataset-recomputed contradiction.

## 4. Operating notes

- **The evidence page** (`GET /api/v1/platform/finops/records?period=…&tenantId=…`)
  reads the register in the chosen scope: a `tenantId` reads that tenant's
  lines (per-operation scoping), absent reads the platform-shared lines.
- **Corrections** arrive as **new lines** (the append-only law) — a correction
  export uses a DIFFERENT `source` label (e.g. `aws-2026-11-r1`); the
  allocation views read the register as it stands.
- **The quota counter dependency**: the weights read the counters at board
  time — run the quota usage sweep (its daily 02:30 UTC lane or the console's
  run-now) before reading a period's allocation for the freshest split.
- **No deletion path exists** — by design. An ingested line is evidence;
  the rare bad ingest is corrected by a superseding export under a new
  source label, disclosed in the operator's own audit trail.
