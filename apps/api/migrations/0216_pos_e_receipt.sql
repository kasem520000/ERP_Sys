-- PHASE-061 (W-198 — T-06, dated 2026-12-13) · THE E-RECEIPT OUTBOX SOURCE
-- TYPE — POS_E_RECEIPT joins the outbound_messages source_type union
-- (10 → 11 members, the 0170/0174/0177 ADDITIVE full-union re-expression
-- — never a narrowing, the 0172 lesson's own law).
--
-- THE HONEST FIFTH-SLOT DISCLOSURE: the PHASE-061 master plan's D-01
-- bound the phase's migration slots at four (0212–0215, "no fifth slot
-- needed" — a claim about TABLE slots: the seven new tables all live in
-- 0212–0214, the grants in 0215). The e-receipt dispatch's POS_E_RECEIPT
-- source type needs the OUTBOX CHECK widened — a DATA-ONLY additive
-- migration (zero new tables, the catalog 472 UNCHANGED, zero new RLS
-- rows), the same class as the 0215 data-only block itself. The plan's
-- own honest-additive law governs: the seam demands the slot, the slot
-- is additive, the union never narrows, and the miss is disclosed here
-- at the delivery (the 0207 standalone-slot precedent's own class).
--
-- The source type follows the 056 PAYMENT_LINK delivery-evidence
-- precedent verbatim: every e-receipt send through the 041 channel ports
-- carries (source_type, source_id) = ('POS_E_RECEIPT', the sales
-- invoice's id) — the outbox row IS the dispatch record (the status, the
-- retries, and the fallbacks in the channel message log — the phase
-- doc's acceptance #4 evidence law).

-- 1. THE OUTBOX source_type WIDENING (the 0174/0177 precedent — the
--    ADDITIVE full-union re-expression: 10 → 11 members).
--> statement-breakpoint
ALTER TABLE "outbound_messages" DROP CONSTRAINT "ck_outbound_messages_source_type";
--> statement-breakpoint
ALTER TABLE "outbound_messages" ADD CONSTRAINT "ck_outbound_messages_source_type" CHECK (
  "source_type" IS NULL
  OR "source_type" IN (
    'DUNNING_LETTER', 'DIGEST', 'NUDGE', 'MANUAL', 'CALENDAR',
    'NOTIFICATION', 'PAYMENT_LINK', 'CARRIER_SHIPMENT',
    'REPORT_SCHEDULE', 'REPORT_ALERT', 'POS_E_RECEIPT'
  )
);

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 216)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();

--> statement-breakpoint
RESET ROLE;
