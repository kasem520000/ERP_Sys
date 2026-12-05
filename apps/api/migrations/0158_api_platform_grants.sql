-- PHASE-055 (W-82 — T-01, dated 2026-12-05) ·
-- migration 0158 · THE DATA-ONLY GRANTS BLOCK (the 0152 §5 pattern — the
-- 0098/0103/0108/0116/0122/0130/0142/0152 precedent): the SEVEN
-- platform.api.* permission keys + the FOUR feature flags.
--
--   §1 THE SEVEN KEYS (D-03 — the drift 394 → 401, zero-drift from
--     the first increment, seed = mirror; the matrix §3.23 rows land in
--     the SAME increment — both sides together): the key pair —
--     platform.api.keys.manage (issue/list/revoke) +
--     platform.api.keys.rotate (the rotation pair's own act) · the
--     allowlist — platform.api.allowlists.manage · the webhook pair —
--     platform.api.webhooks.manage (the endpoints CRUD + enable/disable
--     + the secret rotation + the manual resend — the endpoint's own
--     management surface) + platform.api.deliveries.view (the console
--     read + the payload viewer) · the usage —
--     platform.api.usage.view · the scope picker —
--     platform.api.scopes.manage. [THE NAMING DISCLOSURE: the
--     `platform.` prefix here is the API-platform MODULE namespace
--     (the phase doc §4's own letter), NEVER the platform-staff plane
--     of matrix §3.10 — these are TENANT-plane keys (the settings
--     surfaces), the matrix §3.23 section's own dated header records
--     the distinction.] Role grants: the owner template holds all
--     seven (the integration-admin class — the 0152 ZATCA/ETA trio's
--     own precedent: key issuance creates non-user credentials, the
--     riskiest act on the plane); the accountant + the viewer get
--     NONE (the W-66 whitelist drift class avoided by design — no
--     route-bearing accountant/viewer keys).
--   §2 THE PLAN GRANTS (D-04 — the 0130/0142/0152 precedent verbatim):
--     the FOUR FEATURE FLAGS with THE UNDERSCORE SHAPE (the F1 law,
--     the 0142 ic_trade precedent's own class: the entitlements
--     key-shape floor admits the platform's underscore segments ONLY —
--     the phase doc §4's `platform.api.bi-feeds` spelling renamed
--     `platform.api.bi_feeds` at every site with this dated note):
--     platform.api.keys · platform.api.webhooks · platform.api.public ·
--     platform.api.bi_feeds. [THE THREE-SEGMENT SHAPE DISCLOSURE: the
--     doc §4's own spelling is THREE-segment (platform.api.*) — kept
--     verbatim, disclosed: every standing flag family so far is
--     two-segment; the DB-side ck_entitlements_feature_key_shape admits
--     1–2 dotted continuations (three segments ✓ verified against the
--     0006 CHECK), the closed catalog (FEATURE_DEPS) carries the
--     registration, and NO industry-manifest surface ever sees these
--     keys (NO manifest enablements — plan-gated, never template-
--     gated), so the two-segment zod manifest pattern never applies.] **THE PUBLIC FLAG'S OWN LETTER (the doc
--     §4's explicit sentence: "the public API flag defaults on for
--     enterprise-tier templates only")**: platform.api.public lands on
--     the ENTERPRISE plan row ONLY — business carries the other three;
--     STARTER GETS NONE. NO INDUSTRY-TEMPLATE MANIFEST ENABLEMENTS
--     (the capabilities matrix stays agreeing with zero delta —
--     plan-gated, never template-gated). The closed-catalog
--     registration (FEATURE_DEPS — the W-73 honest-catch lesson) rides
--     the SAME increment at feature-catalog.ts: keys [] (the base),
--     public [keys] + bi_feeds [keys] (the key-authenticated rides),
--     webhooks [] (the session-plane managed engine).
--   §3 ROUTE_PERMISSIONS STAY 1,383 (keys-seed-first — the 0116 §1
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave).
--
--   THE D-02/D-03 DISCLOSURE: the chain 157 → 158 · ENTITY_CATALOG 405
--   (ZERO table delta — this migration adds no tables; the three
--   slots' +5 together: 400 → 405) · the permissions drift 394 → 401
--   (the +7 keys, D-03 — zero-drift from the first increment, both
--   sides together) · ROUTE_PERMISSIONS 1,383 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE SEVEN PERMISSION KEYS + the role grants (matrix §3.23;
--    the drift 394 → 401 — zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('platform.api.keys.manage', 'platform', 'Issue, list, and revoke the tenant API keys — INV-040''s show-once raw, the SHA-256 at rest (T-03) / إصدار مفاتيح API للمستأجر وعرضها وإلغاؤها: المفتاح الخام يُعرض مرة واحدة والهاش هو المخزن'),
('platform.api.keys.rotate', 'platform', 'Rotate a key — the successor pair law: the successor issued and the old key revoked in one transaction (T-03) / تدوير المفتاح: إصدار البديل وإلغاء القديم في معاملة واحدة'),
('platform.api.allowlists.manage', 'platform', 'Manage the per-key IP allowlists — the exact-match law, the empty list = allow-all (T-05) / إدارة قوائم IP المسموحة للمفتاح: التطابق التام والقائمة الفارغة تسمح بالكل'),
('platform.api.webhooks.manage', 'platform', 'Manage the outbound webhook endpoints — the CRUD, the enable/disable, the sealed secret rotation, and the manual resend (T-08/T-11) / إدارة نقاط الويب-هوكس الصادرة: الإنشاء والتعطيل وتدوير السر المختوم وإعادة الإرسال اليدوي'),
('platform.api.deliveries.view', 'platform', 'View the webhook delivery console — the per-endpoint history and the payload viewer (UX-09) / عرض سجل التسليم: تاريخ كل نقطة وعارض الحمولة'),
('platform.api.usage.view', 'platform', 'View the API usage surfaces — the per-key window counters and the tier consumption (T-05) / عرض استخدام الـ API: عدادات النوافذ لكل مفتاح واستهلاك الطبقة'),
('platform.api.scopes.manage', 'platform', 'Pick a key''s scope set at issuance — ⊆ the issuing principal''s own permissions, mirroring the matrix (T-04) / اختيار نطاقات المفتاح عند الإصدار: ضمن صلاحيات المُصدر نفسه مرآةً للمصفوفة')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- The owner template holds all seven (the integration-admin class —
-- key issuance creates non-user credentials, the riskiest act on the
-- plane; the 0152 ZATCA/ETA trio precedent).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'platform.api.keys.manage', 'platform.api.keys.rotate',
  'platform.api.allowlists.manage',
  'platform.api.webhooks.manage', 'platform.api.deliveries.view',
  'platform.api.usage.view', 'platform.api.scopes.manage'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT + THE VIEWER TEMPLATES: NONE — the integration-admin
-- plane (no route-bearing accountant/viewer keys; the identity-flows
-- checklist floor's whitelist untouched — the W-66 drift class
-- avoided by design).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the FOUR flags; the public flag ON for the
--    enterprise row ONLY (the doc §4's own letter); STARTER gets
--    none; business + enterprise carry the other three.
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'platform.api.keys', 'platform.api.webhooks', 'platform.api.bi_feeds'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('platform.api.keys' = ANY("feature_keys"));

--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'platform.api.public'
])
WHERE "key" = 'enterprise'
  AND NOT ('platform.api.public' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 158)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
