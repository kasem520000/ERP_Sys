-- PHASE-060 (W-182 — T-09, dated 2026-12-12) ·
-- migration 0209 · THE SALES-CHANNEL AXIS (D-10's own law: «NEW
-- documents bind the registry by id; existing documents keep their
-- historical text verbatim») — the ADDITIVE-ONLY law (the 0204/0208
-- precedent): `sales_invoices.sales_channel_id` uuid NULL, the
-- registry binding for NEW documents; the legacy `channel` text
-- column + its CHECK ride verbatim — the historical documents'
-- immutability (the migration-off-free-text law's own letter: the
-- two-value STANDARD|POS text is never rewritten, never widened,
-- never dropped).
--
--   §1 sales_invoices.sales_channel_id uuid NULL — the FK to the
--     0203 §3 governed registry (ON DELETE RESTRICT: a channel with
--     bound invoices never leaves the register), + the (tenant,
--     channel) probe index the channel-price layer + the channel
--     analytics read.
--
--   THE SEED (D-10: «the seeder maps the standing free-text values to
--   registry rows where an obvious mapping exists — the seed's own
--   note records the mapping table»): the two standing
--   sales_invoices.channel values STANDARD/POS seeded as registry
--   rows for EVERY tenant idempotently (INSERT ... WHERE NOT EXISTS
--   per (tenant, code) — the 0092 seed idempotence discipline); the
--   note column carries the mapping record itself.
--
--   THE D-01 DISCLOSURE: the chain 208 → 209 · ENTITY_CATALOG 465
--   UNCHANGED (ONE ADDITIVE column on an existing table — never a
--   new table; the 0204 scheduling-columns precedent) · the
--   permissions drift 453 UNCHANGED (the 0206-seeded sales.channels
--   key binds its routes at THIS wave) · the Drizzle mirror gains
--   the column · ROUTE_PERMISSIONS 1,669 → 1,675 at THIS wave (the
--   SIX routes; the honest recount — the W-180/W-181 ledger notes
--   under-counted the standing array by one, corrected at this
--   wave's own dated note).
--
--   The quote/order surfaces carry NO column (D-08/D-10: the channel
--   is the TRANSIENT resolution axis there — it feeds the traced
--   ladder and the evidence lands in the frozen line trace, never on
--   the document); the invoice is the one place the axis binds a row.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. sales_invoices.sales_channel_id (D-10 — the registry binding for
--    NEW documents; the legacy `channel` text column rides verbatim).
--> statement-breakpoint
ALTER TABLE "sales_invoices"
  ADD COLUMN IF NOT EXISTS "sales_channel_id" uuid;

--> statement-breakpoint
-- The (tenant, channel) probe: the channel-price layer + the channel
-- analytics read.
CREATE INDEX IF NOT EXISTS ix_sales_invoices_tenant_sales_channel
  ON "sales_invoices" ("tenant_id", "sales_channel_id");

--> statement-breakpoint
-- The registry FK (ON DELETE RESTRICT: a channel with bound invoices
-- never leaves the register) — idempotent guard.
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_sales_invoices_sales_channel') THEN
  EXECUTE 'ALTER TABLE "sales_invoices" ADD CONSTRAINT fk_sales_invoices_sales_channel FOREIGN KEY ("sales_channel_id") REFERENCES "sales_channels" ("id") ON DELETE RESTRICT';
END IF; END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE SEED (D-10): the standing sales_invoices.channel free-text
--    values mapped to registry rows for EVERY tenant, idempotent per
--    (tenant, code) — the note records the mapping itself.
--> statement-breakpoint
INSERT INTO "sales_channels" ("id", "tenant_id", "code", "name", "note")
SELECT gen_random_uuid(), t."id", v."code", v."name",
       'D-10 seed mapping: the standing sales_invoices.channel free-text value mapped to the governed registry'
FROM "tenants" t
CROSS JOIN (VALUES ('STANDARD', 'Standard sales'), ('POS', 'POS terminal')) AS v("code", "name")
WHERE NOT EXISTS (SELECT 1 FROM "sales_channels" sc
                  WHERE sc."tenant_id" = t."id" AND sc."code" = v."code");

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 209)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
