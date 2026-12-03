-- PHASE-054 (W-68 — T-03, dated 2026-12-02) ·
-- migration 0153 · THE TAX PROVISION PURPOSE MARKER (the G-71 purpose
-- pair — the in-flight addition the master plan's §2 D-01 law carries:
-- "any in-flight addition lands as its own dated slot (the 053 law:
-- every slot in the journal + the mirror + the A-suite)" — the 0043 §V
-- payroll precedent verbatim: the marker rows ride the CoA template so
-- every provisioned tenant resolves the G-71 accrual pair from day one
-- (2155/5970 — the free slots beside 2150 Accrued commissions and 5910
-- Asset disposal losses, verified free by grep); existing tenants map
-- their own accounts via account_purposes (fail-closed,
-- PURPOSE_NOT_MAPPED — the posting engine's own floor, never a
-- fallback).
--
--   §1 THE TWO TEMPLATE ROWS (the CIT accrual pair D-06):
--     - TAX_PROVISION_LIABILITY (2155, LIABILITY, parent 2100): the CR
--       leg — the provision liability the filing settles;
--     - TAX_PROVISION_EXPENSE (5970, EXPENSE, parent 5200): the DR leg
--       — the period's provision expense (G-71: the posted pair balances
--       exactly, ΣDR = ΣCR through the posting engine's own
--       verification loop).
--
--   THE D-02 DISCLOSURE: the chain 152 → 153 · ZERO table delta (the
--   template is global seed data — the catalog stays 400, the RLS
--   registry stays 396, the A-suite unchanged) · the drift 394 unchanged
--   (no keys this slot) · ROUTE_PERMISSIONS 1,339 (the +6 provision
--   routes THIS WAVE's route-permissions increment — the keys seeded
--   0152, both sides together per the same-increment law).
--
--   THE D-05 RATE-HONESTY FLOOR (the phase's headline law): the marker
--   rows carry NO rates — the rate profile is tenant data on the run row
--   (0147's own columns), sourced only from the verified compliance
--   matrices; zero numeric tax rates anywhere in this slot (the grep
--   acceptance check's own floor).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The CoA template marker rows (the 0043 §V pattern, additive-only).
--> statement-breakpoint
INSERT INTO "chart_of_accounts_template" ("code", "name", "name_ar", "type", "is_group", "parent_code", "purpose_key") VALUES
  ('2155', 'Tax provisions payable', 'مخصص الضرائب المستحق', 'LIABILITY', false, '2100', 'TAX_PROVISION_LIABILITY'),
  ('5970', 'Tax provision expense', 'مصروف مخصص الضرائب', 'EXPENSE', false, '5200', 'TAX_PROVISION_EXPENSE')
ON CONFLICT ("code") DO UPDATE
  SET "name" = EXCLUDED."name", "name_ar" = EXCLUDED."name_ar",
      "type" = EXCLUDED."type", "is_group" = EXCLUDED."is_group",
      "parent_code" = EXCLUDED."parent_code", "purpose_key" = EXCLUDED."purpose_key";

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 153)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
