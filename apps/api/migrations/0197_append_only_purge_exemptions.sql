-- PHASE-059 (W-161 — T-09, dated 2026-12-10) ·
-- migration 0197 · THE APPEND-ONLY SUBSTRATE PURGE EXEMPTION — THE
-- FAMILY FIX (CR-29 · D-09 — the sandbox-expiry sweep's demo-data
-- cleanup rides the offboarding substrate, and the substrate's
-- FK-topological delete uncovered a STANDING GAP FAMILY: SIX
-- append-only guards raised for EVERY DELETE with no `erp.purge_mode`
-- exemption — so the offboarding purge itself (PHASE-024 T11,
-- DATA_PROTECTION §4 steps 6–8) could never purge a tenant that had
-- ANY of these rows; the 0037 depreciation_lines / 0038 note_events /
-- 0043 payroll_run_lines pattern already exempts the purge path, five
-- earlier substrate guards never got the exemption — exactly the
-- class of gap the honest wave discloses and repairs in the same
-- increment): every guard now admits DELETE only under
-- `erp.purge_mode` — the migration-scope offboarding tooling's own
-- GUC; UPDATE stays prohibited ALWAYS (the append-only law unchanged
-- on the app plane — erp_app holds SELECT/INSERT on these tables
-- anyway; the negative suites keep proving the refusal).
--
--   THE SIX (the ones that raised for every DELETE):
--   billing_events (0021 — the first hit: the sandbox provisioning
--     records trial.started) · journal_lines (0011, INV-003 — the
--     posting engine's own lines) · partner_subledger_entries (0011,
--     INV-009) · cash_movements (0012, INV-019) ·
--   tax_document_summaries (0013, INV-012 substrate) · stock_moves
--     (0014, INV-010 — the second hit: the demo seed posts inventory).
--
--   THE D-01 DISCLOSURE (the wave's own dated slot, the in-flight
--   precedent): the chain 196 → 197 · ENTITY_CATALOG unchanged (a
--   guard-function change, never a table) · the permissions drift 441
--   unchanged · the Drizzle mirror unchanged (functions live in SQL
--   only) · the standing offboarding-purge spec re-proven at the new
--   head (the destructive half's own proof) + the sandbox-expiry
--   spec (the wave's own proof) + the append-only negative suites
--   (the refusal holds on the app plane).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- billing_events: DELETE admitted only under erp.purge_mode (the 0037/0038
-- pattern verbatim — "the offboarding purge path admits DELETE only under
-- erp.purge_mode").
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.billing_events_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('erp.purge_mode', true) = 'on' THEN
    RETURN OLD; -- the offboarding purge path (migration-scope tooling only)
  END IF;
  RAISE EXCEPTION 'billing_events are append-only (billing trail): % prohibited', TG_OP;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
-- journal_lines (INV-003): the same exemption.
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.journal_lines_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('erp.purge_mode', true) = 'on' THEN
    RETURN OLD; -- the offboarding purge path (migration-scope tooling only)
  END IF;
  RAISE EXCEPTION 'journal_lines are append-only (INV-003): % prohibited', TG_OP;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
-- partner_subledger_entries (INV-009): the same exemption.
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.partner_subledger_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('erp.purge_mode', true) = 'on' THEN
    RETURN OLD; -- the offboarding purge path (migration-scope tooling only)
  END IF;
  RAISE EXCEPTION 'partner_subledger_entries are append-only (INV-009): % prohibited', TG_OP;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
-- cash_movements (INV-019): the same exemption.
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.cash_movements_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('erp.purge_mode', true) = 'on' THEN
    RETURN OLD; -- the offboarding purge path (migration-scope tooling only)
  END IF;
  RAISE EXCEPTION 'cash_movements are append-only (INV-019): % on row % is forbidden',
    TG_OP, OLD.id;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
-- tax_document_summaries (INV-012 substrate): the same exemption.
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.tax_summaries_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('erp.purge_mode', true) = 'on' THEN
    RETURN OLD; -- the offboarding purge path (migration-scope tooling only)
  END IF;
  RAISE EXCEPTION 'tax_document_summaries are append-only (INV-012 substrate): % on row % is forbidden',
    TG_OP, OLD.id;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
-- stock_moves (INV-010): the same exemption.
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.stock_moves_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('erp.purge_mode', true) = 'on' THEN
    RETURN OLD; -- the offboarding purge path (migration-scope tooling only)
  END IF;
  RAISE EXCEPTION 'stock_moves are append-only (INV-010): % on row % is forbidden',
    TG_OP, OLD.id;
END
$$ LANGUAGE plpgsql;
--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 197)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();

--> statement-breakpoint
RESET ROLE;
