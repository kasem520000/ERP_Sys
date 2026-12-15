-- PHASE-063 (W-244 — the full local gates DB sweep, part 1, dated
-- 2026-12-15) · migration 0232 · THE DATA-ONLY KEY-SHAPE CORRECTION (the
-- 0028/0030/0031 correction pattern — additive, append-only, the offending
-- 0231 row corrected by a follow-up, never a rewrite of the landed chain).
--
-- THE CATCH (the W-244 full DB sweep — the honest-catch phase, the THIRD
-- instance of the F1 underscore-law class): the 0231 §2 plan-grants block
-- appended the sub-flag 'localization.hijri.prayer-hints' to business +
-- enterprise plans.feature_keys. The entitlements key-shape floor
-- ck_entitlements_feature_key_shape (0006 — `feature_key ~
-- '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$'`) admits UNDERSCORE
-- segments ONLY: a hyphenated feature key can never be materialized into
-- the entitlements table. Every entitlement-materialization path on the
-- business/enterprise plans therefore FAILED at the 063 head — public
-- registration (500), trial start, payment.succeeded re-materialization,
-- plan assignment, sandbox provisioning, the sandbox auto-expiry sweep's
-- own provision step — exactly the eight RED DB chunks of the W-244 sweep
-- (a2 billing · a4 configuration · a5 entitlements/demo-data · a6
-- import-toolkit · a11 platform-lifecycle/performance · a14
-- sandbox-isolation/healthcare-claim-lifecycle · a17 tenancy-http/
-- tenancy-provisioning · c1 sandbox-expiry; 27+30+45+3+6+6+14+9
-- constraint-violation occurrences, every failing assertion of the sweep
-- a cascade of the one root cause). The class is the 0122-era `ic-trade` →
-- `ic_trade` (caught at W-52's FIRST FULL-ENVELOPE run — the identical
-- discovery mode) and the 0152 `bi-feeds` → `bi_feeds` correction before
-- it: the entitlements key-shape floor is the standing law; the hyphen is
-- the authored defect. THE FIX: rename the key at every site with the
-- dated note (this migration + feature-catalog.ts + the e3 spec pin + the
-- web flag constant + the four product docs) — prayer_hints, the
-- underscore shape. NOTHING else moves: the FIVE family flags are
-- shape-valid already; the dependency edge (the sub-flag rides its
-- parent localization.hijri grant) is unchanged; the W-233 service floor
-- (default OFF, hints only) is unchanged; STARTER stays at the declared
-- neutral zero (the F1 law — this migration touches business + enterprise
-- rows only, the exact rows 0231 itself appended the hyphen to).
--
-- THE D-01/D-14 DISCLOSURE: the chain 231 → 232 · ENTITY_CATALOG 489
-- UNCHANGED (data-only — zero tables) · the permissions drift 472
-- UNCHANGED (a feature flag, never a permission key) · ROUTE_PERMISSIONS
-- 1,769 UNCHANGED · the localization spec pins (the e3 flag row) updated
-- in the SAME increment (the 0152/W-134 lesson: the seed and the reader
-- copies move together).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE RENAME (data-only): drop the hyphenated key 0231 appended from
--    every plans row, append the underscore key to the SAME business +
--    enterprise rows (the exact 0231 shape — the guarded array_cat).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_remove("feature_keys", 'localization.hijri.prayer-hints')
WHERE 'localization.hijri.prayer-hints' = ANY("feature_keys");
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'localization.hijri.prayer_hints'
])
WHERE "key" IN ('business', 'enterprise')
  AND NOT ('localization.hijri.prayer_hints' = ANY("feature_keys"));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 232)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
