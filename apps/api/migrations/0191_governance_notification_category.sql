-- PHASE-058 (W-146 — T-13b, dated 2026-12-09) ·
-- migration 0191 · THE GOVERNANCE NOTIFICATION CATEGORY (CR-28 · CR-46
-- L1-19 — the contractual-compliance register's renewal/expiry alerts
-- feeding the notification center): the ADDITIVE notifications category
-- widening — 'governance' joins the CHECK domains of
-- `notifications.category` and `notification_prefs.category` (the union
-- 25 → 26, the 0143/0155/0177 additive precedent verbatim — the full
-- union, never a narrowing, the 0172 lesson's own law).
--
--   THE D-02/D-03 DISCLOSURE: the chain 190 → 191 · ENTITY_CATALOG
--   unchanged (a widening, not a table) · the permissions drift 431
--   unchanged (the keys landed in 0187) · ROUTE_PERMISSIONS 1,551
--   unchanged (the routes land with this wave's controllers).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- notifications: widen the category CHECK domain (the 25-value union of
-- 0177 + governance).
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS ck_notifications_category_values;
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT ck_notifications_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax', 'analytics',
    'governance'
  ));
--> statement-breakpoint
ALTER TABLE "notification_prefs" DROP CONSTRAINT IF EXISTS ck_notification_prefs_category_values;
--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD CONSTRAINT ck_notification_prefs_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax', 'analytics',
    'governance'
  ));
--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 191)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();

--> statement-breakpoint
RESET ROLE;
