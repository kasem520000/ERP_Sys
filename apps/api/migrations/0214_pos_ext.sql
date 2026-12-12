-- PHASE-061 (W-193 — T-01, dated 2026-12-12) ·
-- migration 0214 · THE POS EXTENSION (CR-31 — the POS & Retail Depth
-- foundation's third slot; the master plan's D-07/D-11 shapes): the
-- external POS API token register (N-16/IN-11 — the scoped, rotatable
-- tokens with rate limits, the 055 api_keys precedent adapted to the
-- POS order-push plane) and the per-station hardware profile register
-- (IN-12 — the thermal printers, cash drawers, customer displays,
-- scales, and label printers the cashier hardware layer drives).
--
--   §1 pos_api_tokens: the scoped-token register — the 055 api_keys
--     shape verbatim adapted to the POS plane: the key_prefix display
--     fragment (never enough to reconstruct), the SHA-256 key_hash
--     (the ONLY stored credential form, globally unique), the scope
--     set (matrix keys — orders:push | catalog:read, validated at the
--     service against the seeded vocabulary), the per-token rate
--     limit (requests/minute, the numeric window the limiter reads),
--     the status ladder ACTIVE → REVOKED (EXPIRED is the runtime
--     reading of a lapsed expires_at), the rotation pair (the
--     successor + the old's revoke in ONE act), the last-used audit.
--     The revoke is an UPDATE stamp, never a DELETE (the card/passkey
--     precedent — the token's history is the evidence).
--   §2 pos_hardware_profiles: the per-station device register — the
--     terminal FK × the device kind (PRINTER | DRAWER | DISPLAY |
--     SCALE | LABEL), the connection config (WEBUSB | WEBSERIAL |
--     BRIDGE — the browser device, the serial device, or the offline
--     desktop bridge fallback), the vendor/product ids (the
--     capability detection's own filter), the jsonb overrides (the
--     ESC/POS command dialect, the drawer pin map, the baud rate),
--     the soft active flag. The LABEL kind carries the raw-bytes path
--     the 062 template designer consumes (the honest split recorded:
--     the hardware here, the templates in 062 — the phase doc §2.7).
--
--   THE D-01 DISCLOSURE: the chain 213 → 214 · ENTITY_CATALOG 470 →
--   472 (TWO tables this slot; the three slots' +7 together: 465 →
--   472) · the permissions drift 454 unchanged (the FIVE keys land in
--   0215) · ROUTE_PERMISSIONS 1,693 unchanged (keys-seed-first; the
--   external push endpoint lands with the ext-API wave — PUBLIC_ROUTES
--   31 → 32 per the 055 public-auth precedent).
--
--   The e-receipt defaults + the scale prefix rules + the offline
--   redemption ceiling ride the STANDING tenant_settings data plane
--   (the master plan §0b's honest re-bind — zero schema change).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. pos_api_tokens (D-07 — the external-POS scoped-token register;
--    the 055 api_keys precedent).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "pos_api_tokens" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "token_no" text NOT NULL,
  "key_prefix" text NOT NULL,
  "key_hash" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "scopes" text[] NOT NULL,
  "rate_limit_per_minute" integer NOT NULL DEFAULT '60',
  "expires_at" timestamptz,
  "last_used_at" timestamptz,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "revoked_at" timestamptz,
  "revoked_by" uuid,
  "rotated_to" uuid,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_pos_api_tokens PRIMARY KEY ("id"),
  CONSTRAINT uq_pos_api_tokens_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_pos_api_tokens_tenant_no UNIQUE ("tenant_id", "token_no"),
  CONSTRAINT uq_pos_api_tokens_hash UNIQUE ("key_hash"),
  CONSTRAINT ck_pos_api_tokens_status_values
    CHECK ("status" IN ('ACTIVE', 'REVOKED')),
  CONSTRAINT ck_pos_api_tokens_rate_floor
    CHECK ("rate_limit_per_minute" BETWEEN 1 AND 10000),
  CONSTRAINT ck_pos_api_tokens_name_shape
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_pos_api_tokens_prefix_shape
    CHECK (length("key_prefix") BETWEEN 4 AND 12),
  CONSTRAINT ck_pos_api_tokens_revoked_shape
    CHECK ("status" <> 'REVOKED' OR "revoked_at" IS NOT NULL)
);

--> statement-breakpoint
-- The presented-token probe: ONE index read resolves the credential
-- (the EXPLAIN budget row P6).
CREATE INDEX IF NOT EXISTS ix_pos_api_tokens_tenant_status
  ON "pos_api_tokens" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. pos_hardware_profiles (D-11 — the per-station device register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "pos_hardware_profiles" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "terminal_id" uuid NOT NULL REFERENCES "pos_terminals" ("id") ON DELETE CASCADE,
  "device_kind" text NOT NULL,
  "connection" text NOT NULL DEFAULT 'BRIDGE',
  "vendor_id" integer,
  "product_id" integer,
  "serial_path" text,
  "label" text NOT NULL,
  "label_ar" text,
  "overrides" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "is_active" boolean NOT NULL DEFAULT true,
  "last_tested_at" timestamptz,
  "last_test_result" text,
  "note" text,
  "note_ar" text,
  CONSTRAINT pk_pos_hardware_profiles PRIMARY KEY ("id"),
  CONSTRAINT uq_pos_hardware_profiles_id_tenant UNIQUE ("id", "tenant_id"),
  -- NULLS NOT DISTINCT (the 0201 campaign_members precedent): exactly
  -- ONE ACTIVE profile per (terminal, device_kind, serial_path) — a
  -- second active binding of the same device to the same station is
  -- a duplicate by shape.
  CONSTRAINT uq_pos_hardware_profiles_active UNIQUE NULLS NOT DISTINCT
    ("tenant_id", "terminal_id", "device_kind", "serial_path"),
  CONSTRAINT ck_pos_hardware_profiles_kind_values
    CHECK ("device_kind" IN ('PRINTER', 'DRAWER', 'DISPLAY', 'SCALE', 'LABEL')),
  CONSTRAINT ck_pos_hardware_profiles_connection_values
    CHECK ("connection" IN ('WEBUSB', 'WEBSERIAL', 'BRIDGE')),
  CONSTRAINT ck_pos_hardware_profiles_label_shape
    CHECK (length("label") BETWEEN 1 AND 200),
  CONSTRAINT ck_pos_hardware_profiles_overrides_shape
    CHECK (jsonb_typeof("overrides") = 'object')
);

--> statement-breakpoint
-- The panel's hot path: the terminal's devices in ONE scan.
CREATE INDEX IF NOT EXISTS ix_pos_hardware_profiles_tenant_terminal
  ON "pos_hardware_profiles" ("tenant_id", "terminal_id", "device_kind", "is_active");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over the two registers (the 0200 §2
--    precedent verbatim).
--> statement-breakpoint
ALTER TABLE "pos_api_tokens" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "pos_api_tokens" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"pos_api_tokens"');
--> statement-breakpoint
ALTER TABLE "pos_hardware_profiles" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "pos_hardware_profiles" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"pos_hardware_profiles"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'pos_api_tokens',
    'pos_hardware_profiles'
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
-- 4. Grants — the tokens get SELECT/INSERT/UPDATE (the revoke/rotate
--    acts are UPDATE stamps, never DELETEs — the token's history is
--    the evidence; the 055 api_keys precedent); the profiles get full
--    CRUD (the device register is live config); read to erp_readonly +
--    erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "pos_api_tokens", "pos_hardware_profiles" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "pos_api_tokens" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "pos_hardware_profiles" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "pos_api_tokens", "pos_hardware_profiles" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "pos_api_tokens", "pos_hardware_profiles" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "pos_api_tokens" IS 'PHASE-061 (W-193, T-01, D-07): the external-POS scoped-token register — hashed credentials, the orders:push/catalog:read scopes, the per-token rate limits, the rotation pairs (the 055 api_keys precedent) / رموز واجهة نقاط البيع الخارجية: ملبّدة وذات نطاقات وحدود معدل وتدوير — على نمط منصة API';
--> statement-breakpoint
COMMENT ON TABLE "pos_hardware_profiles" IS 'PHASE-061 (W-193, T-01, D-11): the per-station cashier hardware register — printers, drawers, displays, scales, label printers over WebUSB/WebSerial or the desktop bridge, with the per-profile command overrides / سجل عتادة الكاشير لكل محطة: طابعات وأدراج وشاشات وموازين عبر WebUSB/WebSerial أو جسر سطح المكتب مع تجاوزات الأوامر';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 214)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
