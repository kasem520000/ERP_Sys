-- PHASE-058 (W-133 — T-01, dated 2026-12-08) ·
-- migration 0186 · THE GOVERNANCE V3.1 REGISTERS (CR-46 — L1-13 ·
-- L1-17 · L1-19; the master plan's D-18 shapes, consolidated into this
-- phase by the v3.1 scope note): the signing-authority matrix (the
-- consolidated role × document type × amount ceiling × currency
-- surface, effective-dated, generalizing the shipped per-doc-type
-- BR-034 approval_policies into one queryable register — "who may sign
-- what up to how much" — with the time-boxed delegation of authority
-- and the check at e-signature time), the board & shareholder
-- resolutions register (the meeting date, the resolution text AR/EN,
-- the effective date, the attachments, the links to the authorized
-- transactions, the append-only amendment history), and the
-- contractual-compliance register (the obligation-level register across
-- contract families with renewal/expiry alerts feeding the
-- notification center).
--
--   §1 signing_authority_rules: the authority matrix — the role key
--     (shape-checked), the document type (the closed catalog the
--     service validates against the ship's document vocabulary), the
--     amount ceiling (numeric 20,4) + the currency, the effective
--     window (effective_from / effective_to — the effective-dated
--     surface), the delegation jsonb (delegator, delegatee, scope,
--     expires_at — the time-boxed delegation, auto-expiring at
--     evaluation), the source_policy_ref (the BR-034 generalization's
--     own link).
--   §2 board_resolutions: the resolutions register — the resolution_no
--     (BRV- shape), the meeting date, the bilingual resolution text,
--     the effective date, the attachments jsonb (the files refs), the
--     authorized_transactions jsonb (the dividends/guarantees/CAPEX/
--     financing links), the amendments jsonb (APPEND-ONLY history — an
--     amendment ADDS its entry, never rewrites).
--   §3 contract_obligations: the obligations register — the contract
--     family (SERVICE | PURCHASING | SUBCONTRACTOR — the 038/048
--     families), the contract ref (polymorphic, the service's typed
--     resolution), the counterparty, the duty, the due/recurrence
--     (jsonb: the one-off due date or the recurrence rule), the penalty
--     exposure, the evidence link, the status ladder, the renewal
--     alerting (next_due_at + last_alert_at — feeding the notification
--     center through the 041 ports).
--
--   THE D-02/D-03 DISCLOSURE: the chain 185 → 186 · ENTITY_CATALOG 434 →
--   437 (THREE tables this slot; the six slots' +17 together: 420 → 437)
--   · the permissions drift 416 unchanged (the FIFTEEN keys land in
--   0187) · ROUTE_PERMISSIONS 1,473 unchanged.
--
--   The matrix READS at the e-signature seam and the workflow amount
--   branching (D-18) — no engine rewrite, no posting-engine touch.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The signing-authority rules (the L1-13 consolidated matrix).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "signing_authority_rules" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "rule_no" text NOT NULL,
  "role_key" text NOT NULL,
  "document_type" text NOT NULL,
  "amount_ceiling" numeric(20, 4),
  "currency" text NOT NULL DEFAULT 'SAR',
  "effective_from" date NOT NULL,
  "effective_to" date,
  -- THE TIME-BOXED DELEGATION (the delegator, the delegatee, the scope,
  -- the expiry — auto-expiring at evaluation; the service drops the
  -- expired entries from the effective resolution).
  "delegation" jsonb,
  "source_policy_ref" text,
  "active" boolean NOT NULL DEFAULT true,
  "notes" text,
  CONSTRAINT pk_signing_authority_rules PRIMARY KEY ("id"),
  CONSTRAINT uq_signing_authority_rules_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_signing_authority_rules_tenant_no UNIQUE ("tenant_id", "rule_no"),
  CONSTRAINT ck_signing_authority_rules_no_shape
    CHECK ("rule_no" ~ '^SA-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_signing_authority_rules_role_shape
    CHECK ("role_key" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_signing_authority_rules_doc_type_shape
    CHECK ("document_type" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_signing_authority_rules_ceiling_floor
    CHECK ("amount_ceiling" IS NULL OR "amount_ceiling" >= 0),
  CONSTRAINT ck_signing_authority_rules_currency_shape
    CHECK ("currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_signing_authority_rules_effective_shape
    CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from"),
  CONSTRAINT ck_signing_authority_rules_delegation_shape
    CHECK ("delegation" IS NULL OR jsonb_typeof("delegation") = 'object'),
  CONSTRAINT ck_signing_authority_rules_policy_ref_length
    CHECK ("source_policy_ref" IS NULL OR length("source_policy_ref") BETWEEN 1 AND 200)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_signing_authority_rules_tenant_active
  ON "signing_authority_rules" ("tenant_id", "active");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_signing_authority_rules_tenant_role_doc
  ON "signing_authority_rules" ("tenant_id", "role_key", "document_type");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The board resolutions (the L1-17 register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "board_resolutions" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "resolution_no" text NOT NULL,
  "meeting_date" date NOT NULL,
  "title" text NOT NULL,
  "title_ar" text,
  "resolution_text" text NOT NULL,
  "resolution_text_ar" text,
  "effective_date" date NOT NULL,
  "status" text NOT NULL DEFAULT 'ADOPTED',
  -- THE ATTACHMENTS (the files refs — the evidence pack).
  "attachments" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- THE AUTHORIZED TRANSACTIONS (the dividends/guarantees/CAPEX/
  -- financing links — the polymorphic refs the service resolves).
  "authorized_transactions" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- THE APPEND-ONLY AMENDMENT HISTORY (an amendment ADDS its entry —
  -- {at, by, text}; never a rewrite).
  "amendments" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "notes" text,
  CONSTRAINT pk_board_resolutions PRIMARY KEY ("id"),
  CONSTRAINT uq_board_resolutions_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_board_resolutions_tenant_no UNIQUE ("tenant_id", "resolution_no"),
  CONSTRAINT ck_board_resolutions_no_shape
    CHECK ("resolution_no" ~ '^BRV-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_board_resolutions_title_length
    CHECK (length("title") BETWEEN 1 AND 300),
  CONSTRAINT ck_board_resolutions_text_length
    CHECK (length("resolution_text") BETWEEN 1 AND 20000),
  CONSTRAINT ck_board_resolutions_status_values
    CHECK ("status" IN ('DRAFT', 'ADOPTED', 'RESIDED')),
  CONSTRAINT ck_board_resolutions_effective_shape
    CHECK ("effective_date" >= "meeting_date"),
  CONSTRAINT ck_board_resolutions_json_shapes
    CHECK (
      jsonb_typeof("attachments") = 'array'
      AND jsonb_typeof("authorized_transactions") = 'array'
      AND jsonb_typeof("amendments") = 'array'
    )
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_board_resolutions_tenant_meeting
  ON "board_resolutions" ("tenant_id", "meeting_date");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The contract obligations (the L1-19 register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "contract_obligations" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "obligation_no" text NOT NULL,
  "contract_family" text NOT NULL,
  "contract_ref" uuid NOT NULL,
  "counterparty_ref" uuid NOT NULL,
  "duty" text NOT NULL,
  "duty_ar" text,
  -- THE DUE/RECURRENCE (jsonb: {kind: ONE_OFF, due: date} | {kind:
  -- RECURRING, rule: cron/period, next: date} — the closed shape is the
  -- service's own validation).
  "due_rule" jsonb NOT NULL,
  "penalty_exposure" numeric(20, 4),
  "penalty_currency" text,
  "evidence_ref" text,
  "status" text NOT NULL DEFAULT 'ACTIVE',
  "next_due_at" date,
  "last_alert_at" timestamptz,
  "notes" text,
  CONSTRAINT pk_contract_obligations PRIMARY KEY ("id"),
  CONSTRAINT uq_contract_obligations_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_contract_obligations_tenant_no UNIQUE ("tenant_id", "obligation_no"),
  CONSTRAINT ck_contract_obligations_no_shape
    CHECK ("obligation_no" ~ '^CO-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_contract_obligations_family_values
    CHECK ("contract_family" IN ('SERVICE', 'PURCHASING', 'SUBCONTRACTOR')),
  CONSTRAINT ck_contract_obligations_duty_length
    CHECK (length("duty") BETWEEN 1 AND 1000),
  CONSTRAINT ck_contract_obligations_penalty_shape
    CHECK (
      ("penalty_exposure" IS NULL AND "penalty_currency" IS NULL)
      OR ("penalty_exposure" IS NOT NULL AND "penalty_currency" IS NOT NULL)
    ),
  CONSTRAINT ck_contract_obligations_penalty_floor
    CHECK ("penalty_exposure" IS NULL OR "penalty_exposure" >= 0),
  CONSTRAINT ck_contract_obligations_currency_shape
    CHECK ("penalty_currency" IS NULL OR "penalty_currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_contract_obligations_status_values
    CHECK ("status" IN ('ACTIVE', 'FULFILLED', 'BREACHED', 'TERMINATED', 'EXPIRED')),
  CONSTRAINT ck_contract_obligations_due_shape
    CHECK (jsonb_typeof("due_rule") = 'object'),
  CONSTRAINT ck_contract_obligations_evidence_length
    CHECK ("evidence_ref" IS NULL OR length("evidence_ref") BETWEEN 1 AND 500)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_contract_obligations_tenant_status
  ON "contract_obligations" ("tenant_id", "status");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_contract_obligations_tenant_due
  ON "contract_obligations" ("tenant_id", "next_due_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. RLS — the A1–A10 family over all three tables.
--> statement-breakpoint
ALTER TABLE "signing_authority_rules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "signing_authority_rules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"signing_authority_rules"');
--> statement-breakpoint
ALTER TABLE "board_resolutions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "board_resolutions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"board_resolutions"');
--> statement-breakpoint
ALTER TABLE "contract_obligations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "contract_obligations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"contract_obligations"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'signing_authority_rules', 'board_resolutions', 'contract_obligations'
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
-- 5. Grants — the governance-register discipline: the authority rules
--    and the obligations are the tenant's own authored configuration
--    (DELETE granted — authored content, the honest removal; the
--    resolutions are LEGAL EVIDENCE — UPDATE to amend append-only,
--    never DELETE).
--> statement-breakpoint
REVOKE ALL ON "signing_authority_rules" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "signing_authority_rules" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "signing_authority_rules" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "signing_authority_rules" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "board_resolutions" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "board_resolutions" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "board_resolutions" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "board_resolutions" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "contract_obligations" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "contract_obligations" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "contract_obligations" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "contract_obligations" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "signing_authority_rules" IS 'PHASE-058 (W-133, T-01, CR-28 · CR-46 L1-13): the consolidated signing-authority matrix — role × document type × amount ceiling × currency, effective-dated, with the time-boxed delegation of authority; generalizes the shipped BR-034 approval_policies; checked at e-signature time / مصفوفة صلاحيات التوقيع الموحدة: الدور ونوع المستند والسقف والعملة مع التفويض المؤقت';

--> statement-breakpoint
COMMENT ON TABLE "board_resolutions" IS 'PHASE-058 (W-133, T-01, CR-28 · CR-46 L1-17): the board & shareholder resolutions register — the meeting date, the bilingual resolution text, the effective date, the attachments, the authorized-transaction links, the append-only amendment history / سجل قرارات مجلس الإدارة والمساهمين: النص ثنائي اللغة والمرفقات والمعاملات المصرح بها والتعديلات الإضافية فقط';

--> statement-breakpoint
COMMENT ON TABLE "contract_obligations" IS 'PHASE-058 (W-133, T-01, CR-28 · CR-46 L1-19): the contractual-compliance register — the obligation-level register across contract families with renewal/expiry alerts feeding the notification center / سجل الامتثال التعاقدي: الالتزامات عبر عائلات العقود مع تنبيهات التجديد والانتهاء';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 186)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
