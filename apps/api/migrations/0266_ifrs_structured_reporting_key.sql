-- PHASE-067 (W-315 — the full local gates DB sweep, dated 2026-12-20) ·
-- migration 0266 · THE DATA-ONLY KEY-SHAPE CORRECTION (the 0028/0030/
-- 0031/0232 correction pattern — additive, append-only, the offending
-- 0265 row corrected by a follow-up, never a rewrite of the landed
-- chain).
--
-- THE CATCH (the W-315 full DB sweep — the honest-catch wave, the FOURTH
-- instance of the F1 underscore-law class): the 0265 §2 plan-grants block
-- appended the sub-flag 'ifrs.structured-reporting' to the enterprise
-- plan's feature_keys. The entitlements key-shape floor
-- ck_entitlements_feature_key_shape (0006, widened 0116 — `feature_key ~
-- '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$' OR = 'quality'`) admits
-- UNDERSCORE segments ONLY: a hyphenated feature key can never be
-- materialized into the entitlements table. Every entitlement-
-- materialization path on the enterprise plan therefore FAILED at the
-- 067 head — public registration (500), trial start, payment.succeeded
-- re-materialization, plan assignment, the demo-data seeding — exactly
-- the RED DB chunks of the W-315 sweep (a2 billing [lifecycle/
-- webhook-http/readonly-sweep — the entitlements INSERT 23514] · a5
-- entitlements/demo-data · a6 import-toolkit · a11 the platform-lifecycle
-- tier + the three skipped T-04 arms · e24 campaigns [the platform
-- registration] · e26 conversion [the self-serve path] — every failing
-- assertion of the sweep a cascade of the one root cause). The class is
-- the 0122-era `ic-trade` → `ic_trade` (W-52), the 0152 `bi-feeds` →
-- `bi_feeds`, and the 0232 `localization.hijri.prayer-hints` →
-- `localization.hijri.prayer_hints` (the W-244 full-sweep catch — the
-- identical discovery mode) before it: the entitlements key-shape floor
-- is the standing law; the hyphen is the authored defect. THE FIX:
-- rename the key at every site with the dated note (this migration +
-- feature-catalog.ts + the xbrl controller's RequireFeature constant +
-- the contracts navigation featureKey + the web nav test pin + the docs
-- canon) — structured_reporting, the underscore shape. NOTHING else
-- moves: ifrs.ownership is shape-valid already (the 0265 §2 pair's other
-- leg, verified by this wave's chain-from-zero flags line); the NINE
-- ifrs.* PERMISSION keys are hyphenated BY CONVENTION (ifrs.combinations
-- .manage · ifrs.db-plans.manage — the 066 ifrs.* precedent at 0253) and
-- live on the permissions table, which has NO segment-shape constraint —
-- the F1 law binds FEATURE keys only. The dependency edge (the
-- structured-reporting family rides the standing statement engine + the
-- 054 export wizard) is unchanged; ENTERPRISE stays the only tier (the
-- 0265 wiring, the phase doc §4's own letter).
--
-- THE D-01/D-14 DISCLOSURE: the chain 265 → 266 · ENTITY_CATALOG 528
-- UNCHANGED (data-only — zero tables) · the permissions drift 503
-- UNCHANGED (a feature flag, never a permission key) · ROUTE_PERMISSIONS
-- 1,973 UNCHANGED.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE RENAME (data-only): drop the hyphenated key 0265 appended from
--    the enterprise row, append the underscore key to the SAME row (the
--    exact 0265 shape — the guarded array_cat).
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_remove("feature_keys", 'ifrs.structured-reporting')
WHERE 'ifrs.structured-reporting' = ANY("feature_keys");
--> statement-breakpoint
UPDATE "plans" SET "feature_keys" = array_cat("feature_keys", ARRAY[
  'ifrs.structured_reporting'
])
WHERE "key" IN ('enterprise')
  AND NOT ('ifrs.structured_reporting' = ANY("feature_keys"));
--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 266)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
