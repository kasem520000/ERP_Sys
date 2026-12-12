-- PHASE-061 (W-193 — T-01, dated 2026-12-12) ·
-- migration 0215 · THE DATA-ONLY GRANTS BLOCK (the 0206 pattern — the
-- 0044/0046/0047 → 0152/0158/0169/0179/0187/0195/0200/0206 precedent):
-- the FIVE permission keys + the ONE feature flag (CR-36 b + f — both
-- sides together in the same increment: the matrix §3.37 rows + the
-- PERMISSION_SEED_MIGRATIONS list + the permissions-drift spec's own
-- copy extend in the SAME change — the 0152/W-134 lesson).
--
--   §1 THE FIVE KEYS (the drift 454 → 459, zero-drift from the first
--     increment, seed = mirror): the POS & retail depth family —
--     pos.loyalty (the programs/accounts admin + the ledger reads) ·
--     pos.gift_cards (the card register + the issue/top-up acts) ·
--     pos.hardware (the hardware profiles + the settings panel + the
--     test actions) · pos.api_tokens (the external-POS token admin —
--     the RISKY surface: a token pushes orders, hence its own key
--     never folded into a broader one) · pos.e_receipts (the e-receipt
--     settings + the dispatch register).
--     ROLE GRANTS — the tenant-plane family (never platform.*): the
--     OWNER template gets ALL FIVE (the 0056 owner law); the
--     ACCOUNTANT gets the financial two (loyalty + gift_cards — the
--     liability family the close reads); the
--     sales/cashier/warehouse/viewer/payroll_officer templates get
--     NONE. THE LEAST-PRIVILEGE FLOOR (the plan's own reading,
--     disclosed): the cashier's checkout-level acts — the points
--     earn/redeem, the gift-card tender, the e-receipt toggle — ride
--     the EXISTING pos.sales.sell key (the sale act carries them);
--     the five NEW keys gate the back-office admin planes only.
--   §2 THE PLAN GRANTS (the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the ONE feature
--     flag — pos.retail_suite (the loyalty/gift-card/e-receipt/
--     hardware family — template-composable for retail-facing
--     industry templates first) — BUSINESS+ENTERPRISE (STARTER none;
--     the F1 law; no manifest enablement lands this wave).
--   §3 ROUTE_PERMISSIONS STAY 1,693 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave). PUBLIC_ROUTES STAY 31 (the external push endpoint's
--     public slot + its definer land with the ext-API wave per the
--     055 public-auth precedent).
--
--   THE D-01 DISCLOSURE: the chain 214 → 215 · ENTITY_CATALOG 472
--   (ZERO table delta — this migration adds no tables; the three
--   slots' +7 together: 465 → 472) · the permissions drift 454 → 459
--   (the +5 keys — zero-drift from the first increment, both sides
--   together) · ROUTE_PERMISSIONS 1,693 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE FIVE PERMISSION KEYS (matrix §3.37; the drift 454 → 459 —
--    zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('pos.loyalty', 'pos', 'Manage the loyalty programs — the earn rules, the tier ladder, the expiry policy, the per-customer accounts and the earn/redeem/expire ledger (S-08) / إدارة برامج الولاء: قواعد الكسب والمستويات والانتهاء وحسابات العملاء وسجل الكسب والاستبدال'),
('pos.gift_cards', 'pos', 'Manage the gift cards — the issue/top-up/redeem/expire register and the liability reconciliation (S-09) / إدارة بطاقات الهدايا: الإصدار والشحن والاستبدال والانتهاء مع تسوية الالتزام'),
('pos.hardware', 'pos', 'Manage the cashier hardware profiles — the printers, drawers, displays, scales and label printers over WebUSB/WebSerial or the desktop bridge (IN-12) / إدارة عتادة الكاشير: الطابعات والأدراج والشاشات والموازين عبر WebUSB/WebSerial أو جسر سطح المكتب'),
('pos.api_tokens', 'pos', 'Manage the external-POS API tokens — the scoped, rotatable credentials for third-party order push (N-16/IN-11); the risky surface with its own key / إدارة رموز واجهة نقاط البيع الخارجية: رموز بنطاقات قابلة للتدوير لدفع الطلبات'),
('pos.e_receipts', 'pos', 'Manage the e-receipt settings — the email/WhatsApp dispatch defaults and the channel message log reads / إدارة إعدادات الإيصالات الإلكترونية: قنوات البريد وواتساب وسجل الرسائل')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE OWNER ROLE TEMPLATE — ALL FIVE (the 0056 owner law: the
-- non-platform family rides the owner template).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'pos.loyalty', 'pos.gift_cards', 'pos.hardware',
  'pos.api_tokens', 'pos.e_receipts'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT TEMPLATE — the financial two (the liability family
-- the close reads: loyalty + gift cards).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'pos.loyalty', 'pos.gift_cards'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE SALES/CASHIER/WAREHOUSE/VIEWER/PAYROLL_OFFICER TEMPLATES: NONE —
-- the back-office admin planes (the 0056 dunning class); the cashier's
-- checkout-level acts ride the EXISTING pos.sales.sell key (the
-- least-privilege floor, the plan's own reading disclosed at §1).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the ONE flag on business + enterprise; STARTER
--    gets none; the template-composable letter recorded (no manifest
--    enablement lands this wave).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'pos.retail_suite'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('pos.retail_suite' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 215)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
