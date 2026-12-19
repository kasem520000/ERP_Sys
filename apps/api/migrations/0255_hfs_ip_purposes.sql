-- PHASE-066 (W-289 — T-04, dated 2026-12-18) ·
-- migration 0255 · THE HFS/IP PURPOSE TRIO (the 0254 government-grant
-- precedent verbatim — D-04's own seam: every IFRS 5/IAS 40 measurement
-- posting rides the EXISTING posting engine, and the engine's
-- module-source lines resolve through the account_purposes mappings; the
-- assets register [0250 §4's additive column family] carries NO account
-- columns by design — the HFS remeasurement and the IP disclosure legs
-- resolve through THIS purpose family, the same shape every
-- module-source posting family uses):
--
--   §1 THE THREE TEMPLATE MARKERS (the 0254 §1 shape — additive;
--     existing tenants map once, fail-closed PURPOSE_NOT_MAPPED until
--     then, the CARD_RECEIVABLE precedent DR-016-02; new tenants map
--     all three at provisioning — provisionCoaTemplate reads the
--     template markers):
--     · 1215 HFS_VALUATION_ADJUSTMENT (the held-for-sale CONTRA-ASSET —
--       the credit leg of every IFRS 5 write-down journal + the debit
--       leg of every BR-112 capped reversal; the contra-asset carrying
--       the net Σ write-downs − Σ reversals, the 1220
--       accumulated-depreciation sibling shape; NEVER the category
--       FA/ACCUM accounts — the RC-10 register↔GL reconciliation's own
--       algebra stays intact by construction, the register row's G-21
--       basis is NEVER rewritten [the frozen-substrate law]):
--     · 5920 HFS_WRITE_DOWN_LOSS (the IFRS 5 remeasurement EXPENSE —
--       the debit leg of the write-down to fair-value-less-costs-to-
--       sell + the credit leg of the BR-112 capped reversal; the 5910
--       asset-disposal-loss sibling, the parent 5000 the expense
--       family);
--     · 4210 RENTAL_INCOME (the IAS 40.75(d) rental-income REVENUE —
--       the disclosure pack's own derivation source: the posted lines
--       on the mapped account in the disclosure window, the engine's
--       own journals, never a second rental ledger; the parent 4000 the
--       revenue family — the 4200 service-revenue sibling).
--
--   THE JOURNAL SHAPES (documented here + the service header; the
--   JOURNAL_RULES canon rows land at the W-296 goldens writer per the
--   master plan D-09 — the HFS/IP shapes carry NO golden number of
--   their own [G-81…G-84 are the impairment/provision/ECL families];
--   the shapes' binding is this wave's, the worked examples W-296's):
--     · THE CLASSIFICATION (IFRS 5.7-5.8 — NO journal: the status flip
--       on the asset row's own column family; the criteria checklist
--       must be COMPLETE — every IFRS 5 criterion met — or the act
--       refuses typed, zero writes);
--     · THE REMEASUREMENT WRITE-DOWN (source
--       asset_hfs:{assetId}:remeasure_{seq} [the fee_{seq} house
--       precedent], INV-013 single-use per seq): DR HFS_WRITE_DOWN_LOSS
--       · CR HFS_VALUATION_ADJUSTMENT at carrying −
--       fair-value-less-costs-to-sell (IFRS 5.15 — the lower-of law's
--       own write-down, the loss recognized in profit or loss
--       [rendered in the discontinued-operations section, D-08]);
--     · THE BR-112 CAPPED REVERSAL (source
--       asset_hfs:{assetId}:reverse_{seq}): DR HFS_VALUATION_ADJUSTMENT
--       · CR HFS_WRITE_DOWN_LOSS at the recovery — LIMITED TO THE
--       PRIOR WRITE-DOWN (the net contra-asset balance; the
--       above-cap recovery REFUSES typed, never a silent clamp);
--     · THE IP FAIR-VALUE UPDATE rides the EXISTING 026 REVALUATION
--       machinery VERBATIM (the BR-044 three-way mirror to
--       REVALUATION_RESERVE — the W-289 service CALLS the standing
--       RevaluationService, never a second revaluation path; the
--       0250 §4 letter honored exactly).
--
--   THE D-01 DISCLOSURE: the chain 254 → 255 · ENTITY_CATALOG 515
--   UNCHANGED (ZERO table delta — the chart_of_accounts_template is
--   the only touched register) · the permissions drift 494 UNCHANGED
--   (the ifrs.held-for-sale.manage + ifrs.investment-property.manage
--   keys were seeded at 0253; this wave binds their routes in the same
--   increment) · the Drizzle mirror UNCHANGED
--   (chart_of_accounts_template is already mirrored — data-only) ·
--   ROUTE_PERMISSIONS 1,836 → 1,845 at THIS wave (the NINE routes, the
--   dated note at the ledger).
--
--   The posting engine is NOT touched: every HFS/IP act CALLS the
--   engine through its standing service seam (the G-79 suite's own
--   pattern — never a direct journal INSERT, never a second posting
--   path; the D-04 monopoly law).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE THREE TEMPLATE MARKERS (the 0254 precedent: additive rows;
--    existing tenants map once — fail-closed PURPOSE_NOT_MAPPED until
--    then; new tenants map all three at provisioning).
--> statement-breakpoint
INSERT INTO "chart_of_accounts_template" ("code", "name", "name_ar", "type", "is_group", "parent_code", "purpose_key") VALUES
  ('1215', 'Held-for-sale valuation adjustment', 'تسوية تقييم الأصول المحتفظ للبيع', 'ASSET', false, '1200', 'HFS_VALUATION_ADJUSTMENT'),
  ('4210', 'Rental income', 'إيرادات الإيجار', 'REVENUE', false, '4000', 'RENTAL_INCOME'),
  ('5920', 'Held-for-sale remeasurement losses', 'خسائر إعادة قياس المحتفظ للبيع', 'EXPENSE', false, '5000', 'HFS_WRITE_DOWN_LOSS')
ON CONFLICT ("code") DO UPDATE
  SET "name" = EXCLUDED."name", "name_ar" = EXCLUDED."name_ar",
      "type" = EXCLUDED."type", "is_group" = EXCLUDED."is_group",
      "parent_code" = EXCLUDED."parent_code", "purpose_key" = EXCLUDED."purpose_key";

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 255)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
