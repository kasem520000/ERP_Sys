-- PHASE-066 (W-294 — T-13, dated 2026-12-19) ·
-- migration 0259 · THE ECL PURPOSE PAIR (the 0258 provision-pair +
-- 0254/0255/0256 precedent verbatim — D-04's own seam: every IFRS 9
-- expected-credit-loss posting rides the EXISTING posting engine, and
-- the engine's module-source lines resolve through the account_purposes
-- mappings; the ECL registers themselves [0252 §1/§2 — ecl_rates +
-- ecl_runs] carry NO account columns by design — the charge/release
-- journal legs resolve through THIS purpose pair): the G-84 shape's
-- legs (the golden G-84 canon rows land at the W-296 goldens writer
-- per the master plan D-09):
--
--   §1 THE TWO TEMPLATE MARKERS (the 0207 rebate-pair shape — additive;
--     existing tenants map once, fail-closed PURPOSE_NOT_MAPPED until
--     then, the CARD_RECEIVABLE precedent DR-016-02; new tenants map
--     both at provisioning — provisionCoaTemplate reads the template
--     markers):
--     · 1196 ECL_ALLOWANCE (the IFRS 9 expected-credit-loss allowance —
--       the CONTRA-ASSET standing against the AR control account: the
--       credit leg of every ECL CHARGE journal + the debit leg of every
--       ECL RELEASE journal; typed ASSET the 1225 ACCUMULATED_
--       IMPAIRMENT contra-asset precedent verbatim, riding the current-
--       assets family 1100 beside the AR control 1130 it allows
--       against — the IFRS 9.5.2 presentation: the allowance nets the
--       receivable, never a second liability);
--     · 5950 ECL_EXPENSE (the IFRS 9 expected-credit-loss EXPENSE — the
--       debit leg of every ECL CHARGE journal [IFRS 9.5.5.15's own
--       letter: the impairment loss recognized in profit or loss] + the
--       credit leg of every ECL RELEASE journal [the allowance reduced
--       — the loss reversed through profit or loss] ; the parent 5000
--       the expense family — the 5930 IMPAIRMENT_LOSS · 5940
--       PROVISION_EXPENSE siblings; NEVER the 5970 TAX_PROVISION_
--       EXPENSE marker — that is the 054 CIT provision's own pair,
--       distinct purposes, distinct codes).
--
--   THE JOURNAL SHAPES (documented here + the service header; the
--   JOURNAL_RULES canon rows land at the W-296 goldens writer per the
--   master plan D-09 — G-84 the ECL charge/release):
--     · THE CHARGE (source ecl_run:{id}:execute — INV-013 idempotent;
--       ONE journal per run, the 0252 §2 direction law): DR ECL_EXPENSE
--       · CR ECL_ALLOWANCE at the delta vs the standing allowance (the
--       aging folds × the evidenced rates rose above the standing
--       balance — the allowance topped up);
--     · THE RELEASE (the same source shape, the run's own single-use
--       key): DR ECL_ALLOWANCE · CR ECL_EXPENSE at the delta (the
--       matrix fell below the standing balance — the allowance released
--       back through profit or loss);
--     · NEVER BOTH: 0252 §2's ck_ecl_runs_direction band — a run is the
--       charge OR the release, never a both-direction journal (the
--       direction law the service floor mirrors BEFORE the insert).
--
--   THE D-01 DISCLOSURE: the chain 258 → 259 · ENTITY_CATALOG 517
--   UNCHANGED (ZERO table delta — the chart_of_accounts_template is
--   the only touched register; the ecl_rates + ecl_runs tables
--   themselves landed at the W-286 foundation's 0252) · the
--   permissions drift 494 UNCHANGED (the ifrs.ecl.manage key was
--   seeded at 0253, keys-seed-first; this wave's routes are its first
--   consumers) · the Drizzle mirror UNCHANGED
--   (chart_of_accounts_template is already mirrored — data-only) ·
--   ROUTE_PERMISSIONS 1,898 → 1,907 at THIS wave (the NINE routes, the
--   dated note at the ledger).
--
--   The posting engine is NOT touched: every ECL act CALLS the engine
--   through its standing service seam (the G-79 suite's own pattern —
--   never a direct journal INSERT, never a second posting path; the
--   D-04 monopoly law). THE ECL MOVEMENT rides the provisions family's
--   movement schedule as a DISCLOSED line (the §2.10 letter + the
--   W-295 ifrs.provision-movements contract's own feed — never a
--   second provisions ledger, never a re-post).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE TWO TEMPLATE MARKERS (the 0254/0255/0256/0258 precedent:
--    additive rows; existing tenants map once — fail-closed
--    PURPOSE_NOT_MAPPED until then; new tenants map both at
--    provisioning — provisionCoaTemplate reads the template markers).
--> statement-breakpoint
INSERT INTO "chart_of_accounts_template" ("code", "name", "name_ar", "type", "is_group", "parent_code", "purpose_key") VALUES
  ('1196', 'Allowance for expected credit losses', 'مخصص الخسائر الائتمانية المتوقعة', 'ASSET', false, '1100', 'ECL_ALLOWANCE'),
  ('5950', 'Expected credit loss expense', 'مصروف الخسائر الائتمانية المتوقعة', 'EXPENSE', false, '5000', 'ECL_EXPENSE')
ON CONFLICT ("code") DO UPDATE
  SET "name" = EXCLUDED."name", "name_ar" = EXCLUDED."name_ar",
      "type" = EXCLUDED."type", "is_group" = EXCLUDED."is_group",
      "parent_code" = EXCLUDED."parent_code", "purpose_key" = EXCLUDED."purpose_key";

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 259)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
