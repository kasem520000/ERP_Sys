-- PHASE-056 (W-103 — T-08, dated 2026-12-06) ·
-- migration 0173 · THE BNPL FEE MOVEMENT PROVENANCE (the in-flight
-- addition law's own dated slot — the 0159/0170/0171/0172 precedent;
-- the 0162 constraint-re-expression class, the third application this
-- phase — the W-100 outbound source_type + the W-102 refund movement's
-- own twins):
--
--   §1 the cash-movement source vocabulary's extension: the BNPL
--      provider-fee entry's compensating cash movement OUT carries its
--      own provenance 'payment_bnpl_fee' (INV-019's substrate — the
--      settlement account's movements sum must equal its GL balance:
--      the receipt IN + the fee OUT = the settlement statement's NET,
--      G-74's own tie).
--
--   THE D-08 DISCLOSURE: the chain 172 → 173 · ZERO new tables (the
--   catalog stays 412) · the drift 410 unchanged · no routes this wave
--   (the BNPL capture is the provider webhook's own act — the console
--   plane is W-110).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The cash-movement source vocabulary's extension (the 0162 class —
--    the third application this phase; the constraint re-expressed, the
--    rows untouched).
--> statement-breakpoint
ALTER TABLE "cash_movements" DROP CONSTRAINT "ck_cash_movements_source_shape";

--> statement-breakpoint
ALTER TABLE "cash_movements"
  ADD CONSTRAINT "ck_cash_movements_source_shape"
  CHECK ("source_type" IN ('receipt', 'payment', 'cash_transfer', 'expense', 'shift_variance', 'payment_link_refund', 'payment_bnpl_fee'));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 173)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
