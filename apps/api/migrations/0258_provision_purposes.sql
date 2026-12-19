-- PHASE-066 (W-292 — T-07, dated 2026-12-19) ·
-- migration 0258 · THE PROVISIONS PURPOSE PAIR (the 0254 grant-trio +
-- 0255/0256 impairment-pair precedent verbatim — D-04's own seam: every
-- IAS 37 provision posting rides the EXISTING posting engine, and the
-- engine's module-source lines resolve through the account_purposes
-- mappings; the provisions register [0249 §3] carries NO account columns
-- by design — the posting legs resolve through THIS purpose family): the
-- addition/use/release/reversal journals' line shapes (the golden G-83
-- canon rows land at the W-296 goldens writer per the master plan D-09) —
--
--   §1 THE TWO TEMPLATE MARKERS (the 0207 rebate-pair shape — additive;
--     existing tenants map once, fail-closed PURPOSE_NOT_MAPPED until
--     then, the CARD_RECEIVABLE precedent DR-016-02; new tenants map
--     both at provisioning — provisionCoaTemplate reads the template
--     markers):
--     · 2192 PROVISION_LIABILITY (the IAS 37 provision LIABILITY — the
--       credit leg of every ADDITION journal + the debit leg of every
--       USE/RELEASE journal + the reversal-mirror's leg of every
--       REVERSAL journal; the parent 2100 the current-liabilities
--       family — the 2191 GRANT_DEFERRED_INCOME sibling);
--     · 5940 PROVISION_EXPENSE (the IAS 37 provision EXPENSE — the
--       debit leg of every ADDITION journal [IAS 37.53's own letter: a
--       provision is charged against profit or loss when first
--       recognized] + the credit leg of every USE/RELEASE journal [the
--       obligation settled or no longer required — the charge reversed]
--       + the reversal-mirror's leg; the parent 5000 the expense family
--       — the 5930 IMPAIRMENT_LOSS sibling; NEVER the 5970
--       TAX_PROVISION_EXPENSE marker — that is the 054 CIT provision's
--       own pair, distinct purposes, distinct codes).
--
--   THE JOURNAL SHAPES (documented here + the service header; the
--   JOURNAL_RULES canon rows land at the W-296 goldens writer per the
--   master plan D-09 — G-83 the provision addition/use/release
--   movements):
--     · THE ADDITION (source provision:{id}:recognize at the BR-110
--       recognition act + provision:{id}:move_{ordinal} at a
--       top-up — INV-013 idempotent; the ordinal = the ledger's own
--       count+1 [the consume_{seq} house precedent — the 0011
--       ck_journal_entries_operation_shape band ^[a-z_][a-z0-9_]{1,29}$
--       forbids the uuid's hyphens + length; the wave's first DB run
--       caught the uuid-shaped draft live, repaired in the same
--       increment]):
--       DR PROVISION_EXPENSE · CR PROVISION_LIABILITY at the measured
--       amount (IAS 37.14 + 37.53: a provision is a liability of
--       uncertain timing or amount, recognized when the present
--       obligation + the probable outflow + the reliable estimate trio
--       holds — the BR-110 checklist gate at the service; the charge
--       lands in profit or loss);
--     · THE USE (source provision:{id}:move_{ordinal}): DR
--       PROVISION_LIABILITY · CR PROVISION_EXPENSE at the consumed
--       amount (the obligation settled against the provision — the
--       provision-family's own leg; the operational settlement legs
--       [the warranty parts consumed, the litigation settlement paid]
--       ride their own operational families' journals — never
--       re-posted here);
--     · THE RELEASE (the D-06 MANUAL FALLBACK — source
--       provision:{id}:release_{seq} [the fee_{seq} house precedent],
--       each schedule row its own INV-013 key; the direct release
--       movement carries provision:{id}:move_{ordinal} the same
--       shape): DR PROVISION_LIABILITY · CR PROVISION_EXPENSE at the
--       schedule row's amount (the 068 engine will drive the SAME
--       computeProvisionReleaseSchedule rows through the SAME journal
--       shape when it lands — the schedule contract is the grants
--       wave's own documented seam);
--     · THE REVERSAL (source provision:{id}:move_{ordinal} — the
--       D-03 corrections law): the EXACT MIRROR of the reversed row's
--       journal (the reversed ADDITION's DR EXPENSE · CR LIABILITY
--       becomes DR LIABILITY · CR EXPENSE; a reversed USE/RELEASE the
--       opposite) — corrections are REVERSING MOVEMENTS on the
--       append-only ledger, never edits of the reversed row's facts.
--
--   THE D-01 DISCLOSURE: the chain 257 → 258 · ENTITY_CATALOG 517
--   UNCHANGED (ZERO table delta — the chart_of_accounts_template is
--   the only touched register; the provisions + provision_movements +
--   contingencies tables themselves landed at the 0249 foundation) ·
--   the permissions drift 494 UNCHANGED (the ifrs.provisions.manage key
--   was seeded at 0253; this wave binds its routes in the same
--   increment) · the Drizzle mirror UNCHANGED
--   (chart_of_accounts_template is already mirrored — data-only) ·
--   ROUTE_PERMISSIONS 1,871 → 1,890 at THIS wave (the NINETEEN routes,
--   the dated note at the ledger).
--
--   The posting engine is NOT touched: every provision act CALLS the
--   engine through its standing service seam (the G-79 suite's own
--   pattern — never a direct journal INSERT, never a second posting
--   path; the D-04 monopoly law). THE CONTINGENCIES REGISTER posts
--   NOTHING EVER (0249 §5's disclosure-only law by construction: no
--   journal link column exists on that table at all).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. THE TWO TEMPLATE MARKERS (the 0254/0255/0256 precedent: additive
--    rows; existing tenants map once — fail-closed PURPOSE_NOT_MAPPED
--    until then; new tenants map both at provisioning —
--    provisionCoaTemplate reads the template markers).
--> statement-breakpoint
INSERT INTO "chart_of_accounts_template" ("code", "name", "name_ar", "type", "is_group", "parent_code", "purpose_key") VALUES
  ('2192', 'Provisions — IAS 37', 'المخصصات', 'LIABILITY', false, '2100', 'PROVISION_LIABILITY'),
  ('5940', 'Provision expense', 'مصروف المخصصات', 'EXPENSE', false, '5000', 'PROVISION_EXPENSE')
ON CONFLICT ("code") DO UPDATE
  SET "name" = EXCLUDED."name", "name_ar" = EXCLUDED."name_ar",
      "type" = EXCLUDED."type", "is_group" = EXCLUDED."is_group",
      "parent_code" = EXCLUDED."parent_code", "purpose_key" = EXCLUDED."purpose_key";

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 258)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
