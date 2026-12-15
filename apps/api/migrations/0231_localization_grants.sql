-- PHASE-063 (W-230 — the plan-own foundation wave, dated 2026-12-14) ·
-- migration 0231 · THE DATA-ONLY GRANTS BLOCK (the 0215/0228 pattern):
-- the FIVE permission keys + the FIVE feature flags (CR-36 b + f — both
-- sides together in the same increment: the matrix §3.39 rows + the
-- PERMISSION_SEED_MIGRATIONS list + the permissions-drift spec's own
-- copy + the feature-catalog closed registration extend in the SAME
-- change — the 0152/W-134 lesson).
--
--   §1 THE FIVE KEYS (the drift 467 → 472, zero-drift from the first
--     increment, seed = mirror): the localization family —
--     localization.seasons.manage (the season packs + the demand
--     profiles + the shift/budget payloads) ·
--     localization.calendar.manage (the dual-calendar tenant
--     configuration + the closing-checklist Hijri labels) ·
--     localization.islamic-finance.manage (the products/contracts/
--     schedules authoring plane — SoD: never the posting act) ·
--     localization.islamic-finance.post (THE SoD POSTER KEY — the phase
--     doc's own law: creator ≠ poster) ·
--     localization.country-packs.manage (the JoFotara draft
--     configuration + the Yemen/GCC worksheet settings).
--     ROLE GRANTS (the 0056 owner law): the OWNER template gets ALL
--     FIVE; the ACCOUNTANT gets localization.calendar.manage (the
--     closing checklist's Hijri labels + the period mapping are the
--     close's own surface) + localization.islamic-finance.post (an
--     accountant posting an owner-authored contract is exactly the SoD
--     shape); the other templates get NONE. THE LEAST-PRIVILEGE FLOOR
--     (the plan's own reading, disclosed): the per-user rendering —
--     calendar mode, numerals, the Tafqeet line on prints — rides the
--     session plane + the 062 preference surfaces, NEVER a permission
--     wall (the 062 accessibility-floor precedent); the three report
--     rows' Perm cells ride the family keys (the sales.rebates
--     precedent).
--   §2 THE PLAN GRANTS (the closed-catalog registration at
--     feature-catalog.ts rides the SAME increment): the FIVE feature
--     flags — localization.hijri (the dual-calendar + period-filter +
--     closing-notes family) · localization.tafqeet (default-ON for
--     Arabic document prints with the TENANT off-switch, D-04) ·
--     localization.seasons · localization.islamic_finance ·
--     localization.jofotara (stub-gated — typed REQUIRES_VERIFICATION
--     errors until verified, the 037 GATE discipline) — ALL
--     BUSINESS+ENTERPRISE (STARTER none — the 062 F1 law). THE SUB-FLAG
--     (disclosed): localization.hijri.prayer-hints rides the SAME grant
--     as its parent family (D-11's "the flag rides the feature-catalog
--     closed registration" — an ungranted key is dead config under the
--     L4-only law; its DEFAULT-OFF letter is honored at the W-233
--     service floor, never at the entitlement plane).
--   §3 ROUTE_PERMISSIONS STAY 1,742 (keys-seed-first — the 0169 §3
--     precedent: zero routes before the service waves; the routes
--     ledger's every change carries its dated note at the landing
--     wave). PUBLIC_ROUTES STAY 33. SESSION_ROUTES STAY 73.
--
--   THE D-01/D-14 DISCLOSURE: the chain 230 → 231 · ENTITY_CATALOG 489
--   (ZERO table delta — this migration adds no tables; the three slots'
--   +5 together: 484 → 489) · the permissions drift 467 → 472 (the FIVE
--   keys — zero-drift from the first increment, both sides together) ·
--   ROUTE_PERMISSIONS 1,742 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE FIVE PERMISSION KEYS (matrix §3.39; the drift 467 → 472 —
--    zero-drift from the first increment).
--> statement-breakpoint
INSERT INTO "permissions" ("key", "module", "description") VALUES
('localization.seasons.manage', 'localization', 'Manage the season packs — the Ramadan/Hajj/Eid/custom windows, the seasonal budget templates consumed by the existing budgeting planes, the demand profiles feeding the 043 reorder suggestions, and the shift patterns the 045 roster engine consumes (DF-02) / إدارة حزم المواسم: نوافذ رمضان والحج والعيد والقوالب الموسمية وملفات الطلب وأنماط الوردية الموسمية'),
('localization.calendar.manage', 'localization', 'Manage the dual-calendar tenant configuration + the closing-checklist Hijri labels and notes (DF-01; the per-USER calendar preference rides the session plane — never this key''s wall) / إدارة إعدادات التقويم المزدوج وملصقات التقويم الهجري في قائمة الإقفال المالي'),
('localization.islamic-finance.manage', 'localization', 'Manage the Islamic-finance structures — the murabaha/tawarruq product templates, the contracts, and the installment schedules; the AUTHORING plane, never the posting act (DF-10, the SoD law: creator ≠ poster) / إدارة هياكل التمويل الإسلامي: القوالب والعقود وجداول الأقساط — مستوى التأليف لا الترحيل'),
('localization.islamic-finance.post', 'localization', 'Post the Islamic-finance contract sets through the standing posting engine — the SoD poster act (DF-10, the phase doc''s own law: the creator never posts what they authored) / ترحيل عقود التمويل الإسلامي عبر محرك الترحيل القائم — فصل الإنشاء عن الترحيل'),
('localization.country-packs.manage', 'localization', 'Manage the country packs — the JoFotara draft configuration + the Yemen/GCC worksheet settings under the verification discipline (unverified rates are never mistakable for confirmed ones, DF-05/DF-06/DF-54) / إدارة حزم الدول: إعداد فوترة الأردن وأوراق اليمن ودول الخليج وفق انضباط التحقق')
ON CONFLICT ("key") DO UPDATE
  SET "module" = EXCLUDED."module", "description" = EXCLUDED."description";
--> statement-breakpoint
-- THE OWNER ROLE TEMPLATE — ALL FIVE (the 0056 owner law: the
-- tenant-plane family rides the owner template).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'localization.seasons.manage',
  'localization.calendar.manage',
  'localization.islamic-finance.manage',
  'localization.islamic-finance.post',
  'localization.country-packs.manage'
)
WHERE r."key" = 'owner' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE ACCOUNTANT TEMPLATE — the closing checklist's Hijri labels + the
-- SoD poster act (an accountant posting an owner-authored contract is
-- exactly the phase doc's own SoD shape).
INSERT INTO "role_permissions" ("role_id", "tenant_id", "permission_id")
SELECT r."id", NULL, p."key"
FROM "roles" r JOIN "permissions" p ON p."key" IN (
  'localization.calendar.manage',
  'localization.islamic-finance.post'
)
WHERE r."key" = 'accountant' AND r."tenant_id" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
--> statement-breakpoint
-- THE SALES/PURCHASING/WAREHOUSE/CASHIER/VIEWER/PAYROLL_OFFICER
-- TEMPLATES: NONE (the least-privilege floor disclosed at §1 — the
-- per-user rendering rides the session plane, never these admin keys).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. THE PLAN GRANTS — the FIVE family flags + the prayer-hints sub-flag
--    (disclosed) on business + enterprise; STARTER gets none; the
--    template-composable letter recorded (no manifest enablement lands
--    this wave).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'localization.hijri',
  'localization.hijri.prayer-hints',
  'localization.tafqeet',
  'localization.seasons',
  'localization.islamic_finance',
  'localization.jofotara'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('localization.hijri' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'localization.hijri.prayer-hints'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('localization.hijri.prayer-hints' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'localization.tafqeet'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('localization.tafqeet' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'localization.seasons'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('localization.seasons' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'localization.islamic_finance'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('localization.islamic_finance' = ANY("feature_keys"));
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'localization.jofotara'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('localization.jofotara' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 231)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
