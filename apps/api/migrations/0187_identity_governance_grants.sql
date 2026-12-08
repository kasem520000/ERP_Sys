-- PHASE-058 (W-133 — T-01, dated 2026-12-08) ·
-- migration 0187 · THE DATA-ONLY GRANTS BLOCK (the 0179 pattern — the
-- 0044/0046/0047 → 0152/0158/0169/0179 precedent): the FIFTEEN
-- permission keys + the TWO feature flags.
--
--   §1 THE FIFTEEN KEYS (D-19 — the drift 416 → 431, zero-drift from
--     the first increment, seed = mirror; the matrix §3.34 rows land in
--     the SAME increment — both sides together; the PERMISSION_SEED_
--     MIGRATIONS list extends in the SAME change — the 0152 lesson):
--     the identity family — identity.sso (the SSO configuration
--     register + the test-this-configuration harness) · identity.scim
--     (the SCIM token console + the provisioning plane's admin reads) ·
--     identity.ldap (the LDAP bridge register) · identity.passkeys
--     (the admin passkey management — the SELF plane rides the session
--     routes, the notifications self-plane pattern) · the governance
--     family — governance.dsr (the data-subject-request register) ·
--     governance.consent (the consent register) · governance.retention
--     (the retention policies + the dry-run + the runs) ·
--     governance.audit (the internal audit module) · governance.risk
--     (the risk register) · governance.fraud (the rules engine + the
--     case queue) · governance.sod (the SoD matrix) ·
--     governance.signatures (the e-signature register) — the twelve
--     §4 keys · PLUS the three the v3.1/CR-46 scope extension adds:
--     governance.authority (the L1-13 signing-authority matrix) ·
--     governance.resolutions (the L1-17 board-resolutions register) ·
--     governance.contracts (the L1-19 contractual-compliance
--     register). Role grants: the owner template holds ALL FIFTEEN
--     (the governance-admin class); the accountant gets the four
--     finance-adjacent keys (governance.signatures ·
--     governance.authority · governance.resolutions ·
--     governance.contracts — the audit-trail reads the finance plane
--     consumes); the viewer gets the read surface rides — NONE (the
--     boards' read surface rides the module's own manage keys, the
--     0169 viewer precedent's own class).
--   §2 THE PLAN GRANTS (D-19 — the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the TWO feature
--     flags with THE UNDERSCORE SHAPE — identity.enterprise_sso +
--     governance.suite — BUSINESS+ENTERPRISE (the Stage-14 enterprise
--     gate; STARTER NONE). THE TEMPLATE-COMPOSABLE LETTER recorded: a
--     flag may compose into industry templates (the manifest feature
--     structure may enable it) — NO manifest enablement lands THIS
--     wave (no template requires the governance suite by default).
--   §3 ROUTE_PERMISSIONS STAY 1,473 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave).
--
--   THE D-02/D-03 DISCLOSURE: the chain 186 → 187 · ENTITY_CATALOG 437
--   (ZERO table delta — this migration adds no tables; the six slots'
--   +17 together: 420 → 437) · the permissions drift 416 → 431 (the
--   +15 keys, D-19 — zero-drift from the first increment, both sides
--   together) · ROUTE_PERMISSIONS 1,473 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE FIFTEEN PERMISSION KEYS + the role grants (matrix §3.34;
--    the drift 416 → 431 — zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('identity.sso', 'identity', 'Manage the SSO configurations — the SAML metadata import and the OIDC discovery with the strict-verification harness and the test-this-configuration button / إدارة الدخول الموحد: بيانات SAML واكتشاف OIDC مع حرف التحقق الصارم وزر الاختبار'),
('identity.scim', 'identity', 'Manage the SCIM 2.0 provisioning plane — the token console (hashed, rotatable, last-used audited) and the provisioning audit / إدارة توفير SCIM: لوحة الرموز المختومة القابلة للتدوير مع تدقيق آخر استخدام'),
('identity.ldap', 'identity', 'Manage the LDAP bridge configurations — the server-side connector profiles with the sealed bind credentials and the sync schedules / إدارة جسر LDAP: ملفات الموصل من جهة الخادم مع بيانات الدخول المختومة'),
('identity.passkeys', 'identity', 'Administer the user passkeys — the enrollment register, the deactivation, and the recovery path (the self plane rides the session routes) / إدارة مفاتيح المرور: سجل التسجيل والتعطيل ومسار الاستعادة'),
('governance.dsr', 'governance', 'Manage the GDPR/CCPA data-subject-request register — the intake, the verification, the export and the INV-042 anonymization erase with the SLA clocks / إدارة سجل طلبات أصحاب البيانات مع ساعات SLA والإخفاء لا الحذف'),
('governance.consent', 'governance', 'Manage the marketing-consent register — the per-contact purpose/channel matrix behind the send suppression check / إدارة سجل موافقات التسويق: مصفوفة الغرض والقناة خلف فحص الإيقاف'),
('governance.retention', 'governance', 'Manage the retention policies — the entity-class periods, the dry-run previews, the audited runs, and the legal-hold override (INV-042) / إدارة سياسات الاستبقاء مع المعاينة الجافة وأولوية الحجز القانوني'),
('governance.audit', 'governance', 'Manage the internal audit module — the programs, the engagements, and the findings with the CAPA links / إدارة وحدة التدقيق الداخلي: البرامج والتعهدات والملاحظات مع روابط التصحيح'),
('governance.risk', 'governance', 'Manage the corporate-risk register — the likelihood/impact axes, the mitigations, the owners, and the review cycles / إدارة سجل مخاطر المؤسسة: المحاور والتخفيف والمالك ودورات المراجعة'),
('governance.fraud', 'governance', 'Manage the fraud-detection engine — the deterministic rules and the case queue with the investigation states and the disposition / إدارة محرك كشف الاحتيال: القواعد الحتمية وطابور الحالات'),
('governance.sod', 'governance', 'Manage the segregation-of-duties matrix — the role-pair conflicts, the compensating controls, and the exception approval path / إدارة مصفوفة فصل المهام: التعارضات والضوابط التعويضية ومسار الاستثناء'),
('governance.signatures', 'governance', 'Manage the audit-grade e-signature register — the requests, the append-only evidence, and the hash verification (never a licensed trust-service signature) / إدارة التوقيع الإلكتروني التدقيقي: الطلبات والأدلة الإضافية والبصمة'),
('governance.authority', 'governance', 'Manage the consolidated signing-authority matrix — the role × document-type × ceiling register with the time-boxed delegation / إدارة مصفوفة صلاحيات التوقيع الموحدة مع التفويض المؤقت'),
('governance.resolutions', 'governance', 'Manage the board & shareholder resolutions register — the bilingual texts, the attachments, and the append-only amendment history / إدارة سجل قرارات مجلس الإدارة والمساهمين والتعديلات الإضافية فقط'),
('governance.contracts', 'governance', 'Manage the contractual-compliance register — the obligations across the contract families with the renewal alerts and the posture report / إدارة سجل الامتثال التعاقدي مع تنبيهات التجديد وتقرير الموقف')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- The owner template holds ALL FIFTEEN (the governance-admin class —
-- the 0179 BI-admin precedent).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'identity.sso', 'identity.scim', 'identity.ldap', 'identity.passkeys',
  'governance.dsr', 'governance.consent', 'governance.retention',
  'governance.audit', 'governance.risk', 'governance.fraud',
  'governance.sod', 'governance.signatures', 'governance.authority',
  'governance.resolutions', 'governance.contracts'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT: the four finance-adjacent keys (the audit-trail
-- reads the finance plane consumes — the signature register, the
-- authority matrix, the resolutions, the contractual compliance).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'governance.signatures', 'governance.authority',
  'governance.resolutions', 'governance.contracts'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE VIEWER/CASHIER TEMPLATES: NONE — the boards' read surface rides
-- the module's own manage keys (the 0169 viewer precedent's own class).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the TWO flags on business + enterprise (D-19);
--    STARTER gets none; the template-composable letter recorded (no
--    manifest enablement lands this wave).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'identity.enterprise_sso', 'governance.suite'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('identity.enterprise_sso' = ANY("feature_keys"))
  AND NOT ('governance.suite' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 187)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
