-- PHASE-054 (W-71 — T-07, dated 2026-12-03) ·
-- migration 0155 · THE TAX NOTIFICATIONS CATEGORY (X-11/G-08 — the 22nd
-- member of the notifications union, the same-increment law's own
-- declared additive slot — the 0118/0123/0131/0143/0154 precedent: the
-- category widening ships WITH its writer in the same increment): the
-- tax calendar's reminder ladder sweep (the 30/7/1 ladder over the
-- PENDING obligations within the definition's reminder lead) writes
-- its deduped inbox notifications under the `tax` category — the
-- reminder dedupe axes: obligation + window + due-date (the W-60 D-12
-- pattern, the structural uq_notifications_dedupe law).
--
--   §1 BOTH CHECKS widened: notifications + notification_prefs carry
--     the 22-member union (… + 'tax' — the calendar reminder writer's
--     own vocabulary, ordered WITH this wave's sweep writer).
--
--   THE D-02 DISCLOSURE: the chain 154 → 155 · ZERO table delta (the
--   catalog stays 400) · the drift 394 unchanged (no keys this slot) ·
--   ROUTE_PERMISSIONS 1,360 → 1,367 (the +7 calendar routes this
--   wave's route-permissions increment, the 0152-seeded keys).
--
--   Ledger-free by design (red line §6.3): the calendar tracks and
--   reminds; it never posts — the completion state is evidence
--   bookkeeping (the filed declaration's own link), never a journal.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS ck_notifications_category_values;
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT ck_notifications_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax'
  ));
--> statement-breakpoint
ALTER TABLE "notification_prefs" DROP CONSTRAINT IF EXISTS ck_notification_prefs_category_values;
--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD CONSTRAINT ck_notification_prefs_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax'
  ));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 155)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
