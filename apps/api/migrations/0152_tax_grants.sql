-- PHASE-054 (W-67 — T-01, dated 2026-12-02) ·
-- migration 0152 · THE DATA-ONLY GRANTS BLOCK (the 0142 §5 pattern — the
-- 0098/0103/0108/0116/0122/0130/0142 precedent): the FOURTEEN tax.*
-- permission keys + the SIX feature flags on business+enterprise at the
-- declared neutral zero.
--
--   §1 THE FOURTEEN KEYS (D-03 — the drift 380 → 394, zero-drift from
--     the first increment, seed = mirror; the matrix §3.7 rows land in
--     the SAME increment — both sides together): the provision pair —
--     tax.provisions.view + tax.provisions.run (X-01/G-71 — the CIT
--     runs + the worksheet mode) · the declaration pair —
--     tax.declarations.view + tax.declarations.file (X-06/X-07 — the
--     filing workflow with INV-039's immutability) · the WHT —
--     tax.withholding.manage (X-03/G-72) · the excise —
--     tax.excise.manage (X-04) · the stamp — tax.stamp.manage (X-05) ·
--     the calendar pair — tax.calendar.view + tax.calendar.manage
--     (X-11/G-08) · the audit file — tax.audit_file.export (X-12) ·
--     the transfer-pricing — tax.transfer_pricing.view (X-13) · the
--     ZATCA pair — tax.zatca.manage + tax.zatca.submit (X-08 — the CSID
--     lifecycle + the clearance/reporting pipeline) · the ETA —
--     tax.eta.manage (X-09 — the stub + the mirror pipeline).
--     [THE HONEST COUNT, D-03: the phase doc §4's letter names eleven
--     FAMILIES ("provisions, declarations, withholding, excise, stamp,
--     calendar, audit export, transfer-pricing extracts, zatca manage,
--     zatca submit, eta manage") — the matrix conventions' view/run +
--     view/file + view/manage splits carry the families to FOURTEEN
--     keys, the count pinned honestly at the wave; the doc's own §4
--     count undercounts its own families.]
--     Role grants: the owner template holds all fourteen; the
--     accountant template the working-plane eleven (the provisions pair
--     · the declarations pair · the WHT · the excise · the stamp · the
--     calendar pair · the audit-file export · the TP view — the
--     accountant is the tax filer's daily user); the ZATCA/ETA
--     integration-admin trio stays OWNER-ONLY (the certificate +
--     submission surfaces — the existing tax.einvoicing.manage risky
--     precedent's own class); the VIEWER template gets NONE (the
--     specialist planes — no route-bearing viewer keys, no whitelist
--     change; the W-66 viewer-checklist drift class avoided by
--     design).
--   §2 THE PLAN GRANTS (D-04 — the 0130/0142 precedent verbatim):
--     business + enterprise carry the SIX FEATURE FLAGS — the doc
--     §4's six with THE UNDERSCORE SHAPE (the F1 law, the 0142
--     ic_trade precedent's own class: the entitlements key-shape floor
--     (0122's CHECK) admits the platform's underscore segments ONLY —
--     the phase doc §4's `tax.zatca-phase2` spelling renamed
--     `tax.zatca_phase2` at every site with this dated note):
--     tax.corporate · tax.withholding · tax.calendar ·
--     tax.audit_file · tax.zatca_phase2 · tax.eta. STARTER GETS NONE.
--     NO INDUSTRY-TEMPLATE MANIFEST ENABLEMENTS (the capabilities
--     matrix stays agreeing with zero delta — plan-gated, never
--     template-gated). The intangibles class rides the fixed-assets
--     surfaces' existing entitlement (the register extension, never a
--     parallel surface); the EPS rides the statements' existing reads
--     — the doc's own §4 count (six) stands.
--   §3 ROUTE_PERMISSIONS STAY 1,333 (keys-seed-first — the 0116 §1
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave).
--
--   THE D-02 DISCLOSURE: the chain 151 → 152 · ENTITY_CATALOG 400
--   (ZERO table delta — this migration adds no tables; the five slots'
--   +14 together: 386 → 400) · the permissions drift 380 → 394 (the
--   +14 keys, D-03 — zero-drift from the first increment, both sides
--   together) · ROUTE_PERMISSIONS 1,333 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE FOURTEEN PERMISSION KEYS + the role grants (matrix §3.7;
--    the drift 380 → 394 — zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('tax.provisions.view', 'tax', 'View the CIT provision runs — the jurisdiction profiles, the computed bases, the worksheet mode (X-01) / عرض دورات احتياطي ضريبة أرباح الشركات: الملفات والوعية المحتسبة ووضع ورقة العمل'),
('tax.provisions.run', 'tax', 'Compute and post the CIT provision runs — G-71''s balanced accrual journals, refused at RATE_UNVERIFIED for unverified profiles (X-01) / احتساب وترحيل دورات الاحتياطي: قيود الاستحقاق المتوازنة، ورفض الترحيل قبل التحقق من النسبة'),
('tax.declarations.view', 'tax', 'View the non-VAT declarations — CIT/ZAKAT/WHT/EXCISE/STAMP (X-06/X-07) / عرض الإقرارات غير المتعلقة بالقيمة المضافة'),
('tax.declarations.file', 'tax', 'The declaration filing workflow — prepare → verify → file → archive, INV-039''s immutability once filed (X-06/X-07) / دورة إيداع الإقرارات: التقديم والتحقق والإيداع والأرشفة، والثبات بعد الإيداع'),
('tax.withholding.manage', 'tax', 'Manage the WHT rules and certificates — the rule-matched deduction at posting, G-72''s payable balance (X-03) / إدارة قواعد الاستقطاع وشهاداته: الخصم المبنى على القاعدة عند الترحيل وتوازن المطلوب'),
('tax.excise.manage', 'tax', 'Manage the excise positions — the excise-tagged items'' register feeding the excise declarations (X-04) / إدارة مراكز الضريبة الانتقائية: سجل الأصناف الموسومة وتغذية الإقرارات'),
('tax.stamp.manage', 'tax', 'Manage the stamp duty registers — the stamped-document classes feeding the stamp declarations (X-05) / إدارة سجلات رسوم الدمغة: أصناف المستندات الموسومة وتغذية الإقرارات'),
('tax.calendar.view', 'tax', 'View the tax calendar and the obligation tracker — the upcoming dues and the completion states (X-11/G-08) / عرض تقويم الضرائب ومتتبع الالتزامات: الاستحقاقات القادمة وحالات الإنجاز'),
('tax.calendar.manage', 'tax', 'Manage the tax calendar definitions and the obligation completion states (X-11/G-08) / إدارة تعريفات التقويم وحالات إنجاز الالتزامات'),
('tax.audit_file.export', 'tax', 'Run the SAF-T-style audit file export wizard (X-12) / تشغيل معالج تصدير ملف التدقيق بنمط SAF-T'),
('tax.transfer_pricing.view', 'tax', 'View the transfer-pricing disclosure extracts — the related-party transaction extracts (X-13) / عرض مستخرجات تسعير التحويل: مستخرجات معاملات الأطراف المرتبطة'),
('tax.zatca.manage', 'tax', 'Manage the ZATCA Phase-2 CSID certificates — the EIAS enrollment/renewal/status lifecycle (X-08) / إدارة شهادات CSID للفوترة السعودية: دورة التسجيل والتجديد والحالة'),
('tax.zatca.submit', 'tax', 'Submit the standard invoices on the ZATCA clearance/reporting pipeline — the rejection triage and resubmission (X-08) / إرسال الفواتير المعيارية عبر مسار المخالصة والإبلاغ ومعالجة الرفض وإعادة الإرسال'),
('tax.eta.manage', 'tax', 'Manage the Egypt ETA adapter surface — the documented stub refusing live submission until verification (X-09) / إدارة واجهة هيئة الضرائب المصرية: الرفض الموثق حتى إتمام التحقق')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- The owner template holds all fourteen.
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'tax.provisions.view', 'tax.provisions.run',
  'tax.declarations.view', 'tax.declarations.file',
  'tax.withholding.manage', 'tax.excise.manage', 'tax.stamp.manage',
  'tax.calendar.view', 'tax.calendar.manage',
  'tax.audit_file.export', 'tax.transfer_pricing.view',
  'tax.zatca.manage', 'tax.zatca.submit', 'tax.eta.manage'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- The accountant template: the working-plane eleven (the tax filer's
-- daily surface); the ZATCA/ETA integration-admin trio stays
-- OWNER-ONLY (the existing tax.einvoicing.manage risky precedent's
-- own class).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'tax.provisions.view', 'tax.provisions.run',
  'tax.declarations.view', 'tax.declarations.file',
  'tax.withholding.manage', 'tax.excise.manage', 'tax.stamp.manage',
  'tax.calendar.view', 'tax.calendar.manage',
  'tax.audit_file.export', 'tax.transfer_pricing.view'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE VIEWER TEMPLATE: NONE — the specialist planes (no route-bearing
-- viewer keys; the identity-flows checklist floor's whitelist untouched
-- — the W-66 drift class avoided by design).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — business + enterprise carry the SIX flags;
--    STARTER stays at THE DECLARED NEUTRAL ZERO (the 0130/0142
--    precedent — the compliance pack is a horizontal capability, not a
--    starter feature).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'tax.corporate', 'tax.withholding', 'tax.calendar',
  'tax.audit_file', 'tax.zatca_phase2', 'tax.eta'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('tax.corporate' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 152)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
