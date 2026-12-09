-- PHASE-059 (W-153 — T-01, dated 2026-12-09) ·
-- migration 0193 · THE PUBLIC TRUST SURFACES (CR-29 — the Platform
-- Operations & Trust foundation's second slot; the master plan's
-- D-10/D-11/D-12 shapes): the customer-support ticket register + its
-- append-only message ledger, the public status components + the
-- incidents feed (TB-24/TB-25), and the public bilingual knowledge base
-- (TB-27) — the FIVE platform-scoped registers behind /status, /support
-- and /kb.
--
--   PLATFORM-SCOPE RLS MODEL (the CR-36 e law — documented and attacked):
--     these tables carry NO tenant_id — they are the PLATFORM's own
--     registers (the `tenants`/`plans` class). RLS: ENABLE + FORCE with
--     the platform-scope GUC as the ONLY policy axis — the console
--     (platform.* permission keys on the platform_admin role) reads and
--     writes through the platform GUC; the PUBLIC pages read through
--     SECURITY DEFINER projections (the 0188 precedent — the pre-session
--     public-resolution functions land as their own dated in-flight slot
--     WITH the service wave, never here); NO tenant GUC ever opens these
--     tables (the platform-scope attack tests prove the tenant GUC reads
--     0 rows — the cross-tenant/internal-data leak the phase doc's §6 #6
--     forbids).
--
--   §1 support_tickets: the public ticket register — the requester is a
--     PERSON (email + name), never a session; the tenant reference is
--     optional context (the tenant axis nullable — a ticket may predate a
--     tenant or concern the platform itself); the category vocabulary
--     (BILLING | TECHNICAL | ACCOUNT | FEATURE_REQUEST | DATA | OTHER),
--     the priority (LOW | NORMAL | HIGH | URGENT), the status ladder
--     NEW → OPEN → IN_PROGRESS → RESOLVED | CLOSED | SPAM with the shape
--     floors (RESOLVED ⇒ resolved_at; CLOSED ⇒ resolved_at + closed_at —
--     a closed ticket answered first), the spam axis (the moderation
--     floor — a human marks SPAM, never an auto-drop), the assignment
--     (assigned_to → platform users), the threading stamps (last_reply_at
--     + first_response_at — the SLA evidence), the submission evidence
--     (ip + the challenge verdict stamp — the in-house signed-challenge
--     discipline, D-11).
--   §2 support_ticket_messages: the APPEND-ONLY threading ledger (the
--     055 delivery-ledger class: INSERT + SELECT only, NO UPDATE, NO
--     DELETE grant to erp_app, ever) — the sender discriminator
--     (REQUESTER | AGENT), the agent's platform-user stamp, the body, the
--     attachment evidence (jsonb — the files substrate's own handles),
--     the ip/ua evidence per message.
--   §3 status_components: the uptime component register — the key
--     (GLOBALLY unique — 'api', 'web', 'sync', 'postgres', …), the
--     bilingual name/description, the status vocabulary (OPERATIONAL |
--     DEGRADED | PARTIAL_OUTAGE | OUTAGE | MAINTENANCE), the SLA
--     publication columns (sla_target_pct + the 90-day measured
--     uptime_90d — the honest axis: the measured value is the recorded
--     evidence, never a promise), the sort order + the visibility flag.
--   §4 status_incidents: the incidents feed register — the component
--     link, the severity (MINOR | MAJOR | CRITICAL), the status ladder
--     INVESTIGATING → IDENTIFIED → MONITORING → RESOLVED with the shape
--     floor (RESOLVED ⇒ resolved_at ≥ started_at), the bilingual
--     title/impact/resolution, the append-with-stamp updates timeline
--     (updates jsonb — every entry carries its own at/by stamps; the
--     operator console APPENDS entries, the ledger audit_events carries
--     the trail), the public-visibility flag (an internal incident may
--     stay dark — the honest publication is a choice, disclosed).
--   §5 kb_articles: the public bilingual knowledge base — the slug
--     (GLOBALLY unique, the URL's own anchor), the bilingual pair law
--     (title/body + title_ar/body_ar; PUBLISHED requires BOTH — a public
--     article is fully bilingual, the Arabic-first floor), the status
--     ladder DRAFT → PUBLISHED → ARCHIVED with the shape floor
--     (PUBLISHED ⇒ published_at + the bilingual pair), the category +
--     tags, the authorship (platform users), the helpfulness axis
--     (helpful_count — the reader's own vote, incremented through the
--     service, never fabricated), the view counter.
--
--   THE D-01 DISCLOSURE: the chain 192 → 193 · ENTITY_CATALOG 439 → 444
--   (FIVE tables this slot; the four slots' +10 together: 437 → 447) ·
--   the permissions drift 431 unchanged (the TEN platform.* keys land in
--   0195) · ROUTE_PERMISSIONS 1,562 unchanged (keys-seed-first) ·
--   PUBLIC_ROUTES 22 unchanged (the public routes land WITH the service
--   waves + their definer slots — the same-increment law).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The support tickets (the public register — a requester is a person).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "support_tickets" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "ticket_no" text NOT NULL,
  "requester_email" text NOT NULL,
  "requester_name" text NOT NULL,
  "tenant_id" uuid REFERENCES "tenants" ("id") ON DELETE SET NULL,
  "category" text NOT NULL DEFAULT 'OTHER',
  "priority" text NOT NULL DEFAULT 'NORMAL',
  "status" text NOT NULL DEFAULT 'NEW',
  "subject" text NOT NULL,
  "assigned_to" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "submitted_ip" text,
  "challenge_verdict" text NOT NULL DEFAULT 'PASSED',
  "locale" text NOT NULL DEFAULT 'ar',
  "first_response_at" timestamptz,
  "last_reply_at" timestamptz,
  "resolved_at" timestamptz,
  "closed_at" timestamptz,
  CONSTRAINT pk_support_tickets PRIMARY KEY ("id"),
  CONSTRAINT uq_support_tickets_no UNIQUE ("ticket_no"),
  CONSTRAINT ck_support_tickets_no_shape
    CHECK ("ticket_no" ~ '^TCK-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_support_tickets_email_shape
    CHECK ("requester_email" ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  CONSTRAINT ck_support_tickets_category_values
    CHECK ("category" IN ('BILLING', 'TECHNICAL', 'ACCOUNT', 'FEATURE_REQUEST', 'DATA', 'OTHER')),
  CONSTRAINT ck_support_tickets_priority_values
    CHECK ("priority" IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
  CONSTRAINT ck_support_tickets_status_values
    CHECK ("status" IN ('NEW', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'SPAM')),
  CONSTRAINT ck_support_tickets_resolved_shape
    CHECK ("status" <> 'RESOLVED' OR "resolved_at" IS NOT NULL),
  CONSTRAINT ck_support_tickets_closed_shape
    CHECK ("status" <> 'CLOSED' OR ("resolved_at" IS NOT NULL AND "closed_at" IS NOT NULL)),
  CONSTRAINT ck_support_tickets_subject_length
    CHECK (length("subject") BETWEEN 3 AND 200),
  CONSTRAINT ck_support_tickets_name_length
    CHECK (length("requester_name") BETWEEN 1 AND 120),
  CONSTRAINT ck_support_tickets_challenge_values
    CHECK ("challenge_verdict" IN ('PASSED', 'RATE_LIMITED', 'REJECTED')),
  CONSTRAINT ck_support_tickets_locale_values
    CHECK ("locale" IN ('ar', 'en'))
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_support_tickets_status_created
  ON "support_tickets" ("status", "created_at");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_support_tickets_requester
  ON "support_tickets" ("requester_email", "created_at");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_support_tickets_assigned
  ON "support_tickets" ("assigned_to", "status");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The support ticket messages (APPEND-ONLY — the delivery-ledger class).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "support_ticket_messages" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "ticket_id" uuid NOT NULL REFERENCES "support_tickets" ("id") ON DELETE RESTRICT,
  "sender" text NOT NULL,
  "platform_user_id" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "body" text NOT NULL,
  "attachments" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "via_email" boolean NOT NULL DEFAULT false,
  "sender_ip" text,
  "user_agent" text,
  CONSTRAINT pk_support_ticket_messages PRIMARY KEY ("id"),
  CONSTRAINT ck_support_ticket_messages_sender_values
    CHECK ("sender" IN ('REQUESTER', 'AGENT')),
  CONSTRAINT ck_support_ticket_messages_agent_law
    CHECK ("sender" <> 'AGENT' OR "platform_user_id" IS NOT NULL),
  CONSTRAINT ck_support_ticket_messages_body_length
    CHECK (length("body") BETWEEN 1 AND 10000),
  CONSTRAINT ck_support_ticket_messages_attachments_shape
    CHECK (jsonb_typeof("attachments") = 'array')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_support_ticket_messages_ticket
  ON "support_ticket_messages" ("ticket_id", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The status components (the uptime + SLA publication register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "status_components" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "key" text NOT NULL,
  "name" text NOT NULL,
  "name_ar" text NOT NULL,
  "description" text,
  "description_ar" text,
  "status" text NOT NULL DEFAULT 'OPERATIONAL',
  "sla_target_pct" numeric(5, 2),
  "uptime_90d" numeric(5, 2),
  "show_publicly" boolean NOT NULL DEFAULT true,
  "sort_order" integer NOT NULL DEFAULT 0,
  CONSTRAINT pk_status_components PRIMARY KEY ("id"),
  CONSTRAINT uq_status_components_key UNIQUE ("key"),
  CONSTRAINT ck_status_components_key_shape
    CHECK ("key" ~ '^[a-z0-9_-]{2,40}$'),
  CONSTRAINT ck_status_components_status_values
    CHECK ("status" IN ('OPERATIONAL', 'DEGRADED', 'PARTIAL_OUTAGE', 'OUTAGE', 'MAINTENANCE')),
  CONSTRAINT ck_status_components_sla_floor
    CHECK ("sla_target_pct" IS NULL OR ("sla_target_pct" > 0 AND "sla_target_pct" <= 100)),
  CONSTRAINT ck_status_components_uptime_floor
    CHECK ("uptime_90d" IS NULL OR ("uptime_90d" >= 0 AND "uptime_90d" <= 100)),
  CONSTRAINT ck_status_components_name_length
    CHECK (length("name") BETWEEN 1 AND 80)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_status_components_public_order
  ON "status_components" ("show_publicly", "sort_order");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. The status incidents (the public feed register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "status_incidents" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "incident_no" text NOT NULL,
  "component_id" uuid NOT NULL REFERENCES "status_components" ("id") ON DELETE RESTRICT,
  "severity" text NOT NULL DEFAULT 'MINOR',
  "status" text NOT NULL DEFAULT 'INVESTIGATING',
  "title" text NOT NULL,
  "title_ar" text,
  "impact" text,
  "impact_ar" text,
  "resolution_note" text,
  "resolution_note_ar" text,
  "updates" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "started_at" timestamptz NOT NULL,
  "resolved_at" timestamptz,
  "show_publicly" boolean NOT NULL DEFAULT true,
  CONSTRAINT pk_status_incidents PRIMARY KEY ("id"),
  CONSTRAINT uq_status_incidents_no UNIQUE ("incident_no"),
  CONSTRAINT ck_status_incidents_no_shape
    CHECK ("incident_no" ~ '^INC-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_status_incidents_severity_values
    CHECK ("severity" IN ('MINOR', 'MAJOR', 'CRITICAL')),
  CONSTRAINT ck_status_incidents_status_values
    CHECK ("status" IN ('INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED')),
  CONSTRAINT ck_status_incidents_resolved_shape
    CHECK ("status" <> 'RESOLVED' OR ("resolved_at" IS NOT NULL AND "resolved_at" >= "started_at")),
  CONSTRAINT ck_status_incidents_title_length
    CHECK (length("title") BETWEEN 3 AND 200),
  CONSTRAINT ck_status_incidents_updates_shape
    CHECK (jsonb_typeof("updates") = 'array')
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_status_incidents_public_feed
  ON "status_incidents" ("show_publicly", "started_at");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_status_incidents_component
  ON "status_incidents" ("component_id", "started_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 5. The knowledge base articles (the public bilingual register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "kb_articles" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "slug" text NOT NULL,
  "title" text NOT NULL,
  "title_ar" text NOT NULL,
  "body" text NOT NULL,
  "body_ar" text NOT NULL,
  "category" text NOT NULL DEFAULT 'GENERAL',
  "tags" text[] NOT NULL DEFAULT '{}',
  "status" text NOT NULL DEFAULT 'DRAFT',
  "author_id" uuid REFERENCES "users" ("id") ON DELETE SET NULL,
  "published_at" timestamptz,
  "archived_at" timestamptz,
  "helpful_count" integer NOT NULL DEFAULT 0,
  "view_count" integer NOT NULL DEFAULT 0,
  CONSTRAINT pk_kb_articles PRIMARY KEY ("id"),
  CONSTRAINT uq_kb_articles_slug UNIQUE ("slug"),
  CONSTRAINT ck_kb_articles_slug_shape
    CHECK ("slug" ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT ck_kb_articles_status_values
    CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  CONSTRAINT ck_kb_articles_published_shape
    CHECK ("status" <> 'PUBLISHED' OR ("published_at" IS NOT NULL AND "title_ar" IS NOT NULL AND "body_ar" IS NOT NULL)),
  CONSTRAINT ck_kb_articles_archived_shape
    CHECK ("status" <> 'ARCHIVED' OR "archived_at" IS NOT NULL),
  CONSTRAINT ck_kb_articles_title_length
    CHECK (length("title") BETWEEN 3 AND 200),
  CONSTRAINT ck_kb_articles_body_length
    CHECK (length("body") BETWEEN 10 AND 100000),
  CONSTRAINT ck_kb_articles_helpful_floor
    CHECK ("helpful_count" >= 0),
  CONSTRAINT ck_kb_articles_view_floor
    CHECK ("view_count" >= 0)
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_kb_articles_public_feed
  ON "kb_articles" ("status", "category");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 6. RLS — the PLATFORM-SCOPE model (the CR-36 e law): the platform GUC
--    is the ONLY policy axis; no tenant GUC ever opens these tables; the
--    public reads ride the SECURITY DEFINER projections (their own dated
--    in-flight slot WITH the service wave, the 0188 precedent).
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'support_tickets', 'support_ticket_messages', 'status_components',
    'status_incidents', 'kb_articles'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS platform_scope_only ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY platform_scope_only ON public.%I TO erp_app, erp_readonly '
        || 'USING (erp.platform_scope_active()) WITH CHECK (erp.platform_scope_active())', t);
  END LOOP;
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 7. Grants — the evidence discipline: the ticket register UPDATEs to
--    progress (never DELETE — the record survives); the message ledger is
--    APPEND-ONLY (INSERT + SELECT, the 055 delivery-ledger class); the
--    status/KB registers carry the console's S/I/U (the DRAFT → PUBLISHED
--    ladder is an UPDATE, the archive is the honest terminal, never a
--    DELETE).
--> statement-breakpoint
REVOKE ALL ON "support_tickets" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "support_tickets" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "support_tickets" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "support_tickets" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "support_ticket_messages" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "support_ticket_messages" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "support_ticket_messages" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT, INSERT ON "support_ticket_messages" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "status_components" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "status_components" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "status_components" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "status_components" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "status_incidents" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "status_incidents" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "status_incidents" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "status_incidents" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "kb_articles" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "kb_articles" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "kb_articles" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "kb_articles" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "support_tickets" IS 'PHASE-059 (W-153, T-01, CR-29): the public support-ticket register — a requester is a person (email), the tenant link optional context, the moderation floor SPAM by human act, the assignment + SLA stamps; platform-scoped (the platform GUC the only axis; public submission through the service) / سجل تذاكر الدعم العام: الطالب شخص والربط بالمستأجر سياقي مع سلم حالات وأدلة استجابة';

--> statement-breakpoint
COMMENT ON TABLE "support_ticket_messages" IS 'PHASE-059 (W-153, T-01, CR-29): the append-only support-thread ledger — INSERT + SELECT only, the 055 delivery-ledger class; the sender discriminator REQUESTER | AGENT with the agent platform-user stamp / سجل رسائل التذاكر الإضافي فقط مع تمييز المرسل';

--> statement-breakpoint
COMMENT ON TABLE "status_components" IS 'PHASE-059 (W-153, T-01, CR-29): the public status components — the uptime vocabulary, the SLA publication columns (the target + the MEASURED 90-day uptime — the honest axis, recorded evidence never a promise) / مكوّنات حالة المنصة مع أهداف الخدمة وقياس التشغيل الموثق';

--> statement-breakpoint
COMMENT ON TABLE "status_incidents" IS 'PHASE-059 (W-153, T-01, CR-29): the public incidents feed — the component link, the severity, the INVESTIGATING → RESOLVED ladder with the shape floor, the append-with-stamp updates timeline, the public-visibility choice disclosed / سجل الحوادث العام مع سلم الحالات والتحديثات الموثقة بالطوابع';

--> statement-breakpoint
COMMENT ON TABLE "kb_articles" IS 'PHASE-059 (W-153, T-01, CR-29): the public bilingual knowledge base — the bilingual pair law (PUBLISHED requires the full AR/EN pair), the slug anchor, the DRAFT → PUBLISHED → ARCHIVED ladder, the helpfulness axis / قاعدة المعرفة العامة الثنائية: النشر يستلزم الزوج الكامل مع سلم الحالات';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 193)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
