-- PHASE-053 (W-60 — T-10, dated 2026-12-03) ·
-- migration 0143 · THE TREASURY NOTIFICATIONS-CATEGORY WIDENING (the
-- declared additive slot, ordered WITH THE WRITER — the 0118/0123/
-- 0131 same-increment law; the master plan's D-20 own declared slot:
-- the `treasury` category, the union 20 → 21, WITH the writer).
--
--   §1 THE WIDENING: the guarantees expiry sweep ships in THIS wave
--     (the EIGHTH standing isolate — the 30/14/7/1 ladder's deduped
--     inbox notifications, D-12's own notification surface), and its
--     records carry category 'treasury' — a member the closed
--     notifications/notification_prefs CHECK domains do not carry
--     (the twenty-member union of 0131).
--
--   THE SHARED-SCOPE UNION LAW (the owner's W-17 acceptance, standing
--     from W-18/W-19): the widened list is the UNION of every member
--     every migration has EVER defined — the twenty of 0131 +
--     'treasury' here = TWENTY-ONE — never a single migration's list
--     (the G-48 lesson); the cmms-schema spec's notifications-category
--     arm (the standing proof) enumerates the members and asserts the
--     LIVE constraint equals that union — its dated enumeration
--     updates in THIS same increment (the arm's own design: the new
--     member goes RED there first, named, then the enumeration
--     carries it).
--
--   THE D-02 DISCLOSURE (the standing law — the wave's own final
--     expected fingerprint): the chain 142 → 143 · ENTITY_CATALOG 382
--     (ZERO table delta — this migration adds no tables, no views) ·
--     the permissions drift 380 unchanged (the guarantees surface
--     binds the W-52-SEEDED treasury.guarantees.manage key — no new
--     key) · ROUTE_PERMISSIONS 1,278 → 1,286 (the register's eight
--     routes land with this wave's controller).
--
--   Ledger-free by design (red line §6.3): the registers GATE and
--   RECORD; the engine posts.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS ck_notifications_category_values;
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT ck_notifications_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury'
  ));
--> statement-breakpoint
ALTER TABLE "notification_prefs" DROP CONSTRAINT IF EXISTS ck_notification_prefs_category_values;
--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD CONSTRAINT ck_notification_prefs_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury'
  ));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 143)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
