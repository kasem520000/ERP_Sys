# Data Export Schema — the documented entity catalog of the per-tenant snapshot/export plane

> **Status:** STABLE (manifest **v1** — PHASE-059 W-154, T-02, dated 2026-12-09) ·
> **Owner:** Platform Operations ·
> **Authority:** [PHASE-059.md](../implementation/phases/PHASE-059.md) §5 T-02/T-03 ·
> D-02/D-03 of the W-152 master plan (`agent-ctx/PHASE-059-MASTER-PLAN.md`)

This is the **documented entity list + per-entity field maps** the migration 0192 comment
names as the register's own contract: the per-tenant snapshot bundle (T-02 — the backup
plane) and the full-data export bundle (T-03 — the portability plane) both ride THIS
catalog, and a bundle's `schemaManifestVersion` pins the version it carries. **The catalog
is the contract**: "full" means the full catalog below, never an undocumented claim; a
manifest bump is a documented schema change dated here, never a silent drift.

## 1. The two-tier honesty (which backup is which)

| Plane | What it covers | Tooling | Recorded evidence |
|---|---|---|---|
| **Instance-level recovery** (the platform's own disaster) | The whole database: every table, every tenant, roles, RLS | `pg_dump`/`pg_restore` per [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md) §1/§3 (PHASE-014 T13) | The §4 quarterly drill: dump → drop → restore → row-count parity + invariant smoke, RTO/RPO recorded |
| **Per-tenant application snapshot** (THIS document) | ONE tenant's data over the documented catalog below | The PHASE-059 snapshot service (`platform.backups`) — export → sealed artifact → restore → re-export → parity | The recorded drill: per-class row counts, the canonical digest, the money-axis sums, the phase timings end-to-end (H-19) |

The per-tenant snapshot is **portability + tenant-scoped recovery**, not a substitute for
instance recovery: it carries the tenant's application data over the documented classes;
it never carries credentials, sessions, or another tenant's rows. The two planes are
complementary and both are drilled with recorded evidence.

## 2. Manifest v1 — the twenty-one classes

Dependency-ordered (the order IS the restore order — every in-catalog dependency precedes
its dependent; self-referencing classes restore in `id` order, where uuidv7 ids are
time-ordered so a parent/original always precedes its child/reversal).

| # | Class | Table | In-catalog deps | Global refs | Money axes (sum parity) |
|---|-------|-------|------------------|-------------|-------------------------|
| 1 | `uoms` | `uoms` | — | tenants | — |
| 2 | `credit_terms` | `credit_terms` | — | tenants | — |
| 3 | `price_lists` | `price_lists` | — | tenants, currencies | — |
| 4 | `tax_codes` | `tax_codes` | — | tenants, jurisdictions | — |
| 5 | `tenant_settings` | `tenant_settings` | — | tenants | — |
| 6 | `branches` | `branches` | price_lists | tenants | — |
| 7 | `uom_conversions` | `uom_conversions` | uoms | tenants | factor |
| 8 | `item_categories` | `item_categories` | tax_codes (+ self: parent_id) | tenants | — |
| 9 | `items` | `items` | uoms, item_categories, tax_codes | tenants | base_price, reorder_level, reorder_qty |
| 10 | `barcodes` | `barcodes` | items, uoms | tenants | — |
| 11 | `price_list_items` | `price_list_items` | price_lists, items, uoms | tenants | unit_price |
| 12 | `partners` | `partners` | credit_terms, price_lists | tenants, users | credit_limit |
| 13 | `partner_contacts` | `partner_contacts` | partners | tenants | — |
| 14 | `partner_addresses` | `partner_addresses` | partners | tenants | — |
| 15 | `fiscal_years` | `fiscal_years` | — | tenants | — |
| 16 | `fiscal_periods` | `fiscal_periods` | fiscal_years | tenants | — |
| 17 | `cost_centers` | `cost_centers` | (+ self: parent_id) | tenants | — |
| 18 | `accounts` | `accounts` | (+ self: parent_id) | tenants, currencies | — |
| 19 | `journal_entries` | `journal_entries` | fiscal_periods (+ self: reversal pair) | tenants, users | — |
| 20 | `journal_lines` | `journal_lines` | journal_entries, accounts, partners, items, cost_centers | tenants | amount, base_amount |
| 21 | `partner_subledger_entries` | `partner_subledger_entries` | partners, journal_entries, journal_lines | tenants, currencies | amount, base_amount |

### 2.1 The field maps

Every class exports **the table's full column set at the manifest version, verbatim** — the
bundle's rows are `to_jsonb(row.*)` rendered by PostgreSQL itself, so the field map IS the
table schema pinned at the version the bundle carries. The wire types:

| Column type | Wire form (in the bundle) | Round-trip |
|---|---|---|
| `numeric(p,s)` | Exact JSON number literal (PG renders `numeric` full-precision; the rows are **never parsed as JS floats** — the bundle is assembled by string concatenation and reparsed by PG as jsonb) | Exact — `jsonb` stores numerics as PG `numeric` |
| `timestamptz` | ISO-8601 UTC text | Exact |
| `date` | `YYYY-MM-DD` | Exact |
| `jsonb` | JSON | Exact |
| `uuid`, `text`, `char(n)`, `boolean`, `integer` | Native | Exact |

The per-class column inventories at v1 (live schema, migration chain 0195):

- **uoms** (10): id, tenant_id, created_at, updated_at, version, code, name, name_ar, is_system, is_active
- **credit_terms** (11): id, tenant_id, created_at, updated_at, version, code, name, name_ar, days, description, is_system
- **price_lists** (12): id, tenant_id, created_at, updated_at, version, name, name_ar, kind, currency_code, valid_from, valid_to, status
- **tax_codes** (13): id, tenant_id, created_at, updated_at, version, created_by, code, name, name_ar, country_code, default_treatment, snapshot_policy, status
- **tenant_settings** (8): id, tenant_id, created_at, updated_at, version, key, value, updated_by
- **branches** (11): id, tenant_id, created_at, updated_at, version, code, name, name_ar, address, is_active, default_price_list_id
- **uom_conversions** (8): id, tenant_id, created_at, updated_at, version, from_uom_id, to_uom_id, factor
- **item_categories** (11): id, tenant_id, created_at, updated_at, version, code, name, name_ar, parent_id, status, default_tax_code_id
- **items** (34): id, tenant_id, created_at, updated_at, version, sku, name, name_ar, kind, uom_id, category_id, tax_code_id, costing_method, track_batch, track_serial, track_imei, has_expiry, reorder_level, reorder_qty, base_price, status, deleted_at, shelf_life_days, lead_time_days, safety_stock_policy, safety_stock_qty, ss_service_level_pct, ss_lookback_days, lot_sizing_rule, fixed_order_qty, order_multiple, period_supply_buckets, frozen_fence_days, slushy_fence_days
- **barcodes** (8): id, tenant_id, created_at, updated_at, version, item_id, uom_id, code
- **price_list_items** (10): id, tenant_id, created_at, updated_at, version, price_list_id, item_id, uom_id, unit_price, min_qty
- **partners** (22): id, tenant_id, created_at, updated_at, version, kind, code, name, name_ar, tax_number, credit_limit, credit_terms_id, price_list_id, status, deleted_at, customer_tier_id, credit_score_class, credit_review_frequency_days, next_credit_review_at, last_credit_review_at, last_credit_review_by, credit_review_note
- **partner_contacts** (11): id, tenant_id, created_at, updated_at, version, partner_id, name, phone, email, role, is_primary
- **partner_addresses** (12): id, tenant_id, created_at, updated_at, version, partner_id, type, line1, line2, city, country_code, geo
- **fiscal_years** (9): id, tenant_id, created_at, updated_at, version, name, start_date, end_date, status
- **fiscal_periods** (16): id, tenant_id, created_at, updated_at, version, fiscal_year_id, name, kind, start_date, end_date, status, closed_at, closed_by, reopened_at, reopened_by, reopen_reason
- **cost_centers** (10): id, tenant_id, created_at, updated_at, version, code, name, name_ar, parent_id, is_active
- **accounts** (14): id, tenant_id, created_at, updated_at, version, code, name, name_ar, type, parent_id, is_postable, currency_code, status, required_dimensions
- **journal_entries** (22): id, tenant_id, created_at, updated_at, version, entry_no, entry_date, fiscal_period_id, currency_code, exchange_rate, status, source_type, source_id, operation, reversal_of_id, reversed_by_id, description, description_ar, post_reason, posted_at, posted_by, book
- **journal_lines** (19): id, tenant_id, created_at, updated_at, version, journal_entry_id, line_no, account_id, direction, amount, base_amount, partner_id, item_id, cost_center_id, tax_code_id, memo, memo_ar, project_id, department_id
- **partner_subledger_entries** (16): id, tenant_id, created_at, updated_at, version, partner_id, journal_entry_id, journal_line_id, entry_date, direction, amount, base_amount, currency_code, source_type, source_id, memo

### 2.2 What v1 deliberately leaves out (the honest scope)

- **The operational document planes** (sales orders/invoices/deliveries, purchase
  requests/orders/receipts/invoices, treasury receipts/payments, inventory moves/counts,
  payroll, fixed assets, budgets…): each plane's classes join in a **later manifest
  version** with their own FK closure derived from the live graph — the v1 drill proves
  the export/restore/verify discipline end-to-end; coverage grows class-by-class, each
  bump dated here.
- **The derived read-models** (partner balances, stock layers/on-hands, tax summaries,
  KPI snapshots…): they are rebuilt by their owning reconciliation/sweep jobs — restoring
  a derived copy would be a second write path (never two).
- **The security planes** (sessions, password hashes, passkeys, sealed credentials, API
  keys, tokens): never exportable — the restore must never graft another environment's
  credentials.
- **The platform-scoped registers** (support tickets, status components, kb articles,
  quotas, finops…): platform data, not tenant data.
- **The audit trail** (`audit_events`): the platform's own append-only evidence stays with
  the instance plane (the pg_dump tier carries it).

## 3. The bundle formats

### 3.1 The recovery snapshot — `erp.snapshot/1` (the `platform.backups` plane, T-02)

```json
{
  "format": "erp.snapshot/1",
  "schemaManifestVersion": 1,
  "kind": "FULL" | "ENTITY_SCOPED",
  "scopeClasses": ["..."],
  "sourceTenantId": "<uuid>",
  "takenAt": "<ISO-8601 UTC>",
  "canonicalSha256": "<sha256 of the canonical payload>",
  "entityCounts": { "class": rows, "...": 0 },
  "classSums": { "class": { "axis": "<exact text sum|null>" } },
  "classes": [
    { "key": "uoms", "table": "uoms", "count": 8, "rows": [ { …full row as PG jsonb… } ] }
  ]
}
```

- **One REPEATABLE READ transaction** reads every class: the bundle is internally
  consistent (a committed write mid-export can never straddle two classes).
- **The canonical payload** (the drift proof): per class, the rows with `tenant_id`
  stripped — `(to_jsonb(row.*) - 'tenant_id')::text` — joined in `id` order; its SHA-256
  is `canonicalSha256`. A faithful restore re-exports from the target to the SAME bytes:
  the drill's drift check is byte equality, never an approximation.
- **The artifact digest** on the job row (`checksum_sha256`) is the SHA-256 of the
  artifact BYTES — byte-verify the stored object against the row any time.

### 3.2 The portability bundle — `erp.export/1` (the `platform.exports` plane, T-03)

The SAME catalog + the SAME raw-row extraction + the SAME restore machinery as the
snapshot — **the substrate is shared; the contract differs**: the portability register
(`tenant_export_jobs`, the `EXP-YYYY-NNNNNN` numbers) carries BOTH the machine rows and
the human alternates under ONE artifact per the requested format:

```json
{
  "format": "erp.export/1",
  "schemaManifestVersion": 1,
  "formatKind": "JSON" | "CSV" | "BOTH",
  "sourceTenantId": "<uuid>",
  "takenAt": "<ISO-8601 UTC>",
  "canonicalSha256": "<sha256 — the same canonical formula as the snapshot>",
  "entityCounts": { "class": rows, "...": 0 },
  "classSums": { "class": { "axis": "<exact text sum|null>" } },
  "classes": [
    { "key": "partners", "table": "partners", "count": 2,
      "rows": [ { …machine rows, verbatim PG wire… } ],
      "csv": "id,tenant_id,…\n…" }
  ]
}
```

- **The machine rows** (`rows`) are the reconstruction source — verbatim PG jsonb,
  the same wire laws (never a JS float).
- **The CSV alternates** (`csv`) are the human/spreadsheet contract: the header is
  the LIVE schema's column order (information_schema, ordinal); every field extracts
  as TEXT server-side (`row->>'col'` — money exact: `15000.2500`, never `15000.25`);
  NULL renders as an empty field; the RFC-4180-lite quoting applies only on the TEXT
  side (a JS number never rides this path). LF line endings, no trailing newline —
  deterministic.
- **The register's evidence** (`entity_counts` on the `tenant_export_jobs` row) is the
  reconstruction drill's own reconciliation set; the single artifact carries the digest
  (`checksum_sha256` — byte-verify any time) and the download presigns through the files
  module's A11 tenant-prefix law (never another tenant's object).
- **The reconstruction (TB-32)** rebuilds a FRESH tenant from the machine rows through
  the SAME restore machinery as the recorded drill (§4's discipline verbatim — the
  id-translation re-graft + the inverse-translated verify); a CSV-only bundle refuses
  the reconstruction TYPED (the human alternates are not a machine source).

## 4. The restore discipline

1. **A fresh target only.** The restore probes every in-scope class on the target; ANY
   existing row refuses the act with a typed error naming the occupied classes. The
   recorded drill provisions its own disposable **SANDBOX-kind drill tenant**
   (`DRILL-<jobNo>`, 7-day expiry — reaped by the phase's own T-09 sweep); a directed
   restore requires a catalog-clean target.
2. **The id-translation re-graft (the global-PK law).** Primary keys are GLOBAL in this
   schema (`pk_<table> PRIMARY KEY ("id")` — two tenants can never share an id in one
   database), so the restore allocates a **fresh uuidv7 id per source row** and
   translates **every in-catalog FK edge consistently** — the composite
   `(id, tenant_id)` anchors make the translation closed: each FK re-points at the
   translated row of the row it pointed at. The tenant axis is rewritten to the target;
   every other value passes through verbatim. This is what makes the path universal: a
   fresh-tenant rebuild AND a disaster-recovery rebuild both work (the ids are
   internal; the business data is what must survive). The restore's typed column
   projection is derived from the LIVE schema (information_schema + pg_constraint) —
   never a hand-maintained copy that could drift.
3. **Closure is validated up front.** An entity-scoped selection that omits a dependency
   class refuses with the typed error naming the missing edges — the restore never fails
   mid-flight on a foreseeable FK.
4. **The known v1 edges (nullable cross-plane columns):** `journal_lines.project_id`
   (→ `projects`, the CRM plane) and `journal_lines.department_id` are nullable columns
   the v1 catalog does not close. A bundle whose `journal_lines` carry a value there
   restores LOUDLY (the typed FK error recorded on the drill row) — those tenants need
   the later manifest version; the limitation is disclosed, never hidden.
5. **Same-version compatibility.** A bundle restores onto a database at the same schema
   manifest version (the compatibility rule; a column added after the bundle's version
   without a default would refuse the restore — loudly).
6. **The wire-safety laws** (each one learned the hard way, each one proven by the DB
   spec): numerics re-extract server-side as `(row->>'col')::numeric` — exact, never a
   JS float; a SQL-NULL jsonb column serializes as JSON null and re-materializes as
   SQL NULL (never jsonb `'null'`, a different value that would violate shape CHECKs);
   the rows are never JSON.parse'd in JavaScript anywhere on the export/restore path.

## 5. The recorded drill protocol (H-19)

The drill (`POST /api/v1/platform/backups/:id/drill` → the `platform.backup-run` worker,
or the standing T-04 auto-DR schedule) executes, all timings recorded on the drill's own
`tenant_backup_jobs` row (`is_drill = true`):

1. **restore** — the artifact bytes back from the files substrate; the fresh-target
   probe; the id-translation map (a fresh uuidv7 per source row, allocated in the
   bundle's id order); the typed class-by-class inserts (one transaction: all classes or
   nothing). Timed: `phase_timings.restoreMs`.
2. **verify** — the RE-EXPORT of the drill target under REPEATABLE READ, then the
   **inverse-translated content proof**: every translated column of the re-exported
   rows is mapped back through the inverse id map, and the resulting rows are compared
   **byte-for-byte** with the bundle's own canonical rows (a mis-linked FK, a lost
   value, or a corrupted row cannot pass — the drift names the drifted classes). The
   money-axis sums are compared verbatim as wire text. Timed: `phase_timings.verifyMs`.
3. **the record** — `drift_row_count` (the row-count delta; **0** on a faithful
   restore) and `drift_checksum` (the inverse-translated canonical digest — equal to
   the bundle's own `canonicalSha256` when faithful) land on the drill row;
   `phase_timings.sumsParity` records the money-axis verdict. A drift is a FAILED drill
   with the delta recorded — H-19's evidence is exact, never approximate.

The DB-spec proof (`apps/api/src/__db__/platform-ops/backup-restore-drill.db.spec.ts`)
drives the SAME implementations with live fixtures and asserts every arm above; its log
is the wave's evidence envelope (`audit-evidence/phase059-w154/`).

## 6. The manifest roadmap

- **v2 (planned with the T-03 wave's growth):** the sales/purchasing document planes +
  the inventory core (warehouses, batches, reservations) with their closures; the CSV
  alternates + the download surface for the portability bundle (TB-32's reconstruction
  drill provisions a fresh tenant from the bundle).
- **Later versions:** treasury, payroll, fixed assets, budgets, the manufacturing/CRM
  planes — each bump dated here with its closure derivation.

## 7. The cold bundle — `erp.archive/1` (the `platform.archival` plane, T-15/W-167)

The cold-storage archival policy register (`archival_jobs`, the `ARC-YYYY-NNNNNN`
numbers) rides the SAME substrate a THIRD time: the SAME documented catalog (ONE class
per policy job), the SAME raw-row extraction (`to_jsonb(t.*)::text`, id order), the
SAME canonical formula for `canonicalSha256` — with the **cutoff predicate** as the
only new axis (`created_at < cutoff_date`, the policy row's own derived boundary) and
the retention evidence carried in the envelope:

```json
{
  "format": "erp.archive/1",
  "sourceTenantId": "<uuid>",
  "entityClass": "uoms",
  "retentionYears": 7,
  "cutoffDate": "2019-12-11",
  "takenAt": "<ISO-8601 UTC>",
  "canonicalSha256": "<sha256 — the same canonical formula, over the dormant rows>",
  "rowsArchived": 3,
  "classSums": { "uoms": {} },
  "classes": [
    { "key": "uoms", "table": "uoms", "count": 3, "rows": [ { …dormant rows, verbatim PG wire… } ] }
  ]
}
```

- **THE ARCHIVAL LAW (INV-042 carried):** the cold archive is an **ADDITIONAL copy** —
  the run never deletes the live rows (zero delete paths by construction); the
  classes the 058 retention substrate pins to ANONYMIZE stay the retention job's own.
- **The run** reads the dormant rows in ONE REPEATABLE READ transaction (the
  snapshot substrate's own point-in-time shape) and seals through the files module's
  sealed write path (the artifact folder `cold_archive`, the name
  `<jobNo>.archive.json`); the register row records the artifact discipline (URI +
  SHA-256 + rows count).
- **The restore path** is documented at
  [ARCHIVAL_RUNBOOK.md](ARCHIVAL_RUNBOOK.md) §3: the compliance read (presign →
  byte-verify the SHA-256 → read the rows) and the reconstruction case (the §4
  restore discipline applies verbatim over the single-class scope — a fresh-target
  act, never a write-back into a live register). **The restore-note act records the
  restore evidence against a byte-verified artifact only** — the server re-reads the
  sealed bundle and asserts the digest before the note lands (a restore claim on
  unreadable bytes refuses typed, never a fabricated green).

> **Changelog:** v1 (2026-12-09, PHASE-059 W-154) — the twenty-one-class foundation; the
> two-tier honesty; the canonical-digest drift proof; the recorded drill protocol.
> v1.1 (2026-12-09, PHASE-059 W-155) — the portability bundle `erp.export/1` joins the
> contract: the machine rows + the CSV alternates under the register's single
> artifact, the reconstruction (TB-32) over the SAME restore machinery, the download
> presign's A11 law.
> v1.2 (2026-12-11, PHASE-059 W-167) — the cold bundle `erp.archive/1` joins the
> contract: the cutoff-bounded single-class copy over the same rows wire, the
> retention evidence in the envelope, the additional-copy law (never a delete), and
> the documented restore-from-archive path (ARCHIVAL_RUNBOOK.md).
