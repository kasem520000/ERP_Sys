-- PHASE-053 (W-52 — T-01, dated 2026-11-30) ·
-- migration 0133 · THE COST-CENTER HIERARCHY (A-02, D-06): the
-- transitive-closure table (ancestor_id · descendant_id · depth)
-- maintained on write over the existing cost_centers.parentId — the
-- recursive aggregation reads the closure, never a runtime walk. The
-- closure IS the materialized snapshot (D-06's "no second table" law):
-- its rows are the snapshot refreshed at every write and at close —
-- the acceptance #3 arm ("the materialized snapshot matches the live
-- computation after refresh") is the closure-rebuild equivalence, the
-- pure fold's own recursive proof (W-52's closure/rollup fold).
--
--   §1 cost_center_hierarchies: the closure rows (a node is its own
--     ancestor at depth 0 — the classic closure shape; every ancestor
--     pair at its true depth), composite FKs to cost_centers on BOTH
--     axes (ON DELETE CASCADE — the closure is DERIVED cache, never
--     evidence: a cost-center delete cascades its pairs), the
--     (tenant, ancestor, descendant) uniqueness, both read anchors
--     (the rollup reads by descendant; the drill-down by ancestor).
--   THE MAINTENANCE LAW (D-06): the closure is maintained ON WRITE by
--     the cost-center writes (W-53's wiring) — insert/re-parent/delete
--     rebuild the affected subtree's pairs in the same transaction;
--     the grants carry DELETE for the rebuild's stale-pair removal
--     (the derived-cache class, the entitlements/hs_code_registry
--     deleteGranted precedent).
--
--   THE D-02 DISCLOSURE: the chain 132 → 133 · ENTITY_CATALOG 361 →
--   362 · the drift 366 unchanged · ROUTE_PERMISSIONS 1,222 unchanged.
--
--   Ledger-free by design (red line §6.3): zero account purposes — the
--   rollup aggregates the journal lines through the existing engine's
--   own reads, never a parallel computation.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The transitive-closure table (D-06).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cost_center_hierarchies" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "ancestor_id" uuid NOT NULL,
  "descendant_id" uuid NOT NULL,
  "depth" integer NOT NULL,
  CONSTRAINT pk_cost_center_hierarchies PRIMARY KEY ("id"),
  CONSTRAINT uq_cost_center_hierarchies_id_tenant UNIQUE ("id", "tenant_id"),
  -- THE PAIR UNIQUENESS: one row per (ancestor, descendant) pair, ever.
  CONSTRAINT uq_cost_center_hierarchies_pair
    UNIQUE ("tenant_id", "ancestor_id", "descendant_id"),
  -- THE DEPTH FLOOR: 0 exactly on the self pair; strictly positive on
  -- every true ancestor pair (a 0-depth non-self pair is a corruption).
  CONSTRAINT ck_cost_center_hierarchies_depth
    CHECK ("depth" >= 0 AND ("ancestor_id" = "descendant_id" OR "depth" >= 1)),
  CONSTRAINT fk_cost_center_hierarchies_ancestor
    FOREIGN KEY ("ancestor_id", "tenant_id")
    REFERENCES "cost_centers" ("id", "tenant_id") ON DELETE CASCADE,
  CONSTRAINT fk_cost_center_hierarchies_descendant
    FOREIGN KEY ("descendant_id", "tenant_id")
    REFERENCES "cost_centers" ("id", "tenant_id") ON DELETE CASCADE
);

--> statement-breakpoint
-- The rollup read anchor: all ancestors of a node (the recursive
-- aggregation's own lookup — sum the descendants' balances grouped by
-- ancestor).
CREATE INDEX IF NOT EXISTS ix_cost_center_hierarchies_tenant_descendant
  ON "cost_center_hierarchies" ("tenant_id", "descendant_id", "depth");
--> statement-breakpoint
-- The drill-down read anchor: all descendants of a node.
CREATE INDEX IF NOT EXISTS ix_cost_center_hierarchies_tenant_ancestor
  ON "cost_center_hierarchies" ("tenant_id", "ancestor_id", "depth");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. RLS — the A1–A10 family over the derived cache.
--> statement-breakpoint
ALTER TABLE "cost_center_hierarchies" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "cost_center_hierarchies" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"cost_center_hierarchies"');
--> statement-breakpoint
DO $$
BEGIN
  EXECUTE format('DROP POLICY IF EXISTS purge_path_delete ON public.%I', 'cost_center_hierarchies');
  EXECUTE format('DROP POLICY IF EXISTS purge_path_update ON public.%I', 'cost_center_hierarchies');
  EXECUTE format(
    'CREATE POLICY purge_path_delete ON public.%I FOR DELETE TO erp_migrate '
      || 'USING (tenant_id = erp.current_tenant_id())', 'cost_center_hierarchies');
  EXECUTE format(
    'CREATE POLICY purge_path_update ON public.%I FOR UPDATE TO erp_migrate '
      || 'USING (tenant_id = erp.current_tenant_id()) WITH CHECK (true)', 'cost_center_hierarchies');
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. Grants — the derived-cache class: DELETE granted (the rebuild's
--    stale-pair removal; the entitlements/hs_code_registry precedent).
--> statement-breakpoint
REVOKE ALL ON "cost_center_hierarchies" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "cost_center_hierarchies" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "cost_center_hierarchies" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "cost_center_hierarchies" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "cost_center_hierarchies" IS 'PHASE-053 (W-52, T-01, A-02/D-06): the cost-center transitive closure — the ancestor/descendant/depth pairs maintained on write over the parentId, the materialized snapshot the recursive rollup reads / إغلاق مراكز التكلفة الانتقالي: أزواج السلف والخلف والأعماق، صيانةً عند الكتابة، وهي اللقطة المادية التي تقرأها التجميعات الهرمية';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 133)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
