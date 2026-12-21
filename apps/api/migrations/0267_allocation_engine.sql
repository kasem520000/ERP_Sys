-- PHASE-068 (W-319 — T-01, CR-44, dated 2026-12-21) ·
-- migration 0267 · THE ALLOCATION-FAMILY SLOT (the master plan's D-01
-- shape + D-02/D-03/D-04/D-05/D-06 floors; the 0260 table-migration
-- precedent): the periodic-allocation engine's OWN register pair — the
-- one engine (an amount, a recognition rule, a period grid) that powers
-- deferred revenue (L1-01), revenue recognition (L1-02), prepaid
-- expense amortization (L1-03), and the 066/067 time-release interfaces
-- (D-14 — the writer side now: the 066 grants/provisions time-release
-- + the 067 SBP vesting PREFER this schedule contract and keep their
-- manual fallbacks with the same journal shapes, never a blocker):
--
--   §1 allocation_schedules (TENANT-SCOPED, D-02 — the register): the
--     source-document link (the polymorphic doc_type + doc_id pair —
--     the invoice line, the SBP grant, the 066 grant/provision, the
--     service contract), the MULTI-CONSUMER schedule_kind ladder
--     (DEFERRED_REVENUE / REVENUE_RECOGNITION / PREPAID_EXPENSE /
--     SBP_VESTING / GRANT_TIME_RELEASE / PROVISION_TIME_RELEASE — one
--     register, six consumers, the D-14 interface contract), the rule
--     (RATABLY_OVER_PERIODS / BY_MILESTONES / BY_DELIVERABLES /
--     STRAIGHT_LINE_UNITS), the amount + the window, the posting
--     account pair (the debit/credit refs the release posting rides —
--     deferred-revenue/revenue or prepaid-asset/expense per kind, the
--     D-04 posting-engine monopoly: the accounts are the engine's own
--     routing, NEVER a direct journal INSERT), the posted_through
--     stamp (the last posted period key — the exactly-once cursor),
--     and the DRAFT/ACTIVE/COMPLETED/RETIRED ladder (the RETIRED
--     terminal is an UPDATE, never a delete — the D-03 register law).
--   §2 allocation_schedule_lines (TENANT-SCOPED — the period grid):
--     the schedule's own grid — the period key + the window + the
--     sequence, the amount/weight pair (the BY_MILESTONES /
--     BY_DELIVERABLES labels ride the bilingual label columns; the
--     STRAIGHT_LINE_UNITS rows carry their units), the
--     PENDING/POSTED/REVERSED ladder with the posted-shape CHECKs
--     (POSTED ⇔ journal + posted_at — the 0262 actuarial COMPLETED ⇔
--     journal class; REVERSED ⇒ BOTH journals present: a reversal
--     always follows its posting, the D-06 paired-once law at the
--     schema floor), and the PARTIAL UNIQUE (tenant, schedule,
--     period_key) — the exactly-once guard itself (the
--     contract_invoices precedent: one row per period EVER; the
--     replayed period run is the typed rejection BR-117, the
--     concurrent double-fire the graceful skip). THE POSTED SLICES
--     ARE FACTS (D-03): no app-role DELETE anywhere, the posted row's
--     slice facts never rewritten — corrections are REVERSAL
--     movements (the REVERSED state + its reversal journal), never
--     edits; the PENDING tail is the D-05 amendment surface (rule
--     changes re-grid the unposted tail from the effective date —
--     the posted grid is immutable history).
--   §3 THE RECURRING_JOURNALS AUTO-REVERSAL ADDITIVE COLUMNS (D-06 —
--     the 0250/0264 assets-additive precedent: ADDITIVE columns on
--     the EXISTING 0010 register, the frozen-substrate law — NEVER a
--     reshape, zero data change to existing rows): reversal_mode
--     (NONE/AT_CLOSE — the accrue-at-close/reverse-first-day-next-
--     period pair; every existing row lands NONE, the honest neutral)
--     + the accrual taxonomy column (EXPENSE_ACCRUAL / REVENUE_ACCRUAL
--     / OTHER — the close-checklist grouping; required exactly when
--     AT_CLOSE) + the pair links (accrual_journal_id +
--     reversal_journal_id — the latest generated pair; the reversal
--     link implies its accrual link: the D-06 paired-once law at the
--     schema floor; journal_entries' own reversal_of_id/reversed_by_id
--     carry the authoritative per-journal pair).
--   §4 THE INVOICE-LINE DEFERRAL FLAGS (D-01/D-02 — the 0264
--     group_entities additive precedent): sales_invoice_lines +
--     is_deferred (DEFAULT false — zero data change) +
--     deferral_schedule_id (the composite tenant FK to the allocation
--     register; the link without the flag is refused at the schema
--     floor); supplier_invoice_lines + is_prepaid (DEFAULT false) +
--     prepaid_schedule_id (the same shape) — the W-321 deferred
--     routing + the W-323 prepaid amortization ride these flags
--     (the plan's own "invoice-line deferral flags" envelope: the
--     sales-side deferral pair + the supplier-side prepaid pair, one
--     additive family).
--
--   THE D-01 DISCLOSURE: the chain 266 → 267 · ENTITY_CATALOG 528 →
--   530 (TWO tables this slot; the phase's SEVEN together: 528 → 535)
--   · TENANT_TABLES_REGISTRY 490 → 492 this slot (→ 497 at the phase,
--   the claim chain) · the permissions drift 503 UNCHANGED this slot
--   (the NINE keys land in 0270 — the grants ALWAYS last, the
--   0215/0228/0231/0234/0239/0253/0265 precedent) · ROUTE_PERMISSIONS
--   1,973 UNCHANGED (keys-seed-first — the 0169 §3 precedent: zero
--   routes before the service waves).
--
--   THE POSTING-ENGINE MONOPOLY (D-04): every 068 posting — the
--   deferred release (DR deferred-revenue / CR revenue), the
--   recognition entry, the prepaid amortization slice (DR
--   prepaid-asset at invoice, CR → expense per slice), the accrue/
--   reverse pair — rides the EXISTING posting engine (the ADR-0006
--   seam), NEVER a direct journal INSERT (the goldens G-89…G-93
--   landing at the W-329 writer). The allocation register's account
--   pair is the engine's own routing; the register computes, it
--   never posts by itself.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. allocation_schedules (D-02/D-04/D-14 — the multi-consumer
--    allocation register: one engine — deferred revenue, recognition,
--    prepaid amortization, SBP vesting, the grants/provisions
--    time-release — the 066/067 interfaces' writer side, their manual
--    fallbacks remain).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "allocation_schedules" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "code" varchar(40) NOT NULL,
  "name" varchar(160) NOT NULL,
  "name_ar" varchar(160),
  "description" text NOT NULL,
  "source_doc_type" varchar(40) NOT NULL,
  "source_doc_id" uuid NOT NULL,
  "schedule_kind" varchar(30) NOT NULL,
  "rule" varchar(30) NOT NULL,
  "amount" numeric(19,4) NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "currency_code" varchar(3) NOT NULL,
  "debit_account_id" uuid NOT NULL,
  "credit_account_id" uuid NOT NULL,
  "posted_through" varchar(10),
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  CONSTRAINT pk_allocation_schedules PRIMARY KEY ("id"),
  CONSTRAINT uq_allocation_schedules_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_allocation_schedules_tenant_code UNIQUE ("tenant_id", "code"),
  CONSTRAINT fk_allocation_schedules_debit FOREIGN KEY ("debit_account_id", "tenant_id")
    REFERENCES "accounts" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_allocation_schedules_credit FOREIGN KEY ("credit_account_id", "tenant_id")
    REFERENCES "accounts" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_allocation_schedules_kind_values
    CHECK ("schedule_kind" IN (
      'DEFERRED_REVENUE', 'REVENUE_RECOGNITION', 'PREPAID_EXPENSE',
      'SBP_VESTING', 'GRANT_TIME_RELEASE', 'PROVISION_TIME_RELEASE')),
  CONSTRAINT ck_allocation_schedules_rule_values
    CHECK ("rule" IN ('RATABLY_OVER_PERIODS', 'BY_MILESTONES', 'BY_DELIVERABLES', 'STRAIGHT_LINE_UNITS')),
  CONSTRAINT ck_allocation_schedules_status_values
    CHECK ("status" IN ('DRAFT', 'ACTIVE', 'COMPLETED', 'RETIRED')),
  CONSTRAINT ck_allocation_schedules_source_type_values
    CHECK ("source_doc_type" IN (
      'SALES_INVOICE_LINE', 'SUPPLIER_INVOICE_LINE', 'SBP_GRANT',
      'GOVERNMENT_GRANT', 'PROVISION', 'SERVICE_CONTRACT')),
  CONSTRAINT ck_allocation_schedules_amount_positive
    CHECK ("amount" > 0),
  CONSTRAINT ck_allocation_schedules_window
    CHECK ("end_date" >= "start_date"),
  CONSTRAINT ck_allocation_schedules_accounts_distinct
    CHECK ("debit_account_id" <> "credit_account_id")
);

--> statement-breakpoint
-- The due-period board probe (the tenant's schedules by status + start
-- — the period-run's own scan entry, W-320; the OA-06 budget row: the
-- period-slice scan).
CREATE INDEX IF NOT EXISTS ix_allocation_schedules_tenant_status
  ON "allocation_schedules" ("tenant_id", "status", "start_date");

--> statement-breakpoint
-- The source-document walk probe (the schedules per source doc — the
-- W-321/W-323 routing + the 066/067 interface consumers, D-14).
CREATE INDEX IF NOT EXISTS ix_allocation_schedules_tenant_source
  ON "allocation_schedules" ("tenant_id", "source_doc_type", "source_doc_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. allocation_schedule_lines (the period grid — the D-03/D-05/D-06
--    floors: the POSTED slices are immutable facts, the PENDING tail is
--    the future-only amendment surface, the partial unique is the
--    exactly-once guard itself).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "allocation_schedule_lines" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "schedule_id" uuid NOT NULL,
  "period_key" varchar(10),
  "period_start" date,
  "period_end" date,
  "sequence" integer NOT NULL,
  "amount" numeric(19,4),
  "weight" numeric(9,6),
  "units" numeric(19,6),
  "label" varchar(200),
  "label_ar" varchar(200),
  "status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "journal_id" uuid,
  "reversal_journal_id" uuid,
  "posted_at" timestamptz,
  CONSTRAINT pk_allocation_schedule_lines PRIMARY KEY ("id"),
  CONSTRAINT uq_allocation_schedule_lines_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT fk_allocation_schedule_lines_schedule FOREIGN KEY ("schedule_id", "tenant_id")
    REFERENCES "allocation_schedules" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_allocation_schedule_lines_journal FOREIGN KEY ("journal_id", "tenant_id")
    REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_allocation_schedule_lines_reversal FOREIGN KEY ("reversal_journal_id", "tenant_id")
    REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT ck_allocation_schedule_lines_status_values
    CHECK ("status" IN ('PENDING', 'POSTED', 'REVERSED')),
  CONSTRAINT ck_allocation_schedule_lines_sequence_positive
    CHECK ("sequence" >= 1),
  CONSTRAINT ck_allocation_schedule_lines_amounts_nonnegative
    CHECK (
      ("amount" IS NULL OR "amount" >= 0)
      AND ("weight" IS NULL OR "weight" >= 0)
      AND ("units" IS NULL OR "units" >= 0)
    ),
  CONSTRAINT ck_allocation_schedule_lines_period_shape
    CHECK (
      ("period_key" IS NULL) = ("period_start" IS NULL AND "period_end" IS NULL)
    ),
  CONSTRAINT ck_allocation_schedule_lines_period_window
    CHECK (
      "period_start" IS NULL OR "period_end" IS NULL OR "period_end" >= "period_start"
    ),
  CONSTRAINT ck_allocation_schedule_lines_posted_shape
    CHECK (
      ("status" IN ('POSTED', 'REVERSED')) = ("journal_id" IS NOT NULL AND "posted_at" IS NOT NULL)
    ),
  CONSTRAINT ck_allocation_schedule_lines_pending_shape
    CHECK (
      ("status" = 'PENDING') = ("journal_id" IS NULL AND "posted_at" IS NULL AND "reversal_journal_id" IS NULL)
    ),
  CONSTRAINT ck_allocation_schedule_lines_reversed_shape
    CHECK (
      ("status" = 'REVERSED') = (
        "journal_id" IS NOT NULL AND "reversal_journal_id" IS NOT NULL
      )
    )
);

--> statement-breakpoint
-- THE EXACTLY-ONCE GUARD (D-06 — the contract_invoices partial-unique
-- precedent): ONE grid row per (tenant, schedule, period) EVER — the
-- replayed period run hits the partial unique ⇒ the typed rejection
-- BR-117; the concurrent double-fire ⇒ the graceful skip.
CREATE UNIQUE INDEX IF NOT EXISTS uq_allocation_schedule_lines_tenant_period
  ON "allocation_schedule_lines" ("tenant_id", "schedule_id", "period_key")
  WHERE "period_key" IS NOT NULL;

--> statement-breakpoint
-- The due-slice scan probe (the period-run's own grid walk — the OA-06
-- budget row: tenant + schedule + status + period).
CREATE INDEX IF NOT EXISTS ix_allocation_schedule_lines_tenant_due
  ON "allocation_schedule_lines" ("tenant_id", "schedule_id", "status", "period_key");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. THE RECURRING_JOURNALS AUTO-REVERSAL ADDITIVE COLUMNS (D-06 — the
--    0250/0264 additive precedent on the EXISTING 0010 register: never
--    a parallel register, never a destructive ALTER; every existing row
--    lands reversal_mode NONE — the honest neutral, zero data change;
--    the W-324 writer owns the accrue/reverse engine itself).
--> statement-breakpoint
ALTER TABLE "recurring_journals" ADD COLUMN IF NOT EXISTS "reversal_mode" varchar(20) NOT NULL DEFAULT 'NONE';
--> statement-breakpoint
ALTER TABLE "recurring_journals" ADD COLUMN IF NOT EXISTS "accrual_kind" varchar(40);
--> statement-breakpoint
ALTER TABLE "recurring_journals" ADD COLUMN IF NOT EXISTS "accrual_journal_id" uuid;
--> statement-breakpoint
ALTER TABLE "recurring_journals" ADD COLUMN IF NOT EXISTS "reversal_journal_id" uuid;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_recurring_journals_reversal_mode_values'
  ) THEN
    ALTER TABLE "recurring_journals" ADD CONSTRAINT ck_recurring_journals_reversal_mode_values
      CHECK ("reversal_mode" IN ('NONE', 'AT_CLOSE'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_recurring_journals_accrual_kind_values'
  ) THEN
    ALTER TABLE "recurring_journals" ADD CONSTRAINT ck_recurring_journals_accrual_kind_values
      CHECK ("accrual_kind" IS NULL OR "accrual_kind" IN ('EXPENSE_ACCRUAL', 'REVENUE_ACCRUAL', 'OTHER'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_recurring_journals_auto_reversal_shape'
  ) THEN
    ALTER TABLE "recurring_journals" ADD CONSTRAINT ck_recurring_journals_auto_reversal_shape
      CHECK (
        ("reversal_mode" = 'NONE' AND "accrual_kind" IS NULL
          AND "accrual_journal_id" IS NULL AND "reversal_journal_id" IS NULL)
        OR ("reversal_mode" = 'AT_CLOSE' AND "accrual_kind" IS NOT NULL)
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_recurring_journals_reversal_pair_shape'
  ) THEN
    ALTER TABLE "recurring_journals" ADD CONSTRAINT ck_recurring_journals_reversal_pair_shape
      CHECK ("reversal_journal_id" IS NULL OR "accrual_journal_id" IS NOT NULL);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_recurring_journals_accrual_journal'
  ) THEN
    ALTER TABLE "recurring_journals" ADD CONSTRAINT fk_recurring_journals_accrual_journal
      FOREIGN KEY ("accrual_journal_id", "tenant_id")
      REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_recurring_journals_reversal_journal'
  ) THEN
    ALTER TABLE "recurring_journals" ADD CONSTRAINT fk_recurring_journals_reversal_journal
      FOREIGN KEY ("reversal_journal_id", "tenant_id")
      REFERENCES "journal_entries" ("id", "tenant_id") ON DELETE RESTRICT;
  END IF;
END $$;

--> statement-breakpoint
-- The auto-reversal watch probe (the close checklist's "what reverses
-- tomorrow" board — the AT_CLOSE register walk, W-324).
CREATE INDEX IF NOT EXISTS ix_recurring_journals_tenant_reversal
  ON "recurring_journals" ("tenant_id", "reversal_mode", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. THE INVOICE-LINE DEFERRAL FLAGS (D-01/D-02 — the additive family:
--    the sales-side deferral pair + the supplier-side prepaid pair, the
--    plan's own "invoice-line deferral flags" envelope; every existing
--    row lands false/NULL — zero data change; the W-321 deferred
--    routing + the W-323 prepaid amortization consume them).
--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ADD COLUMN IF NOT EXISTS "is_deferred" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ADD COLUMN IF NOT EXISTS "deferral_schedule_id" uuid;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_sales_invoice_lines_deferral_shape'
  ) THEN
    ALTER TABLE "sales_invoice_lines" ADD CONSTRAINT ck_sales_invoice_lines_deferral_shape
      CHECK ("deferral_schedule_id" IS NULL OR "is_deferred" = true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_sales_invoice_lines_deferral_schedule'
  ) THEN
    ALTER TABLE "sales_invoice_lines" ADD CONSTRAINT fk_sales_invoice_lines_deferral_schedule
      FOREIGN KEY ("deferral_schedule_id", "tenant_id")
      REFERENCES "allocation_schedules" ("id", "tenant_id") ON DELETE RESTRICT;
  END IF;
END $$;

--> statement-breakpoint
ALTER TABLE "supplier_invoice_lines" ADD COLUMN IF NOT EXISTS "is_prepaid" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "supplier_invoice_lines" ADD COLUMN IF NOT EXISTS "prepaid_schedule_id" uuid;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ck_supplier_invoice_lines_prepaid_shape'
  ) THEN
    ALTER TABLE "supplier_invoice_lines" ADD CONSTRAINT ck_supplier_invoice_lines_prepaid_shape
      CHECK ("prepaid_schedule_id" IS NULL OR "is_prepaid" = true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_supplier_invoice_lines_prepaid_schedule'
  ) THEN
    ALTER TABLE "supplier_invoice_lines" ADD CONSTRAINT fk_supplier_invoice_lines_prepaid_schedule
      FOREIGN KEY ("prepaid_schedule_id", "tenant_id")
      REFERENCES "allocation_schedules" ("id", "tenant_id") ON DELETE RESTRICT;
  END IF;
END $$;

--> statement-breakpoint
-- The deferral routing probe (the deferred/prepaid invoice lines — the
-- W-321/W-323 routing scans + the liability/coverage balance reports).
CREATE INDEX IF NOT EXISTS ix_sales_invoice_lines_tenant_deferral
  ON "sales_invoice_lines" ("tenant_id", "deferral_schedule_id")
  WHERE "deferral_schedule_id" IS NOT NULL;

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_supplier_invoice_lines_tenant_prepaid
  ON "supplier_invoice_lines" ("tenant_id", "prepaid_schedule_id")
  WHERE "prepaid_schedule_id" IS NOT NULL;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. RLS — the D-02 tenant-plane law: BOTH new registers are the
--    tenant's own accounting data (the 0200 §2 precedent verbatim:
--    ENABLE + FORCE + apply_tenant_policy + the purge-path guards).
--    The additive columns on the EXISTING registers (recurring_journals
--    + the two invoice-line tables) ride their STANDING policies —
--    never a second policy (the 0264 group_entities precedent). NO
--    platform-plane register this phase, disclosed (D-02).
--> statement-breakpoint
ALTER TABLE "allocation_schedules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "allocation_schedules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"allocation_schedules"');
--> statement-breakpoint
ALTER TABLE "allocation_schedule_lines" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "allocation_schedule_lines" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"allocation_schedule_lines"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'allocation_schedules',
    'allocation_schedule_lines'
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
-- 6. Grants — the standing house discipline (the 0233/0236/0249/0260
--    shape): BOTH registers carry S/I/U (the register's RETIRED and
--    COMPLETED terminals are UPDATEs, never deletes; the grid's
--    PENDING tail is the D-05 amendment surface — the posted rows'
--    slice facts are immutable by the engine law + the posted-shape
--    CHECKs, corrections are REVERSED movements, never edits); NO
--    app-role DELETE anywhere (the D-03 floor); read to erp_readonly +
--    erp_definer.
--> statement-breakpoint
REVOKE ALL ON "allocation_schedules", "allocation_schedule_lines" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "allocation_schedules" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "allocation_schedule_lines" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "allocation_schedules", "allocation_schedule_lines" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "allocation_schedules", "allocation_schedule_lines" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "allocation_schedules" IS 'PHASE-068 (W-319, T-01, D-02/D-04/D-14; CR-44): the periodic-allocation register — the multi-consumer engine (deferred revenue · revenue recognition · prepaid expense · SBP vesting · the grants/provisions time-release), the source-document link, the rule (ratably / milestones / deliverables / straight-line units), the posting account pair (the engine''s own routing — never a direct journal INSERT), and the posted-through exactly-once cursor / سجل التوزيع الدوري: محرك واحد متعدد المستهلكين بوثيقة مصدر وقاعدة توزيع وزوج حسابي الترحيل ومؤشر آخر فترة مرحلة';
--> statement-breakpoint
COMMENT ON TABLE "allocation_schedule_lines" IS 'PHASE-068 (W-319, T-01, D-03/D-05/D-06; CR-44): the allocation period grid — one row per (schedule, period) EVER (the partial unique: the replayed run is the typed rejection), the amount/weight/units + the bilingual milestone/deliverable labels, the PENDING/POSTED/REVERSED ladder with the posted-shape floors (POSTED ⇔ journal + posted_at; a reversal always follows its posting); the POSTED slices are immutable facts — corrections are reversal movements, never edits; the PENDING tail is the future-only amendment surface / شبكة فترات التوزيع: صف واحد لكل فترة، والمبلغ والوزن والمعالم، والمثلث المعلق/المرحّل/المعكوس بقيد وبتاريخ، والتصحيح حركة عكسية لا تعديل';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 267)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
