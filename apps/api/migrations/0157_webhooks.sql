-- PHASE-055 (W-82 — T-01, dated 2026-12-05) ·
-- migration 0157 · THE OUTBOUND WEBHOOK REGISTERS (IN-21, UX-09, T-08/T-09's
-- ledger): the per-tenant webhook endpoints (the https URL, the subscribed
-- event types, the SEALED signing secret — the AES-256-GCM envelope's
-- ciphertext+iv+tag columns, never a plain secret; shown once at creation
-- and once at rotation, exactly the INV-040 show-once discipline) + the
-- append-only delivery ledger (the payload, the attempts, the next_retry,
-- the outcome, the HTTP status, the response digest, and the per-endpoint
-- monotonic `seq` — the CDC change streams' own replay source: the
-- cursor reads ride THIS ledger, no sixth table by design — the plan's
-- D-02/D-13).
--
--   §1 webhook_endpoints: the subscription register — the URL (https
--     CHECK), the event types (non-empty text[]: the workflow.* topics
--     from the PHASE-052 bus + the CDC entity events), the sealed secret
--     (the AES-256-GCM envelope — the communication providers'
--     state-only display precedent), the ACTIVE/DISABLED ladder with
--     the auto-disable reason (the attempt-cap exhaustion's own state),
--     the secret rotation stamp, the last success/failure stamps.
--   §2 webhook_deliveries: the append-only delivery ledger — the
--     per-endpoint monotonic `seq` (the no-gaps/no-duplicates replay
--     floor: ONE delivery row per (endpoint, seq), the seq assigned at
--     the row's creation), the event + entity provenance (the CDC reads'
--     own axes), the payload (the event-carried state export — never
--     bidirectional sync), the attempts + the next_retry (the
--     exponential backoff ladder's own columns), the outcome ladder
--     PENDING → DELIVERED / EXHAUSTED (the auto-disable feed), the
--     HTTP status + the response digest.
--
--   THE D-02 DISCLOSURE: the chain 156 → 157 · ENTITY_CATALOG 401 → 402
--   (ONE table this slot; the THREE slots' +5 together: 400 → 405) ·
--   the drift 394 unchanged (the keys land in 0158) · ROUTE_PERMISSIONS
--   1,383 unchanged (keys-seed-first).
--
--   Ledger-free by design (red line §6.3): the delivery ledger records
--   the outbound exchange; it never posts — INV-040 is the phase's ONLY
--   reserved id (NO G, NO BR — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The webhook endpoints (IN-21/T-08 — the subscription register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "webhook_endpoints" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "endpoint_no" text NOT NULL,
  -- THE TARGET URL (https only — the transport floor).
  "url" text NOT NULL,
  -- THE SUBSCRIBED EVENT TYPES (non-empty: the workflow.* topics from
  -- the PHASE-052 bus + the CDC entity events; the engine's own
  -- matcher resolves them per delivery).
  "event_types" text[] NOT NULL,
  -- THE SEALED SIGNING SECRET (the AES-256-GCM envelope — the
  -- ciphertext + iv + tag triple, NEVER a plain secret column; shown
  -- exactly ONCE at creation and at rotation, the INV-040 show-once
  -- discipline's own class; the console never re-displays it).
  "secret_ciphertext" text NOT NULL,
  "secret_iv" text NOT NULL,
  "secret_tag" text NOT NULL,
  "secret_rotated_at" timestamptz,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "disabled_at" timestamptz,
  -- THE AUTO-DISABLE REASON (the attempt-cap exhaustion's own record —
  -- the console renders it verbatim).
  "disabled_reason" text,
  "last_success_at" timestamptz,
  "last_failure_at" timestamptz,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_webhook_endpoints PRIMARY KEY ("id"),
  CONSTRAINT uq_webhook_endpoints_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_webhook_endpoints_tenant_no UNIQUE ("tenant_id", "endpoint_no"),
  CONSTRAINT ck_webhook_endpoints_status
    CHECK ("status" IN ('ACTIVE', 'DISABLED')),
  -- THE DISABLED SHAPE FLOOR: DISABLED ⇔ disabled_at (+ the reason —
  -- the auto-disable record's own law).
  CONSTRAINT ck_webhook_endpoints_disabled_shape
    CHECK (
      ("status" <> 'DISABLED' OR ("disabled_at" IS NOT NULL AND "disabled_reason" IS NOT NULL))
      AND ("status" <> 'ACTIVE' OR "disabled_at" IS NULL)
    ),
  CONSTRAINT ck_webhook_endpoints_url_shape
    CHECK ("url" ~ '^https://[A-Za-z0-9._~:/?#\[\]@!$&''()*+,;=%-]{4,500}$'),
  CONSTRAINT ck_webhook_endpoints_events_nonempty
    CHECK (array_length("event_types", 1) >= 1),
  -- THE EVENT-TYPE SHAPE FLOOR (the dotted lowercase event namespace —
  -- the membership itself is resolved by the engine's matcher, the
  -- 0086 lesson's own class; the shape floor catches malformed input
  -- at the DB. PG CHECKs admit no subqueries — the floor is the
  -- array's joined text over the allowed character class, no empty
  -- elements).
  CONSTRAINT ck_webhook_endpoints_event_shape
    CHECK (array_to_string("event_types", ',', '') ~ '^[a-z0-9_.]+(,[a-z0-9_.]+)*$'),
  -- THE SEALED-SECRET SHAPE FLOORS (the envelope's own triple —
  -- base64url bodies, never a plain secret).
  CONSTRAINT ck_webhook_endpoints_secret_shapes
    CHECK (
      "secret_ciphertext" ~ '^[A-Za-z0-9_-]{16,1024}$'
      AND "secret_iv" ~ '^[A-Za-z0-9_-]{16,64}$'
      AND "secret_tag" ~ '^[A-Za-z0-9_-]{16,64}$'
    ),
  CONSTRAINT ck_webhook_endpoints_no_shape
    CHECK ("endpoint_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT ck_webhook_endpoints_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_webhook_endpoints_tenant_status_created
  ON "webhook_endpoints" ("tenant_id", "status", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The delivery ledger (IN-21/UX-09/T-08+T-09 — the append-only
--    exchange record + the CDC replay source).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "webhook_deliveries" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "endpoint_id" uuid NOT NULL,
  -- THE PER-ENDPOINT MONOTONIC SEQUENCE (the CDC replay's own floor:
  -- ONE delivery row per (endpoint, seq); the seq assigned at the
  -- row's creation; the cursor reads walk THIS ordering — no gaps and
  -- no duplicates on the fixture sequence, the acceptance #8 arm).
  "seq" bigint NOT NULL,
  -- THE EVENT + ENTITY PROVENANCE (the CDC reads' own axes: the
  -- event type + the entity kind + the entity id).
  "event_type" text NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" uuid NOT NULL,
  -- THE EVENT-CARRIED STATE EXPORT (the payload — never bidirectional
  -- sync, the phase doc's own boundary).
  "payload" jsonb NOT NULL,
  -- THE RETRY LADDER (the attempts + the next_retry — the exponential
  -- backoff's own columns; the attempt cap is the engine's own law).
  "attempts" integer NOT NULL DEFAULT 0,
  "next_retry_at" timestamptz,
  "last_attempt_at" timestamptz,
  -- THE OUTCOME LADDER (PENDING → DELIVERED / EXHAUSTED: the auto-disable
  -- feed reads EXHAUSTED; FAILED is never stored — an exhausted row IS
  -- the failure record, one ladder to keep honest).
  "status" text NOT NULL DEFAULT 'PENDING',
  "delivered_at" timestamptz,
  "http_status" integer,
  "response_digest" text,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_webhook_deliveries PRIMARY KEY ("id"),
  CONSTRAINT uq_webhook_deliveries_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_webhook_deliveries_endpoint_seq UNIQUE ("endpoint_id", "seq"),
  CONSTRAINT ck_webhook_deliveries_status
    CHECK ("status" IN ('PENDING', 'DELIVERED', 'EXHAUSTED')),
  -- THE DELIVERED SHAPE FLOOR: DELIVERED ⇔ delivered_at (+ the 2xx
  -- HTTP status — the engine's own success law).
  CONSTRAINT ck_webhook_deliveries_delivered_shape
    CHECK (
      ("status" <> 'DELIVERED'
        OR ("delivered_at" IS NOT NULL AND "http_status" BETWEEN 200 AND 299))
      AND ("status" <> 'PENDING' OR "delivered_at" IS NULL)
    ),
  -- THE RETRY SHAPE FLOOR: a pending retry carries its next_retry_at.
  CONSTRAINT ck_webhook_deliveries_retry_shape
    CHECK ("status" <> 'PENDING' OR "attempts" = 0 OR "next_retry_at" IS NOT NULL),
  -- THE PROVENANCE SHAPE FLOORS (the dotted event namespace + the
  -- lowercase entity kind — the CDC reads' own axes).
  CONSTRAINT ck_webhook_deliveries_event_shape
    CHECK ("event_type" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$' AND length("event_type") <= 100),
  CONSTRAINT ck_webhook_deliveries_entity_shape
    CHECK ("entity_type" ~ '^[a-z_]{1,40}$'),
  CONSTRAINT ck_webhook_deliveries_seq_positive
    CHECK ("seq" >= 1),
  CONSTRAINT ck_webhook_deliveries_attempts_nonneg
    CHECK ("attempts" >= 0),
  CONSTRAINT ck_webhook_deliveries_http_status_shape
    CHECK ("http_status" IS NULL OR "http_status" BETWEEN 100 AND 599),
  CONSTRAINT fk_webhook_deliveries_endpoint
    FOREIGN KEY ("endpoint_id", "tenant_id")
    REFERENCES "webhook_endpoints" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_webhook_deliveries_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- THE CDC REPLAY READ PATH (the cursor reads walk the per-endpoint
-- ordering filtered by the entity kind — the streams endpoint's own
-- index).
CREATE INDEX IF NOT EXISTS ix_webhook_deliveries_tenant_entity_seq
  ON "webhook_deliveries" ("tenant_id", "entity_type", "endpoint_id", "seq");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_webhook_deliveries_tenant_status_retry
  ON "webhook_deliveries" ("tenant_id", "status", "next_retry_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "webhook_endpoints" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "webhook_endpoints" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"webhook_endpoints"');
--> statement-breakpoint
ALTER TABLE "webhook_deliveries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "webhook_deliveries" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"webhook_deliveries"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'webhook_endpoints', 'webhook_deliveries'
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
-- 4. Grants — the evidence discipline (no DELETE on either: the
--    deliveries are append-once history; the endpoints are frozen
--    evidence once created — a disabled endpoint is a state, never a
--    removal; the offboarding purge rides the erp_migrate path).
--> statement-breakpoint
REVOKE ALL ON "webhook_endpoints" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "webhook_endpoints" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "webhook_endpoints" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "webhook_endpoints" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "webhook_deliveries" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "webhook_deliveries" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "webhook_deliveries" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "webhook_deliveries" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "webhook_endpoints" IS 'PHASE-055 (W-82, T-01/T-08, IN-21): the outbound webhook subscription register — the https target, the subscribed event types, the SEALED signing secret (the AES-256-GCM envelope, shown once at creation and rotation), the ACTIVE/DISABLED ladder with the auto-disable record / سجل اشتراكات الويب-هوكس الصادرة: العنوان والأنواع المشترك بها والسر المختوم والمصير النشط/المعطّل مع سجل التعطيل التلقائي';

--> statement-breakpoint
COMMENT ON TABLE "webhook_deliveries" IS 'PHASE-055 (W-82, T-01/T-08+T-09, IN-21/IN-25): the append-only outbound delivery ledger — the per-endpoint monotonic seq (the CDC cursor replay''s own floor), the event-carried payload, the retry ladder with next_retry, the outcome ladder PENDING → DELIVERED/EXHAUSTED feeding the auto-disable / سجل التسليم الصادر غير القابل للتغيير: التسلسل الأحادي لكل نقطة وهو أساس إعادة تشغيل المؤشر، والحمولة والسلم الأسي للمحاولة والمصير الذي يغذي التعطيل التلقائي';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 157)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
