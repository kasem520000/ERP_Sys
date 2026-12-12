-- PHASE-060 (W-184 — T-11, dated 2026-12-12) ·
-- migration 0210 · THE DROP-SHIP PLANE (D-12's own letter + golden G-76 —
-- the 0204 §1 chain register's OWN service wave: the register itself
-- landed at W-174; this wave adds the ONE column the chain reads + the
-- transit marker + the permission key, then binds the service in the
-- same increment): the sales order line's `fulfillment_mode` flag
-- (STANDARD | DROP_SHIP — the additive axis; every historical line
-- rides the STANDARD default verbatim, never rewritten) — the flag the
-- drop-ship service refuses to cross (a link binds ONLY a DROP_SHIP
-- line), the 2196 DROP_SHIP_TRANSIT template marker (the credit leg of
-- the G-76 journal — the 0207 rebate-pair precedent: additive row,
-- existing tenants map once, fail-closed PURPOSE_NOT_MAPPED until
-- then), and the `sales.drop_ship` permission key (the 0206 grants-block
-- shape — keys-seed-first; the FIVE routes bind at THIS wave's
-- controller).
--
--   §1 sales_order_lines.fulfillment_mode (the ADDITIVE-ONLY law — the
--     0208/0209 precedent): text NOT NULL DEFAULT 'STANDARD' + the
--     ck_sales_order_lines_fulfillment_values CHECK (STANDARD |
--     DROP_SHIP). The historical lines keep their implicit STANDARD
--     standing — the default IS their value (the migration-off-free-text
--     law's column twin: nothing is rewritten).
--   §2 THE TRANSIT MARKER (the 0207 §1 shape): 2196 'Drop-ship goods in
--     transit' LIABILITY under 2100, purpose DROP_SHIP_TRANSIT — the
--     credit leg of the G-76 ship-confirm journal (DR COGS · CR
--     DROP_SHIP_TRANSIT at round₄(qty × the PO line cost), entry date =
--     the confirm event). Existing tenants map once through
--     provisionCoaTemplate's next run or their own mapping; until then
--     the ship-confirm refuses fail-closed (PURPOSE_NOT_MAPPED — the
--     CARD_RECEIVABLE/DR-016-02 precedent; the tenant-maps-once
--     recovery proven by the W-184 golden).
--   §3 THE PERMISSION KEY (the 0206 §1 shape — keys-seed-first): the
--     ONE key `sales.drop_ship` (module sales) — the drop-ship chain's
--     own console surface: the list/create/get/ship-confirm/bind-billing
--     FIVE. ROLE GRANTS — the tenant-plane family (never platform.*):
--     the OWNER template (the 0056 owner law) + the SALES template (the
--     sales office's daily family); the accountant/viewer/cashier/
--     warehouse templates get NONE (the G-76 journal is a posting-engine
--     act under the existing accounting keys, never this key's scope).
--
--   THE D-01 DISCLOSURE: the chain 209 → 210 · ENTITY_CATALOG 465
--   UNCHANGED (ONE ADDITIVE column on an existing table — never a new
--   table; the 0204 register already carries the chain) · the
--   permissions drift 453 → 454 (the ONE key — zero-drift from the
--   first increment, both sides together: the matrix §3.36 row + the
--   PERMISSION_SEED_MIGRATIONS list + the drift spec's own copy extend
--   in the SAME change, the 0152/W-134 lesson) · ROUTE_PERMISSIONS
--   1,675 → 1,680 at THIS wave (the FIVE routes; the dated note at the
--   ledger) · the Drizzle mirror gains the column.
--
--   The posting engine is NOT touched: the G-76 ship-confirm journal
--   CALLS the engine through its standing PostingService seam (the
--   G-75 rebate precedent — purpose-mapped legs, INV-013 idempotent on
--   the (source, docId, operation) key `drop_ship:{linkId}:ship_confirm`).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. sales_order_lines.fulfillment_mode (D-12 — the DROP_SHIP flag the
--    chain binds; every historical line rides the STANDARD default).
--> statement-breakpoint
ALTER TABLE "sales_order_lines"
  ADD COLUMN IF NOT EXISTS "fulfillment_mode" text NOT NULL DEFAULT 'STANDARD';

--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_sales_order_lines_fulfillment_values'
  ) THEN
    EXECUTE 'ALTER TABLE "sales_order_lines"
      ADD CONSTRAINT ck_sales_order_lines_fulfillment_values
      CHECK ("fulfillment_mode" IN (''STANDARD'', ''DROP_SHIP''))';
  END IF;
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE TRANSIT MARKER (the 0207 rebate-pair precedent: one additive
--    template row; existing tenants map once — fail-closed
--    PURPOSE_NOT_MAPPED until then).
--> statement-breakpoint
INSERT INTO "chart_of_accounts_template" ("code", "name", "name_ar", "type", "is_group", "parent_code", "purpose_key") VALUES
  ('2196', 'Drop-ship goods in transit', 'بضاعة الشحن المباشر قيد التوصيل', 'LIABILITY', false, '2100', 'DROP_SHIP_TRANSIT')
ON CONFLICT ("code") DO UPDATE
  SET "name" = EXCLUDED."name", "name_ar" = EXCLUDED."name_ar",
      "type" = EXCLUDED."type", "is_group" = EXCLUDED."is_group",
      "parent_code" = EXCLUDED."parent_code", "purpose_key" = EXCLUDED."purpose_key";

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. THE PERMISSION KEY (the 0206 grants-block shape — keys-seed-first:
--    the seed lands HERE, the FIVE routes bind at this wave's controller).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('sales.drop_ship', 'sales', 'Manage the drop-ship chain — order line → supplier PO → ship-confirm (G-76) → customer billing (S-21) / إدارة سلسلة البيع من الباطن: سطر الطلب إلى أمر شراء المورد إلى تأكيد الشحن ثم فوترة العميل')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE OWNER ROLE TEMPLATE (the 0056 owner law: the non-platform family
-- rides the owner template).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'sales.drop_ship'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE SALES TEMPLATE — the drop-ship console is the sales office's own
-- daily family (the pipeline-six precedent's shape).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'sales.drop_ship'
)
WHERE r."key" = 'sales' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT/VIEWER/CASHIER/WAREHOUSE/PAYROLL_OFFICER TEMPLATES: NONE —
-- the G-76 journal is a posting-engine act under the standing accounting
-- keys; the drop-ship console is a sales-office surface.

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 210)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
