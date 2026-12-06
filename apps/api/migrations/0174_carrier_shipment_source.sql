-- PHASE-056 (W-108 — T-13, dated 2026-12-06; the in-flight addition law's
-- own dated slot, the 0170 precedent verbatim: ZERO table delta, the chain
-- 173 → 174) · THE CARRIER-SHIPMENT DELIVERY-EVIDENCE SEAM: the outbound
-- source-type vocabulary (0064's CHECK) gains 'CARRIER_SHIPMENT' — the
-- milestone notifications' delivery evidence rides the hub's own outbox
-- (S-13's own law): every carrier-milestone notification through the 041
-- channels carries source_type = 'CARRIER_SHIPMENT' + source_id = the
-- shipment's id, so the shipment event row's notified_at stamp and the
-- outbox ledger row join one-to-one (the invoice shipment panel's own
-- read). The CHECK is re-expressed ADDITIVELY (the 0162/0170
-- constraint-re-expression class — never a history rewrite: the existing
-- vocabulary is unchanged, the new id appends).
--
--   THE D-01 DISCLOSURE: the chain 173 → 174 · the catalog 412 unchanged
--   (ZERO new tables — a constraint re-expression only) · the drift 410
--   unchanged (no keys) · ROUTE_PERMISSIONS 1,420 → 1,424 (the
--   carrier-management routes land with this wave's service, keys-seed
--   first at 0169).
--
--   Ledger-free by design (the shipment registers gate and record; NO
--   G/BR consumption here).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
ALTER TABLE "outbound_messages" DROP CONSTRAINT "ck_outbound_messages_source_type";

--> statement-breakpoint
ALTER TABLE "outbound_messages" ADD CONSTRAINT "ck_outbound_messages_source_type" CHECK (
  "source_type" IS NULL
  OR "source_type" IN (
    'DUNNING_LETTER', 'DIGEST', 'NUDGE', 'MANUAL', 'CALENDAR',
    'NOTIFICATION', 'PAYMENT_LINK', 'CARRIER_SHIPMENT'
  )
);

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 174)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
