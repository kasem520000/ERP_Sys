-- PHASE-055 (W-82 — T-01, dated 2026-12-05) ·
-- migration 0156 · THE API KEY REGISTERS (H-21, N-10, IN-20 + T-05's
-- counters): the tenant-scoped API keys with HASHED storage (INV-040 —
-- the raw key is shown exactly ONCE at creation and NEVER persisted:
-- the SHA-256 `key_hash` is the only stored form, the `key_prefix` a
-- non-secret display fragment), the scope set mirroring the
-- permissions matrix (394 keys — the service validates membership; a
-- scope outside the matrix is refused typed, never seeded), the
-- plan-tiered rate-limit tier, the rotation pair law, the IP
-- allowlists (the exact-match law — the empty list = allow-all), and
-- the per-key sliding-window usage counters (T-05's own ledger — the
-- 429 evidence + the usage surfaces' data source).
--
--   §1 api_keys: the key lifecycle register — the show-once raw at the
--     service face (never a column), the key_hash (SHA-256 hex, GLOBALLY
--     unique — one presented key resolves to exactly one row across the
--     whole platform), the display prefix (≤16 chars, never enough to
--     reconstruct the key), the bilingual name, the scopes text[] (the
--     matrix membership validated at the service), the rate-limit tier
--     (STARTER/BUSINESS/ENTERPRISE — derived from the tenant's plan at
--     issuance), the optional expiry, the `last_used_at` tracking (the
--     throttled-write law — never a per-request write), the status
--     ladder ACTIVE → REVOKED (EXPIRED the runtime reading of a lapsed
--     expiry — never a second stored status to keep honest), the
--     rotation pair (rotated_to — the successor link).
--   §2 api_ip_allowlists: the per-key exact-IP entries — the empty
--     list = allow-all; a non-empty list = the source IP must match
--     exactly (CIDR parsing deliberately NOT shipped — the exact-match
--     law, recorded in AUTHENTICATION.md; a future CIDR widening is the
--     owner's dated dispatch, never a silent parse).
--   §3 api_usage_counters: the per-key per-window counters — the
--     sliding-window ledger the limiter reads and the usage surfaces
--     render (window_seconds IN (60, 3600) — the minute/hour pair;
--     the tier's numeric windows are settings-plane product data,
--     never scattered literals).
--
--   THE D-02 DISCLOSURE: the chain 155 → 156 · ENTITY_CATALOG 400 → 401
--   (ONE table this slot; the THREE slots' +5 together: 400 → 405) ·
--   the drift 394 unchanged (the keys land in 0158) · ROUTE_PERMISSIONS
--   1,383 unchanged (keys-seed-first — the routes land with the service
--   waves).
--
--   Ledger-free by design (red line §6.3): the key register records
--   credentials and counters; it never posts — INV-040 is the phase's
--   ONLY reserved id (NO G, NO BR — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The API keys (H-21/T-03 — INV-040's register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api_keys" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "key_no" text NOT NULL,
  -- THE DISPLAY FRAGMENT (never enough to reconstruct the key — the
  -- raw lives nowhere but the creation response; INV-040's first floor).
  "key_prefix" text NOT NULL,
  -- THE HASHED FORM (SHA-256 hex — the ONLY stored credential form;
  -- GLOBALLY unique: one presented key resolves to exactly one row).
  "key_hash" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  -- THE SCOPE SET (matrix keys — the membership validated at the
  -- service against the seeded matrix; a scope outside it is refused
  -- typed, never stored).
  "scopes" text[] NOT NULL,
  -- THE RATE-LIMIT TIER (the plan-derived default at issuance; the
  -- numeric windows are settings-plane product data — never literals
  -- in code).
  "rate_limit_tier" text NOT NULL DEFAULT 'BUSINESS',
  "expires_at" timestamptz,
  -- THE THROTTLED USAGE TRACKING (the limiter's per-request path never
  -- writes here — the throttled window only; the DATA-SLOT source for
  -- the console + the report contract).
  "last_used_at" timestamptz,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "revoked_at" timestamptz,
  "revoked_by" uuid,
  -- THE ROTATION PAIR (a rotation issues the successor + revokes the
  -- old key in ONE transaction — the pair linked here; the raw
  -- successor shown once, exactly as at creation).
  "rotated_to" uuid,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_api_keys PRIMARY KEY ("id"),
  CONSTRAINT uq_api_keys_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_api_keys_tenant_no UNIQUE ("tenant_id", "key_no"),
  CONSTRAINT uq_api_keys_hash UNIQUE ("key_hash"),
  -- THE STATUS LADDER (ACTIVE → REVOKED; EXPIRED is the runtime
  -- reading of a lapsed expires_at — never a second stored status).
  CONSTRAINT ck_api_keys_status
    CHECK ("status" IN ('ACTIVE', 'REVOKED')),
  -- THE REVOKED SHAPE FLOOR: REVOKED ⇔ revoked_at (+ revoked_by).
  CONSTRAINT ck_api_keys_revoked_shape
    CHECK (
      ("status" <> 'REVOKED' OR ("revoked_at" IS NOT NULL AND "revoked_by" IS NOT NULL))
      AND ("status" <> 'ACTIVE' OR "revoked_at" IS NULL)
    ),
  -- THE ROTATION SHAPE FLOOR: a rotated key is REVOKED (the pair's
  -- own law — rotation and revocation are one transaction).
  CONSTRAINT ck_api_keys_rotation_shape
    CHECK ("rotated_to" IS NULL OR "status" = 'REVOKED'),
  -- INV-040's CHECK FLOORS: the hash is 64-hex (SHA-256); the prefix
  -- is a short display fragment (≤16 — never enough material to
  -- reconstruct the key); the scopes set is non-empty.
  CONSTRAINT ck_api_keys_hash_shape
    CHECK ("key_hash" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT ck_api_keys_prefix_shape
    CHECK ("key_prefix" ~ '^erp_[a-z0-9_]{2,15}$'),
  CONSTRAINT ck_api_keys_scopes_nonempty
    CHECK (array_length("scopes", 1) >= 1),
  -- THE SCOPE SHAPE FLOOR (the namespace law: every scope is a
  -- dotted lowercase matrix key — the membership itself is validated
  -- at the service against the seeded matrix, the 0086 lesson's own
  -- class; the shape floor catches malformed input at the DB. PG
  -- CHECKs admit no subqueries — the floor is the array's joined text
  -- over the allowed character class, no empty elements).
  CONSTRAINT ck_api_keys_scope_shape
    CHECK (array_to_string("scopes", ',', '') ~ '^[a-z0-9_.]+(,[a-z0-9_.]+)*$'),
  CONSTRAINT ck_api_keys_tier
    CHECK ("rate_limit_tier" IN ('STARTER', 'BUSINESS', 'ENTERPRISE')),
  CONSTRAINT ck_api_keys_no_shape
    CHECK ("key_no" ~ '^[A-Za-z0-9_.:/-]{1,60}$'),
  CONSTRAINT fk_api_keys_rotated_to
    FOREIGN KEY ("rotated_to", "tenant_id")
    REFERENCES "api_keys" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_api_keys_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_api_keys_tenant_status_created
  ON "api_keys" ("tenant_id", "status", "created_at");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_api_keys_tenant_last_used
  ON "api_keys" ("tenant_id", "last_used_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The IP allowlists (H-21/T-05 — the exact-match law).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api_ip_allowlists" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "api_key_id" uuid NOT NULL,
  -- THE EXACT IP (IPv4 or IPv6 literal — the exact-match law: the
  -- empty allowlist = allow-all; a non-empty list requires the source
  -- IP to match one entry EXACTLY. CIDR parsing is deliberately NOT
  -- shipped — recorded in AUTHENTICATION.md, never a silent parse).
  "ip_address" text NOT NULL,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_api_ip_allowlists PRIMARY KEY ("id"),
  CONSTRAINT uq_api_ip_allowlists_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_api_ip_allowlists_key_ip UNIQUE ("api_key_id", "ip_address"),
  CONSTRAINT ck_api_ip_allowlists_ipv4_shape
    CHECK ("ip_address" ~ '^\d{1,3}(\.\d{1,3}){3}$'
      OR "ip_address" ~ '^[0-9A-Fa-f:]{2,45}$'),
  CONSTRAINT fk_api_ip_allowlists_key
    FOREIGN KEY ("api_key_id", "tenant_id")
    REFERENCES "api_keys" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_api_ip_allowlists_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_api_ip_allowlists_tenant_key
  ON "api_ip_allowlists" ("tenant_id", "api_key_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The usage counters (T-05 — the sliding-window ledger).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api_usage_counters" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "api_key_id" uuid NOT NULL,
  -- THE WINDOW (the minute/hour pair — the sliding window's fixed
  -- buckets; the limiter sums the last N buckets, the surfaces read
  -- the same rows verbatim — the DATA-SLOT law).
  "window_start" timestamptz NOT NULL,
  "window_seconds" integer NOT NULL,
  "call_count" integer NOT NULL DEFAULT 0,
  CONSTRAINT pk_api_usage_counters PRIMARY KEY ("id"),
  CONSTRAINT uq_api_usage_counters_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_api_usage_counters_key_window UNIQUE ("api_key_id", "window_start", "window_seconds"),
  CONSTRAINT ck_api_usage_counters_window_seconds
    CHECK ("window_seconds" IN (60, 3600)),
  CONSTRAINT ck_api_usage_counters_count_nonneg
    CHECK ("call_count" >= 0),
  CONSTRAINT fk_api_usage_counters_key
    FOREIGN KEY ("api_key_id", "tenant_id")
    REFERENCES "api_keys" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_api_usage_counters_tenant_key_window
  ON "api_usage_counters" ("tenant_id", "api_key_id", "window_start");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over all three tables.
--> statement-breakpoint
ALTER TABLE "api_keys" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "api_keys" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"api_keys"');
--> statement-breakpoint
ALTER TABLE "api_ip_allowlists" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "api_ip_allowlists" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"api_ip_allowlists"');
--> statement-breakpoint
ALTER TABLE "api_usage_counters" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "api_usage_counters" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"api_usage_counters"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'api_keys', 'api_ip_allowlists', 'api_usage_counters'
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
-- 5. Grants — the credential + counter discipline (no DELETE on any of
--    the three: a revoked key is frozen evidence, the counters are the
--    429s' own audit; the offboarding purge rides the erp_migrate
--    path).
--> statement-breakpoint
REVOKE ALL ON "api_keys" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "api_keys" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "api_keys" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "api_keys" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "api_ip_allowlists" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "api_ip_allowlists" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "api_ip_allowlists" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "api_ip_allowlists" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "api_usage_counters" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "api_usage_counters" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "api_usage_counters" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "api_usage_counters" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "api_keys" IS 'PHASE-055 (W-82, T-01/T-03, H-21/N-10): the tenant API key register — INV-040: the raw key shown once at creation and NEVER persisted (the SHA-256 hash the only stored form; the prefix a non-secret display fragment), the scopes mirroring the permissions matrix, the plan-tiered rate limit, the rotation pair law / سجل مفاتيح API للمستأجر: المفتاح الخام يُعرض مرة واحدة عند الإنشاء ولا يُخزَّن أبداً — الهاش هو الشكل المخزن الوحيد، والنطاقات مرآة مصفوفة الصلاحيات، وزوج التدوير قانون الدورة';

--> statement-breakpoint
COMMENT ON TABLE "api_ip_allowlists" IS 'PHASE-055 (W-82, T-01/T-05, H-21): the per-key IP allowlist — the exact-match law (the empty list = allow-all; a non-empty list requires the source IP to match exactly; CIDR deliberately not shipped) / قائمة عناوين IP المسموحة للمفتاح: قانون التطابق التام — القائمة الفارغة تسمح بالكل، والقائمة الممتلئة تتطلب التطابق التام حرفياً';

--> statement-breakpoint
COMMENT ON TABLE "api_usage_counters" IS 'PHASE-055 (W-82, T-01/T-05, IN-20): the per-key sliding-window usage ledger — the limiter''s own buckets (the minute/hour pair) and the usage surfaces'' data source (the DATA-SLOT law) / سجل عدادات الاستخدام لكل مفتاح: نوافذ العدّ المنزلقة التي يقرأها المُحدِّد ويستعرضها سطح الاستخدام';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 156)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
