-- PHASE-059 (W-168 — T-16, D-19, dated 2026-12-11) ·
-- migration 0200 · THE EDGE SECURITY SLOT: the per-tenant session-plane
-- IP allowlist register (the 055 api_ip_allowlists exact-match precedent
-- EXTENDED to the tenant session plane per the master plan's D-19
-- letter: "the optional tenant-level allowlist enforced at the API
-- boundary, empty = allow-all, never CIDR, clear 403 errors") + the ONE
-- tenant-plane permission key that gates its management surface.
--
--   §1 tenant_ip_allowlists: the tenant-level exact-IP register — the
--     SESSION plane's own gate (distinct from the 055 per-KEY plane:
--     a key's allowlist refuses a credential; THIS register refuses a
--     TENANT's whole session plane). THE EXACT-MATCH LAW carried
--     verbatim from migration 0156 §2: the empty list = allow-all (the
--     optional plane — a tenant with NO rows never sees a refusal); a
--     non-empty list requires the source IP to match one entry
--     EXACTLY; CIDR parsing is deliberately NOT shipped (recorded in
--     the runbook, never a silent parse). The middleware's hot read
--     (ONE indexed tenant lookup per session-authenticated request)
--     rides uq_tenant_ip_allowlists_tenant_ip's tenant_id prefix.
--   §2 THE ONE PERMISSION KEY (the drift 441 → 442, zero-drift from
--     the first increment, seed = mirror; the matrix §3.9 row lands in
--     the SAME increment — both sides together; the
--     PERMISSION_SEED_MIGRATIONS list + the permissions-drift spec's
--     own copy extend in the SAME change — the 0152/W-134 lesson):
--     tenancy.ip_allowlist.manage — the tenant security-admin's own
--     key (the 055 api.allowlists.manage precedent: the allowlist is
--     the riskiest tenant-plane surface — a mistyped list locks the
--     whole tenant out — hence its OWN key, never folded into
--     tenancy.settings.manage, so the owner may delegate settings
--     without delegating the lockout plane). ROLE GRANTS — the owner
--     template ONLY (the 0158 integration-admin class: the
--     accountant/viewer/cashier templates get NONE — the W-66 drift
--     class avoided by design).
--   §3 ROUTE_PERMISSIONS 1,605 → 1,607 at the landing wave (the GET
--     read + the PUT replacement — keys-seed-first honored: the seed
--     ships HERE, the routes bind the key in the SAME increment).
--
--   THE D-01 DISCLOSURE: the chain 199 → 200 · ENTITY_CATALOG 447 → 448
--   (ONE table this slot) · the permissions drift 441 → 442 (the +1
--   key — zero-drift from the first increment, both sides together) ·
--   the grants block 441 → 442 zero-drift (the new table's grants ride
--   the 0156 §5 allowlist discipline: SELECT + INSERT + UPDATE +
--   DELETE to erp_app — the PUT replacement law's own delete-then-
--   insert, exactly the api_ip_allowlists precedent; SELECT to
--   erp_readonly + erp_definer).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The tenant session-plane IP allowlist register (D-19 — the exact-
--    match law carried verbatim from the 055 per-key precedent).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tenant_ip_allowlists" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  -- THE EXACT IP (IPv4 or IPv6 literal — the exact-match law: the
  -- empty allowlist = allow-all; a non-empty list requires the
  -- session request's source IP to match one entry EXACTLY. CIDR
  -- parsing deliberately NOT shipped — recorded in
  -- EDGE_SECURITY.md §2, never a silent parse).
  "ip_address" text NOT NULL,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_tenant_ip_allowlists PRIMARY KEY ("id"),
  CONSTRAINT uq_tenant_ip_allowlists_id_tenant UNIQUE ("id", "tenant_id"),
  -- The middleware's hot read rides this unique's tenant_id prefix;
  -- the whole-list replacement inserts through the same key (the
  -- one-tenant-one-IP natural floor — a duplicate row can never
  -- land, the 0156 §2 precedent's own shape).
  CONSTRAINT uq_tenant_ip_allowlists_tenant_ip UNIQUE ("tenant_id", "ip_address"),
  CONSTRAINT ck_tenant_ip_allowlists_ipv4_shape
    CHECK ("ip_address" ~ '^\d{1,3}(\.\d{1,3}){3}$'
      OR "ip_address" ~ '^[0-9A-Fa-f:]{2,45}$'),
  CONSTRAINT ck_tenant_ip_allowlists_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000)
);

--> statement-breakpoint
-- The middleware's one-lookup read: tenant_id alone (the register IS
-- tenant-scoped — no second axis exists; the unique above already
-- serves the prefix, this explicit index documents the hot path).
CREATE INDEX IF NOT EXISTS ix_tenant_ip_allowlists_tenant
  ON "tenant_ip_allowlists" ("tenant_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. RLS — the A1–A10 family over the register (the 0156 §4 precedent
--    verbatim: ENABLE + FORCE + apply_tenant_policy + the purge-path
--    guards for the offboarding substrate).
--> statement-breakpoint
ALTER TABLE "tenant_ip_allowlists" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tenant_ip_allowlists" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"tenant_ip_allowlists"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tenant_ip_allowlists'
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
-- 3. Grants — the 0156 §5 allowlist discipline verbatim: the PUT
--    replacement (delete-then-insert inside ONE transaction) requires
--    DELETE for erp_app — exactly the api_ip_allowlists precedent; the
--    offboarding purge rides the erp_migrate path above.
--> statement-breakpoint
REVOKE ALL ON "tenant_ip_allowlists" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "tenant_ip_allowlists" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "tenant_ip_allowlists" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "tenant_ip_allowlists" TO erp_definer;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. THE ONE PERMISSION KEY + the owner grant (matrix §3.9; the drift
--    441 → 442 — zero-drift from the first increment, both sides
--    together in this same migration).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('tenancy.ip_allowlist.manage', 'tenancy', 'Manage the tenant session-plane IP allowlist — the exact-match law (empty = allow-all, never CIDR); a mistyped list can lock the tenant out, hence its own key (D-19) / إدارة قائمة عناوين IP لجلسات المستأجر: قانون التطابق التام والقائمة الفارغة تسمح بالكل — خطأ واحد قد يقفل المستأجر كاملاً ولهذا مفتاحها الخاص')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE OWNER ROLE TEMPLATE ONLY (the 0158 integration-admin class): the
-- allowlist is the lockout plane — the owner holds the key, the
-- accountant/viewer/cashier templates get NONE (the W-66 drift class
-- avoided by design; no route-bearing delegation this wave).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'tenancy.ip_allowlist.manage'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

--> statement-breakpoint
COMMENT ON TABLE "tenant_ip_allowlists" IS 'PHASE-059 (W-168, T-16, D-19): the tenant session-plane IP allowlist — the exact-match law (the empty list = allow-all; a non-empty list requires the session request''s source IP to match exactly; CIDR deliberately not shipped) — the 055 per-key precedent extended to the whole tenant session plane / قائمة عناوين IP لجلسات المستأجر: القائمة الفارغة تسمح بالكل والممتلئة تتطلب التطابق التام حرفياً — امتداد قانون المطابقة من مستوى المفتاح إلى مستوى المستأجر كاملاً';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 200)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
