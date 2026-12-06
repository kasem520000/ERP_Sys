-- PHASE-056 (W-97 — T-01, dated 2026-12-06) ·
-- migration 0169 · THE DATA-ONLY GRANTS BLOCK (the 0152 §5/0158 pattern —
-- the 0098/0103/0108/0116/0122/0130/0142/0152/0158 precedent): the EIGHT
-- permission keys + the SIX feature flags.
--
--   §1 THE EIGHT KEYS (D-03 — the drift 402 → 410, zero-drift from
--     the first increment, seed = mirror; the matrix §3.32 rows land in
--     the SAME increment — both sides together): the payment-links pair —
--     billing.payment_links.manage (the link lifecycle: issue/list/cancel/
--     resend — INV-041's idempotent posting rides the ledger, never this
--     key's concern) · the refunds — billing.refunds.manage (full/partial,
--     the reversal journals' own act) · the BNPL — billing.bnpl.manage
--     (G-74's capture floor: the installment plans + the fee/cost
--     entries) · the connections — integrations.channels.manage (the
--     OAuth connect/refresh/disconnect + the health surfaces) · the
--     staging — integrations.staging.manage (the import batches + the
--     review queue + the never-auto-post mapping) · the carriers —
--     integrations.carriers.manage (the quotes/labels/tracking on the
--     invoice) · the bank feeds — integrations.bank_feeds.manage (the
--     aggregator imports into the EXISTING reconciliation) · the
--     marketplaces — integrations.marketplaces.manage (the SP-API
--     documented paths' configuration surface). Role grants: the owner
--     template holds ALL EIGHT (the integration-admin class — the 0158
--     precedent); the accountant template the FOUR FINANCE KEYS
--     (billing.payment_links.manage · billing.refunds.manage ·
--     billing.bnpl.manage · integrations.bank_feeds.manage — the 0142
--     precedent's finance-plane class: the money rails are the
--     accountant's own plane; the four integration-admin keys stay
--     owner-only); the viewer + the cashier get NONE.
--   §2 THE PLAN GRANTS (D-04 — the 0035/0130/0142/0152/0158 precedent):
--     the SIX FEATURE FLAGS with THE UNDERSCORE SHAPE (the F1 law —
--     the two-segment business flags the doc §4 names verbatim):
--     billing.payment_links · billing.bnpl · integrations.commerce ·
--     integrations.carriers · integrations.marketplaces ·
--     integrations.bank_feeds — BUSINESS+ENTERPRISE (the payments &
--     commerce segment is the business-tier sellable-foundation promise
--     this wave completes; STARTER NONE). THE DOC §4's OWN LETTER
--     ("template-composable grants") recorded: the flags are composable
--     into industry templates (the manifest feature structure may
--     enable them) — NO manifest enablement lands THIS wave (no
--     template requires payment rails by default; the closed-catalog
--     registration rides the same increment at feature-catalog.ts).
--   §3 ROUTE_PERMISSIONS STAY 1,402 (keys-seed-first — the 0116 §1
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave).
--
--   THE D-02/D-03 DISCLOSURE: the chain 168 → 169 · ENTITY_CATALOG 412
--   (ZERO table delta — this migration adds no tables; the five slots'
--   +7 together: 405 → 412) · the permissions drift 402 → 410 (the +8
--   keys, D-03 — zero-drift from the first increment, both sides
--   together) · ROUTE_PERMISSIONS 1,402 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE EIGHT PERMISSION KEYS + the role grants (matrix §3.32;
--    the drift 402 → 410 — zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('billing.payment_links.manage', 'billing', 'Manage the invoice payment links — issue, list, cancel, and resend; the hosted-checkout rail (INV-041''s posting rides the provider-event ledger) / إدارة روابط دفع الفواتير: الإصدار والإلغاء وإعادة الإرسال عبر مسار الدفع المستضاف'),
('billing.refunds.manage', 'billing', 'Manage the refunds against paid invoices — full and partial, posting the reversal journals / إدارة المرتجعات المالية للفواتير المدفوعة: كليّة أو جزئية بقيد عكسي'),
('billing.bnpl.manage', 'billing', 'Manage the BNPL capture — the Tamara/Tabby-style installment plans with G-74''s fee and installment cost entries / إدارة التقاط التمويل بالتقسيط: خطط الأقساط بمحاسبة الرسوم وتكلفة التقسيط'),
('integrations.channels.manage', 'integrations', 'Manage the commerce channel connections — the OAuth connect, the token refresh, the disconnect, and the health surfaces (Salla/Zid/Shopify/WooCommerce) / إدارة اتصالات قنوات التجارة: الربط وتدوير الرموز والفصل وحالة الاتصال'),
('integrations.staging.manage', 'integrations', 'Manage the store order staging — the import batches, the item match review queue, and the never-auto-post mapping to invoice drafts / إدارة استيعاب طلبات المتاجر: دفعات الاستيراد وقائمة مراجعة المطابقة والترحيل اليدوي لمسودات الفواتير'),
('integrations.carriers.manage', 'integrations', 'Manage the carrier shipments — the rate quotes, the label generation, and the tracking milestones on the invoice (Aramex/SMSA/DHL) / إدارة شحنات الناقلين: عروض الأسعار وإنشاء الملصقات ومراحل التتبع على الفاتورة'),
('integrations.bank_feeds.manage', 'integrations', 'Manage the aggregator bank-feed imports into the existing bank reconciliation / إدارة استيراد كشوف البنوك عبر المجمّع إلى التسوية المصرفية القائمة'),
('integrations.marketplaces.manage', 'integrations', 'Manage the marketplace integration paths — the SP-API connection model and the ingestion configuration (Amazon/Noon) / إدارة مسارات تكامل الأسواق: نموذج الاتصال وإعدادات الاستيعاب')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- The owner template holds ALL EIGHT (the integration-admin class —
-- the 0158 precedent: the connectors create non-user credentials and
-- money rails, the riskiest acts on the plane).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'billing.payment_links.manage', 'billing.refunds.manage',
  'billing.bnpl.manage',
  'integrations.channels.manage', 'integrations.staging.manage',
  'integrations.carriers.manage', 'integrations.bank_feeds.manage',
  'integrations.marketplaces.manage'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT TEMPLATE: the FOUR FINANCE KEYS (the 0142 precedent's
-- finance-plane class — the money rails are the accountant's own plane);
-- the four integration-admin keys stay OWNER-ONLY (the 0158 class).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'billing.payment_links.manage', 'billing.refunds.manage',
  'billing.bnpl.manage', 'integrations.bank_feeds.manage'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE VIEWER + THE CASHIER TEMPLATES: NONE — no read-only mirror keys
-- this wave (the boards' read surface rides the module's own manage
-- keys' listings; the W-110 web plane lands the screens on the same
-- keys, the DATA-SLOT law).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the SIX flags on business + enterprise (D-04);
--    STARTER gets none; the template-composable letter recorded (no
--    manifest enablement lands this wave).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'billing.payment_links', 'billing.bnpl',
  'integrations.commerce', 'integrations.carriers',
  'integrations.marketplaces', 'integrations.bank_feeds'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('billing.payment_links' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 169)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
