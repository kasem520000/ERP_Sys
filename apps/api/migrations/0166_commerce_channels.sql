-- PHASE-056 (W-97 — T-01, dated 2026-12-06; **the 2201B law caught by this
-- wave's own chunk-smoke run, the 055 0162 precedent's exact class**: the
-- sealed-token shape floors were first written `{8,512}`/`{8,64}` — above
-- PG's 255 repetition cap; re-expressed as the open `{n,}` + the
-- char_length() bounds in the SAME increment, the standing law) ·
-- migration 0166 · THE COMMERCE CHANNEL CONNECTIONS + THE STORE ORDER
-- STAGING (N-04, IN-07): the commerce-port's real implementations'
-- registers — the OAuth token store (SEALED at rest — the 055
-- AES-256-GCM envelope pattern applied to the Salla/Zid/Shopify/
-- WooCommerce tokens; never a plain credential column) and the staging
-- rail (the PHASE-023 T8 discipline carried verbatim: the
-- UPSERT-BY-NATURAL-KEY on the channel order id + the SERVER-DECISION
-- conflict policy — a re-import whose financial fields differ flags
-- CONFLICT with the previous payload preserved, the resolution a human
-- decision, never last-write-wins per ADR-0012).
--
--   §1 commerce_channel_connections: the connection register — the
--     platform ladder (salla/zid/shopify/woocommerce — the four the
--     canon names; the marketplace paths (W-107) are documented
--     integration guides, NOT connection rows), the store identity, the
--     sealed access/refresh token envelopes (ciphertext+iv+tag triples
--     — the 055 webhook-secret pattern verbatim), the granted OAuth
--     scopes, the token expiry/rotation stamps, the connection-health
--     floor (D-10's law: last_call_ok reflects the REAL last-call
--     outcome — never a fabricated healthy face), the per-platform sync
--     cursor, the lifecycle ladder (CONNECTED → TOKEN_EXPIRED |
--     DISCONNECTED | ERROR with its shape floors).
--   §2 store_order_staging: the staging register — the natural key
--     (connection, channel order id) unique per connection (the
--     UPSERT-BY-NATURAL-KEY law), the order's financial shape (date,
--     currency, total), the customer name, the RAW payload preserved
--     (jsonb — the conflict policy's own evidence), the match ladder
--     (PENDING → MATCHED | REVIEW | CONFLICT | DRAFTED | FAILED — the
--     D-11 law: an unmatched SKU lands in REVIEW and the mapping
--     refuses — NEVER auto-post), the match summary (the per-line
--     confidence-scored results), the review stamps, the draft-invoice
--     link (the mapped sales-invoice DRAFT — the composite FK; a
--     DRAFTED row is still a DRAFT: posting is a human act), the batch
--     idempotency key preserved per row (the batch's own audit trail).
--
--   THE D-02 DISCLOSURE: the chain 165 → 166 · ENTITY_CATALOG 407 → 409
--   (TWO tables this slot; the five slots' +7 together: 405 → 412) ·
--   the drift 402 unchanged (the keys land in 0169) · ROUTE_PERMISSIONS
--   1,402 unchanged (keys-seed-first).
--
--   Ledger-free by design (the staging maps to sales-invoice DRAFTS
--   through the existing sales services — posting is a human act; the
--   registers never post; NO G/BR consumption here).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The commerce channel connections (N-04/IN-07 — the OAuth store).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "commerce_channel_connections" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "connection_no" text NOT NULL,
  -- THE PLATFORM LADDER (the four the canon names; the Amazon/Noon
  -- marketplace paths are documented integration guides at W-107 —
  -- NOT connection rows).
  "platform" text NOT NULL,
  "store_name" text NOT NULL,
  "store_url" text,
  -- THE SEALED ACCESS TOKEN (the 055 webhook-secret envelope pattern:
  -- AES-256-GCM ciphertext + iv + tag — NEVER a plain credential
  -- column; shown once at connect and at rotation).
  "access_token_ciphertext" text NOT NULL,
  "access_token_iv" text NOT NULL,
  "access_token_tag" text NOT NULL,
  -- THE SEALED REFRESH TOKEN (nullable — platforms differ; sealed the
  -- same envelope when present).
  "refresh_token_ciphertext" text,
  "refresh_token_iv" text,
  "refresh_token_tag" text,
  -- THE GRANTED OAUTH SCOPES (the platform's own grant record — the
  -- connection's capability face at connect time).
  "granted_scopes" text[],
  "token_expires_at" timestamptz,
  "token_rotated_at" timestamptz,
  -- THE CONNECTION LADDER (CONNECTED → TOKEN_EXPIRED | DISCONNECTED |
  -- ERROR — the refresh worker's own transitions; DISCONNECTED is the
  -- operator's deliberate act with its stamps).
  "status" text NOT NULL DEFAULT 'CONNECTED',
  "disconnected_at" timestamptz,
  "disconnected_by" uuid,
  -- THE HEALTH FLOOR (D-10's law: the REAL last-call outcome — never a
  -- fabricated healthy face; the integrations screen renders these
  -- verbatim, the DATA-SLOT law).
  "last_call_ok" boolean NOT NULL DEFAULT true,
  "last_call_at" timestamptz,
  "last_error" text,
  -- THE SYNC STATE (the per-platform cursor + the last successful pull
  -- — the staging import's own resume point).
  "last_sync_at" timestamptz,
  "last_sync_cursor" jsonb,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_commerce_channel_connections PRIMARY KEY ("id"),
  CONSTRAINT uq_commerce_channel_connections_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_commerce_channel_connections_tenant_no UNIQUE ("tenant_id", "connection_no"),
  CONSTRAINT ck_commerce_channel_connections_no_shape
    CHECK ("connection_no" ~ '^CC-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_commerce_channel_connections_platform_set
    CHECK ("platform" IN ('salla', 'zid', 'shopify', 'woocommerce')),
  CONSTRAINT ck_commerce_channel_connections_store_url_https
    CHECK ("store_url" IS NULL OR "store_url" ~ '^https://'),
  CONSTRAINT ck_commerce_channel_connections_token_shapes
    CHECK ("access_token_ciphertext" ~ '^[A-Za-z0-9_-]{8,}$'
      AND char_length("access_token_ciphertext") <= 512
      AND "access_token_iv" ~ '^[A-Za-z0-9_-]{8,}$'
      AND char_length("access_token_iv") <= 64
      AND "access_token_tag" ~ '^[A-Za-z0-9_-]{8,}$'
      AND char_length("access_token_tag") <= 64),
  CONSTRAINT ck_commerce_channel_connections_refresh_shapes
    CHECK (("refresh_token_ciphertext" IS NULL) =
           ("refresh_token_iv" IS NULL AND "refresh_token_tag" IS NULL)),
  CONSTRAINT ck_commerce_channel_connections_status_values
    CHECK ("status" IN ('CONNECTED', 'TOKEN_EXPIRED', 'DISCONNECTED', 'ERROR')),
  CONSTRAINT ck_commerce_channel_connections_disconnected_shape
    CHECK (("status" = 'DISCONNECTED') = ("disconnected_at" IS NOT NULL AND "disconnected_by" IS NOT NULL)),
  CONSTRAINT ck_commerce_channel_connections_scopes_shape
    CHECK ("granted_scopes" IS NULL OR array_length("granted_scopes", 1) >= 1),
  CONSTRAINT ck_commerce_channel_connections_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_commerce_channel_connections_tenant_platform
  ON "commerce_channel_connections" ("tenant_id", "platform", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The store order staging (the PHASE-023 T8 discipline carried).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "store_order_staging" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "connection_id" uuid NOT NULL,
  -- THE NATURAL KEY (the channel's own order id — the UPSERT-BY-
  -- NATURAL-KEY law: unique per connection; a duplicate batch returns
  -- the RECORDED outcome without re-pulling).
  "channel_order_id" text NOT NULL,
  "order_date" timestamptz NOT NULL,
  "currency_code" char(3) NOT NULL,
  "total_amount" numeric(20,4) NOT NULL,
  "customer_name" text,
  -- THE RAW PAYLOAD PRESERVED (jsonb — the conflict policy's evidence
  -- and the review queue's payload viewer source; never re-derived).
  "raw" jsonb NOT NULL,
  -- THE MATCH LADDER (D-11: PENDING at import; MATCHED when every line
  -- matched above the confidence floor; REVIEW when any line fell below
  -- — the unmatched SKU's queue, the mapping REFUSES until a human
  -- decides, NEVER auto-post; CONFLICT when a re-import's financial
  -- fields differ — the SERVER-DECISION policy, the previous payload
  -- preserved in conflict_detail; DRAFTED when mapped to a sales-invoice
  -- DRAFT — still a DRAFT, posting a human act; FAILED when the mapping
  -- refused irrecoverably).
  "match_status" text NOT NULL DEFAULT 'PENDING',
  -- THE MATCH SUMMARY (the per-line results with the confidence scores
  -- — the review queue's own data, the DATA-SLOT law).
  "match_summary" jsonb,
  "conflict_detail" jsonb,
  "draft_invoice_id" uuid,
  "idempotency_key" text NOT NULL,
  "reviewed_by" uuid,
  "reviewed_at" timestamptz,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_store_order_staging PRIMARY KEY ("id"),
  CONSTRAINT uq_store_order_staging_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_store_order_staging_connection_order UNIQUE ("connection_id", "channel_order_id"),
  CONSTRAINT ck_store_order_staging_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_store_order_staging_total_positive
    CHECK ("total_amount" > 0),
  CONSTRAINT ck_store_order_staging_channel_order_shape
    CHECK (length("channel_order_id") BETWEEN 1 AND 128),
  CONSTRAINT ck_store_order_staging_match_values
    CHECK ("match_status" IN ('PENDING', 'MATCHED', 'REVIEW', 'CONFLICT', 'DRAFTED', 'FAILED')),
  CONSTRAINT ck_store_order_staging_reviewed_shape
    CHECK ("match_status" NOT IN ('MATCHED', 'DRAFTED')
      OR ("reviewed_at" IS NOT NULL AND "reviewed_by" IS NOT NULL)),
  CONSTRAINT ck_store_order_staging_drafted_shape
    CHECK (("match_status" = 'DRAFTED') = ("draft_invoice_id" IS NOT NULL)),
  CONSTRAINT ck_store_order_staging_conflict_shape
    CHECK (("match_status" = 'CONFLICT') = ("conflict_detail" IS NOT NULL)),
  CONSTRAINT ck_store_order_staging_idem_shape
    CHECK (length("idempotency_key") BETWEEN 1 AND 128),
  CONSTRAINT fk_store_order_staging_connection
    FOREIGN KEY ("connection_id", "tenant_id")
    REFERENCES "commerce_channel_connections" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_store_order_staging_draft_invoice
    FOREIGN KEY ("draft_invoice_id", "tenant_id")
    REFERENCES "sales_invoices" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_store_order_staging_tenant_status_created
  ON "store_order_staging" ("tenant_id", "match_status", "created_at");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_store_order_staging_tenant_connection_date
  ON "store_order_staging" ("tenant_id", "connection_id", "order_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "commerce_channel_connections" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "commerce_channel_connections" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"commerce_channel_connections"');
--> statement-breakpoint
ALTER TABLE "store_order_staging" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "store_order_staging" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"store_order_staging"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'commerce_channel_connections', 'store_order_staging'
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
-- 4. Grants — the credential + staging discipline (the connection row's
--    DISCONNECTED is a state, never a removal — no DELETE on the
--    connection register, the disconnect is the operator's deliberate
--    act with its stamps; the staging rows are the conflict policy's
--    evidence — no DELETE either, the superseded payload preserved in
--    conflict_detail).
--> statement-breakpoint
REVOKE ALL ON "commerce_channel_connections" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "commerce_channel_connections" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "commerce_channel_connections" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "commerce_channel_connections" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "store_order_staging" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "store_order_staging" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "store_order_staging" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "store_order_staging" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "commerce_channel_connections" IS 'PHASE-056 (W-97, T-01/T-09, N-04/IN-07): the commerce channel connection register — the OAuth tokens SEALED at rest (the 055 envelope pattern), the connection-health floor reflecting the REAL last-call outcome, the four platforms Salla/Zid/Shopify/WooCommerce / سجل اتصالات قنوات التجارة: رموز OAuth مختومة عند التخزين، وصحة الاتصال تعكس نتيجة آخر نداء فعلي';

--> statement-breakpoint
COMMENT ON TABLE "store_order_staging" IS 'PHASE-056 (W-97, T-01/T-10): the store order staging register — the natural-key upsert, the confidence-scored match rules (SKU → barcode → name+price), the review queue where an unmatched SKU NEVER auto-posts, the SERVER-DECISION conflict policy / سجل استيعاب طلبات المتاجر: مفتاح فريد لكل طلب، وقواعد مطابقة بدرجات ثقة، وقائمة مراجعة لا تُرحّل تلقائياً أبداً';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 166)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
