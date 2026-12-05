-- PHASE-055 (W-90 — T-10, dated 2026-12-05) ·
-- migration 0163 · THE BI-READ SCOPE CLASS (D-14's own letter: «the
-- separate scoped keys (the bi.read scope class on the key — a
-- dedicated scope shape for the feed surface)»). The feed surface rides
-- its OWN matrix key — the BI feeds are a read class of their own, not
-- the delivery console's twin: a feed key reads the whitelisted ENTITY
-- exports (partners · items · invoices · journal lines), never the
-- webhook ledger.
--
--   THE DRIFT 401 → 402 both sides together (the matrix §3 row + the
--   seed, the same increment — the 0152 §5 precedent); the owner
--   template holds it (the integration-admin class).
--   ZERO table delta (the catalog stays 405).
--   ROUTE_PERMISSIONS +1 at the wave (GET /api/v1/bi/:entity — the
--   bi.* namespace rides the public mirror by the D-09 filter's own
--   letter: NOT excluded — the carve-out law's clean case).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The BI-read permission key + the owner grant (both sides together).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('bi.read', 'bi', 'Read the BI feeds — the read-only OData-subset + CSV entity exports over the whitelisted surfaces (partners · items · invoices · journal lines), GET only — the scoped-key class for Power BI / Tableau extract clients (T-10) / قراءة خلاصات BI: تصدير الكيانات للقراءة فقط بمفتاح مخصص لأدوات التحليل')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";

--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" = 'bi.read'
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 163)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
