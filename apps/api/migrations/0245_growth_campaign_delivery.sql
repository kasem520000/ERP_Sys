-- PHASE-065 (W-276 — T-09, D-16 THE CAMPAIGN LAW, dated 2026-12-18) ·
-- migration 0245 · THE DATA-ONLY CAMPAIGN-DELIVERY SLOT (the 0235
-- data-only-correction precedent class; ZERO TABLES, ZERO FUNCTIONS):
-- the announcement campaigns' delivery rides the 062/041 substrates
-- ONLY (never a second notification engine — D-16's own letter), and
-- both substrates carry CLOSED CHECK vocabularies that must be widened
-- WITH the writer (the same-increment law — the 0118/0123/0131/0143/
-- 0155/0177/0191/0196/0226 category union precedent + the 0170/0235
-- outbox source-type precedent):
--
--   §1 THE NOTIFICATIONS CATEGORY WIDENING — 'growth' joins BOTH CHECK
--     domains (notifications.category + notification_prefs.category —
--     the 0226 both-domains law): the campaign's in-app inbox rows ride
--     the 062 InboxService under the category 'growth', and the
--     per-user channel preferences ride the SAME member so an owner who
--     turns the category off suppresses the campaign leg honestly (the
--     substrate's own prefs law: in-app off → no row; email off → no
--     send). The union grows 26 → 27.
--   §2 THE OUTBOX SOURCE-TYPE WIDENING — 'GROWTH_CAMPAIGN' joins the
--     ck_outbound_messages_source_type catalog (the 0235 precedent):
--     the campaign's EMAIL leg carries (source_type, source_id) =
--     ('GROWTH_CAMPAIGN', the campaign's id) — the outbox row IS the
--     campaign's email delivery evidence (the PAYMENT_LINK /
--     CARRIER_SHIPMENT / REPORT_ALERT / POS_E_RECEIPT / AI_COST_ALERT
--     delivery-evidence seam class), and the idempotence probe reads
--     cleanly on the triple (source_type, source_id, recipient) without
--     colliding with any generic NOTIFICATION-carrying send. The
--     existing generic 'NOTIFICATION' member deliberately does NOT
--     carry this seam: a campaign email is a platform-authored
--     broadcast act with its own evidence row class, never a
--     notification-driven transactional send.
--
--   THE DISCLOSURE: the chain 244 → 245 · ZERO tables (ENTITY_CATALOG
--   stays 504, the Drizzle mirrors unchanged — no column touched) ·
--   ZERO functions (the definer-projection plane untouched) · the
--   permissions drift 483 UNCHANGED (the growth.campaigns.manage key
--   was seeded at 0239) · ROUTE_PERMISSIONS 1,808 → 1,812 + ONE
--   SESSION_ROUTES row (the tips) — the keys-seed-first law held: the
--   wave that needs the members ships them (this file's writer rides
--   the same commit).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE NOTIFICATIONS CATEGORY WIDENING (the 0226 both-domains law:
--    'growth' joins notifications.category AND
--    notification_prefs.category — the union 26 → 27).
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS ck_notifications_category_values;

--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT ck_notifications_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax', 'analytics',
    'governance', 'platform', 'ux', 'growth'
  ));

--> statement-breakpoint
ALTER TABLE "notification_prefs" DROP CONSTRAINT IF EXISTS ck_notification_prefs_category_values;

--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD CONSTRAINT ck_notification_prefs_category_values
  CHECK ("category" IN (
    'limits', 'subscription', 'reconciliation', 'invoice_overdue', 'stock', 'templates', 'crm',
    'einvoicing', 'notes', 'installments', 'budgeting', 'payroll', 'purchasing', 'collections',
    'warranties', 'hr', 'assets', 'quality', 'trade', 'workflow', 'treasury', 'tax', 'analytics',
    'governance', 'platform', 'ux', 'growth'
  ));

--> statement-breakpoint
COMMENT ON CONSTRAINT ck_notifications_category_values ON "notifications" IS
  'PHASE-065 (0245, W-276 — D-16): the 27-member closed category union — growth = the announcement campaigns'' in-app inbox rows (the 062 InboxService delivery lane).';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE OUTBOX SOURCE-TYPE WIDENING (the 0235 data-only precedent:
--    GROWTH_CAMPAIGN joins the delivery-evidence source-type catalog).
--> statement-breakpoint
ALTER TABLE "outbound_messages" DROP CONSTRAINT "ck_outbound_messages_source_type";

--> statement-breakpoint
ALTER TABLE "outbound_messages" ADD CONSTRAINT "ck_outbound_messages_source_type" CHECK (
  "source_type" IS NULL
  OR "source_type" IN (
    'DUNNING_LETTER', 'DIGEST', 'NUDGE', 'MANUAL', 'CALENDAR', 'NOTIFICATION',
    'PAYMENT_LINK', 'CARRIER_SHIPMENT', 'REPORT_SCHEDULE', 'REPORT_ALERT',
    'POS_E_RECEIPT', 'AI_COST_ALERT', 'GROWTH_CAMPAIGN'
  )
);

--> statement-breakpoint
COMMENT ON CONSTRAINT "ck_outbound_messages_source_type" ON "outbound_messages" IS
  'PHASE-041 (why this was sent) + the dated delivery-evidence seams: GROWTH_CAMPAIGN (PHASE-065 0245, W-276 — D-16) = the announcement campaigns'' EMAIL leg (source_id = the campaign id; the outbox row IS the campaign''s email delivery evidence).';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 245)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
