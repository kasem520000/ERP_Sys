-- PHASE-066 (W-286 — T-01, CR-42, dated 2026-12-18) ·
-- migration 0252 · THE ECL SLOT (the master plan's D-01 shape + the
-- plan-own ECL family D-00 [the phase doc §2.10's v3.2/CR-50 extension
-- has NO canon task row — T-13's own register, disclosed] + the
-- D-03/D-05/D-10/D-13 floors; the 0236 table-migration precedent): the
-- TWO ECL tables of the IFRS Advanced Compliance I family (CR-42 /
-- R-01 — the IFRS 9 simplified-approach provision matrix over the
-- EXISTING ar.aging machinery):
--
--   §1 ecl_rates (TENANT-SCOPED, D-05 + the BR-113 worksheet law — the
--     provision-matrix rate register): the aging buckets × the
--     tenant-configured loss rates, EVERY rate carrying its
--     source_evidence citation (NOT NULL at the schema floor — the
--     worksheet refuses to post without it, the REQUIRES_VERIFICATION
--     law at its strongest: no rate without a documented source, never
--     a fabricated rate). THE BUCKET VOCABULARY IS THE ar.aging
--     MACHINERY'S OWN FIVE, VERBATIM (ar-queries.ts AgingBucket:
--     not_due/1_30/31_60/61_90/90_plus — the D-13 DATA-SLOT law: the
--     ECL multiplies the evidenced rates against the aging folds,
--     never a second aging derivation). The rates ride the percent
--     scale 0..100 with six decimals (the margin_percent/
--     alert_threshold_pct precedent).
--   §2 ecl_runs (TENANT-SCOPED, APPEND-ONLY — the D-03 fact ledger
--     law: a run row is a fact once written): the periodic run — the
--     as_of date, the run status (DRAFT worksheet snapshot · COMPLETED
--     run with its totals + the engine journal · REFUSED run [a rate
--     missing its source evidence — the BR-113 typed refusal]), the
--     allowance totals with the charge/release pair (the direction law:
--     ONE journal per run — the charge OR the release vs the standing
--     allowance, never both), the composite-FK engine journal link,
--     and the matrix_snapshot jsonb (the evidenced rate matrix as
--     consumed at run time); INSERT + SELECT only (re-runs and
--     corrections are NEW rows, never edits).
--
--   THE D-01 DISCLOSURE: the chain 251 → 252 · ENTITY_CATALOG 513 →
--   515 (TWO tables this slot; the phase's ELEVEN together: 504 → 515)
--   · TENANT_TABLES_REGISTRY 475 → 477 this slot (→ 477 at the phase)
--   · the permissions drift 483 UNCHANGED this slot (the ELEVEN ifrs
--   keys land in 0253 — the grants ALWAYS last) · ROUTE_PERMISSIONS
--   1,822 UNCHANGED (keys-seed-first).
--
--   THE POSTING-ENGINE MONOPOLY (D-04): the ECL charge/release posts
--   through the EXISTING engine as ONE journal per run (the golden
--   G-84's own shape, landing at the W-296 writer); the movement is
--   disclosed in the provisions family's movement schedule (the §2.10
--   letter) — never a second provisions ledger.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. ecl_rates (D-05/BR-113 — the provision-matrix rate register: the
--    ar.aging buckets verbatim × the tenant-configured loss rates, every
--    rate with its NOT-NULL source evidence — the worksheet law at the
--    schema floor).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ecl_rates" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "bucket" varchar(10) NOT NULL,
  "loss_rate" numeric(9,6) NOT NULL,
  "source_evidence" text NOT NULL,
  "effective_from" date NOT NULL,
  CONSTRAINT pk_ecl_rates PRIMARY KEY ("id"),
  CONSTRAINT uq_ecl_rates_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_ecl_rates_tenant_bucket_effective UNIQUE ("tenant_id", "bucket", "effective_from"),
  CONSTRAINT ck_ecl_rates_bucket_values
    CHECK ("bucket" IN ('not_due', '1_30', '31_60', '61_90', '90_plus')),
  CONSTRAINT ck_ecl_rates_loss_rate_band
    CHECK ("loss_rate" >= 0 AND "loss_rate" <= 100)
);

--> statement-breakpoint
-- The matrix fold probe (the tenant's effective rate per bucket — the
-- run's own lookup, most-recent-effective-first; the OA-06 budget row:
-- the matrix build against the aging folds, W-294).
CREATE INDEX IF NOT EXISTS ix_ecl_rates_tenant_bucket_effective
  ON "ecl_rates" ("tenant_id", "bucket", "effective_from");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. ecl_runs (D-03 — THE APPEND-ONLY RUN LEDGER: a run row is a fact
--    once written — the DRAFT worksheet snapshot, the COMPLETED run
--    with its totals + the engine journal, or the REFUSED run (the
--    BR-113 typed refusal); re-runs and corrections are NEW rows,
--    never edits; the direction law: ONE journal per run — the charge
--    OR the release vs the standing allowance, never both).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ecl_runs" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "as_of" date NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  "total_allowance" numeric(19,4) NOT NULL DEFAULT 0,
  "charge_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "release_amount" numeric(19,4) NOT NULL DEFAULT 0,
  "journal_id" uuid,
  "matrix_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT pk_ecl_runs PRIMARY KEY ("id"),
  CONSTRAINT uq_ecl_runs_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_ecl_runs_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_ecl_runs_journal FOREIGN KEY ("journal_id", "tenant_id")
    REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_ecl_runs_status_values
    CHECK ("status" IN ('DRAFT', 'COMPLETED', 'REFUSED')),
  CONSTRAINT ck_ecl_runs_amounts_nonnegative
    CHECK (
      "total_allowance" >= 0
      AND "charge_amount" >= 0
      AND "release_amount" >= 0
    ),
  CONSTRAINT ck_ecl_runs_direction
    CHECK (NOT ("charge_amount" > 0 AND "release_amount" > 0)),
  CONSTRAINT ck_ecl_runs_journal_shape
    CHECK (("status" = 'COMPLETED' AND "journal_id" IS NOT NULL)
        OR ("status" <> 'COMPLETED' AND "journal_id" IS NULL))
);

--> statement-breakpoint
-- The run board probe (the tenant's runs by as_of + status — the ECL
-- board's own listing + the movement disclosure's feed, W-294/W-295).
CREATE INDEX IF NOT EXISTS ix_ecl_runs_tenant_asof_status
  ON "ecl_runs" ("tenant_id", "as_of", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the D-02 tenant-plane law (the 0200 §2 precedent verbatim:
--    ENABLE + FORCE + apply_tenant_policy + the purge-path guards).
--> statement-breakpoint
ALTER TABLE "ecl_rates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ecl_rates" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"ecl_rates"');
--> statement-breakpoint
ALTER TABLE "ecl_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ecl_runs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"ecl_runs"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'ecl_rates',
    'ecl_runs'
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
-- 4. Grants — the standing house discipline (the 0233/0236 shape):
--    ecl_rates carries S/I/U (the tenant's own evidenced rate register
--    — the register law: the RETIRED terminal is an UPDATE, never a
--    delete); ecl_runs carries INSERT + SELECT ONLY (the append-only
--    run ledger — any UPDATE/DELETE is grant-denied outright, the
--    reward_credits/usage_events class); NO app-role DELETE anywhere;
--    read to erp_readonly + erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "ecl_rates", "ecl_runs" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "ecl_rates" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "ecl_runs" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "ecl_rates", "ecl_runs" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "ecl_rates", "ecl_runs" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "ecl_rates" IS 'PHASE-066 (W-286, T-01/T-13, D-05/BR-113; CR-42/R-01): the ECL provision-matrix rate register — the ar.aging buckets VERBATIM (not_due/1_30/31_60/61_90/90_plus — the D-13 DATA-SLOT law, never a second aging derivation) × the tenant-configured loss rates, EVERY rate carrying its NOT-NULL source evidence (the worksheet refuses to post without it — no fabricated rates, ever) / سجل معدلات الخسارة المتوقعة: أعمار المدينين نفسها مضروبة بمعدلات المستأجر الموثقة بدليل مصدر إلزامي لكل معدل';
--> statement-breakpoint
COMMENT ON TABLE "ecl_runs" IS 'PHASE-066 (W-286, T-01/T-13, D-03/D-13; CR-42/R-01): the append-only ECL run ledger — the ar.aging folds × the evidenced rates → the AR expected-credit-loss allowance, ONE engine journal per run (the charge OR the release vs the standing allowance, never both), the refusal row when a rate lacks its evidence (the BR-113 typed refusal), and the matrix snapshot as consumed at run time; a run row is a fact, re-runs are new rows / سجل تشغيلات الخسارة المتوقعة الملحق فقط: قيد واحد لكل تشغيل بالزيادة أو النقص وليس كليهما، وسجل الرفض عند غياب الدليل';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 252)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
