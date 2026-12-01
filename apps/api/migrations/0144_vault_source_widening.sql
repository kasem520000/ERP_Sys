-- PHASE-053 (W-60 — T-10, dated 2026-12-03) ·
-- migration 0144 · THE CASH-MOVES SOURCE WIDENING (the vaults' ledger
-- face — the 0117/0123 same-increment law; the master plan's D-12 own
-- declared slot: 'vault_transaction' joins the source vocabulary, the
-- union 15 -> 16, WITH THE WRITER).
--
--   §1 THE WIDENING: the vault registers ship in THIS wave (the safes
--     with custody assignment + the multi-currency cash boxes), and
--     their ledger face rides cash_movements — a vault transaction's
--     own movement lands with source_type 'vault_transaction' — a
--     member the closed ck_cash_movements_source_shape does not carry
--     (the fifteen-member union of 0123).
--
--   THE SHARED-SCOPE UNION LAW (the owner's W-17 acceptance, standing
--     from W-18/W-19): the widened list is the UNION of every member
--     every migration has EVER defined — the fifteen of 0123 +
--     'vault_transaction' here = SIXTEEN — never a single migration's
--     list (the G-48 lesson).
--
--   THE D-02 DISCLOSURE (the standing law — the wave's own final
--   expected fingerprint): the chain 143 -> 144 · ENTITY_CATALOG 382
--   (ZERO table delta — this migration adds no tables, no views; the
--   vault registers' own tables stand at 0137) · the permissions drift
--   380 unchanged (the vaults surface binds the W-52-SEEDED
--   treasury.vaults.manage key — no new key) · ROUTE_PERMISSIONS
--   1,284 -> 1,291 (the register's seven routes land with this step's
--   controller).
--
--   Ledger-free by design (red line §6.3): the registers GATE and
--   RECORD; the movements ride cash_movements — never a parallel
--   ledger.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE CASH-MOVES SOURCE WIDENING (the 0117/0123 precedent's shape —
--    the vaults' ledger face through the REAL treasury path; the
--    uq_cash_movements_source_side idempotence holds by construction:
--    one movement row per (source, account, direction)).
--> statement-breakpoint
ALTER TABLE "cash_movements" DROP CONSTRAINT IF EXISTS ck_cash_movements_source_shape;
--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT ck_cash_movements_source_shape CHECK (
  "source_type" IN ('receipt', 'payment', 'cash_transfer', 'expense', 'shift_variance',
                    'sales_invoice', 'rep_settlement', 'note',
                    'payroll_payout', 'employee_loan', 'supplier_advance',
                    'return_authorization', 'letters_of_credit', 'lc_amendment', 'lc_fee',
                    'vault_transaction')
);

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 144)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
