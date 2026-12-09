-- PHASE-059 (W-153 — T-01, dated 2026-12-09) ·
-- migration 0195 · THE DATA-ONLY GRANTS BLOCK (the 0187 pattern — the
-- 0044/0046/0047 → 0152/0158/0169/0179/0187 precedent): the TEN
-- permission keys + the ONE feature flag.
--
--   §1 THE TEN KEYS (the drift 431 → 441, zero-drift from the first
--     increment, seed = mirror; the matrix §3.35 rows land in the SAME
--     increment — both sides together; the PERMISSION_SEED_MIGRATIONS
--     list extends in the SAME change — the 0152 lesson): the platform
--     operations family — platform.backups (the backup + drill register)
--     · platform.exports (the portability bundle register) ·
--     platform.quotas (the quota register + the enforcement config) ·
--     platform.jobs (the background-jobs console over pg-boss) ·
--     platform.support (the ticket agent workspace) · platform.status
--     (the component/incident operations) · platform.kb (the knowledge
--     base authoring + moderation) · platform.finops (the cost views) ·
--     platform.archival (the cold-storage policy register) ·
--     platform.sandboxes (the sandbox lifecycle console).
--     ROLE GRANTS — THE 0060 LAW (carried verbatim from W-84, the 052
--     W-43 precedent): platform.* is NEVER tenant-assignable. The TEN
--     keys grant to the platform_admin ROLE TEMPLATE ONLY (tenant_id
--     NULL — the 0005 §platform_admin law: "platform staff only, never
--     holds tenant roles"); the owner/viewer/accountant templates get
--     NONE (the identity-flows DB spec's platform-key pin extends in
--     the SAME increment: the platform_admin grant count 10 → 20).
--     The TENANT-FACING reads (the in-app health panel, the own-quota
--     usage) ride SESSION_ROUTES under the BR-039 derived-only pattern
--     — never these keys.
--   §2 THE PLAN GRANTS (the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the ONE feature
--     flag — platform.ops_console — BUSINESS+ENTERPRISE (the Stage-14
--     enterprise gate; STARTER NONE). THE TEMPLATE-COMPOSABLE LETTER
--     recorded: a flag may compose into industry templates — NO
--     manifest enablement lands THIS wave. The public trust surfaces
--     (the status page, the support portal, the knowledge base) are
--     UNGATED PUBLIC ROUTES (the phase doc §4's own letter); the
--     sandbox behavior is the 0060 tenant-kind plane (never a feature
--     key).
--   §3 ROUTE_PERMISSIONS STAY 1,562 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave). PUBLIC_ROUTES STAY 22 (the public routes land WITH the
--     service waves + their definer slots).
--
--   THE D-01 DISCLOSURE: the chain 194 → 195 · ENTITY_CATALOG 447 (ZERO
--   table delta — this migration adds no tables; the four slots'
--   +10 together: 437 → 447) · the permissions drift 431 → 441 (the
--   +10 keys — zero-drift from the first increment, both sides
--   together) · ROUTE_PERMISSIONS 1,562 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE TEN PERMISSION KEYS + the platform_admin grants (matrix §3.35;
--    the drift 431 → 441 — zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('platform.backups', 'platform', 'Manage the per-tenant backup + restore plane — the snapshot jobs, the recorded drills with the end-to-end timings, and the restore path (H-19) / إدارة النسخ الاحتياطي والاستعادة: المهام والتدريبات الموثقة بالتوقيتات ومسار الاستعادة'),
('platform.exports', 'platform', 'Manage the full-data export bundles — the portability register with the versioned schema manifest and the reconstruction drills (TB-32) / إدارة حزم التصدير الكامل: قابلية النقل مع قائمة المخطط وأدلة إعادة البناء'),
('platform.quotas', 'platform', 'Manage the tenant quotas — the four axes, the warning thresholds, and the BLOCK | WARN overage policy / إدارة حصص المستأجرين: المحاور الأربعة وعتبات التحذير وسياسة التجاوز'),
('platform.jobs', 'platform', 'Operate the background-jobs console — the pg-boss queue list, the retries, and the dead-letter inspection, every action audited / تشغيل لوحة الوظائف الخلفية: الطوابير وإعادة المحاولة وفحص الرسائل الميتة'),
('platform.support', 'platform', 'Operate the support ticket workspace — the queue, the threading, the assignment, and the moderation (a human marks SPAM) / تشغيل مساحة تذاكر الدعم: الطابور والمحادثات والإسناد'),
('platform.status', 'platform', 'Operate the public status surfaces — the components, the incidents feed, and the SLA publication / تشغيل صفحات الحالة العامة: المكونات وتغذية الحوادث ونشر اتفاقية الخدمة'),
('platform.kb', 'platform', 'Author and moderate the public knowledge base — the bilingual pair law and the DRAFT → PUBLISHED ladder / تأليف وإدارة قاعدة المعرفة العامة الثنائية'),
('platform.finops', 'platform', 'View the FinOps cost surfaces — the billing ingestion and the per-tenant/module allocation views / عرض أسطح تكاليف التشغيل: الاستيعاب وآراء التوزيع'),
('platform.archival', 'platform', 'Manage the cold-storage archival policies — the per-class registers and the restore-from-archive path / إدارة سياسات الأرشفة الباردة مع مسار الاستعادة'),
('platform.sandboxes', 'platform', 'Operate the sandbox lifecycle console — the provisioning (the 040 plane) and the auto-expiry evidence / تشغيل لوحة دورة حياة الصناديق المعزولة وأدلة الانتهاء التلقائي')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE PLATFORM_ADMIN ROLE TEMPLATE ONLY (the 0060 law — never
-- tenant-assignable; the 0005 platform_admin grant law re-run for the
-- TEN new keys).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'platform.backups', 'platform.exports', 'platform.quotas', 'platform.jobs',
  'platform.support', 'platform.status', 'platform.kb', 'platform.finops',
  'platform.archival', 'platform.sandboxes'
)
WHERE r."key" = 'platform_admin' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE OWNER/ACCOUNTANT/VIEWER/CASHIER TEMPLATES: NONE — platform.* is
-- never tenant-assignable (the 0060 law; the identity-flows spec's
-- platform-key pin extends in the same increment: 10 → 20).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANT — the ONE flag on business + enterprise; STARTER
--    gets none; the template-composable letter recorded (no manifest
--    enablement lands this wave).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'platform.ops_console'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('platform.ops_console' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 195)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
