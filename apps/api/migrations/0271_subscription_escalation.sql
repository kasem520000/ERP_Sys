-- PHASE-068 (W-327 — T-09, CR-44, dated 2026-12-21) ·
-- migration 0271 · THE SUBSCRIPTION ESCALATION-CLAUSE SLOT (the master
-- plan's W-327 row: «the escalation clauses (indexed or fixed-step,
-- effective-dated) + the renewal repricing (extending the RENEWED
-- contract-copy flow)»; D-07/BR-120's metered rating rides the W-319
-- 0269 register — this slot carries ONLY the clause substrate).
--
--   §1 THE ESCALATION-CLAUSE ADDITIVE COLUMNS on the EXISTING
--     `service_contracts` register (the 012/019 cluster EXTENDED,
--     never re-implemented — the fences §8 law; the 0267 §3/§4
--     additive-column precedent verbatim): ONE effective-dated price
--     escalation clause per contract —
--       · escalation_kind varchar(20) — NULL (no clause) | FIXED_STEP
--         (a % or absolute step at each anniversary/period) | INDEXED
--         (escalates by a user-supplied index factor — NO fabricated
--         index data: the factor is an effective-dated INPUT carrying
--         its own source label, the no-fabricated-rates law);
--       · escalation_effective_date date — the clause's own effective
--         date (the pre-effective-date billing stays at the old
--         price; future billing runs price at the escalated rate);
--       · escalation_cadence varchar(20) — ANNUAL | PERIOD (the
--         FIXED_STEP ladder's step cadence);
--       · escalation_step_percent numeric(9,6) / escalation_step_amount
--         numeric(19,4) — the FIXED_STEP pair (EXACTLY ONE present);
--       · escalation_index_factor numeric(12,6) + escalation_index_source
--         varchar(200) — the INDEXED pair (the sourced factor — never
--         a bare number: the source label is NOT NULL whenever the
--         factor is, the no-fabricated-data floor at the schema level).
--     Every existing row lands all-NULL (no clause) — ZERO data
--     change; the clause's APPLICATION is the W-327 writer's own act
--     (the future-only re-price of the PLANNED tail — the D-05
--     amendment law: posted INVOICED history NEVER rewritten; the
--     renewal repricing writes the RENEWED copy's NEW rows, never
--     edits — the OQ-002 discipline honored: no price-table mutation).
--
--   THE D-01 DISCLOSURE (THE ENVELOPE EXPANSION, disclosed here at the
--   schema floor AND in the wave's commit): the master plan's D-01
--   envelope was 0267…0270 plan-time (four slots) with a follow-on
--   slot authorized ONLY for the 0266 key-shape-correction class —
--   the escalation clause is NOT a key-shape correction. The plan's
--   own W-327 row binds the escalation clauses to the service-contract
--   family with NO structural home among the D-02 seven (the
--   seven-table envelope is closed); the W-327 writer's honest
--   resolution: ADDITIVE COLUMNS ONLY on the catalogued
--   `service_contracts` register — the house additive-only migration
--   law (never a destructive ALTER, never an eighth register), the
--   catalog count 535 UNCHANGED (the additive-columns note rides the
--   existing row), TENANT_TABLES_REGISTRY 497 UNCHANGED, the
--   permissions drift 512 UNCHANGED (the keys landed in 0270), the
--   chain 270 → 271. THE PLAN WINS on every count it pinned; the one
--   slot beyond the plan-time four is this wave's own disclosed
--   envelope expansion.
--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE ESCALATION-CLAUSE COLUMNS (additive-only — every existing row
--    lands all-NULL, the honest neutral; the clause shape floors at
--    the schema level).
--> statement-breakpoint
ALTER TABLE "service_contracts" ADD COLUMN IF NOT EXISTS "escalation_kind" varchar(20);
--> statement-breakpoint
ALTER TABLE "service_contracts" ADD COLUMN IF NOT EXISTS "escalation_effective_date" date;
--> statement-breakpoint
ALTER TABLE "service_contracts" ADD COLUMN IF NOT EXISTS "escalation_cadence" varchar(20);
--> statement-breakpoint
ALTER TABLE "service_contracts" ADD COLUMN IF NOT EXISTS "escalation_step_percent" numeric(9,6);
--> statement-breakpoint
ALTER TABLE "service_contracts" ADD COLUMN IF NOT EXISTS "escalation_step_amount" numeric(19,4);
--> statement-breakpoint
ALTER TABLE "service_contracts" ADD COLUMN IF NOT EXISTS "escalation_index_factor" numeric(12,6);
--> statement-breakpoint
ALTER TABLE "service_contracts" ADD COLUMN IF NOT EXISTS "escalation_index_source" varchar(200);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_service_contracts_escalation_kind_values'
  ) THEN
    ALTER TABLE "service_contracts" ADD CONSTRAINT ck_service_contracts_escalation_kind_values
      CHECK ("escalation_kind" IS NULL OR "escalation_kind" IN ('FIXED_STEP', 'INDEXED'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_service_contracts_escalation_clause_shape'
  ) THEN
    -- A clause ⇔ its effective date (all-NULL = no clause; a clause is
    -- effective-dated by construction).
    ALTER TABLE "service_contracts" ADD CONSTRAINT ck_service_contracts_escalation_clause_shape
      CHECK (
        ("escalation_kind" IS NULL) = ("escalation_effective_date" IS NULL)
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_service_contracts_escalation_step_shape'
  ) THEN
    -- FIXED_STEP carries EXACTLY ONE step shape (a % OR an absolute
    -- step — never both, never neither) + its cadence.
    ALTER TABLE "service_contracts" ADD CONSTRAINT ck_service_contracts_escalation_step_shape
      CHECK (
        "escalation_kind" <> 'FIXED_STEP'
        OR (
          ("escalation_step_percent" IS NOT NULL)::int
            + ("escalation_step_amount" IS NOT NULL)::int = 1
          AND "escalation_cadence" IN ('ANNUAL', 'PERIOD')
          AND "escalation_index_factor" IS NULL
          AND "escalation_index_source" IS NULL
        )
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_service_contracts_escalation_index_shape'
  ) THEN
    -- INDEXED carries the sourced factor (the no-fabricated-data floor:
    -- a factor without its source label never lands).
    ALTER TABLE "service_contracts" ADD CONSTRAINT ck_service_contracts_escalation_index_shape
      CHECK (
        "escalation_kind" <> 'INDEXED'
        OR (
          "escalation_index_factor" IS NOT NULL
          AND "escalation_index_source" IS NOT NULL
          AND "escalation_step_percent" IS NULL
          AND "escalation_step_amount" IS NULL
          AND "escalation_cadence" IS NULL
        )
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_service_contracts_escalation_positive'
  ) THEN
    -- The ladder steps are raises: percent/factor > 0, absolute step > 0.
    ALTER TABLE "service_contracts" ADD CONSTRAINT ck_service_contracts_escalation_positive
      CHECK (
        ("escalation_step_percent" IS NULL OR "escalation_step_percent" > 0)
        AND ("escalation_step_amount" IS NULL OR "escalation_step_amount" > 0)
        AND ("escalation_index_factor" IS NULL OR "escalation_index_factor" > 0)
      );
  END IF;
END $$;

--> statement-breakpoint
-- The clause probe (the escalation console walk + the renewal ladder's
-- own read — the priced-tail fold joins the billing grid).
CREATE INDEX IF NOT EXISTS ix_service_contracts_tenant_escalation
  ON "service_contracts" ("tenant_id", "escalation_kind", "escalation_effective_date")
  WHERE "escalation_kind" IS NOT NULL;

--> statement-breakpoint
COMMENT ON TABLE "service_contracts" IS 'The CT- document (posts nothing itself; the schedule rows are the fee-item home). PHASE-068 (W-327, T-09, 0271 — additive): the effective-dated price escalation clause columns (FIXED_STEP % or absolute step at each anniversary/period · INDEXED the sourced user-supplied factor — never a fabricated rate); the clause re-prices the PLANNED tail future-only (posted INVOICED history never rewritten, the D-05 law) and the RENEWED copy carries the ladder-escalated prices / عقد الخدمات مع بند التصاعد الساري التاريخ: يعيد تسعير الفترات القادمة فقط، والنسخة المتجددة تحمل الأسعار المصعّدة';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 271)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
