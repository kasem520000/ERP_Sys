-- PHASE-064 (W-250 — T-03, dated 2026-12-16) · migration 0235 · THE
-- DATA-ONLY OUTBOX SOURCE-TYPE EXTENSION (the 0170 correction
-- pattern): the AI cost-cap operator notice's seam
-- (source_type = 'AI_COST_ALERT') joins the delivery-evidence source
-- type catalog — the threshold-fraction alert + the hard-stop
-- crossing edge (D-19's crossing-edge law: at most one notice per
-- kind per period, by construction; the kind and the period ride the
-- SAFE DATA payload — source_id stays NULL, the notice is not bound
-- to a source document).
--
--   THE HONEST CATCH DISCLOSED (the plan's own D-01 said TWO slots —
--   0233/0234, the chain 232 → 234; the W-250 DB window caught the
--   closed CHECK ck_outbound_messages_source_type refusing the new
--   member at the first notice insert): the third DATA-ONLY slot
--   lands here in the SAME increment as the writer that needs it —
--   the 0170/0232 data-only-correction precedent (drop + re-add the
--   CHECK with the extended list; zero tables; the TS-side union
--   extended in the same change).
--
--   §1 the CHECK re-add: the 0170 list + AI_COST_ALERT.
--
--   THE DISCLOSURE: the chain 234 → 235 · ZERO tables (the catalog
--   493 and the drift 477 UNCHANGED) · ROUTE_PERMISSIONS UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The outbox delivery-evidence source type (the D-19 seam — the
--    threshold/cap operator notices).
--> statement-breakpoint
ALTER TABLE "outbound_messages" DROP CONSTRAINT "ck_outbound_messages_source_type";

--> statement-breakpoint
ALTER TABLE "outbound_messages" ADD CONSTRAINT "ck_outbound_messages_source_type" CHECK (
  "source_type" IS NULL
  OR "source_type" IN (
    'DUNNING_LETTER', 'DIGEST', 'NUDGE', 'MANUAL', 'CALENDAR', 'NOTIFICATION',
    'PAYMENT_LINK', 'CARRIER_SHIPMENT', 'REPORT_SCHEDULE', 'REPORT_ALERT',
    'POS_E_RECEIPT', 'AI_COST_ALERT'
  )
);

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 235)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
