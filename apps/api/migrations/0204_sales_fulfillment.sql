-- PHASE-060 (W-174 — T-01, dated 2026-12-12) ·
-- migration 0204 · THE SALES FULFILLMENT (CR-30 — the foundation's
-- fourth slot; the master plan's D-11/D-12 shapes): the drop-ship
-- chain register (S-21 — the customer order line → supplier direct-
-- ship purchase order → customer billing link, G-76's own audit
-- substrate: COGS recognized at supplier ship-confirm, never at order
-- or billing, with the three-distinct-timestamps proof) + the
-- ADDITIVE delivery-note scheduling columns (S-12 — the scheduled
-- date + the delivery window; logistics metadata only, never journal
-- axes; the existing delivery_notes table otherwise untouched per
-- audit §21).
--
--   §1 drop_ship_links: the chain register — the sales order line, the
--     generated supplier PO + PO line (through the EXISTING
--     purchasing plane — never a second PO path), the ship-confirm
--     timestamp (the PO receipt on the drop-ship lane), the COGS
--     journal id (the posting engine's documented journal at
--     ship-confirm — G-76), the customer invoice line (the billing
--     completion). The status ladder PENDING → PO_CREATED → SHIPPED →
--     BILLED | CANCELLED with the shape floors (SHIPPED ⇔
--     ship_confirmed_at + cogs_journal_id; BILLED ⇔ invoice_line_id).
--   §2 THE DELIVERY-NOTE SCHEDULING COLUMNS (additive ALTER only):
--     scheduled_date (the promised day) + window_from/window_to (the
--     time window) — surfaced in the fulfillment planning lane; NO
--     posting-behavior change (the fields are logistics metadata).
--
--   THE D-01 DISCLOSURE: the chain 203 → 204 · ENTITY_CATALOG 462 →
--   463 (ONE table this slot; the delivery-note extension is a column
--   delta, not a table; +17 together: 448 → 465) · the permissions
--   drift 442 unchanged (the ELEVEN keys land in 0206) ·
--   ROUTE_PERMISSIONS 1,607 unchanged (keys-seed-first).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. drop_ship_links (D-12 + G-76 — the chain register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "drop_ship_links" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "order_id" uuid NOT NULL REFERENCES "sales_orders" ("id") ON DELETE RESTRICT,
  "order_line_id" uuid NOT NULL REFERENCES "sales_order_lines" ("id") ON DELETE RESTRICT,
  "purchase_order_id" uuid REFERENCES "purchase_orders" ("id") ON DELETE SET NULL,
  "po_line_id" uuid REFERENCES "purchase_order_lines" ("id") ON DELETE SET NULL,
  "ship_confirmed_at" timestamptz,
  "cogs_journal_id" uuid REFERENCES "journal_entries" ("id") ON DELETE SET NULL,
  "invoice_line_id" uuid REFERENCES "sales_invoice_lines" ("id") ON DELETE SET NULL,
  "status" text NOT NULL DEFAULT 'PENDING',
  "quantity" numeric(19, 4) NOT NULL,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_drop_ship_links PRIMARY KEY ("id"),
  CONSTRAINT uq_drop_ship_links_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_drop_ship_links_tenant_order_line UNIQUE ("tenant_id", "order_line_id"),
  CONSTRAINT ck_drop_ship_links_status_values
    CHECK ("status" IN ('PENDING', 'PO_CREATED', 'SHIPPED', 'BILLED', 'CANCELLED')),
  CONSTRAINT ck_drop_ship_links_po_shape
    CHECK (
      ("status" = 'PENDING' AND "purchase_order_id" IS NULL AND "po_line_id" IS NULL)
      OR ("status" <> 'PENDING')
    ),
  CONSTRAINT ck_drop_ship_links_po_pair_shape
    CHECK (
      ("purchase_order_id" IS NULL AND "po_line_id" IS NULL)
      OR ("purchase_order_id" IS NOT NULL AND "po_line_id" IS NOT NULL)
    ),
  CONSTRAINT ck_drop_ship_links_shipped_shape
    CHECK (
      ("status" NOT IN ('SHIPPED', 'BILLED'))
      OR ("ship_confirmed_at" IS NOT NULL AND "cogs_journal_id" IS NOT NULL)
    ),
  CONSTRAINT ck_drop_ship_links_billed_shape
    CHECK ("status" <> 'BILLED' OR "invoice_line_id" IS NOT NULL),
  CONSTRAINT ck_drop_ship_links_qty_floor
    CHECK ("quantity" > 0)
);

--> statement-breakpoint
-- The chain's probe: the order's links + the fulfillment lane scan.
CREATE INDEX IF NOT EXISTS ix_drop_ship_links_tenant_order
  ON "drop_ship_links" ("tenant_id", "order_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_drop_ship_links_tenant_status
  ON "drop_ship_links" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE DELIVERY-NOTE SCHEDULING COLUMNS (D-11 — additive ALTER only;
--    the existing table's shape otherwise untouched per audit §21).
--> statement-breakpoint
ALTER TABLE "delivery_notes"
  ADD COLUMN IF NOT EXISTS "scheduled_date" date;
--> statement-breakpoint
ALTER TABLE "delivery_notes"
  ADD COLUMN IF NOT EXISTS "window_from" time;
--> statement-breakpoint
ALTER TABLE "delivery_notes"
  ADD COLUMN IF NOT EXISTS "window_to" time;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_delivery_notes_window_shape'
  ) THEN
    EXECUTE 'ALTER TABLE "delivery_notes"
      ADD CONSTRAINT ck_delivery_notes_window_shape
      CHECK ("window_from" IS NULL OR "window_to" IS NULL OR "window_to" >= "window_from")';
  END IF;
END $$;
--> statement-breakpoint
-- The fulfillment-planning lane's probe: the tenant's scheduled notes.
CREATE INDEX IF NOT EXISTS ix_delivery_notes_tenant_scheduled
  ON "delivery_notes" ("tenant_id", "scheduled_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over the register (the 0200 §2 precedent
--    verbatim; the delivery-note columns inherit the existing table's
--    RLS — no new policy needed there).
--> statement-breakpoint
ALTER TABLE "drop_ship_links" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "drop_ship_links" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"drop_ship_links"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'drop_ship_links'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS purge_path_delete ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS purge_path_update ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY purge_path_delete ON public.%I FOR DELETE TO erp_migrate '
        || 'USING (tenant_id = erp.current_tenant_id())', t);
    EXECUTE format(
      'CREATE POLICY purge_path_update ON public.%I FOR UPDATE TO erp_migrate '
        || 'USING (tenant_id = erp.current_tenant_id()) WITH CHECK (true)', t);
  END LOOP;
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. Grants — the standing house discipline (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "drop_ship_links" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "drop_ship_links" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "drop_ship_links" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "drop_ship_links" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "drop_ship_links" IS 'PHASE-060 (W-174, T-01, D-12 + G-76): the drop-ship chain — order line → supplier PO → ship-confirm (COGS recognized HERE, the G-76 golden) → customer billing; the three timestamps stay distinct in the audit chain / سلسلة البيع من الباطن: سطر الطلب إلى أمر شراء المورد إلى تأكيد الشحن (وهنا يُعترف بتكلفة البضاعة المباعة — G-76) ثم فوترة العميل';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 204)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
