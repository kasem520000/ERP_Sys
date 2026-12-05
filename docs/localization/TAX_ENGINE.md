# Tax Engine

> **Status:** STABLE · **Owner:** Tax & Compliance Architecture · **Updated:** 2026-12-05 (PHASE-054 §7)

The normative tax computation model. Architecture decision: [ADR-0010](../architecture/ADR/ADR-0010-tax-jurisdiction-packs.md).
Country data and rates: [COUNTRY_PACKS.md](COUNTRY_PACKS.md) and
[compliance-matrix/](compliance-matrix/README.md) — every rate there carries a
verification status and official sources; **nothing in this file hard-codes a country's
numbers** (directive §6, §1.12).

## 1. Concepts (distinct, never conflated — directive §6)

| Concept | Meaning | Examples |
|---------|---------|----------|
| **Tax treatment** | Legal classification of a supply | `STANDARD_RATED`, `ZERO_RATED`, `EXEMPT`, `OUT_OF_SCOPE`, `REVERSE_CHARGE`, `NOT_SUBJECT` |
| **Tenant tax registration** | Tenant's status for a jurisdiction's tax scheme | `REGISTERED`, `NOT_REGISTERED`, `DEREGISTERED` |
| **Jurisdiction VAT applicability** | Whether the jurisdiction operates a VAT scheme | `VAT_IN_FORCE`, `VAT_PLANNED`, `NO_VAT` |
| **Tax code** | Tenant-usable binder: default treatment + current rate for items/document lines | "VAT 15%", "Zero-rated food", "Exempt financial" |
| **Rate snapshot** | Frozen (treatment, rate, jurisdiction, version) stamped on each document line at posting | invoice line stores `tax_snapshot` JSONB |

**Conceptual separations that MUST hold in code and UI:**

- A **zero-rated** supply is taxable at 0% (reportable in VAT return).
- An **exempt** supply is outside VAT scope by law (different return box, no input tax
  recovery on related inputs).
- An **out-of-scope** item is not a supply for VAT purposes at all.
- A **reverse charge** shifts liability to the buyer (imports/cross-border where
  applicable).
- A **not-registered business** may lawfully charge no VAT — documents show no VAT, and
  the engine records `NOT_SUBJECT` so its books remain consistent and its later
  registration transition is clean.
- A jurisdiction **without a VAT scheme** (e.g., Yemen today) runs the whole platform
  with tax fields absent and no VAT postings — other taxes, when implemented, are
  separate pack features, never "VAT with 0%" (directive §6: absence of VAT ≠ absence of
  all obligations).

## 2. Resolution flow (document line → tax lines)

```
Document line (item, qty, unit price, discount)
  → item's default tax code (tenant defaults; overridable per document/partner type)
  → tax code → active treatment + rate at DOCUMENT DATE (from jurisdiction pack version)
  → tenant registration check (registered? then compute; not registered → NOT_SUBJECT)
  → line tax = round(taxable_base × rate, currency minor units, half-up)   [ADR-0009]
  → stamp rate snapshot on the line; accumulate document tax summary by (treatment, rate, tax code)
  → posting engine consumes summary for VAT_PAYABLE / VAT_RECOVERABLE / VAT_EXPENSED lines
```

Determinism: identical inputs (date, code, amounts) always produce identical tax lines —
the engine has no side effects; recomputation of a draft matches the original computation
(golden-dataset tests per pack).

## 3. Versioning and effective dates

- Jurisdiction packs ship **versioned rate tables**: `{country, treatment, rate,
  effective_from, effective_to?, source_ref, verified_at}`. Loading a pack update never
  alters posted documents (snapshots) and warns on drafts spanning a rate change.
- Tenants on the same pack version behave identically; pack upgrades are staged
  (preview → apply) and audited.

## 4. VAT return computation

1. Period + jurisdiction + registration selected → engine aggregates posted documents'
   tax summaries: output tax by treatment/category, input tax (recoverable vs expensed),
   reverse-charge amounts.
2. Cross-check vs GL tax account movements for the period (INV-012) — displayed
   side-by-side; mismatch blocks "ready-to-file" status.
3. Output: bilingual RTL report (draft / ready / filed-by-human statuses with filing
   metadata recorded for audit). The platform **reports**; humans file (no filing API
   claims without verified official integration — see
   [E_INVOICING_ARCHITECTURE.md](E_INVOICING_ARCHITECTURE.md)).

## 5. Configuration surface

| Configurable | Where |
|--------------|-------|
| Tenant tax registrations per jurisdiction | `tax_registrations` |
| Tax codes + defaults per item category | `tax_codes` (tenant) |
| Inclusive/exclusive pricing default | tenant settings (per sales doc override) |
| Tax display on documents (registered vs not) | pack + registration |
| Rounding policy exceptions | pack (rare; default half-up per ADR-0009) |

NOT configurable: treatment semantics, snapshot-on-posting, GL effect mapping logic,
invariant INV-012 (INV-022).

## 6. Testing requirements (per pack)

Each jurisdiction pack ships test fixtures: standard sale, zero-rated sale, exempt sale,
mixed basket, return/credit note, rate-change boundary (document dated before/after),
unregistered-tenant documents. All fixtures assert: line taxes, document summary, and
**expected journal lines** ([../testing/ACCOUNTING_TESTS.md](../testing/ACCOUNTING_TESTS.md)).
Packs with `REQUIRES_VERIFICATION` flags cannot be marked complete without the
verification checklist in their compliance-matrix file.

## 7. The corporate compliance family (PHASE-054 — the non-VAT engines)

The VAT engine above is the **line-level** engine. PHASE-054 adds the **corporate
compliance family** — the non-VAT obligations — under the same honesty laws (nothing in
this section hard-codes a country's numbers either; every rate is tenant data with its
cited source):

| Engine | What it does | The honesty floors |
|-------|--------------|--------------------|
| **CIT provisions** (`tax_provision_runs`/`tax_provision_lines`) | The corporate income tax provision per jurisdiction: the GL-derived base over the posting engine's OWN trial-balance reads + the tenant adjustments, at the tenant-entered rate with its cited source | The rate profile ships `REQUIRES_VERIFICATION` — the G-71 post REFUSES typed `RATE_UNVERIFIED` until the verification protocol's archived evidence flips it VERIFIED (never a seed); the worksheet mode is the only mode for an unverified profile; ONE live run per (period, jurisdiction); the computed base's lines are the append-only ordered evidence |
| **WHT rules** (`withholding_tax_rules`/`withholding_certificates`) | The rule-driven deduction at the supplier-invoice posting's OWN seam — the most-specific-wins resolution (partner > jurisdiction+nature), the certificate per deduction, G-72's payable = Σ deducted | The ambiguity floor (overlapping live partner-specific rules refuse the posting typed — fail-closed, never a guessed rate); the one-sided tamper floor (a certificate never stands without its liability face); the over-application floor (the same source never deducts twice) |
| **Excise/stamp registers** (`excise_positions`/`stamp_duty_registers`) | The excise-tagged items' positions + the stamped-document classes (the ad-valorem-or-fixed XOR law), each feeding its own declaration kind | One live position per (item, jurisdiction) · one live register per (document class, jurisdiction); the registers carry the tenant's own rates with their windows |
| **The declaration family** (`tax_declarations`) | CIT/ZAKAT/WHT/EXCISE/STAMP documents with the filing ladder prepare → verify → file → archive through the WorkflowGateway | INV-039: once FILED/ARCHIVED the declaration is IMMUTABLE (the typed refusal + the store-guard WHERE law); the Zakat worksheet assembles the tenant's own dual-book figures — NO fabricated KSA formulas (the matrices' Zakat rows are REQUIRES_VERIFICATION, assumption A-003) |
| **The tax calendar** (`tax_calendar`/`tax_obligations`) | The jurisdiction-aware obligation definitions + the materialized per-period obligations with the due dates from the period's own calendar + the completion ladder + the reminder sweep through the `tax` notifications category | G-08's own tracker; the reminder ladder's dedup axes; the sweep the standing isolate's job |
| **Multi-year statements + TP extracts** | The comparative tax position per (year, jurisdiction, kind, source) over the registers' own recorded figures + the related-party extracts per counterparty/value band | Every amount the register's own recorded string; the per-year totals the SQL's own fold; the TP value ladder is TENANT-ENTERED (an absent ladder = the single ALL band, never an invented one); data extracts only — never TP documentation authoring |
| **The audit file** | The SAF-T-*style* export wizard per the documented schema map ([SAF-T-SCHEMA.md](SAF-T-SCHEMA.md)) | A style map, NEVER a national-conformance claim (the GATE discipline); the schema validation executes in the test suite |
| **ZATCA Phase-2 / Egypt ETA** | The e-invoicing submission pipelines over the 0150 registers ([E_INVOICING_ARCHITECTURE.md](E_INVOICING_ARCHITECTURE.md) §3/§4) | The `regimeVerified` gate: the production clients REFUSE every live call with the explicit UNVERIFIED error naming the unmet gate items — no wire format fabricated |

**The standing no-fabricated-rates check** (acceptance #2's grep check):
`pnpm check:no-fabricated-rates` walks the tax module's production source line by line
and fails on any numeric rate literal outside the statutory-zero carriers — every rate
is tenant data with its cited source.
