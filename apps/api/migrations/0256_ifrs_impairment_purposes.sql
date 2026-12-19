-- PHASE-066 (W-290 — T-05, dated 2026-12-19) ·
-- migration 0256 · THE IMPAIRMENT-FAMILY PURPOSE PAIR + THE D-15
-- APPEND-ONLY ALLOCATION LEDGER (the master plan's W-290 row; the 0250
-- §1 header's own promise: «the append-only allocation history its own
-- ledger» — the 0250 slot delivered the cgus register with the
-- approval-gate columns; the allocation LEDGER itself lands here with
-- its writer wave, the same atomic-writer law that landed the 0254
-- grants + 0255 HFS/IP purpose markers at THEIR writer waves):
--
--   §1 cgu_asset_allocations (TENANT-SCOPED, D-15 — the append-only
--     asset→CGU allocation history): one row per allocation WINDOW —
--     asset_id + cgu_id + effective_from + effective_to (NULL = the
--     current window) + the REQUIRED documented rationale + the
--     allocated_by actor. THE WINDOW MODEL: a reallocation or a
--     deallocation CLOSES the prior window (the guarded UPDATE sets
--     effective_to ONCE — WHERE effective_to IS NULL — the ledger's
--     single sanctioned mutation; every identity column [asset · cgu ·
--     from · reason · allocated_by] is written once at INSERT and
--     NEVER rewritten) + INSERTs the successor window; the history
--     rows are never deleted, never re-shaped (the movement-history
--     mitigation the phase doc §7 demands: arbitrary CGU splits
--     distort impairment, so every membership change carries its
--     trail). The one-open-window law is the partial unique index
--     (tenant, asset) WHERE effective_to IS NULL; the allocation acts
--     require the ifrs.impairment.approve authority at the service
--     (the definition-change gate — a CGU's membership IS its
--     definition). Grants S/I/U + NO app-role DELETE (the window
--     close is the sanctioned UPDATE; the register class, the cgus
--     table's own family).
--
--   §2 THE TWO TEMPLATE MARKERS (the 0254/0255 precedent verbatim —
--     D-04's own seam: every IAS 36 measurement posting rides the
--     EXISTING posting engine, and the engine's module-source lines
--     resolve through the account_purposes mappings; the
--     impairment_tests register [0250 §2] carries NO account columns
--     by design — the postings resolve through THIS purpose family):
--     · 5930 IMPAIRMENT_LOSS (the IAS 36 impairment EXPENSE — the
--       debit leg of every loss journal + the credit leg of every
--       BR-109-capped reversal journal; the 5910 asset-disposal-loss +
--       5920 HFS-write-down siblings, the parent 5000 the expense
--       family);
--     · 1225 ACCUMULATED_IMPAIRMENT (the impairment CONTRA-ASSET —
--       the credit leg of every loss journal + the debit leg of every
--       BR-109-capped reversal; the contra-asset carrying the net
--       Σ losses − Σ reversals per asset, the 1220
--       accumulated-depreciation + 1215 HFS-valuation-adjustment
--       sibling shape; NEVER the category FA/ACCUM accounts — the
--       RC-10 register↔GL algebra stays intact by construction, the
--       register row's G-21 basis is NEVER rewritten [the
--       frozen-substrate law, the W-289 precedent verbatim]).
--
--   THE JOURNAL SHAPES (documented here + the service header; the
--   JOURNAL_RULES canon rows G-81/G-82 land at the W-296 goldens
--   writer per the master plan D-09):
--     · THE IMPAIRMENT LOSS (source impairment_test:{worksheetId}:post,
--       INV-013 idempotent — the golden G-81 shape):
--       DR IMPAIRMENT_LOSS · CR ACCUMULATED_IMPAIRMENT at
--       carrying − recoverable (IAS 36.59/36.60 — the loss measured
--       as the excess of the carrying over the recoverable amount,
--       recognized in profit or loss; a CGU-level loss posts the SAME
--       balanced pair at the total, the per-asset allocation ladder —
--       goodwill first, then pro-rata by carrying — riding the test's
--       own result_rows);
--     · THE CAPPED REVERSAL (source impairment_test:{factRowId}:reverse,
--       the golden G-82 shape — BR-109):
--       DR ACCUMULATED_IMPAIRMENT · CR IMPAIRMENT_LOSS at the
--       recovery, LIMITED TO the accumulated-impairment balance (the
--       carrying-value-absent-impairment — IAS 36.114: never above
--       what the carrying would have been had no impairment been
--       recognized; the above-cap recovery REFUSES typed, never a
--       silent clamp).
--
--   THE D-01 DISCLOSURE: the chain 255 → 256 · ENTITY_CATALOG 515 →
--   516 (ONE table this slot — the impairment family's own ledger,
--   landing with its writer wave per the 0250 §1 note; TENANT_TABLES_
--   REGISTRY 477 → 478) · the permissions drift 494 UNCHANGED (the
--   ifrs.impairment.manage + ifrs.impairment.approve keys were seeded
--   at 0253; this wave binds their routes in the same increment) ·
--   ROUTE_PERMISSIONS 1,845 → 1,859 at THIS wave (the FOURTEEN routes,
--   the dated note at the ledger).
--
--   The posting engine is NOT touched: every IAS 36 act CALLS the
--   engine through its standing service seam (the G-79 suite's own
--   pattern — never a direct journal INSERT, never a second posting
--   path; the D-04 monopoly law).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. cgu_asset_allocations (D-15 — the append-only allocation history:
--    one row per window; the window close is the single sanctioned
--    UPDATE [effective_to ONCE]; the identity facts never rewritten;
--    NO app-role DELETE).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cgu_asset_allocations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "asset_id" uuid NOT NULL,
  "cgu_id" uuid NOT NULL,
  "effective_from" timestamptz NOT NULL DEFAULT now(),
  "effective_to" timestamptz,
  "reason" text NOT NULL,
  CONSTRAINT pk_cgu_asset_allocations PRIMARY KEY ("id"),
  CONSTRAINT uq_cgu_asset_allocations_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT fk_cgu_asset_allocations_asset FOREIGN KEY ("asset_id", "tenant_id")
    REFERENCES "assets" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_cgu_asset_allocations_cgu FOREIGN KEY ("cgu_id", "tenant_id")
    REFERENCES "cgus" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_cgu_asset_allocations_window
    CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from"),
  CONSTRAINT ck_cgu_asset_allocations_reason
    CHECK ("reason" IS NOT NULL AND length(btrim("reason")) > 0 AND length("reason") <= 2000)
);

--> statement-breakpoint
-- THE ONE-OPEN-WINDOW LAW: at most ONE current (effective_to IS NULL)
-- allocation row per (tenant, asset) — the current membership is a
-- function of the asset, never a dispute between rows.
CREATE UNIQUE INDEX IF NOT EXISTS uq_cgu_asset_allocations_open_window
  ON "cgu_asset_allocations" ("tenant_id", "asset_id")
  WHERE "effective_to" IS NULL;

--> statement-breakpoint
-- The current-members probe (the CGU's own live population — the
-- impairment test's allocation step reads THIS fold).
CREATE INDEX IF NOT EXISTS ix_cgu_asset_allocations_tenant_cgu_current
  ON "cgu_asset_allocations" ("tenant_id", "cgu_id")
  WHERE "effective_to" IS NULL;

--> statement-breakpoint
-- The asset's own history walk (the movement history the D-15
-- mitigation demands — every membership change carries its trail).
CREATE INDEX IF NOT EXISTS ix_cgu_asset_allocations_tenant_asset
  ON "cgu_asset_allocations" ("tenant_id", "asset_id", "effective_from");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. RLS — the D-02 tenant-plane law (the 0250 §5 precedent verbatim).
--> statement-breakpoint
ALTER TABLE "cgu_asset_allocations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "cgu_asset_allocations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"cgu_asset_allocations"');
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'purge_path_delete' AND polrelid = '"cgu_asset_allocations"'::regclass) THEN
    EXECUTE 'CREATE POLICY purge_path_delete ON public.cgu_asset_allocations FOR DELETE TO erp_migrate '
      || 'USING (tenant_id = erp.current_tenant_id())';
    EXECUTE 'CREATE POLICY purge_path_update ON public.cgu_asset_allocations FOR UPDATE TO erp_migrate '
      || 'USING (tenant_id = erp.current_tenant_id()) WITH CHECK (true)';
  END IF;
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. Grants — the cgus register's own family: S/I/U (the window close
--    is the ledger's sanctioned UPDATE, the guarded service law binds
--    it to the effective_to column exactly once — the identity facts
--    are INSERT-only); NO app-role DELETE; read to erp_readonly +
--    erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "cgu_asset_allocations" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "cgu_asset_allocations" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "cgu_asset_allocations" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "cgu_asset_allocations" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "cgu_asset_allocations" IS 'PHASE-066 (W-290, T-05, D-15; CR-42): the append-only asset→CGU allocation history — one row per window (effective_from..effective_to, NULL to = the current membership), the REQUIRED documented rationale on every membership change, and the one-open-window law (a partial unique index: the current membership is a function of the asset); the window close is the ledger''s single sanctioned UPDATE, the identity facts are never rewritten, and the acts require the ifrs.impairment.approve authority (a CGU''s membership IS its definition — arbitrary splits distort impairment) / سجل توزيع الأصول على وحدات توليد النقد: صف لكل فترة تخصيص بدليل موثق، والإغلاق هو التعديل الوحيد المسموح';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. THE TWO TEMPLATE MARKERS (the 0254/0255 precedent: additive rows;
--    existing tenants map once — fail-closed PURPOSE_NOT_MAPPED until
--    then; new tenants map both at provisioning — provisionCoaTemplate
--    reads the template markers).
--> statement-breakpoint
INSERT INTO "chart_of_accounts_template" ("code", "name", "name_ar", "type", "is_group", "parent_code", "purpose_key") VALUES
  ('1225', 'Accumulated impairment', 'مجمع إضمحلال القيمة', 'ASSET', false, '1200', 'ACCUMULATED_IMPAIRMENT'),
  ('5930', 'Impairment losses', 'خسائر إضمحلال القيمة', 'EXPENSE', false, '5000', 'IMPAIRMENT_LOSS')
ON CONFLICT ("code") DO UPDATE
  SET "name" = EXCLUDED."name", "name_ar" = EXCLUDED."name_ar",
      "type" = EXCLUDED."type", "is_group" = EXCLUDED."is_group",
      "parent_code" = EXCLUDED."parent_code", "purpose_key" = EXCLUDED."purpose_key";

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 256)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
