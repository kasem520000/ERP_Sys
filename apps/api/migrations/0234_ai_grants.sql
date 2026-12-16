-- PHASE-064 (W-248 — T-01, the foundation wave, dated 2026-12-16) ·
-- migration 0234 · THE DATA-ONLY GRANTS BLOCK (the 0215/0228/0231
-- pattern): the FIVE permission keys + the THREE feature flags (CR-36
-- b + f — both sides together in the same increment: the matrix §3.40
-- rows + the PERMISSION_SEED_MIGRATIONS list + the permissions-drift
-- spec's own copy + the feature-catalog closed registration extend in
-- the SAME change — the 0152/W-134 lesson).
--
--   §1 THE FIVE KEYS (the drift 472 → 477, zero-drift from the first
--     increment, seed = matrix): the AI family — ai.copilot.use (the
--     conversational assistant over the whitelisted READ tools — every
--     tool call re-checks the acting user's OWN data permissions, the
--     245-discipline law applied to AI exactly as to humans) ·
--     ai.ocr.use (the supplier-invoice OCR queue + the review surface;
--     the confirmation act creates an AP DRAFT only — never a
--     posting) · ai.suggestions.review (the one-click accept/reject
--     plane over the staged suggestions — the executing act rides the
--     underlying documents' OWN flows under the confirming user's
--     identity) · ai.settings.manage (the tenant opt-in + the provider
--     config + the cost caps — the owner's own plane) · ai.audit.view
--     (the interactions + cost ledgers review — the owner's own
--     plane). ROLE GRANTS (the 0056 owner law): the OWNER template
--     gets ALL FIVE; the ACCOUNTANT gets the THREE working keys
--     (ai.copilot.use + ai.ocr.use + ai.suggestions.review — the
--     daily-work surfaces; a working accountant with the financial
--     read permissions is exactly the copilot's user); the other
--     templates get NONE (the five tools are accounting-flavored —
--     the plan's own D-11 reading, disclosed).
--   §2 THE PLAN GRANTS (the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the THREE feature
--     flags — ai.copilot · ai.ocr · ai.suggest — ALL
--     BUSINESS+ENTERPRISE (STARTER none — the 062 F1 law), ALL DEFAULT
--     OFF AT THE SERVICE FLOOR (the tenant opt-in law: the flags grant
--     the ENTITLEMENT; the tenant's own ai_settings.opt_in DEFAULT
--     FALSE is the operational switch — both floors stand together,
--     INV-045). THE KEY-SHAPE LAW (the F1/0006 floor — the 0232
--     correction's own class, re-pinned): every key carries underscore
--     segments ONLY; the phase doc's `ai.copilot.*` notation is the
--     FAMILY, satisfied by the three keys (D-10, disclosed).
--   §3 ROUTE_PERMISSIONS STAY 1,769 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave). PUBLIC_ROUTES STAY 33 (the invoice-by-email intake
--     webhook — D-09's ONE widening — lands at its own wave W-255 with
--     its route row + its dated note). SESSION_ROUTES STAY 73.
--
--   THE D-01/D-16 DISCLOSURE: the chain 233 → 234 · ENTITY_CATALOG 493
--   (ZERO table delta — this migration adds no tables; the two slots'
--   +4 together: 489 → 493) · the permissions drift 472 → 477 (the
--   FIVE keys — zero-drift from the first increment, both sides
--   together) · ROUTE_PERMISSIONS 1,769 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE FIVE PERMISSION KEYS (matrix §3.40; the drift 472 → 477 —
--    zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('ai.copilot.use', 'ai', 'Use the Arabic-first conversational copilot over the whitelisted READ tools (GL balance, customer statement, stock availability, top items, aging summary) — every tool call re-checks the acting user''s OWN data permissions and the copilot refuses rather than improvises; answers carry source links, never financial advice (DF-25/DF-31, INV-045) / استخدام المساعد المحادثي العربي أولاً عبر أدوات القراءة البيضاء: كل نداء أداة يتحقق من صلاحيات المستخدم نفسه، والإجابات بمصادرها بلا نصيحة مالية'),
('ai.ocr.use', 'ai', 'Use the supplier-invoice OCR queue — photo/PDF to staged AP drafts with per-field confidence scores and the human confirmation gate; the confirmation creates a DRAFT through the existing AP flow only, never a posting (DF-26/UX-20, INV-045) / استخدام قائمة قراءة فواتير الموردين ضوئياً: مسودات بدرجات ثقة لكل حقل وتأكيد بشري إلزامي — إنشاء المسودة عبر مسار الذمة القائم فقط ولا ترحيل تلقائي أبداً'),
('ai.suggestions.review', 'ai', 'Review the staged AI suggestions — the one-click accept/reject plane over the GL classification, bank-match, and reorder recommendations; the accepting act executes the EXISTING underlying flows under the confirming user''s own identity (DF-27/DF-34/DF-30, INV-045) / مراجعة الاقتراحات المدرجة: قبول أو رفض بضغطة واحدة، والقبول ينفذ المسارات القائمة بهوية المؤكد نفسه'),
('ai.settings.manage', 'ai', 'Manage the tenant AI settings — the opt-in (default OFF), the provider configuration as data (the port law — credentials sealed, never in the repo), and the cost caps with the hard-stop floor (D-02/D-19, INV-045) / إدارة إعدادات الذكاء الاصطناعي للمستأجر: الاشتراك المعطل افتراضياً وإعداد المزود وسقوف التكلفة الصارمة'),
('ai.audit.view', 'ai', 'View the AI audit and cost ledgers — every model call''s actor, tools, and disposition plus the per-call cost accounting and the cap consumption (INV-045 clauses 3+4) / عرض سجلات تدقيق الذكاء الاصطناعي وتكاليفه: الفاعل والأدوات والنتيجة والتكلفة واستهلاك السقف')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE OWNER ROLE TEMPLATE — ALL FIVE (the 0056 owner law: the
-- tenant-plane family rides the owner template).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'ai.copilot.use',
  'ai.ocr.use',
  'ai.suggestions.review',
  'ai.settings.manage',
  'ai.audit.view'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT TEMPLATE — the THREE working keys (the copilot + the
-- OCR queue + the suggestions review are the daily-work surfaces; the
-- settings/audit planes stay owner-only).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'ai.copilot.use',
  'ai.ocr.use',
  'ai.suggestions.review'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE SALES/PURCHASING/WAREHOUSE/CASHIER/VIEWER/PAYROLL_OFFICER
-- TEMPLATES: NONE (the least-privilege floor disclosed at §1 — the
-- five tools are accounting-flavored; the per-user AI surfaces never
-- widen a data permission the user does not already hold).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the THREE family flags on business + enterprise;
--    STARTER gets none; the template-composable letter recorded (no
--    manifest enablement lands this wave). THE F1 KEY-SHAPE LAW
--    re-pinned: underscore segments ONLY (the 0232 correction class
--    never re-hits).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'ai.copilot'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('ai.copilot' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'ai.ocr'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('ai.ocr' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'ai.suggest'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('ai.suggest' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 234)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
