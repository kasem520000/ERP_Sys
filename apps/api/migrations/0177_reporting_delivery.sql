-- PHASE-057 (W-117 — T-02, dated 2026-12-07) ·
-- migration 0177 · THE REPORTING-DELIVERY TABLES (CR-27 — the F-7 closure's
-- own substrate; the master plan's D-06/D-07/D-05 shapes): the scheduled
-- delivery engine's two registers + the run-ledger extension + the two
-- ADDITIVE vocabulary widenings (the 0172 lesson's own law: every
-- re-expression is the FULL UNION, never a narrowing).
--
--   §1 report_schedules: the scheduled-delivery register — the cron
--     expression (5-field shape; validated by cron-parser at the service)
--     + the IANA timezone (UTC default, documented honestly), the channel
--     set (EMAIL/WHATSAPP — the 041 hub's channels the phase names; the
--     per-channel capability flags ride the register), the recipients
--     (platform user ids, resolved at dispatch — their email/phone read
--     from identity), the frozen parameter snapshot, the format ladder,
--     the next_run_at (the sweep's own due axis), the honest last-status
--     record. THE ATTACHMENT HONESTY (the phase doc §7's own mitigation):
--     the 041 outbox is text/plain single-part — the delivery body carries
--     the signed artifact URL + the summary; the fallback is RECORDED in
--     the delivery log (the capability flags on the register).
--   §2 report_alerts: the alert register — the dataset/measure ref + the
--     frozen filters + the operator ladder + the threshold + the channel
--     set + the recipients + the dedupe window (minutes; a breach inside
--     the window NEVER re-fires — the acceptance #3 law) + the honest
--     last_fired_at.
--   §3 THE report_runs EXTENSION (additive-only — the table is EXTENDED,
--     never new): the schedule linkage (schedule_id — the composite FK;
--     a scheduled run is linked to its schedule) + the delivery jsonb
--     (the artifact record + the per-recipient dispatch status — the
--     F-7 closure's own evidence ledger). The existing columns, checks,
--     and the (tenant, report_key, params_hash) idempotency unique are
--     NEVER touched.
--   §4 THE OUTBOX source_type WIDENING (the 0170/0174 precedent — the
--     ADDITIVE full-union re-expression): + 'REPORT_SCHEDULE' +
--     'REPORT_ALERT' — the union grows 8 → 10 members.
--   §5 THE NOTIFICATIONS category WIDENING (the 0118/0123/0131/0143/0155
--     precedent — the additive full-union re-expression, BOTH domains):
--     + 'analytics' — the union grows 22 → 23 members (the report alerts'
--     inbox records; the cmms-schema standing proof's enumeration updates
--     in THIS same increment — the new member goes RED there first,
--     named, then the enumeration carries it).
--
--   THE D-02 DISCLOSURE: the chain 176 → 177 · ENTITY_CATALOG 416 → 418
--   (TWO tables this slot; the four slots' +8 together: 412 → 420) ·
--   the permissions drift 410 unchanged (the keys land in 0179) ·
--   ROUTE_PERMISSIONS 1,428 unchanged (keys-seed-first).
--
--   Reporting surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   057 row carries NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The report schedules (the F-7 closure's own register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_schedules" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "schedule_no" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  "definition_id" uuid NOT NULL,
  -- THE CRON AXIS (5-field shape floor; the semantics validated by
  -- cron-parser at the service — a malformed expression is refused there,
  -- never stored).
  "cron_expr" text NOT NULL,
  -- THE TIMEZONE (IANA shape; UTC the honest default — the standing
  -- sweeps' own convention, documented in ANALYTICS_DATASETS.md's delivery
  -- contract).
  "timezone" text NOT NULL DEFAULT 'UTC',
  -- THE CHANNEL SET (the 041 hub's delivery channels the phase names —
  -- EMAIL/WHATSAPP; the per-channel capability flags: email_body_url +
  -- whatsapp_body_url — the attachment honesty's own register).
  "channels" text[] NOT NULL,
  "email_body_url" boolean NOT NULL DEFAULT true,
  "whatsapp_body_url" boolean NOT NULL DEFAULT true,
  -- THE RECIPIENTS (platform user ids — resolved at dispatch; the
  -- email/WhatsApp addresses read from identity, never stored here).
  "recipients" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- THE FROZEN PARAMETER SNAPSHOT (the parameters the scheduled run
  -- executes with — the acceptance #2's own snapshot law).
  "param_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "format" text NOT NULL DEFAULT 'csv',
  "locale" text NOT NULL DEFAULT 'ar',
  "active" boolean NOT NULL DEFAULT true,
  "next_run_at" timestamptz NOT NULL,
  "last_run_at" timestamptz,
  "last_status" text,
  "last_error" text,
  CONSTRAINT pk_report_schedules PRIMARY KEY ("id"),
  CONSTRAINT uq_report_schedules_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_report_schedules_tenant_no UNIQUE ("tenant_id", "schedule_no"),
  CONSTRAINT ck_report_schedules_no_shape
    CHECK ("schedule_no" ~ '^SC-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_report_schedules_name_length
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_report_schedules_cron_shape
    CHECK ("cron_expr" ~ '^([0-9*/,-]+ ){4}[0-9*/,-]+$'
           AND length("cron_expr") BETWEEN 9 AND 120),
  CONSTRAINT ck_report_schedules_timezone_shape
    CHECK ("timezone" ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}$'),
  CONSTRAINT ck_report_schedules_channels_set
    CHECK (array_length("channels", 1) >= 1
           AND "channels" <@ ARRAY['EMAIL', 'WHATSAPP']::text[]),
  CONSTRAINT ck_report_schedules_recipients_shape
    CHECK (jsonb_typeof("recipients") = 'array'),
  CONSTRAINT ck_report_schedules_param_shape
    CHECK (jsonb_typeof("param_snapshot") = 'object'),
  CONSTRAINT ck_report_schedules_format_values
    CHECK ("format" IN ('csv', 'xlsx', 'pdf')),
  CONSTRAINT ck_report_schedules_locale_values
    CHECK ("locale" IN ('ar', 'en')),
  CONSTRAINT ck_report_schedules_last_status_values
    CHECK ("last_status" IS NULL OR "last_status" IN ('OK', 'FAILED', 'SKIPPED')),
  CONSTRAINT ck_report_schedules_last_run_shape
    CHECK ("last_run_at" IS NULL OR "last_run_at" >= "created_at"),
  CONSTRAINT fk_report_schedules_definition
    FOREIGN KEY ("definition_id", "tenant_id")
    REFERENCES "report_definitions" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_report_schedules_due
  ON "report_schedules" ("active", "next_run_at");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_report_schedules_tenant_definition
  ON "report_schedules" ("tenant_id", "definition_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The report alerts (the threshold-breach register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_alerts" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "updated_by" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "alert_no" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text,
  -- THE DATASET/MEASURE REF (shape-checked; the closed-catalog membership
  -- validated at the service against the DATASETS registry).
  "dataset_id" text NOT NULL,
  "measure_id" text NOT NULL,
  "filters" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "operator" text NOT NULL,
  "threshold" numeric(20,4) NOT NULL,
  -- THE CHANNEL SET (in-app rides the notification center's inbox — the
  -- 'analytics' category; email/WhatsApp ride the 041 ports through the
  -- preference-aware dispatcher).
  "channels" text[] NOT NULL,
  "recipients" jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- THE DEDUPE WINDOW (minutes — a breach inside the window NEVER re-fires;
  -- the acceptance #3 law) + the honest last_fired_at (written on fire
  -- only — never a fabricated heartbeat).
  "dedupe_window_minutes" integer NOT NULL DEFAULT 240,
  "active" boolean NOT NULL DEFAULT true,
  "last_fired_at" timestamptz,
  "last_value" numeric(20,4),
  CONSTRAINT pk_report_alerts PRIMARY KEY ("id"),
  CONSTRAINT uq_report_alerts_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_report_alerts_tenant_no UNIQUE ("tenant_id", "alert_no"),
  CONSTRAINT ck_report_alerts_no_shape
    CHECK ("alert_no" ~ '^RA-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_report_alerts_name_length
    CHECK (length("name") BETWEEN 1 AND 200),
  CONSTRAINT ck_report_alerts_dataset_shape
    CHECK ("dataset_id" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_report_alerts_measure_shape
    CHECK ("measure_id" ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT ck_report_alerts_filters_shape
    CHECK (jsonb_typeof("filters") = 'object'),
  CONSTRAINT ck_report_alerts_operator_values
    CHECK ("operator" IN ('gt', 'gte', 'lt', 'lte')),
  CONSTRAINT ck_report_alerts_channels_set
    CHECK (array_length("channels", 1) >= 1
           AND "channels" <@ ARRAY['IN_APP', 'EMAIL', 'WHATSAPP']::text[]),
  CONSTRAINT ck_report_alerts_recipients_shape
    CHECK (jsonb_typeof("recipients") = 'array'),
  CONSTRAINT ck_report_alerts_dedupe_window
    CHECK ("dedupe_window_minutes" BETWEEN 1 AND 10080),
  CONSTRAINT ck_report_alerts_fired_shape
    CHECK ("last_fired_at" IS NULL OR "last_fired_at" >= "created_at")
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_report_alerts_due
  ON "report_alerts" ("active");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. THE report_runs EXTENSION (additive-only — the table is EXTENDED,
--    never new; the existing lifecycle/checks/idempotency unique untouched).
--> statement-breakpoint
ALTER TABLE "report_runs"
  ADD COLUMN IF NOT EXISTS "schedule_id" uuid;
--> statement-breakpoint
ALTER TABLE "report_runs"
  ADD COLUMN IF NOT EXISTS "delivery" jsonb;
--> statement-breakpoint
ALTER TABLE "report_runs"
  ADD CONSTRAINT fk_report_runs_schedule
  FOREIGN KEY ("schedule_id", "tenant_id")
  REFERENCES "report_schedules" ("id", "tenant_id") ON DELETE SET NULL;
--> statement-breakpoint
COMMENT ON COLUMN "report_runs"."schedule_id" IS 'PHASE-057 (W-117, 0177): the scheduled run''s linkage — the report_runs row a schedule fires is linked to its schedule (the acceptance #2 law)';
--> statement-breakpoint
COMMENT ON COLUMN "report_runs"."delivery" IS 'PHASE-057 (W-117, 0177): the delivery record — the artifact (format, key, sha256, bytes) + the per-recipient dispatch status (userId, channel, outboundId, status, sentAt, error?) — the F-7 closure''s own evidence ledger';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. THE OUTBOX source_type WIDENING (the 0174 precedent — the ADDITIVE
--    full-union re-expression: 8 → 10 members; never a narrowing, the
--    0172 lesson's own law).
--> statement-breakpoint
ALTER TABLE "outbound_messages" DROP CONSTRAINT "ck_outbound_messages_source_type";
--> statement-breakpoint
ALTER TABLE "outbound_messages" ADD CONSTRAINT "ck_outbound_messages_source_type" CHECK (
  "source_type" IS NULL
  OR "source_type" IN (
    'DUNNING_LETTER', 'DIGEST', 'NUDGE', 'MANUAL', 'CALENDAR',
    'NOTIFICATION', 'PAYMENT_LINK', 'CARRIER_SHIPMENT',
    'REPORT_SCHEDULE', 'REPORT_ALERT'
  )
);

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. THE NOTIFICATIONS category WIDENING (the 0143/0155 precedent — the
--    additive full-union re-expression, BOTH domains: 22 → 23 members;
--    the union is every member every migration has EVER defined — the
--    cmms-schema standing proof's enumeration updates in THIS same
--    increment: the new member 'analytics' goes RED there first, named,
--    then the enumeration carries it).
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS ck_notifications_category_values;
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT ck_notifications_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax', 'analytics'
  ));
--> statement-breakpoint
ALTER TABLE "notification_prefs" DROP CONSTRAINT IF EXISTS ck_notification_prefs_category_values;
--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD CONSTRAINT ck_notification_prefs_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax', 'analytics'
  ));

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 6. RLS — the A1–A10 family over both new tables.
--> statement-breakpoint
ALTER TABLE "report_schedules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "report_schedules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"report_schedules"');
--> statement-breakpoint
ALTER TABLE "report_alerts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "report_alerts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"report_alerts"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'report_schedules', 'report_alerts'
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
-- 7. Grants — the schedules/alerts are authored content (DELETE granted —
--    the schedules' dependents RESTRICT the definitions' delete); the
--    runs ledger keeps its append-mostly discipline (no DELETE — the
--    existing grant untouched; the extension rides the same grant).
--> statement-breakpoint
REVOKE ALL ON "report_schedules" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "report_schedules" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "report_schedules" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "report_schedules" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "report_alerts" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "report_alerts" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "report_alerts" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "report_alerts" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "report_schedules" IS 'PHASE-057 (W-117, T-02, CR-27 — the F-7 closure''s substrate): the scheduled report delivery — cron + timezone + the 041 channel set + the frozen parameter snapshot + the due axis; the delivery evidence rides report_runs.delivery / جدولة تسليم التقارير: كرون وقناة التسليم ولقطة المعاملات — إغلاق F-7 ببرمجية حقيقية';

--> statement-breakpoint
COMMENT ON TABLE "report_alerts" IS 'PHASE-057 (W-117, T-02, CR-27): the report alerts — the dataset/measure threshold conditions with the dedupe windows and the multi-channel dispatch / تنبيهات التقارير: شروط العتبات على مقاييس مجموعات البيانات مع نوافذ منع التكرار والإرسال متعدد القنوات';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 177)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
