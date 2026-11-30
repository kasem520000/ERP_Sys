-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0141 · THE DUAL-BOOK LAYER (R-02 — the v3.2/CR-50 ruling,
-- D-14, the owner's approval dispatch §1a ruling (د): IFRS THE DEFAULT
-- — the NULL book tag IS the IFRS substrate, no tenant act needed to
-- see IFRS statements; ZAKAT-book rows are tenant-authored reconciling
-- adjusting journals ONLY, never auto-created; the book-reconciliation
-- report is the difference-line surface) + THE IC TRADE LINKS (R-07 —
-- D-15: the PO↔SO matching between entities with the shared
-- correlation key, the tolerance rules as tenant DATA).
--
--   §1 accounting_books: the register — IFRS (the default) + ZAKAT
--     (the alternate), tenant-scoped, THE TWO ROWS PLATFORM-SEEDED for
--     every existing tenant (the future tenants' rows land with the
--     provisioning service's own hook, W-58's wiring); exactly ONE
--     default book per tenant (the partial unique).
--   §2 THE journal_entries.book ADDITIVE COLUMN: NULL = the IFRS
--     substrate (the ruling (د)'s own law); 'ZAKAT' tags the Zakat
--     book's reconciling adjustments. THE ADJUSTING-ONLY FLOOR: a
--     book-tagged row is an ADJUSTING journal by construction —
--     source_type 'journal_entry' (the manual class) ONLY; every
--     operational posting source is refused by the CHECK (never
--     auto-created, never operational).
--   §3 ic_trade_links: the PO↔SO matched pairs — ONE ROW PER SIDE
--     (tenant-local rows sharing the correlation key, the IC-legs
--     pattern: the selling entity's row references its sales order
--     through the composite FK; the buying entity's row references its
--     purchase order through its own — ZERO cross-tenant writes, the
--     in-transit handling riding the trade module's shipped machinery
--     at W-57; the clearance statement reads through the platform-plane
--     reader).
--
--   THE D-02 DISCLOSURE: the chain 140 → 141 · ENTITY_CATALOG 380 →
--   382 (TWO tables this slot) · the drift 366 unchanged ·
--   ROUTE_PERMISSIONS 1,222 unchanged.
--
--   Ledger-free by design (red line §6.3): the books register and the
--   trade links record; the engine posts.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The books register (D-14 — IFRS the default + ZAKAT the alternate).
CREATE TABLE IF NOT EXISTS "accounting_books" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text NOT NULL,
  "is_default" boolean NOT NULL DEFAULT false,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "note" text,
  CONSTRAINT pk_accounting_books PRIMARY KEY ("id"),
  CONSTRAINT uq_accounting_books_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_accounting_books_tenant_code UNIQUE ("tenant_id", "code"),
  -- THE TWO-BOOK REGISTER (the ruling (د)'s shape; widenings are dated
  -- migrations — the standing law).
  CONSTRAINT ck_accounting_books_code
    CHECK ("code" IN ('IFRS', 'ZAKAT')),
  CONSTRAINT ck_accounting_books_status
    CHECK ("status" IN ('ACTIVE', 'INACTIVE')),
  -- THE DEFAULT LAW: IFRS is the default base (the ruling (د): the
  -- NULL tag = the IFRS pillar — the register's own IFRS row carries
  -- the default flag).
  CONSTRAINT ck_accounting_books_default_shape
    CHECK (("code" = 'IFRS') = ("is_default" = true)),
  CONSTRAINT ck_accounting_books_name_shape
    CHECK ("name" ~ '^[^\n\r\t]{1,200}$' AND "name_ar" ~ '^[^\n\r\t]{1,200}$')
);

--> statement-breakpoint
-- THE ONE-DEFAULT LAW IS THE PAIR BELOW THE TABLE (no dedicated
-- partial unique: the (tenant, code) uniqueness + the default-shape
-- CHECK — only IFRS may carry the default — make a second default
-- row UNREACHABLE; a partial unique would be dead furniture on every
-- write, and ships nowhere).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1b. THE PLATFORM SEED (D-14: the two rows platform-seeded for every
--     EXISTING tenant) — THROUGH THE MIGRATION-PLANE GATE (the 0093/0094
--     pattern): temporary, self-dropped policies so the seed's reads and
--     writes pass the FORCE-RLS floors; the FINAL policy set is EXACTLY
--     the pre-seed set (the RLS checker's world unchanged). Both sides
--     DROP IF EXISTS: a crashed attempt that left a policy behind
--     converges when drizzle re-runs this file. The future tenants' rows
--     land with the provisioning service's own hook (W-58's wiring).
-- ---------------------------------------------------------------------------
--> statement-breakpoint
DROP POLICY IF EXISTS migration_plane_select ON "tenants";
--> statement-breakpoint
CREATE POLICY migration_plane_select ON "tenants"
  FOR SELECT TO erp_migrate USING (true);
--> statement-breakpoint
DROP POLICY IF EXISTS migration_plane ON "accounting_books";
--> statement-breakpoint
CREATE POLICY migration_plane ON "accounting_books"
  FOR ALL TO erp_migrate USING (true) WITH CHECK (true);

--> statement-breakpoint
INSERT INTO "accounting_books"
  ("id", "tenant_id", "code", "name", "name_ar", "is_default", "status")
SELECT gen_random_uuid(), t."id", 'IFRS', 'IFRS (default base)', 'الأساس الدولي (الافتراضي)', true, 'ACTIVE'
FROM "tenants" t
WHERE NOT EXISTS (
  SELECT 1 FROM "accounting_books" b WHERE b."tenant_id" = t."id" AND b."code" = 'IFRS'
);
--> statement-breakpoint
INSERT INTO "accounting_books"
  ("id", "tenant_id", "code", "name", "name_ar", "is_default", "status")
SELECT gen_random_uuid(), t."id", 'ZAKAT', 'Zakat base (reconciling entries)', 'أساس الزكاة (قيود التسوية)', false, 'ACTIVE'
FROM "tenants" t
WHERE NOT EXISTS (
  SELECT 1 FROM "accounting_books" b WHERE b."tenant_id" = t."id" AND b."code" = 'ZAKAT'
);

--> statement-breakpoint
-- THE GATE CLOSES.
DROP POLICY IF EXISTS migration_plane ON "accounting_books";
--> statement-breakpoint
DROP POLICY IF EXISTS migration_plane_select ON "tenants";

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE journal_entries.book ADDITIVE COLUMN (the ruling (د) — NULL =
--    the IFRS substrate; the ZAKAT tag marks the reconciling entries).
--> statement-breakpoint
ALTER TABLE "journal_entries"
  ADD COLUMN IF NOT EXISTS "book" text;

--> statement-breakpoint
-- THE ADJUSTING-ONLY FLOOR (D-14's own structural face): a book-tagged
-- row is an adjusting journal BY CONSTRUCTION — the manual
-- 'journal_entry' source ONLY (the tenant authors the reconciling
-- entries; NO operational posting source may carry a book tag; the
-- auto-creation prohibition is the service layer's own law, W-58).
ALTER TABLE "journal_entries"
  ADD CONSTRAINT ck_journal_entries_book_shape
    CHECK ("book" IS NULL OR ("book" = 'ZAKAT' AND "source_type" = 'journal_entry'));

--> statement-breakpoint
-- The dual-reporting read anchor (each book's statement set renders
-- from the SAME substrate — the filter is the book tag).
CREATE INDEX IF NOT EXISTS ix_journal_entries_tenant_book
  ON "journal_entries" ("tenant_id", "book") WHERE "book" IS NOT NULL;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The IC trade links (D-15 — the PO↔SO matched pairs).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ic_trade_links" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "correlation_key" uuid NOT NULL,
  "side" text NOT NULL,
  "counterparty_tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  -- THE ORDER REFERENCES (each side's own tenant-local order — the
  -- composite FKs stay within the tenant; never a cross-tenant FK).
  "so_id" uuid,
  "po_id" uuid,
  "quantity" numeric(19, 4) NOT NULL,
  "price" numeric(19, 8) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "status" text NOT NULL DEFAULT 'PROPOSED',
  "note" text,
  CONSTRAINT pk_ic_trade_links PRIMARY KEY ("id"),
  CONSTRAINT uq_ic_trade_links_id_tenant UNIQUE ("id", "tenant_id"),
  -- ONE ROW PER SIDE PER PAIR within a tenant.
  CONSTRAINT uq_ic_trade_links_tenant_pair_side
    UNIQUE ("tenant_id", "correlation_key", "side"),
  CONSTRAINT ck_ic_trade_links_side
    CHECK ("side" IN ('SELLING', 'BUYING')),
  -- THE SIDE-REFERENCE LAW: the selling row carries its SO; the buying
  -- row carries its PO (the mirrored pair's own structural face).
  CONSTRAINT ck_ic_trade_links_side_refs
    CHECK (("side" = 'SELLING' AND "so_id" IS NOT NULL)
           OR ("side" = 'BUYING' AND "po_id" IS NOT NULL)),
  -- THE NO-SELF FLOOR.
  CONSTRAINT ck_ic_trade_links_no_self
    CHECK ("counterparty_tenant_id" <> "tenant_id"),
  -- THE LIFECYCLE (the proposal → the match → the in-transit handling
  -- → the receipt; the tolerance rules are tenant DATA — the matching
  -- engine's own configuration, never a CHECK).
  CONSTRAINT ck_ic_trade_links_status
    CHECK ("status" IN ('PROPOSED', 'MATCHED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED')),
  -- THE MAGNITUDE LAW (the matched figures: quantity × price on the
  -- matched pair — the tolerance engine's own inputs).
  CONSTRAINT ck_ic_trade_links_figures
    CHECK ("quantity" > 0 AND "price" > 0),
  CONSTRAINT ck_ic_trade_links_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT fk_ic_trade_links_so
    FOREIGN KEY ("so_id", "tenant_id")
    REFERENCES "sales_orders" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_ic_trade_links_po
    FOREIGN KEY ("po_id", "tenant_id")
    REFERENCES "purchase_orders" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
-- ONE LINK PER ORDER: an order participates in at most ONE IC pair
-- (the partial uniques — the post-table index form PostgreSQL requires).
CREATE UNIQUE INDEX IF NOT EXISTS uq_ic_trade_links_tenant_so
  ON "ic_trade_links" ("tenant_id", "so_id") WHERE "so_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS uq_ic_trade_links_tenant_po
  ON "ic_trade_links" ("tenant_id", "po_id") WHERE "po_id" IS NOT NULL;

--> statement-breakpoint
-- The pair coordination anchor (the platform-plane reader's own
-- lookup — the clearance statement walks the pairs by the key).
CREATE INDEX IF NOT EXISTS ix_ic_trade_links_tenant_correlation
  ON "ic_trade_links" ("tenant_id", "correlation_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_ic_trade_links_tenant_status
  ON "ic_trade_links" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "accounting_books" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "accounting_books" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"accounting_books"');
--> statement-breakpoint
ALTER TABLE "ic_trade_links" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ic_trade_links" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"ic_trade_links"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['accounting_books', 'ic_trade_links'] LOOP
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
-- 5. Grants — the register discipline (the books are the platform-
--    seeded pair: tenant reads + the reconciling flag flips; the trade
--    links coordinate — no DELETE on either).
--> statement-breakpoint
REVOKE ALL ON "accounting_books" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "accounting_books" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "accounting_books" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "accounting_books" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "ic_trade_links" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "ic_trade_links" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "ic_trade_links" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "ic_trade_links" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "accounting_books" IS 'PHASE-053 (W-52, T-01, R-02/D-14 — the ruling (د)): the accounting-books register — IFRS the default base (the NULL tag = the IFRS substrate), ZAKAT the alternate whose reconciling entries the tenant authors only / سجل الكتب المحاسبية: الأساس الدولي افتراضي (الوسم الفارغ هو ركيزته)، والزكاة أساس بديل تكتب قيود تسويته بيد المستأجر وحده';

--> statement-breakpoint
COMMENT ON TABLE "ic_trade_links" IS 'PHASE-053 (W-52, T-01, R-07/D-15): the intercompany trade links — the PO↔SO matched pairs with the shared correlation key, one row per side, zero cross-tenant writes / روابط التجارة بين الشركات: أزواج أوامر البيع والشراء المتطابقة بالمفتاح المشترك، صف لكل جهة، وبلا أي كتابة عابرة للمستأجرين';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 141)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
