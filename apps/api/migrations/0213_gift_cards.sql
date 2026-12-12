-- PHASE-061 (W-193 — T-01, dated 2026-12-12) ·
-- migration 0213 · THE GIFT CARDS (CR-31 — the POS & Retail Depth
-- foundation's second slot; the master plan's D-04 shapes): the gift
-- card register (S-09: issue, balance, expiry, activation state) and
-- the append-only issue/top-up/redeem/expire/void/reversal ledger —
-- INV-044's own substrate (the balance can NEVER be negative; the
-- offline-sync over-spend AUTO-REVERSES server-side).
--
--   §1 gift_cards: the per-tenant card register — the human card code
--     (unique per tenant), the balance (numeric 19,4) with the
--     balance >= 0 CHECK AS THE FLOOR OF LAST RESORT (the DB invariant
--     the INV-044 suite probes directly — the service floor is the
--     SELECT … FOR UPDATE bound inside the sale UoW, the primary),
--     the initial amount, the expiry date (nullable = no expiry), the
--     status ladder ACTIVE | EXPIRED | VOID with the VOID floor (a
--     VOID card's balance is zero — the void act sweeps the balance
--     to zero through a VOID ledger row first, never a silent flip).
--   §2 gift_card_transactions: the APPEND-ONLY ledger — kind (ISSUE |
--     TOP_UP | REDEEM | EXPIRE | VOID | REVERSAL), amount, the
--     balance_after stamp, the source-document links (source_type:
--     POS_SALE | SWEEP | ADMIN; source_id → the document; the REDEEM
--     rows carry the sales_invoice id), the reversal links (the
--     REVERSAL rows carry the reversed_transaction_id + the reason —
--     the offline over-spend auto-reversal's own evidence).
--   §3 THE GIFT CARD PURPOSE MARKERS (the 0207 precedent — data-only
--     within the feature slot): 2198 GIFT_CARD_LIABILITY (the
--     deferred-revenue liability at issue/top-up — CR the cash, DR at
--     redemption, the expiry's breakage DR — G-78's own register) ·
--     4930 GIFT_CARD_BREAKAGE (REVENUE, parent 4000 — the expiry
--     recognition of the unredeemed balance). Existing tenants map
--     once — fail-closed PURPOSE_NOT_MAPPED until then; NEW tenants
--     map at provisioning (the provisionCoaTemplate reader extends at
--     this wave).
--     THE HONEST CATCH (self-caught at the first DB run, repaired in
--     the SAME increment, disclosed): the first draft carried 4910 —
--     ALREADY TAKEN by the 0037 fixed-assets marker ASSET_DISPOSAL_GAIN;
--     the ON CONFLICT (code) DO UPDATE would have OVERWRITTEN a
--     delivered purpose row. Re-bound to the FREE 4930 slot; the
--     4900 revenue-income family's next free code; the asset-disposal
--     row untouched.
--
--   THE D-01 DISCLOSURE: the chain 212 → 213 · ENTITY_CATALOG 468 →
--   470 (TWO tables this slot; the three slots' +7 together: 465 →
--   472) · the permissions drift 454 unchanged (the FIVE keys land in
--   0215) · ROUTE_PERMISSIONS 1,693 unchanged (keys-seed-first).
--
--   The posting engine and the G-02 settlement split are NOT touched
--   here (the tender-method extension lands with the gift-card
--   service wave — the split maps GIFT_CARD → the purpose-mapped
--   GIFT_CARD_LIABILITY, the CARD_RECEIVABLE fail-closed precedent).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. gift_cards (D-04 — the card register; INV-044's floor of last
--    resort at the CHECK).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gift_cards" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "code" text NOT NULL,
  "name" text,
  "name_ar" text,
  "initial_amount" numeric(19, 4) NOT NULL,
  "balance" numeric(19, 4) NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "expires_on" date,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "activated_at" timestamptz,
  "activated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "partner_id" uuid REFERENCES "partners" ("id") ON DELETE SET NULL,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_gift_cards PRIMARY KEY ("id"),
  CONSTRAINT uq_gift_cards_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_gift_cards_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT ck_gift_cards_status_values
    CHECK ("status" IN ('ACTIVE', 'EXPIRED', 'VOID')),
  CONSTRAINT ck_gift_cards_initial_floor
    CHECK ("initial_amount" >= 0),
  -- INV-044's floor of last resort: the balance can NEVER be negative.
  CONSTRAINT ck_gift_cards_balance_floor
    CHECK ("balance" >= 0),
  CONSTRAINT ck_gift_cards_void_shape
    CHECK ("status" <> 'VOID' OR "balance" = 0),
  CONSTRAINT ck_gift_cards_active_shape
    CHECK ("status" <> 'ACTIVE' OR "activated_at" IS NOT NULL),
  CONSTRAINT ck_gift_cards_code_shape
    CHECK (length("code") BETWEEN 1 AND 60)
);

--> statement-breakpoint
-- The checkout probe: the card by code in ONE index read (the
-- scanned card number resolves at the tender line — the EXPLAIN
-- budget row P3).
CREATE INDEX IF NOT EXISTS ix_gift_cards_tenant_status_code
  ON "gift_cards" ("tenant_id", "status", "code");
--> statement-breakpoint
-- The G-78 close roll: the outstanding cards per tenant.
CREATE INDEX IF NOT EXISTS ix_gift_cards_tenant_status_balance
  ON "gift_cards" ("tenant_id", "status", "balance");
--> statement-breakpoint
-- The expiry sweep's scan: the ACTIVE cards by expiry date (the
-- EXPLAIN budget row P4).
CREATE INDEX IF NOT EXISTS ix_gift_cards_tenant_expires
  ON "gift_cards" ("tenant_id", "expires_on") WHERE "expires_on" IS NOT NULL;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. gift_card_transactions (D-04 — the append-only card ledger with
--    the reversal links; INV-044's own evidence register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gift_card_transactions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "card_id" uuid NOT NULL REFERENCES "gift_cards" ("id") ON DELETE CASCADE,
  "kind" text NOT NULL,
  "amount" numeric(19, 4) NOT NULL,
  "balance_after" numeric(19, 4) NOT NULL,
  "source_type" text NOT NULL,
  "source_id" uuid,
  "reversed_transaction_id" uuid,
  "reversal_reason" text,
  "sweep_batch_id" uuid,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_gift_card_transactions PRIMARY KEY ("id"),
  CONSTRAINT uq_gift_card_transactions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_gift_card_transactions_kind_values
    CHECK ("kind" IN ('ISSUE', 'TOP_UP', 'REDEEM', 'EXPIRE', 'VOID', 'REVERSAL')),
  CONSTRAINT ck_gift_card_transactions_amount_floor
    CHECK ("amount" > 0),
  -- INV-044's ledger stamp: no ledger row ever leaves the balance negative.
  CONSTRAINT ck_gift_card_transactions_balance_floor
    CHECK ("balance_after" >= 0),
  CONSTRAINT ck_gift_card_transactions_source_values
    CHECK ("source_type" IN ('POS_SALE', 'SWEEP', 'ADMIN')),
  CONSTRAINT ck_gift_card_transactions_redeem_shape
    CHECK ("kind" <> 'REDEEM' OR ("source_type" = 'POS_SALE' AND "source_id" IS NOT NULL)),
  CONSTRAINT ck_gift_card_transactions_reversal_shape
    CHECK ("kind" <> 'REVERSAL' OR ("reversed_transaction_id" IS NOT NULL AND "reversal_reason" IS NOT NULL)),
  CONSTRAINT ck_gift_card_transactions_sweep_shape
    CHECK ("kind" <> 'EXPIRE' OR ("source_type" = 'SWEEP' AND "sweep_batch_id" IS NOT NULL))
);

--> statement-breakpoint
-- The card's ledger hot path (the G-78 roll + the reversal probe — the
-- EXPLAIN budget row P5).
CREATE INDEX IF NOT EXISTS ix_gift_card_transactions_card_created
  ON "gift_card_transactions" ("tenant_id", "card_id", "created_at");
--> statement-breakpoint
-- The source-document probe: the sale's card rows (the offline
-- over-spend reversal's drill-through).
CREATE INDEX IF NOT EXISTS ix_gift_card_transactions_source
  ON "gift_card_transactions" ("tenant_id", "source_type", "source_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. THE GIFT CARD PURPOSE MARKERS (the 0207 precedent: additive rows;
--    existing tenants map once — fail-closed PURPOSE_NOT_MAPPED until
--    then).
--> statement-breakpoint
INSERT INTO "chart_of_accounts_template" ("code", "name", "name_ar", "type", "is_group", "parent_code", "purpose_key") VALUES
  ('2198', 'Gift card liability', 'التزامات بطاقات الهدايا', 'LIABILITY', false, '2100', 'GIFT_CARD_LIABILITY'),
  ('4930', 'Gift card breakage income', 'إيراد بطاقات هدايا غير مستبدلة', 'REVENUE', false, '4000', 'GIFT_CARD_BREAKAGE')
ON CONFLICT ("code") DO UPDATE
  SET "name" = EXCLUDED."name", "name_ar" = EXCLUDED."name_ar",
      "type" = EXCLUDED."type", "is_group" = EXCLUDED."is_group",
      "parent_code" = EXCLUDED."parent_code", "purpose_key" = EXCLUDED."purpose_key";

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over the two registers (the 0200 §2
--    precedent verbatim).
--> statement-breakpoint
ALTER TABLE "gift_cards" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "gift_cards" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"gift_cards"');
--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "gift_card_transactions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"gift_card_transactions"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'gift_cards',
    'gift_card_transactions'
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
-- 5. Grants — the card register gets full CRUD (the admin void/activate
--    acts are UPDATEs, never DELETEs — the card's history is the
--    ledger); the LEDGER gets NO app-role DELETE (append-only — the
--    dunning_letters/outbound_messages ledger precedent); read to
--    erp_readonly + erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "gift_cards", "gift_card_transactions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "gift_cards" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "gift_card_transactions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "gift_cards", "gift_card_transactions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "gift_cards", "gift_card_transactions" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "gift_cards" IS 'PHASE-061 (W-193, T-01, D-04): the gift card register — issue, balance, expiry, activation state; the balance >= 0 CHECK is INV-044''s floor of last resort (the service floor is the SELECT-FOR-UPDATE bound) / سجل بطاقات الهدايا: الإصدار والرصيد والانتهاء والتنشيط — وثابت عدم السالبية حاجز قاعدة البيانات الأخير';
--> statement-breakpoint
COMMENT ON TABLE "gift_card_transactions" IS 'PHASE-061 (W-193, T-01, D-04): the append-only gift card ledger — ISSUE/TOP_UP/REDEEM/EXPIRE/VOID/REVERSAL with the source-document links and the reversal evidence (INV-044''s own register) / سجل بطاقات الهدايا يُضاف إليه فقط: الإصدار والشحن والاستبدال والانتهاء والإبطال والاسترجاع مع روابط المستندات وأدلة الاسترجاع';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 213)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
