-- PHASE-056 (W-97 — T-01, dated 2026-12-06) ·
-- migration 0167 · THE CARRIER SHIPMENTS + THE MILESTONE EVENTS (S-13,
-- IN-09, IN-10, N-05): the ShippingPort's real implementation registers —
-- the Aramex/SMSA/DHL shipment axis (the rate quote preserved verbatim
-- as the carrier's own response, never a fabricated tariff — D-12's
-- floor: rate quotes are the carrier API's response or a documented
-- fixture; the label artifact referenced by its storage URI; the
-- tracking number the carrier's own id) and the append-only milestone
-- event ledger (the carrier's tracking events with the 041-channel
-- notification stamp — the "where is my order" answer attached to the
-- invoice).
--
--   §1 carrier_shipments: the shipment register — the shipment_no
--     (CS- shape, unique per tenant), the carrier ladder (aramex/smsa/
--     dhl), the invoice axis (the composite FK → sales_invoices — the
--     shipment panel's own substrate), the quote (the rate as the
--     carrier's response JSON preserved verbatim + the extracted
--     amount/currency/service for the surfaces), the weight +
--     destination axis (the quote's own inputs), the tracking number
--     (assigned at label creation), the label artifact URI (the files
--     plane's storage reference), the status ladder (QUOTED →
--     LABEL_CREATED → IN_TRANSIT → DELIVERED | FAILED | CANCELLED with
--     its shape floors: DELIVERED ⇔ delivered_at; LABEL_CREATED ⇒ a
--     tracking number).
--   §2 carrier_shipment_events: the append-only milestone ledger — the
--     shipment axis (the composite FK), the carrier's own milestone code
--     + description, the occurred-at stamp, the raw event payload, the
--     notified-at stamp (the 041-channel notification's evidence — the
--     milestone update notify). NO DELETE — the tracking history is
--     append-once evidence (the 055 delivery-ledger class).
--
--   THE D-02 DISCLOSURE: the chain 166 → 167 · ENTITY_CATALOG 409 → 411
--   (TWO tables this slot; the five slots' +7 together: 405 → 412) ·
--   the drift 402 unchanged (the keys land in 0169) · ROUTE_PERMISSIONS
--   1,402 unchanged (keys-seed-first).
--
--   Ledger-free by design (the shipment registers gate and record; the
--   freight cost's GL landing rides the existing purchase/inventory
--   seams — NO G/BR consumption here).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The carrier shipments (S-13 — the rate/label/tracking register).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "carrier_shipments" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "created_by" uuid,
  "updated_by" uuid,
  "shipment_no" text NOT NULL,
  -- THE CARRIER LADDER (the three the canon names — the adapters land
  -- at W-108 behind the PHASE-023 ShippingPort).
  "carrier" text NOT NULL,
  "invoice_id" uuid NOT NULL,
  -- THE QUOTE (the carrier's own response preserved VERBATIM — never a
  -- fabricated tariff; the extracted amount/currency/service below are
  -- the surfaces' reads of THIS payload, the DATA-SLOT law).
  "rate_quote" jsonb NOT NULL,
  "rate_amount" numeric(20,4) NOT NULL,
  "rate_currency" char(3) NOT NULL,
  "service_name" text NOT NULL,
  -- THE SHIPMENT'S OWN INPUTS (the quote's request axis — the weight
  -- and the destination country, ISO 3166-1 alpha-2).
  "weight_grams" integer NOT NULL,
  "destination_country" char(2),
  -- THE TRACKING AXIS (assigned at label creation — LABEL_CREATED ⇒
  -- present).
  "tracking_number" text,
  -- THE LABEL ARTIFACT (the files plane's storage reference).
  "label_uri" text,
  -- THE STATUS LADDER (QUOTED → LABEL_CREATED → IN_TRANSIT → DELIVERED
  -- | FAILED | CANCELLED).
  "status" text NOT NULL DEFAULT 'QUOTED',
  "delivered_at" timestamptz,
  "description" text,
  "description_ar" text,
  CONSTRAINT pk_carrier_shipments PRIMARY KEY ("id"),
  CONSTRAINT uq_carrier_shipments_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT uq_carrier_shipments_tenant_no UNIQUE ("tenant_id", "shipment_no"),
  CONSTRAINT uq_carrier_shipments_tenant_invoice_carrier UNIQUE ("tenant_id", "invoice_id", "carrier", "shipment_no"),
  CONSTRAINT ck_carrier_shipments_no_shape
    CHECK ("shipment_no" ~ '^CS-[0-9]{4}-[0-9]{6}$'),
  CONSTRAINT ck_carrier_shipments_carrier_set
    CHECK ("carrier" IN ('aramex', 'smsa', 'dhl')),
  CONSTRAINT ck_carrier_shipments_rate_positive
    CHECK ("rate_amount" > 0),
  CONSTRAINT ck_carrier_shipments_currency_shape
    CHECK ("rate_currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT ck_carrier_shipments_weight_positive
    CHECK ("weight_grams" >= 1),
  CONSTRAINT ck_carrier_shipments_country_shape
    CHECK ("destination_country" IS NULL OR "destination_country" ~ '^[A-Z]{2}$'),
  CONSTRAINT ck_carrier_shipments_status_values
    CHECK ("status" IN ('QUOTED', 'LABEL_CREATED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'CANCELLED')),
  CONSTRAINT ck_carrier_shipments_delivered_shape
    CHECK (("status" = 'DELIVERED') = ("delivered_at" IS NOT NULL)),
  CONSTRAINT ck_carrier_shipments_label_shape
    CHECK ("status" = 'QUOTED' OR "tracking_number" IS NOT NULL),
  CONSTRAINT ck_carrier_shipments_label_uri_shape
    CHECK ("label_uri" IS NULL OR "label_uri" ~ '^(s3|file|https)://'),
  CONSTRAINT ck_carrier_shipments_service_length
    CHECK (length("service_name") BETWEEN 1 AND 120),
  CONSTRAINT ck_carrier_shipments_description_length
    CHECK ("description" IS NULL OR length("description") BETWEEN 1 AND 2000),
  CONSTRAINT fk_carrier_shipments_invoice
    FOREIGN KEY ("invoice_id", "tenant_id")
    REFERENCES "sales_invoices" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_carrier_shipments_tenant_invoice
  ON "carrier_shipments" ("tenant_id", "invoice_id");

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_carrier_shipments_tenant_status_created
  ON "carrier_shipments" ("tenant_id", "status", "created_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The milestone events (append-only — the tracking history).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "carrier_shipment_events" (
  "id" uuid NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "shipment_id" uuid NOT NULL,
  -- THE CARRIER'S OWN MILESTONE CODE (the carrier's tracking vocabulary —
  -- the DB floor the shape, the adapters the documented per-carrier
  -- mappings).
  "milestone" text NOT NULL,
  "milestone_description" text,
  "occurred_at" timestamptz NOT NULL,
  -- THE RAW EVENT PAYLOAD (the carrier's response verbatim — the
  -- evidence discipline).
  "raw" jsonb,
  -- THE NOTIFICATION STAMP (the 041-channel milestone notify — S-13's
  -- own evidence).
  "notified_at" timestamptz,
  CONSTRAINT pk_carrier_shipment_events PRIMARY KEY ("id"),
  CONSTRAINT uq_carrier_shipment_events_id_tenant UNIQUE ("id", "tenant_id"),
  CONSTRAINT ck_carrier_shipment_events_milestone_shape
    CHECK ("milestone" ~ '^[a-z][a-z0-9_.]{1,59}$'),
  CONSTRAINT ck_carrier_shipment_events_occurred_shape
    CHECK ("occurred_at" IS NOT NULL),
  CONSTRAINT fk_carrier_shipment_events_shipment
    FOREIGN KEY ("shipment_id", "tenant_id")
    REFERENCES "carrier_shipments" ("id", "tenant_id") ON DELETE RESTRICT
);

--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_carrier_shipment_events_tenant_shipment_occurred
  ON "carrier_shipment_events" ("tenant_id", "shipment_id", "occurred_at");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the A1–A10 family over both tables.
--> statement-breakpoint
ALTER TABLE "carrier_shipments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "carrier_shipments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"carrier_shipments"');
--> statement-breakpoint
ALTER TABLE "carrier_shipment_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "carrier_shipment_events" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
SELECT erp.apply_tenant_policy('"carrier_shipment_events"');
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'carrier_shipments', 'carrier_shipment_events'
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
-- 4. Grants — the tracking-history evidence discipline (no DELETE on
--    the milestone ledger — append-once history, the 055 delivery-ledger
--    class; the shipment register's CANCELLED is a state, never a
--    removal).
--> statement-breakpoint
REVOKE ALL ON "carrier_shipments" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "carrier_shipments" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "carrier_shipments" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "carrier_shipments" TO erp_definer;
--> statement-breakpoint
REVOKE ALL ON "carrier_shipment_events" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "carrier_shipment_events" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "carrier_shipment_events" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "carrier_shipment_events" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "carrier_shipments" IS 'PHASE-056 (W-97, T-01/T-13, S-13/IN-09/IN-10/N-05): the carrier shipment register — the rate quote preserved as the carrier''s own response (never a fabricated tariff), the label artifact, the tracking number, the status ladder attached to the invoice / سجل شحنات الناقلين: عرض السعر محفوظ كما ورد من الناقل، والملصق ورقم التتبع ودورة الحالة مرتبطة بالفاتورة';

--> statement-breakpoint
COMMENT ON TABLE "carrier_shipment_events" IS 'PHASE-056 (W-97, T-01/T-13): the append-only carrier milestone ledger — the carrier''s tracking events with the 041-channel notification stamp (the where-is-my-order answer on the invoice) / سجل مراحل التتبع: أحداث الناقل بترتيبها الزمني مع ختم الإشعار عبر مركز التواصل';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 167)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
