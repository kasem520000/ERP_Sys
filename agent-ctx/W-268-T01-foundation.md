# W-268 (T-01 — THE FOUNDATION) — work record

Wave: PHASE-065 W-268 · Task T-01 · Register CR-35 · Dated 2026-12-17.
Base: f0bcce93 (the W-267 master-plan head; the remote = refs/heads/main verified).

## What landed (one commit — see `git log` for the full message)

1. **The FOUR migration slots (the chain 235 → 239):**
   - `0236_growth_channel.sql` — FIVE tables: `referral_codes` + `reward_credits`
     (TENANT-scoped via `apply_tenant_policy` + the 0200 purge-path pair;
     reward_credits APPEND-ONLY S/I) · `partner_accounts` + `partner_tenant_links`
     + `partner_commission_statements` (PLATFORM-scoped via the 0193
     `platform_scope_only` law). Every CHECK from the work order implemented:
     the code shapes, the redemption-cap arithmetic, the grant/application
     source shapes, the margin band, the consent review-pair, the
     commission tie (`commission = round(revenue × margin / 100, 4)`).
   - `0237_growth_telemetry.sql` — FOUR tables: `growth_settings` +
     `usage_events` (TENANT; usage_events APPEND-ONLY with THE CLOSED
     VOCABULARY CHECK + NO payload column — the D-11 structural privacy
     law, stated in the bilingual table COMMENT) · `customer_health_scores`
     + `announcement_campaigns` (PLATFORM). Indexes: the adoption fold
     P6 (tenant, key, occurred_at DESC) + the BRIN created_at P7.
   - `0238_growth_feedback.sql` — TWO tables: `feature_requests` +
     `feature_request_votes` (PLATFORM; the votes APPEND-ONLY with the
     one-vote-per-fingerprint uq).
   - `0239_growth_grants.sql` — the data-only grants block (the
     0215/0228/0231/0234 template): the SIX keys (`growth.referrals.manage`
     · `growth.partners.manage` · `growth.campaigns.manage` ·
     `growth.analytics.view` · `growth.feedback.moderate` ·
     `platform.trust.manage`) with bilingual descriptions · the
     platform_admin template grants ONLY (OWNER/tenant templates NONE,
     disclosed in a comment) · the TWO all-plans flags
     (`growth.referrals` + `growth.tips`) via the idempotent array_cat.
2. **The pins (ALL PIN SITES TOGETHER):** `_journal.json` (idx 236–239,
   the 1797474xxx `when` stamps) · `infra/db/migrations.ts` (the four
   tags + the dated banner comment) · the 11 Drizzle mirrors in
   `db/schema.ts` under the PHASE-065 banner · `tables.registry.ts`
   (the four tenant rows; 462 → 466) · `permissions-drift.ts` (the
   `0239_growth_grants` list entry) · `feature-catalog.ts` (the dated
   065 registration block: `growth.referrals` + `growth.tips`, both
   `[]` leaf keys).
3. **The isolation extension (the same-increment law):**
   `check-rls.ts` + `identity-isolation.db.spec.ts` PLATFORM_VARIANT
   sets extend with `customer_health_scores` + `partner_tenant_links`
   (the class's platform-attribution extension — dated comments at both
   sites; the two tenant_id-bearing platform registers a tenant GUC
   never opens); the identity-isolation triple extended — seedFixtures +
   OWN_ROW + MISMATCHED_INSERT for the four tenant tables (the
   6500000N id block) + reward_credits/usage_events into NO_UPDATE_GRANT.
4. **The docs:** ENTITY_CATALOG header (493 → 504, chain 235 → 239) + the
   PHASE-065 section with the 11 rows · AUTHORIZATION_MATRIX §3.41 (the
   key table + the dated W-268 note) · SUBSCRIPTION_AND_ENTITLEMENTS §2
   growth row + the dated Feature-wiring note.
5. **The foundation DB spec:**
   `src/__db__/growth/growth-foundation.db.spec.ts` — 18 tests: L0 the
   chain (schema_version 239 + the journal's four entries + the manifest
   tail) · L1 the structural floor (the D-03 split) · L2 the RLS teeth
   (A2/A3 + the platform GUC matrix over the seven) · L3 the CHECK teeth
   · L4 the grants shape + the live append-only denials · L5 the privacy
   introspection (the EXACT closed column set — no jsonb at all) · L6
   the 0239 seeds (483 · platform_admin 6/6 · both flags on all three
   plans) · L8 the EXPLAIN budget P6.

## The gates (audit-evidence/phase065-w268/gates.log — every verdict parsed from the summary lines)

1. `check:permissions-drift` — **OK, matrix 483 = seed 483** (the drift
   477 → 483, zero-drift from the first increment).
2. `check:id-ledger` — **0 errors** (G 79 · INV 45 · BR 108 · reservations
   8 phases/0 ids — the 065 claims NOTHING, D-21 held).
3. `docs:validate` — **35/35**.
4. `check:rls` — **OK, 504 catalog tables** (the scratch-PG16 run: the
   embedded boot + drizzle-kit migrate FROM ZERO at the 239 head + the
   CLI; the in-suite co-proof green at gate 6).
5. `growth-foundation.db.spec` — **GREEN 18/18** (after the catch below).
6. `migrations.db.spec` — **GREEN 7/7** (chain applied, re-apply no-op,
   the RLS/catalog checker green at the 504 head).
7. `typecheck` — **0 errors** (heap 2560).
8. `lint` — **0 errors** (heap 2560).
- BONUS (disclosed): `identity-isolation.db.spec` — **GREEN 2813/2813**
  (the A1–A10 extension proven at its own wave, not deferred to W-282).

## The catches + repairs (honest disclosure)

- **The 25P02 catch (gate 5's first run: RED 2/18):** two consecutive
  denial-expectations inside ONE transaction — the first 42501 poisons
  the tx, the second surfaces `25P02 current transaction is aborted`.
  The ai-foundation A3 precedent runs ONE rejection per BEGIN/ROLLBACK
  pair; my first authoring batched them. Repair: the L2 A3 arm + the L4
  live-denial arm now wrap EACH rejection in its own
  BEGIN/set_config/expect/ROLLBACK pair. Re-run GREEN.
- **The convention conflicts (followed the repo's actual convention,
  disclosed):** (1) NO `gen_random_uuid` default on the id columns —
  the 0233 template's id shape (`uuid NOT NULL` + the PK constraint)
  is the law; (2) NO `checkConstraint()` entries in the Drizzle mirrors
  — the repo's 16,700-line schema.ts carries zero (the CHECK laws ride
  the JSDoc banners instead); (3) the budget-commented unique indexes
  (`uq_referral_codes_code`, `uq_partner_accounts_code`,
  `uq_partner_tenant_links_pair`, `uq_partner_commission_period`,
  `uq_feature_request_votes_pair`) land as standalone
  `CREATE UNIQUE INDEX IF NOT EXISTS` statements (the 0205/0223
  precedent) so the OA-06 budget comments can name them; (4) the BRIN
  index mirrors as a plain index (the 0223 partial-index mirror
  precedent — the modifier lives in the SQL); (5) the PLATFORM_VARIANT
  class widened with TWO platform-attribution members (the dated
  comments at both twin sites).

## The standing laws held

ROUTE_PERMISSIONS 1,792 UNCHANGED (keys-seed-first) · PUBLIC_ROUTES 34
UNCHANGED · NO existing migration/table/policy touched (append-only) ·
the definer projections + the public surfaces land as their own dated
in-flight slots WITH their service waves (the 0198 precedent, disclosed
in the headers) · the full battery/DB sweep is W-282 (not this wave).

## Next per the wave ledger

**W-269 (T-02 — the referral engine):** the referral service (code
generation/validation + the attribution act at the extended register
DTO) + the reward_credits ledger service + the tenant referral API +
the /billing web seam.
