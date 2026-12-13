-- PHASE-062 (W-209 — T-01, dated 2026-12-13) ·
-- migration 0226 · THE UX REALTIME NOTIFICATIONS EXTENSION (CR-32 — the
-- realtime notification channel's substrate; the master plan's D-11
-- shape): the notifications EXTENSION — the honest re-bind: the 0021
-- billing/limits table is the DELIVERED substrate; the realtime layer
-- EXTENDS the category CHECK additively + adds the delivery-plane
-- columns, NEVER a new table (the W-204 sync-handler class taught the
-- drop-field lesson; the 0196 category-widening pattern is the floor).
--
--   §1 THE CATEGORY WIDENING (the 0196 same-increment law): 'ux' joins
--     the CHECK domains of notifications.category AND
--     notification_prefs.category (the union 25 → 26, both domains) —
--     the realtime/mention/bulk/digest family rides the ONE member
--     (the inbox-service type union arm extends in the SAME increment —
--     the W-146 enumeration-lag lesson carried by construction).
--   §2 THE DELIVERY COLUMNS: delivered_at (the realtime push stamp) ·
--     seen_at (the surfaced-not-seen distinction read_at never carried)
--     · payload jsonb (the realtime message envelope — the resume-
--     after-reconnect cursor replay rides the table's own rows, the
--     dedupe_key law).
--
--   THE D-01 DISCLOSURE: the chain 225 → 226 · ENTITY_CATALOG 483
--   UNCHANGED (ZERO table delta — this migration adds no tables) · the
--   permissions drift 459 unchanged · ROUTE_PERMISSIONS 1,719 unchanged
--   (the WS handshake rides the session plane, never a route row).
--
--   The WebSocket runtime (@nestjs/websockets + the ws adapter) lands
--   with the W-220 service wave — this slot is the DATA floor only
--   (the keys-seed-first precedent applied to the plane).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE CATEGORY WIDENING (the 0196 pattern verbatim — both domains,
--    the 26-member union).
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS ck_notifications_category_values;
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT ck_notifications_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax', 'analytics',
    'governance', 'platform', 'ux'
  ));
--> statement-breakpoint
ALTER TABLE "notification_prefs" DROP CONSTRAINT IF EXISTS ck_notification_prefs_category_values;
--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD CONSTRAINT ck_notification_prefs_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax', 'analytics',
    'governance', 'platform', 'ux'
  ));

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE DELIVERY COLUMNS (the realtime plane's own stamps).
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "delivered_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "seen_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "payload" jsonb;
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS ck_notifications_payload_shape;
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT ck_notifications_payload_shape
  CHECK ("payload" IS NULL OR jsonb_typeof("payload") = 'object');

--> statement-breakpoint
-- The realtime unread scan (the EXPLAIN budget row P8 — the OA-06
-- budget at the migration spec): the user's undelivered rows in ONE
-- ordered scan (the resume-after-reconnect replay rides the same
-- index).
CREATE INDEX IF NOT EXISTS ix_notifications_tenant_user_delivered
  ON "notifications" ("tenant_id", "user_id", "delivered_at", "created_at");

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 226)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
