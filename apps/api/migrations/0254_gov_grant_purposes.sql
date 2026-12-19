-- PHASE-066 (W-288 — T-03, dated 2026-12-18) ·
-- migration 0254 · THE GOVERNMENT-GRANT PURPOSE TRIO (the 0207
-- REBATE_ACCRUAL/REBATE_EXPENSE precedent verbatim — D-04's own seam:
-- every grant posting rides the EXISTING posting engine, and the
-- engine's module-source lines resolve through the account_purposes
-- mappings; the grants register [0249 §2] carries NO account columns by
-- design — the per-grant election is a METHOD, never an account pick —
-- so the posting legs resolve through THIS purpose family, the same
-- shape every module-source posting family uses): the IAS 20
-- recognition/release/forfeiture journals' line shapes —
--
--   §1 THE THREE TEMPLATE MARKERS (the 0207 §"chart_of_accounts_template"
--     shape — additive; existing tenants map once, fail-closed
--     PURPOSE_NOT_MAPPED until then, the CARD_RECEIVABLE precedent
--     DR-016-02):
--     · 1185 GRANT_RECEIVABLE (the grant receivable ASSET — the debit
--       leg of EVERY recognition journal: IAS 20.16's reasonable
--       assurance makes the grant a receivable the moment the
--       recognition conditions hold; the parent 1150 the
--       other-current-assets family);
--     · 2191 GRANT_DEFERRED_INCOME (the DEFERRED-INCOME LIABILITY — the
--       credit leg of the DEFERRED_INCOME recognition journal [IAS 20
--       § the grant as the deferred-income liability] + the debit leg
--       of every monthly release row + the remaining-balance debit leg
--       of the BR-111 forfeiture flip; the parent 2100 the
--       current-liabilities family — the 2195 REBATE_ACCRUAL
--       sibling);
--     · 4940 GRANT_INCOME (the grant income REVENUE — the credit leg of
--       every monthly release row + the clawback debit leg of the
--       forfeiture flip [IAS 20.32's own letter: the repayment applies
--       FIRST against the unamortised deferred credit, the excess
--       against the income that was recognized]; the parent 4000 the
--       other-income family — the 4900 FX_GAIN sibling).
--     THE DEDUCTION_FROM_ASSET netting leg rides NO purpose marker: the
--     tenant designates the RELATED ASSET's own carrying account at the
--     recognize act (the explicit-account-at-the-act discipline — the
--     G-64 LC-margin CR-the-tenant's-chosen-bank-account shape; the
--     grant nets against THAT asset's basis, so the account is the
--     asset's, never a grant-family purpose).
--
--   THE JOURNAL SHAPES (documented here + the service header; the
--   JOURNAL_RULES canon rows land at the W-296 goldens writer per the
--   master plan D-09 — the grant shapes carry NO golden number of
--   their own [G-81…G-84 are the impairment/provision/ECL families];
--   the shapes' binding is this wave's, the worked examples W-296's):
--     · THE RECOGNITION (source government_grant:{id}:recognize,
--       INV-013 idempotent):
--       DEFERRED_INCOME — DR GRANT_RECEIVABLE · CR GRANT_DEFERRED_INCOME
--       (the grant as the deferred-income liability, the full amount);
--       DEDUCTION_FROM_ASSET — DR GRANT_RECEIVABLE · CR the linked
--       asset's account (the netting at the asset link — the asset's
--       carrying basis reduced; the revaluation/depreciation
--       implications ride the existing 026 machinery);
--     · THE RELEASE (the D-06 MANUAL FALLBACK — source
--       government_grant:{id}:release_{seq} [the fee_{seq} house
--       precedent], each row its own
--       INV-013 key): DR GRANT_DEFERRED_INCOME · CR GRANT_INCOME at
--       the schedule row's amount (the 068 engine will drive the SAME
--       rows through the SAME journal shape when it lands — the
--       schedule contract is computeGrantReleaseSchedule's output,
--       documented at the service);
--     · THE FORFEITURE FLIP (BR-111 — source
--       government_grant:{id}:forfeit): DEFERRED_INCOME — DR
--       GRANT_DEFERRED_INCOME at the unreleased remainder + DR
--       GRANT_INCOME at the released-to-date clawback · CR
--       GRANT_RECEIVABLE at the full amount (the posted pattern's
--       total reversal — the grant's net GL effect is ZERO);
--       DEDUCTION_FROM_ASSET — DR the linked asset's account · CR
--       GRANT_RECEIVABLE (the netting restored, the receivable
--       reversed).
--
--   THE D-01 DISCLOSURE: the chain 253 → 254 · ENTITY_CATALOG 515
--   UNCHANGED (ZERO table delta — the chart_of_accounts_template is
--   the only touched register) · the permissions drift 494 UNCHANGED
--   (the ifrs.grants.manage key was seeded at 0253; this wave binds its
--   routes in the same increment) · the Drizzle mirror UNCHANGED
--   (chart_of_accounts_template is already mirrored — data-only) ·
--   ROUTE_PERMISSIONS 1,828 → 1,836 at THIS wave (the EIGHT routes,
--   the dated note at the ledger).
--
--   The posting engine is NOT touched: every grant act CALLS the
--   engine through its standing service seam (the G-79 suite's own
--   pattern — never a direct journal INSERT, never a second posting
--   path; the D-04 monopoly law).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE THREE TEMPLATE MARKERS (the 0207 rebate-pair precedent:
--    additive rows; existing tenants map once — fail-closed
--    PURPOSE_NOT_MAPPED until then, the 0253 keys-seed-first law's
--    account-plane twin). New tenants map all three at provisioning
--    (provisionCoaTemplate reads the template markers).
--> statement-breakpoint
INSERT INTO "chart_of_accounts_template" ("code", "name", "name_ar", "type", "is_group", "parent_code", "purpose_key") VALUES
  ('1185', 'Government grants receivable', 'منح حكومية مستحقة القبض', 'ASSET', false, '1150', 'GRANT_RECEIVABLE'),
  ('2191', 'Deferred income — government grants', 'إيرادات مؤجلة — المنح الحكومية', 'LIABILITY', false, '2100', 'GRANT_DEFERRED_INCOME'),
  ('4940', 'Government grants income', 'إيرادات المنح الحكومية', 'REVENUE', false, '4000', 'GRANT_INCOME')
ON CONFLICT ("code") DO UPDATE
  SET "name" = EXCLUDED."name", "name_ar" = EXCLUDED."name_ar",
      "type" = EXCLUDED."type", "is_group" = EXCLUDED."is_group",
      "parent_code" = EXCLUDED."parent_code", "purpose_key" = EXCLUDED."purpose_key";

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 254)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
