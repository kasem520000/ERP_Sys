-- PHASE-054 (W-69 — T-04, dated 2026-12-03) ·
-- migration 0154 · THE TAX DECLARATION WORKFLOW TRIGGER WIDENING (the
-- master plan §2 D-01 in-flight addition law's own dated slot — the
-- 0136 DROP+ADD widening precedent verbatim): `tax_declaration` joins
-- the workflow registry as the EIGHTH member — the declaration
-- document family's filing workflow (prepare → verify → file → archive)
-- binds the WorkflowGateway's approval gate BEFORE the FILED hop
-- (D-07's own law; the 052 chains' own pattern).
--
--   §1 THE CHECK WIDENING (both constraints — the registry's own
--     structural faces; every doc type outside the eight keeps its
--     existing literal behavior).
--
--   THE D-02 DISCLOSURE: the chain 153 → 154 · ZERO table delta · ZERO
--   keys (the routes land with the wave's controller increment) · the
--   vocabulary: 7 → 8 members (the type + the list + the engine's own
--   switches in the same increment — submitTransitionStatusFor →
--   PENDING_APPROVAL for the declaration ladder's own PREPARED hop ·
--   the notification facts case · the bilingual label · the interim
--   detail path — the W-79 web plane's own deep link).
--
--   THE D-05 RATE-HONESTY FLOOR: no rates here (the Zakat figures are
--   the declaration row's own — the ZAKAT-basis GL reads + the tenant
--   adjustments, never a fabricated KSA formula; the matrices' Zakat
--   rows are REQUIRES_VERIFICATION — assumption A-003).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The trigger-registry widening (the 0136 §1 pattern — DROP + ADD).
--> statement-breakpoint
ALTER TABLE "workflow_definitions"
  DROP CONSTRAINT IF EXISTS ck_workflow_definitions_trigger_entity;
--> statement-breakpoint
-- THE WIDENED REGISTRY (the W-69 addition): the seven W-52 members +
-- the tax declaration family's filing workflow.
ALTER TABLE "workflow_definitions"
  ADD CONSTRAINT ck_workflow_definitions_trigger_entity
    CHECK ("trigger_entity" IN (
      'manual_journal', 'purchase_order', 'change_order', 'duty_drawback_claim',
      'fx_revaluation_run', 'partner_netting_document', 'intercompany_voucher',
      'tax_declaration'
    ));
--> statement-breakpoint
ALTER TABLE "workflow_instances"
  DROP CONSTRAINT IF EXISTS ck_workflow_instances_trigger_entity;
--> statement-breakpoint
ALTER TABLE "workflow_instances"
  ADD CONSTRAINT ck_workflow_instances_trigger_entity
    CHECK ("trigger_entity" IN (
      'manual_journal', 'purchase_order', 'change_order', 'duty_drawback_claim',
      'fx_revaluation_run', 'partner_netting_document', 'intercompany_voucher',
      'tax_declaration'
    ));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 154)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
