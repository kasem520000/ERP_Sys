-- PHASE-060 (W-179 — T-06, dated 2026-12-12) ·
-- migration 0207 · THE REBATE ACCRUAL PURPOSE PAIR (the 0025
-- COMMISSION_ACCRUAL/COMMISSION_EXPENSE precedent verbatim — D-07's own
-- letter: «the liability side: rebate accrual liability account vs the
-- rebate expense»; the master plan §0b's six-slot shape carried a
-- SEVENTH data-only slot, disclosed here as this wave's own delta — the
-- chain 206 → 207, ZERO table delta, the chart_of_accounts_template is
-- the only touched register): the volume-rebate accrual journal pair
-- G-75 posts through the standing PostingService seam —
--
--   §1 THE TWO TEMPLATE MARKERS (the 0025 §"chart_of_accounts_template"
--     shape — additive; existing tenants map once, fail-closed
--     PURPOSE_NOT_MAPPED until then, the CARD_RECEIVABLE precedent
--     DR-016-02): 2195 REBATE_ACCRUAL (the accrued-rebate LIABILITY —
--     the credit leg of every period close's accrual journal, the
--     balance G-75's golden proves = Σ the open accrual rows EXACTLY)
--     · 5255 REBATE_EXPENSE (the rebate EXPENSE — the debit leg; the
--     parent 5200 the 0025 commission-expense family rides). NEW
--     tenants map both at provisioning (provisionCoaTemplate reads the
--     template markers); the settlement's liability-release companion
--     rides the SAME pair (DR REBATE_ACCRUAL · CR SALES_RETURNS — the
--     SALES_AND_CRM documented shape).
--
--   THE D-01 DISCLOSURE: the chain 206 → 207 · ENTITY_CATALOG 465
--   UNCHANGED (ZERO table delta) · the permissions drift 453
--   UNCHANGED (the sales.rebates key landed at 0206; this wave binds
--   its routes in the same increment) · the Drizzle mirror UNCHANGED
--   (chart_of_accounts_template is already mirrored — data-only) ·
--   ROUTE_PERMISSIONS 1,642 → 1,655 at THIS wave (the THIRTEEN routes,
--   the dated note at the ledger).
--
--   The posting engine is NOT touched: the accrual posting CALLS the
--   engine through its standing service seam (the commission-run
--   precedent — DR REBATE_EXPENSE · CR REBATE_ACCRUAL at the period
--   close, source rebate_accrual:{row}:accrual, INV-013 idempotent);
--   the scale fingerprints G-75 tests live on the 0203 rebate rows.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE TWO TEMPLATE MARKERS (the 0025 commission-pair precedent:
--    additive rows; existing tenants map once — fail-closed
--    PURPOSE_NOT_MAPPED until then).
--> statement-breakpoint
INSERT INTO "chart_of_accounts_template" ("code", "name", "name_ar", "type", "is_group", "parent_code", "purpose_key") VALUES
  ('2195', 'Accrued volume rebates', 'مستحقات خصومات الحجم', 'LIABILITY', false, '2100', 'REBATE_ACCRUAL'),
  ('5255', 'Volume rebates expense', 'مصروف خصومات الحجم', 'EXPENSE', false, '5200', 'REBATE_EXPENSE')
ON CONFLICT ("code") DO UPDATE
  SET "name" = EXCLUDED."name", "name_ar" = EXCLUDED."name_ar",
      "type" = EXCLUDED."type", "is_group" = EXCLUDED."is_group",
      "parent_code" = EXCLUDED."parent_code", "purpose_key" = EXCLUDED."purpose_key";

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 207)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
