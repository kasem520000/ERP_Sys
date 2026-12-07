-- PHASE-056 (W-113 — T-17, dated 2026-12-07) ·
-- migration 0175 · THE CASH-MOVEMENT SOURCE VOCABULARY RESTORE (the W-113
-- full-sweep catch, fixed in the same increment): migration 0172's
-- constraint-re-expression of `ck_cash_movements_source_shape` carried
-- only the base five + 'payment_link_refund' — it NARROWED the
-- accumulated vocabulary, dropping the twelve sources the chain had
-- accumulated through 0145 ('sales_invoice' · 'rep_settlement' · 'note' ·
-- 'payroll_payout' · 'employee_loan' · 'supplier_advance' ·
-- 'return_authorization' · 'letters_of_credit' · 'lc_amendment' · 'lc_fee' ·
-- 'vault_transaction' · 'custody_document'). The LATENT CLASS (the 0162
-- law's own): the DDL itself SUCCEEDS — PG validates a re-expressed
-- CHECK against EXISTING rows only, and the existing rows all carry the
-- base five — so every chain-from-zero boot stayed green while the FIRST
-- post-0172 insert of a dropped source (the full sweep's cash-invoice
-- arms: the distribution settlements + the industry templates specs)
-- surfaced it. The scope-label law left the affected suites unexercised
-- since their waves; the full sweep exists to catch exactly this, and it
-- did.
--
--   THE FIX (the honest shape — never a 0172 edit, the journal's
--   append-only law; the 0162 dated-slot precedent verbatim): the
--   constraint re-expressed with the FULL UNION — the 0145 seventeen +
--   PHASE-056's own pair ('payment_link_refund' · 'payment_bnpl_fee') =
--   nineteen sources; the rows untouched.
--
--   THE D-02 DISCLOSURE: the chain 174 → 175 · zero table delta (the
--   catalog stays 412) · the drift 410 = 410 unchanged · ROUTE_PERMISSIONS
--   1,428 unchanged.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The full accumulated source vocabulary (the 0145 union + the 056 pair).
--> statement-breakpoint
ALTER TABLE "cash_movements" DROP CONSTRAINT "ck_cash_movements_source_shape";

--> statement-breakpoint
ALTER TABLE "cash_movements"
  ADD CONSTRAINT "ck_cash_movements_source_shape"
  CHECK ("source_type" IN (
    'receipt', 'payment', 'cash_transfer', 'expense', 'shift_variance',
    'sales_invoice', 'rep_settlement', 'note',
    'payroll_payout', 'employee_loan', 'supplier_advance',
    'return_authorization', 'letters_of_credit', 'lc_amendment', 'lc_fee',
    'vault_transaction', 'custody_document',
    'payment_link_refund', 'payment_bnpl_fee'
  ));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 175)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
