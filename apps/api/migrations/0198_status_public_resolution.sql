-- PHASE-059 (W-162 — T-10, D-10, dated 2026-12-10) ·
-- migration 0198 · THE STATUS PAGE PUBLIC RESOLUTION (the in-flight
-- addition law: a mid-wave need lands as its OWN dated slot, never an
-- edit to a shipped slot — the journal's append-only law; the 0181
-- report-share / 0188 sso-login / 0189 scim-token precedent verbatim).
--
--   §1 erp.public_status_components(): the PRE-SESSION public read over
--     the 0193 trust registers — SECURITY DEFINER, STABLE, read-only,
--     definer-owned: the PUBLIC /status page carries no session, no
--     tenant GUC and no platform GUC (the pre-session class, matrix
--     §3.34's own route-plane reading — the pricing-page pattern), so
--     the visibility floors live AT the projection: show_publicly =
--     true rows ONLY (the operator's honest publication choice — a
--     dark component or an internal incident NEVER renders), ordered
--     by the operator's own sort_order + key.
--   §2 erp.public_status_incidents(p_limit int): the public incidents
--     feed — the SAME visibility floor (show_publicly = true), the
--     active-first shape (the unresolved ladder first, newest
--     started_at first; then the RESOLVED history, newest resolved_at
--     first, the same 30-slot window the page renders), capped by the
--     caller's honest limit (the paginated-reader floor; the service
--     re-floors at 30).
--
--   THE 0193 CONTRACT (the wave's own letter, quoted verbatim): «the
--   PUBLIC pages read through SECURITY DEFINER projections (the 0188
--   precedent — the pre-session public-resolution functions land as
--   their own dated in-flight slot WITH the service wave, never here)»
--   — this slot IS that landing. NO tenant GUC ever opens these tables
--   (the platform-scope attack tests, P-T1/P-T2, prove the direct reads
--   stay 0 rows; the projections expose ONLY the published rows).
--
--   THE D-01/D-10 DISCLOSURE: the chain 197 → 198 · ZERO table delta
--   (two functions — ENTITY_CATALOG stays 447; the Drizzle mirror
--   unchanged, functions live in SQL only) · the permissions drift 441
--   unchanged (the ops console rides the 0195-seeded platform.status
--   key; zero new keys) · ROUTE_PERMISSIONS 1,582 → 1,589 (the console's
--   seven session-plane rows land WITH this service wave in the same
--   increment) · PUBLIC_ROUTES 22 → 23 (the ONE public read —
--   /api/v1/public/status — the registry-declared surface, never an
--   implicit exemption; rate-limited at the controller per the
--   public-plans precedent).
--
--   Ops surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   059 row carries NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The public components read (the uptime + the SLA publication —
--    the show_publicly floor AT the projection, the definer's own law).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_status_components()
RETURNS TABLE (
  "id" uuid,
  "key" text,
  "name" text,
  "name_ar" text,
  "description" text,
  "description_ar" text,
  "status" text,
  "sla_target_pct" numeric(5, 2),
  "uptime_90d" numeric(5, 2),
  "sort_order" integer
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT c."id", c."key", c."name", c."name_ar", c."description",
         c."description_ar", c."status", c."sla_target_pct",
         c."uptime_90d", c."sort_order"
  FROM status_components c
  WHERE c."show_publicly"
  ORDER BY c."sort_order", c."key"
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_status_components() OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_status_components() FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_status_components() TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_status_components() IS 'PHASE-059 (W-162, T-10): the public status components read — the pre-session SECURITY DEFINER projection (the 0188 precedent: the show_publicly floor at the function; a dark component never renders; read-only, the operator console owns every write) / قراءة مكوّنات الحالة العامة: الإسقاط التمهيدي قبل الجلسة — قيد النشر العام داخل الدالة، ولا قراءة عمومية لمكوّن معتّم أبدًا';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The public incidents feed (the lifecycle ladder + the resolved
--    history — the same show_publicly floor; the active-first shape).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_status_incidents(p_limit integer)
RETURNS TABLE (
  "id" uuid,
  "incident_no" text,
  "component_key" text,
  "component_name" text,
  "component_name_ar" text,
  "severity" text,
  "status" text,
  "title" text,
  "title_ar" text,
  "impact" text,
  "impact_ar" text,
  "resolution_note" text,
  "resolution_note_ar" text,
  "updates" jsonb,
  "started_at" timestamptz,
  "resolved_at" timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT i."id", i."incident_no", c."key" AS component_key,
         c."name" AS component_name, c."name_ar" AS component_name_ar,
         i."severity", i."status", i."title", i."title_ar",
         i."impact", i."impact_ar", i."resolution_note",
         i."resolution_note_ar", i."updates", i."started_at",
         i."resolved_at"
  FROM status_incidents i
  JOIN status_components c ON c."id" = i."component_id"
  WHERE i."show_publicly"
  ORDER BY (i."resolved_at" IS NULL) DESC, i."resolved_at" DESC NULLS LAST,
           i."started_at" DESC
  LIMIT greatest(coalesce(p_limit, 30), 1)
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_status_incidents(integer) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_status_incidents(integer) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_status_incidents(integer) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_status_incidents(integer) IS 'PHASE-059 (W-162, T-10): the public incidents feed — the pre-session SECURITY DEFINER projection (the active-first shape: the unresolved ladder before the resolved history; the show_publicly floor at the function — a dark incident never renders; read-only) / جدول الأحداث العام: الإسقاط التمهيدي قبل الجلسة — الأحداث الجارية قبل المحسومة، وقيد النشر العام داخل الدالة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 198)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
