-- PHASE-058 (W-133 — T-01, dated 2026-12-08) ·
-- migration 0182 · THE IDENTITY-FEDERATION TABLES (CR-28 — the Enterprise
-- Identity & Governance foundation's first slot; the master plan's
-- D-01/D-05/D-06/D-07 shapes): the SSO configuration register (per-tenant
-- SAML metadata / OIDC discovery with the attribute mapping, the JIT rules,
-- and the verified email domains — the status ladder DRAFT → VERIFIED →
-- ACTIVE → SUSPENDED, one ACTIVE per protocol), the LDAP bridge
-- configurations (the server-side connector profile — host/LDAPS, the bind
-- DN, the sealed credentials envelope, the search base, the group filters,
-- the attribute map, the sync schedule), the SCIM bearer tokens (the
-- hashed-at-rest provisioning credentials — rotatable, last-used audited,
-- the 055 api-keys discipline), and the user passkeys (the WebAuthn
-- credentials — public key, credential id, transports, sign counter,
-- nickname, last-used; the passwordless-hardening register).
--
--   §1 sso_configurations: the SSO register — the protocol (SAML | OIDC),
--     the SAML metadata XML (imported once; parsed + shape-validated at
--     save; the signature harness runs at the test-configuration seam)
--     OR the OIDC discovery URL, the attribute mapping jsonb (the IdP
--     claim → platform user field map), the JIT provisioning rules jsonb
--     (enabled + allowed domains + default role — the three-way AND at
--     the login seam, D-04), the verified email domains, and the status
--     ladder. The strict partial unique: ONE ACTIVE per (tenant,
--     protocol) — a second activation is a typed service rejection.
--   §2 ldap_configurations: the LDAP bridge register — the connector
--     profile with the bind credentials sealed through the platform's
--     AES-256-GCM envelope (the 055 webhook-secrets pattern — NEVER a
--     plain column), the group filters + attribute map, the sync
--     schedule (cron, shape-checked; the semantics validated at the
--     service), the last-sync evidence columns (the job console's own
--     reads, acceptance #3). ONE ACTIVE per tenant (the partial unique).
--   §3 scim_tokens: the provisioning credentials — the SHA-256 token
--     hash GLOBALLY unique (one presented token resolves to exactly one
--     row — the 055 api_keys class; the plaintext shown ONCE, never
--     stored), the rotation lineage (rotated_from), the expiry, the
--     revocation, the last-used audit stamp.
--   §4 user_passkeys: the WebAuthn credential register — per-user (the
--     platform users table, the notifications precedent — a plain FK,
--     never composite), the credential id (unique per user), the public
--     key (the COSE payload), the transports, the sign counter (the
--     clone-detection axis — compared at every authentication), the
--     nickname, the last-used stamp. Deactivatable, never silently
--     dropped (a passkey is an access artifact — the honest terminal is
--     the deactivate, the row survives as evidence).
--
--   THE D-02/D-03 DISCLOSURE: the chain 181 → 182 · ENTITY_CATALOG 420 →
--   424 (FOUR tables this slot; the six slots' +17 together: 420 → 437)
--   · the permissions drift 416 unchanged (the FIFTEEN identity/governance
--   keys land in 0187) · ROUTE_PERMISSIONS 1,473 unchanged (keys-seed-first
--   — the routes land with the service waves).
--
--   The shipped password/TOTP login stack is NOT touched (the phase doc
--   §2's out-of-scope fence — the federation tables are ADDITIVE surfaces
--   beside it, never a rewrite of it).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The SSO configurations (per-tenant, one ACTIVE per protocol).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sso_configurations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "config_no" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "protocol" text NOT NULL,
  "status" text NOT NULL DEFAULT 'DRAFT',
  -- THE SAML METADATA (the IdP's XML — imported once; the parse + the
  -- signature harness run at the save/test seams, D-02).
  "saml_metadata" text,
  -- THE OIDC DISCOVERY URL (the issuer's well-known document; fetched +
  -- validated at save, D-03).
  "oidc_discovery_url" text,
  "oidc_client_id" text,
  -- THE SEALED CLIENT SECRET (the 055 AES-256-GCM envelope — the OIDC
  -- client secret + the SAML SP key where needed; NEVER a plain column).
  "client_secret_envelope" jsonb,
  -- THE ATTRIBUTE MAPPING (the IdP claim → platform user field).
  "attribute_mapping" jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- THE JIT PROVISIONING RULES (enabled + allowed domains + default role
  -- — the three-way AND at the login seam, D-04).
  "jit_rules" jsonb NOT NULL DEFAULT '{"enabled": false}'::jsonb,
  "verified_domains" text[] NOT NULL DEFAULT '{}',
  "display_order" integer NOT NULL DEFAULT 0,
  CONSTRAINT pk_sso_configurations PRIMARY KEY ("id"),
  CONSTRAINT uq_sso_configurations_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_sso_configurations_tenant_no UNIQUE ("tenant_id", "config_no"),
  CONSTRAINT ck_sso_configurations_no_shape
    CHECK ("config_no" ~ '^SSO-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_sso_configurations_name_length
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_sso_configurations_protocol_values
    CHECK ("protocol" IN ('SAML', 'OIDC')),
  CONSTRAINT ck_sso_configurations_status_values
    CHECK ("status" IN ('DRAFT', 'VERIFIED', 'ACTIVE', 'SUSPENDED')),
  CONSTRAINT ck_sso_configurations_protocol_shape
    CHECK (
      ("protocol" = 'SAML' AND "saml_metadata" IS NOT NULL AND "oidc_discovery_url" IS NULL)
      OR ("protocol" = 'OIDC' AND "saml_metadata" IS NULL AND "oidc_discovery_url" IS NOT NULL)
    ),
  -- (the verified_domains SHAPE is the service's typed validation — a DB
  -- CHECK cannot carry a subquery over unnest; the membership + the
  -- lower-cased dotted-shape law ride the save seam)
  CONSTRAINT ck_sso_configurations_mapping_shape
    CHECK (jsonb_typeof("attribute_mapping") = 'object'),
  CONSTRAINT ck_sso_configurations_jit_shape
    CHECK (jsonb_typeof("jit_rules") = 'object'),
  CONSTRAINT ck_sso_configurations_verified_implies_tested
    CHECK ("status" IN ('DRAFT') OR "status" = 'SUSPENDED' OR array_length("verified_domains", 1) >= 1)
);

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS ux_sso_configurations_tenant_active_protocol
  ON "sso_configurations" ("tenant_id", "protocol")
  WHERE "status" = 'ACTIVE';

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_sso_configurations_tenant_status
  ON "sso_configurations" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The LDAP bridge configurations (per-tenant, server-side only).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ldap_configurations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "config_no" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "host" text NOT NULL,
  "port" integer NOT NULL DEFAULT 636,
  "use_ldaps" boolean NOT NULL DEFAULT true,
  "bind_dn" text NOT NULL,
  -- THE SEALED BIND CREDENTIALS (the 055 AES-256-GCM envelope — never a
  -- plain column; the connector resolves it server-side only).
  "bind_credentials_envelope" jsonb NOT NULL,
  "search_base" text NOT NULL,
  "user_filter" text NOT NULL DEFAULT '(objectClass=person)',
  "group_filters" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- THE GROUP → ROLE MAP (the LDAP group's DN → the platform role key).
  "group_role_map" jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- THE ATTRIBUTE MAP (the LDAP attribute → platform user field).
  "attribute_map" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "sync_cron" text NOT NULL DEFAULT '0 3 * * *',
  "status" text NOT NULL DEFAULT 'DRAFT',
  "last_sync_at" timestamptz,
  "last_sync_status" text,
  "last_sync_error" text,
  CONSTRAINT pk_ldap_configurations PRIMARY KEY ("id"),
  CONSTRAINT uq_ldap_configurations_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_ldap_configurations_tenant_no UNIQUE ("tenant_id", "config_no"),
  CONSTRAINT ck_ldap_configurations_no_shape
    CHECK ("config_no" ~ '^LDAP-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_ldap_configurations_name_length
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_ldap_configurations_port_range
    CHECK ("port" BETWEEN 1 AND 65535),
  CONSTRAINT ck_ldap_configurations_status_values
    CHECK ("status" IN ('DRAFT', 'VERIFIED', 'ACTIVE', 'SUSPENDED')),
  CONSTRAINT ck_ldap_configurations_cron_shape
    CHECK ("sync_cron" ~ '^([0-9*/,-]+ ){4}[0-9*/,-]+$'),
  CONSTRAINT ck_ldap_configurations_sync_status_values
    CHECK ("last_sync_status" IS NULL OR "last_sync_status" IN ('OK', 'FAILED')),
  CONSTRAINT ck_ldap_configurations_filters_shape
    CHECK (jsonb_typeof("group_filters") = 'array'
       AND jsonb_typeof("group_role_map") = 'object'
       AND jsonb_typeof("attribute_map") = 'object'),
  CONSTRAINT ck_ldap_configurations_dn_shape
    CHECK ("bind_dn" ~ '^(cn|CN)=.+' AND length("search_base") BETWEEN 3 AND 1024)
);

--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS ux_ldap_configurations_tenant_active
  ON "ldap_configurations" ("tenant_id")
  WHERE "status" = 'ACTIVE';

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_ldap_configurations_tenant_status
  ON "ldap_configurations" ("tenant_id", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The SCIM bearer tokens (the provisioning credentials — the 055
--    api-keys class: hashed at rest, rotatable, last-used audited).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scim_tokens" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "name" text NOT NULL,
  -- THE TOKEN HASH (the SHA-256 hex of the plaintext — shown ONCE at
  -- issuance, never stored; GLOBALLY unique: one presented token resolves
  -- to exactly one row, the api_keys key_hash class).
  "token_hash" char(64) NOT NULL,
  "token_prefix" text NOT NULL,
  "rotated_from" uuid,
  "expires_at" timestamptz,
  "last_used_at" timestamptz,
  "revoked_at" timestamptz,
  CONSTRAINT pk_scim_tokens PRIMARY KEY ("id"),
  CONSTRAINT uq_scim_tokens_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_scim_tokens_hash UNIQUE ("token_hash"),
  CONSTRAINT ck_scim_tokens_name_length
    CHECK (length("name") BETWEEN 1 AND 120),
  CONSTRAINT ck_scim_tokens_hash_shape
    CHECK ("token_hash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT ck_scim_tokens_prefix_shape
    CHECK ("token_prefix" ~ '^[a-zA-Z0-9_-]{1,16}$'),
  CONSTRAINT ck_scim_tokens_expiry_shape
    CHECK ("expires_at" IS NULL OR "expires_at" > "created_at"),
  CONSTRAINT ck_scim_tokens_revocation_shape
    CHECK ("revoked_at" IS NULL OR "revoked_at" >= "created_at"),
  CONSTRAINT ck_scim_tokens_rotation_shape
    CHECK ("rotated_from" IS NULL OR "rotated_from" <> "id")
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_scim_tokens_tenant_revoked
  ON "scim_tokens" ("tenant_id", "revoked_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. The user passkeys (the WebAuthn credentials — per-user, the clone
--    counter axis, the deactivate is the honest terminal).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_passkeys" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "user_id" uuid NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "credential_id" text NOT NULL,
  "public_key" text NOT NULL,
  "transports" text[] NOT NULL DEFAULT '{}',
  "sign_count" integer NOT NULL DEFAULT 0,
  "nickname" text NOT NULL,
  "active" boolean NOT NULL DEFAULT true,
  "last_used_at" timestamptz,
  CONSTRAINT pk_user_passkeys PRIMARY KEY ("id"),
  CONSTRAINT uq_user_passkeys_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_user_passkeys_tenant_user_credential
    UNIQUE ("tenant_id", "user_id", "credential_id"),
  CONSTRAINT ck_user_passkeys_nickname_length
    CHECK (length("nickname") BETWEEN 1 AND 80),
  CONSTRAINT ck_user_passkeys_credential_shape
    CHECK (length("credential_id") BETWEEN 8 AND 1024),
  CONSTRAINT ck_user_passkeys_key_shape
    CHECK (length("public_key") BETWEEN 8 AND 4096),
  CONSTRAINT ck_user_passkeys_sign_counter_floor
    CHECK ("sign_count" >= 0)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_user_passkeys_tenant_user_active
  ON "user_passkeys" ("tenant_id", "user_id", "active");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the A1–A10 family over all four tables.
--> statement-breakpoint
ALTER TABLE "sso_configurations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "sso_configurations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"sso_configurations"');
--> statement-breakpoint
ALTER TABLE "ldap_configurations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ldap_configurations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"ldap_configurations"');
--> statement-breakpoint
ALTER TABLE "scim_tokens" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "scim_tokens" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"scim_tokens"');
--> statement-breakpoint
ALTER TABLE "user_passkeys" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "user_passkeys" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"user_passkeys"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'sso_configurations', 'ldap_configurations', 'scim_tokens', 'user_passkeys'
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
-- 6. Grants — the sealed-secrets + evidence discipline: the SSO/LDAP
--    configurations carry SEALED secrets (UPDATE to rotate, never DELETE —
--    the deactivate/suspend is the honest terminal, the frozen evidence
--    survives); the passkey register UPDATE/DELETE-free on the evidence
--    (deactivate is the terminal — the row survives); the SCIM tokens
--    are the ONE DELETE-bearing member? NO — a revoked token is frozen
--    evidence too (the revoke is the terminal, the 055 class verbatim).
--> statement-breakpoint
REVOKE ALL ON "sso_configurations" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "sso_configurations" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "sso_configurations" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "sso_configurations" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "ldap_configurations" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "ldap_configurations" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "ldap_configurations" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "ldap_configurations" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "scim_tokens" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "scim_tokens" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "scim_tokens" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "scim_tokens" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "user_passkeys" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "user_passkeys" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "user_passkeys" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "user_passkeys" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "sso_configurations" IS 'PHASE-058 (W-133, T-01, CR-28): the per-tenant SSO configurations — SAML metadata / OIDC discovery with the attribute mapping, the JIT rules, and the verified email domains; the status ladder DRAFT → VERIFIED → ACTIVE → SUSPENDED / إعدادات الدخول الموحد لكل مستأجر: بيانات SAML أو اكتشاف OIDC مع mappings الخصائص وقواعد التوفير التلقائي والنطاقات الموثقة وسلم الحالات';

--> statement-breakpoint
COMMENT ON TABLE "ldap_configurations" IS 'PHASE-058 (W-133, T-01, CR-28): the LDAP bridge configurations — the server-side connector profile (host/LDAPS, the sealed bind credentials, the search base, the group filters, the attribute map, the sync schedule) / إعدادات جسر LDAP: ملف الموصل من جهة الخادم فقط مع بيانات الدخول المختومة ومرشحات المجموعات وجدولة المزامنة';

--> statement-breakpoint
COMMENT ON TABLE "scim_tokens" IS 'PHASE-058 (W-133, T-01, CR-28): the SCIM 2.0 provisioning credentials — SHA-256 hashed at rest (plaintext shown once), rotatable, last-used audited, revocable from the console / رموز توفير SCIM: مختومة SHA-256 وقابلة للتدوير مع تدقيق آخر استخدام وقابلة للإلغاء من اللوحة';

--> statement-breakpoint
COMMENT ON TABLE "user_passkeys" IS 'PHASE-058 (W-133, T-01, CR-28): the user WebAuthn passkeys — the credential id, the public key, the transports, the sign counter (the clone-detection axis), the nickname, the last-used stamp; the deactivate is the honest terminal / مفاتيح مرور WebAuthn لكل مستخدم: معرف بيانات الاعتماد والمفتاح العام وعداد التوقيع وكشف الاستنساخ';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 182)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
