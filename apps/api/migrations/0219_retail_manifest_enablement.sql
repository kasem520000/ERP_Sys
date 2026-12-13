-- PHASE-061 (W-203 — T-13, dated 2026-12-13) ·
-- migration 0219 · THE RETAIL TEMPLATE MANIFEST ENABLEMENT (the plan's
-- §0b letter: "the retail template's manifest enablement lands with
-- the screens wave per the 0206 §2 precedent" — the 0122 §5c guarded
-- jsonb_set procedure, the coherent-change law): the STORED registry
-- row for industry.retail gains the `pos.retail_suite` flag in its
-- required_feature_keys, moving together with the canonical contracts
-- manifest (packages/contracts/src/industry/templates.ts) + the docs
-- machine mirror (docs/industries/templates/manifests/
-- manifest.retail.json) + the layer-fixtures BUSINESS_KEYS
-- transcription (the 0215 §2 plan grant) + the golden/pin re-pins —
-- all in the SAME increment.
--
--   §1 THE GUARDED APPEND (idempotent — the `? 'pos.retail_suite'`
--     guard refuses a double append): a retail-template tenant now
--     composes the POS & Retail depth family (the loyalty + gift-card
--     back-office consoles + the hardware settings panel) by default;
--     STARTER keeps the declared neutral zero (the F1 law — the plan
--     grants, not the manifest, decide the entitlement; a starter
--     retail tenant records the missing key in its degraded chain,
--     the standing degraded-entitlement shape).
--
--   THE SLOT DISCLOSURE (the 0218 eighth-slot class): ZERO new tables
--   (the catalog 472 UNCHANGED), zero RLS rows, zero grants changes —
--   ONE jsonb_set append on ONE registry row. The chain 218 → 219,
--   the migrations.ts pin + the journal + the migration spec's copy
--   extended in the same increment (the W-134 mirror class).

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- §1 THE GUARDED APPEND (the 0122 §5c shape): the stored retail
--    manifest's required_feature_keys gain the POS & Retail depth
--    flag.
--> statement-breakpoint
UPDATE "industry_templates"
SET "manifest" = jsonb_set(
  "manifest", '{required_feature_keys}',
  "manifest"->'required_feature_keys' || $retail$[
    "pos.retail_suite"
  ]$retail$::jsonb
)
WHERE "key" = 'industry.retail'
  AND NOT ("manifest"->'required_feature_keys' ? 'pos.retail_suite');

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 219)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
