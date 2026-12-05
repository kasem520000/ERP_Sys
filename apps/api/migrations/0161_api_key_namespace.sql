-- PHASE-055 (W-84 — T-04, dated 2026-12-05) ·
-- migration 0161 · THE API KEY NAMESPACE RENAME COMPANION (the F1-style
-- dated correction's convergence slot — the 0060 law, the PHASE-052 W-43
-- ruling (ب) precedent verbatim): `platform.*` is the NEVER-TENANT-
-- ASSIGNABLE namespace (matrix §3.10 + the identity-flows checklist's
-- own law), and the API-platform settings keys are TENANT-plane — they
-- ship as **api.\*** (0158's amended letter; the committed W-82 letter
-- seeded platform.api.* for one wave). This slot converges any DB that
-- applied the earlier letter: DELETE the seven platform.api.* rows
-- (grants first — the FK) + re-INSERT as api.* + re-grant the owner
-- template. IDEMPOTENT on the amended from-zero chain: the deletes find
-- nothing, the inserts ON CONFLICT, the grants ON CONFLICT DO NOTHING.
--
--   THE ROUTE PATHS keep the /api/v1/platform/api-keys settings-plane
--   grouping (paths are not keys); THE FEATURE FLAGS keep their
--   platform.api.* shape (the ENTITLEMENT plane — plans.feature_keys,
--   a different namespace with its own catalog where platform.* flags
--   already live) — both records in 0158's amended header.
--
--   THE DISCLOSURE: zero table delta (the catalog stays 405); the drift
--   401 = 401 UNCHANGED (the seven keys renamed, never added — both
--   sides together in the amended 0158 + the matrix §3.31); the chain
--   160 → 161.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The rename convergence (grants first — the FK; idempotent).
--> statement-breakpoint
DELETE FROM "role_permissions"
WHERE "permission_id" IN (
  'platform.api.keys.manage', 'platform.api.keys.rotate',
  'platform.api.allowlists.manage',
  'platform.api.webhooks.manage', 'platform.api.deliveries.view',
  'platform.api.usage.view', 'platform.api.scopes.manage'
);
--> statement-breakpoint
DELETE FROM "permissions"
WHERE "key" IN (
  'platform.api.keys.manage', 'platform.api.keys.rotate',
  'platform.api.allowlists.manage',
  'platform.api.webhooks.manage', 'platform.api.deliveries.view',
  'platform.api.usage.view', 'platform.api.scopes.manage'
);
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('api.keys.manage', 'api', 'Issue, list, and revoke the tenant API keys — INV-040''s show-once raw, the SHA-256 at rest (T-03) / إصدار مفاتيح API للمستأجر وعرضها وإلغاؤها: المفتاح الخام يُعرض مرة واحدة والهاش هو المخزن'),
('api.keys.rotate', 'api', 'Rotate a key — the successor pair law: the successor issued and the old key revoked in one transaction (T-03) / تدوير المفتاح: إصدار البديل وإلغاء القديم في معاملة واحدة'),
('api.allowlists.manage', 'api', 'Manage the per-key IP allowlists — the exact-match law, the empty list = allow-all (T-05) / إدارة قوائم IP المسموحة للمفتاح: التطابق التام والقائمة الفارغة تسمح بالكل'),
('api.webhooks.manage', 'api', 'Manage the outbound webhook endpoints — the CRUD, the enable/disable, the sealed secret rotation, and the manual resend (T-08/T-11) / إدارة نقاط الويب-هوكس الصادرة: الإنشاء والتعطيل وتدوير السر المختوم وإعادة الإرسال اليدوي'),
('api.deliveries.view', 'api', 'View the webhook delivery console — the per-endpoint history and the payload viewer (UX-09) / عرض سجل التسليم: تاريخ كل نقطة وعارض الحمولة'),
('api.usage.view', 'api', 'View the API usage surfaces — the per-key window counters and the tier consumption (T-05) / عرض استخدام الـ API: عدادات النوافذ لكل مفتاح واستهلاك الطبقة'),
('api.scopes.manage', 'api', 'Pick a key''s scope set at issuance — ⊆ the issuing principal''s own permissions, mirroring the matrix (T-04) / اختيار نطاقات المفتاح عند الإصدار: ضمن صلاحيات المُصدر نفسه مرآةً للمصفوفة')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- The owner re-grant (the integration-admin class — unchanged).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'api.keys.manage', 'api.keys.rotate',
  'api.allowlists.manage',
  'api.webhooks.manage', 'api.deliveries.view',
  'api.usage.view', 'api.scopes.manage'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 161)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
