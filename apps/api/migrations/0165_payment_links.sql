-- PHASE-056 (W-97 — T-01, dated 2026-12-06) ·
-- migration 0165 · THE PAYMENT LINKS + THE PROVIDER-EVENT LEDGER (IN-03,
-- N-03, IN-02; INV-041's own substrate): the invoice → secure hosted link →
-- checkout → webhook reconcile → receipt posting rail's two registers —
-- the link lifecycle (ISSUED → PAID | EXPIRED | CANCELLED; D-09's shape:
-- the link token carries its OWN random secret, never a guessable
-- sequence, GLOBALLY unique — one presented token resolves to exactly one
-- row; the hosted-checkout URL is the provider's page, the PCI scope
-- stays out — no card data ever stored, logged, or transited) and the
-- idempotent provider-event ingestion ledger (D-07 — INV-041's floor:
-- EVERY provider callback recorded by (provider_id, provider_event_id)
-- UNIQUE BEFORE processing; a re-delivery hits the unique and re-reads
-- the recorded outcome — never double-post; the replay tests prove the
-- duplicate inert at W-101).
--
--   §1 payment_links: the link register — the link_no (PL- shape, unique
--     per tenant), the invoice axis (the composite FK → sales_invoices;
--     a link NEVER posts by itself — the PAID state is the provider
--     event's reflection, the receipt posts through the EXISTING treasury
--     receipt service at the event's processing seam, D-08), the
--     provider axis (the adapter set closed at the service: moyasar the
--     production candidate + hyperpay/tap/paytabs sandboxed + the
--     harness sandbox — the DB floor admits exactly the port's ids), the
--     provider_ref (the provider's own payment id at link creation), the
--     hosted URL (https CHECK), the link token (64-hex, GLOBALLY
--     unique), the amount/currency pair, the expiry window (D-09's 30
--     days — a documented constant), the lifecycle ladder with its
--     shape floors (PAID ⇔ paid_at; CANCELLED ⇔ cancelled_at + a
--     canceller; EXPIRED is the runtime reading of a lapsed expiry —
--     never a second stored transition), the delivery channel record
--     (the 041 hub's EMAIL/WHATSAPP/SMS — the last channel that carried
--     the link, the delivery evidence rides the hub's own outbox).
--   §2 payment_provider_events: the idempotent ingestion ledger — the
--     provider's event id (uq (provider_id, provider_event_id) — THE
--     INV-041 DEDUP AXIS, unique BEFORE processing), the event type
--     (dotted shape), the raw payload preserved verbatim (jsonb — never
--     re-derived), the signature-verification stamp, the processing
--     ladder (RECEIVED → PROCESSED | IGNORED | REJECTED with the shape
--     floor PROCESSED ⇔ processed_at), the receipt link (the composite
--     FK → receipts — set exactly when the event posts a receipt, G-73's
--     tie; IGNORED/REJECTED never carry one). NO DELETE on either
--     register — a link is a money-rail artifact, an event a delivery
--     fact; both frozen evidence (the offboarding purge rides the
--     erp_migrate path).
--
--   THE D-02 DISCLOSURE: the chain 164 → 165 · ENTITY_CATALOG 405 → 407
--   (TWO tables this slot; the five slots' +7 together: 405 → 412) ·
--   the drift 402 unchanged (the keys land in 0169) · ROUTE_PERMISSIONS
--   1,402 unchanged (keys-seed-first — the routes land with the service
--   waves).
--
--   Ledger-bearing BY DESIGN through the EXISTING seam (D-08): the
--   registers record the rail; the ONE posting engine posts the receipt
--   at the event's processing — G-73 (the reconciliation tie) is the
--   phase's reserved golden, landing at W-101 with its writer.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The payment links (IN-03 — the hosted-checkout rail's register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment_links" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "link_no" text NOT NULL,
  "invoice_id" uuid NOT NULL,
  -- THE PROVIDER AXIS (the adapter set as at D-06: moyasar the production
  -- candidate, hyperpay/tap/paytabs the sandboxed candidates, sandbox the
  -- harness adapter — the port's closed id set; the service validates
  -- membership, the DB floor the shape).
  "provider_id" text NOT NULL,
  -- THE PROVIDER'S OWN PAYMENT ID (assigned at link creation — the
  -- reconciliation join key at the event seam).
  "provider_ref" text NOT NULL,
  -- THE HOSTED CHECKOUT URL (the provider's page — the PCI scope stays
  -- out; never a platform-rendered card form).
  "url" text NOT NULL,
  -- THE LINK TOKEN (64-hex random — GLOBALLY unique: one presented token
  -- resolves to exactly one row across the whole platform; never a
  -- guessable sequence, the 055 show-once discipline's own class).
  "link_token" text NOT NULL,
  "amount" numeric(20,4) NOT NULL,
  "currency_code" char(3) NOT NULL,
  -- THE LIFECYCLE LADDER (D-09: ISSUED → PAID | EXPIRED | CANCELLED;
  -- EXPIRED is the runtime reading of a lapsed expiry — never a second
  -- stored transition; PAID is the provider event's reflection, set at
  -- the event's processing seam, never by the client).
  "status" text NOT NULL DEFAULT 'ISSUED',
  "expires_at" timestamptz NOT NULL,
  "paid_at" timestamptz,
  "cancelled_at" timestamptz,
  "cancelled_by" uuid,
  -- THE LAST DELIVERY CHANNEL (the 041 hub's channel set — the evidence
  -- of the link's delivery rides the hub's own outbox ledger; this is
  -- the link row's own last-channel record).
  "last_delivery_channel" text,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_payment_links PRIMARY KEY ("id"),
  CONSTRAINT uq_payment_links_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_payment_links_tenant_no UNIQUE ("tenant_id", "link_no"),
  CONSTRAINT uq_payment_links_token UNIQUE ("link_token"),
  CONSTRAINT uq_payment_links_tenant_invoice_provider UNIQUE ("tenant_id", "invoice_id", "provider_id", "provider_ref"),
  CONSTRAINT ck_payment_links_no_shape
    CHECK ("link_no" ~ '^PL-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_payment_links_provider_set
    CHECK ("provider_id" IN ('moyasar', 'hyperpay', 'tap', 'paytabs', 'sandbox')),
  CONSTRAINT ck_payment_links_url_https
    CHECK ("url" ~ '^https://'),
  CONSTRAINT ck_payment_links_token_shape
    CHECK ("link_token" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT ck_payment_links_currency_shape
    CHECK ("currency_code" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_payment_links_amount_positive
    CHECK ("amount" > 0),
  CONSTRAINT ck_payment_links_status_values
    CHECK ("status" IN ('ISSUED', 'PAID', 'EXPIRED', 'CANCELLED')),
  CONSTRAINT ck_payment_links_paid_shape
    CHECK (("status" = 'PAID') = ("paid_at" IS NOT NULL)),
  CONSTRAINT ck_payment_links_cancelled_shape
    CHECK (("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL AND "cancelled_by" IS NOT NULL)),
  CONSTRAINT ck_payment_links_issued_clean
    CHECK ("status" IN ('ISSUED', 'EXPIRED') OR "paid_at" IS NOT NULL OR "cancelled_at" IS NOT NULL),
  CONSTRAINT ck_payment_links_channel_set
    CHECK ("last_delivery_channel" IS NULL OR "last_delivery_channel" IN ('EMAIL', 'WHATSAPP', 'SMS')),
  CONSTRAINT ck_payment_links_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000),
  CONSTRAINT fk_payment_links_invoice
    FOREIGN KEY ("invoice_id", "tenant_id")
    REFERENCES "sales_invoices" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_payment_links_tenant_invoice
  ON "payment_links" ("tenant_id", "invoice_id");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_payment_links_tenant_status_created
  ON "payment_links" ("tenant_id", "status", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The provider-event ingestion ledger (INV-041's substrate — D-07).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment_provider_events" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "provider_id" text NOT NULL,
  -- THE PROVIDER'S EVENT ID (INV-041's dedup axis — unique WITH the
  -- provider BEFORE processing: a re-delivery hits the unique and
  -- re-reads the recorded outcome, never double-post).
  "provider_event_id" text NOT NULL,
  "link_id" uuid,
  "event_type" text NOT NULL,
  -- THE RAW CALLBACK PRESERVED VERBATIM (never re-derived — the
  -- payload viewer's own source, the audit trail's own evidence).
  "payload" jsonb NOT NULL,
  "signature_valid" boolean NOT NULL DEFAULT false,
  -- THE PROCESSING LADDER (RECEIVED at ingest; PROCESSED when the
  -- event's outcome lands — the receipt posted or the state moved;
  -- IGNORED when the event is a no-op by the ledger's own record —
  -- the duplicate-delivery class; REJECTED when the verification
  -- refused it — the signature/shape floors).
  "status" text NOT NULL DEFAULT 'RECEIVED',
  "processed_at" timestamptz,
  "receipt_id" uuid,
  "error_detail" text,
  CONSTRAINT pk_payment_provider_events PRIMARY KEY ("id"),
  CONSTRAINT uq_payment_provider_events_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_payment_provider_events_provider_event UNIQUE ("provider_id", "provider_event_id"),
  CONSTRAINT ck_payment_provider_events_provider_shape
    CHECK ("provider_id" IN ('moyasar', 'hyperpay', 'tap', 'paytabs', 'sandbox')),
  CONSTRAINT ck_payment_provider_events_event_id_shape
    CHECK (length("provider_event_id") BETWEEN 1 AND 128),
  CONSTRAINT ck_payment_provider_events_type_shape
    CHECK ("event_type" ~ '^[a-z][a-z0-9_.]{2,59}$'),
  CONSTRAINT ck_payment_provider_events_status_values
    CHECK ("status" IN ('RECEIVED', 'PROCESSED', 'IGNORED', 'REJECTED')),
  CONSTRAINT ck_payment_provider_events_processed_shape
    CHECK (("status" = 'PROCESSED') = ("processed_at" IS NOT NULL)),
  CONSTRAINT ck_payment_provider_events_receipt_shape
    CHECK ("receipt_id" IS NULL OR "status" = 'PROCESSED'),
  CONSTRAINT ck_payment_provider_events_rejected_shape
    CHECK ("status" <> 'REJECTED' OR "error_detail" IS NOT NULL),
  CONSTRAINT fk_payment_provider_events_link
    FOREIGN KEY ("link_id", "tenant_id")
    REFERENCES "payment_links" ("id", "tenant_id") ON DELETE RESTRICT,
  CONSTRAINT fk_payment_provider_events_receipt
    FOREIGN KEY ("receipt_id", "tenant_id")
    REFERENCES "receipts" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_payment_provider_events_tenant_status_created
  ON "payment_provider_events" ("tenant_id", "status", "created_at");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_payment_provider_events_tenant_link
  ON "payment_provider_events" ("tenant_id", "link_id");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "payment_links" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "payment_links" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"payment_links"');
--> statement-breakpoint
ALTER TABLE "payment_provider_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "payment_provider_events" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"payment_provider_events"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'payment_links', 'payment_provider_events'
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
-- 4. Grants — the money-rail evidence discipline (no DELETE on either
--    register: a link is a money-rail artifact, an event a delivery
--    fact; the offboarding purge rides the erp_migrate path).
--> statement-breakpoint
REVOKE ALL ON "payment_links" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "payment_links" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "payment_links" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "payment_links" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "payment_provider_events" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "payment_provider_events" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "payment_provider_events" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "payment_provider_events" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "payment_links" IS 'PHASE-056 (W-97, T-01/T-05, IN-03/N-03): the invoice payment-link register — the hosted-checkout rail (the provider''s page, the PCI scope out), the link token its own globally-unique secret, the lifecycle ISSUED → PAID | EXPIRED | CANCELLED with INV-041''s posting discipline at the event seam / سجل روابط الدفع للفواتير: مسار الدفع المستضاف لدى المزوّد، برمز سري فريد عالمياً، ودورة حياة صادرة ← مدفوعة أو منتهية أو ملغاة';

--> statement-breakpoint
COMMENT ON TABLE "payment_provider_events" IS 'PHASE-056 (W-97, T-01/T-06, IN-02; INV-041): the idempotent provider-event ingestion ledger — every callback recorded by (provider, event id) unique BEFORE processing; a re-delivery re-reads the recorded outcome and never double-posts / سجل استيعاب أحداث المزوّدين: كل نداء يُسجَّل بمفتاح فريد قبل المعالجة، وإعادة التسليم لا تُنشر مرتين أبداً';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 165)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
