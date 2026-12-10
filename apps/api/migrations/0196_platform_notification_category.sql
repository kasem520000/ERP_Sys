-- PHASE-059 (W-156 — T-04, dated 2026-12-10) ·
-- migration 0196 · THE PLATFORM NOTIFICATION CATEGORY (CR-29 · D-04/D-23
-- — the auto-DR verification drills' drift alerts feeding the notification
-- center): the ADDITIVE notifications category widening — 'platform' joins
-- the CHECK domains of `notifications.category` and
-- `notification_prefs.category` (the union 24 → 25, the 0143/0155/0177/0191
-- additive precedent verbatim — the full union, never a narrowing, the
-- 0172 lesson's own law). The category lands WITH its FIRST writer in the
-- SAME increment (the 0118/0123/0131/0143/0155/0177/0191 same-increment
-- law): the auto-drill's drift/failure alerts record through it
-- (`platform.backup.auto_drill` — the tenant-scoped rows on the source
-- tenant's own notification center; the later 059 writers — the quota
-- warnings W-157, the sandbox expiry notices W-161, the incident
-- publications W-162 — ride the same member, the master plan's D-23
-- settled reading).
--
--   THE D-01 DISCLOSURE: the chain 195 → 196 · ENTITY_CATALOG unchanged
--   (a widening, not a table) · the permissions drift 441 unchanged (the
--   platform.* keys landed in 0195) · ROUTE_PERMISSIONS 1,572 unchanged
--   (the auto-drill's evidence surfaces ride the EXISTING backup console
--   routes — the drill rows are the same register the platform.backups
--   key already reads; no new routes this wave).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- notifications: widen the category CHECK domain (the 24-value union of
-- 0191 + platform).
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS ck_notifications_category_values;
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT ck_notifications_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax', 'analytics',
    'governance', 'platform'
  ));
--> statement-breakpoint
ALTER TABLE "notification_prefs" DROP CONSTRAINT IF EXISTS ck_notification_prefs_category_values;
--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD CONSTRAINT ck_notification_prefs_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax', 'analytics',
    'governance', 'platform'
  ));
--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 196)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();

--> statement-breakpoint
RESET ROLE;
