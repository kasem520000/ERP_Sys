# PHASE-058 W-133 (T-01) — THE FOUNDATION — the evidence envelope

The six migration slots + the Drizzle mirror + the catalog + the isolation
triple + the +15 keys + the two flags + the four dependency declarations —
every log same-session.

## The delivered increments

- **Migrations 0182…0187** (the chain 181 → 187): 0182_identity_federation
  (sso_configurations · ldap_configurations · scim_tokens · user_passkeys) ·
  0183_governance_privacy (data_subject_requests · consent_records ·
  retention_policies) · 0184_governance_audit (internal_audit_programs ·
  risk_registers · fraud_rules · fraud_cases · sod_rules) ·
  0185_governance_signatures (signature_requests · signature_events —
  append-only) · 0186_governance_v31_registers (signing_authority_rules ·
  board_resolutions · contract_obligations — the CR-46 L1-13/L1-17/L1-19) ·
  0187_identity_governance_grants (the DATA-ONLY grants block).
- **ENTITY_CATALOG 420 → 437** (the seventeen rows + the dated header).
- **The permissions drift 416 → 431** — the FIFTEEN keys (the twelve §4 keys
  + the three v3.1/CR-46 register keys), zero-drift from the first increment
  (matrix §3.34 both sides together; the PERMISSION_SEED_MIGRATIONS list
  extends in the SAME change).
- **The two feature flags** identity.enterprise_sso + governance.suite — the
  closed-catalog registration (feature-catalog.ts) + the FEATURE_CATALOG.md
  pack section + the 0187 plan grants (business + enterprise, starter at the
  declared neutral zero).
- **The Drizzle mirror** — the SEVENTEEN pgTable exports (every constraint/
  index name mirrors the SQL 1:1).
- **The isolation triple in the SAME increment** (the W-95/W-97/W-117 lesson):
  the seventeen tables.registry.ts rows + the seed fixtures + OWN_ROW +
  MISMATCHED_INSERT + the registry-completeness negative proof.
- **The four honest dependency declarations (D-25)**: samlify 2.15.1 ·
  openid-client 6.9.1 · @simplewebauthn/server 14.1.0 · ldapts 9.3.6 —
  direct api dependencies at exact resolved versions (the 056 decimal.js
  precedent), the lockfile updated in the same change.

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| THE 187-CHAIN FROM ZERO | APPLIED CLEAN — the embedded-PG boot applied all 187 migrations twice this wave (the isolation run + the migrations run) | identity-isolation-w133.log · migrations-db-w133.log |
| The identity-isolation suite (A1–A10 × the registry) | **2,478/2,478 GREEN** (the suite grew 2,395 → 2,478 with the seventeen new tables' generated A1–A10 battery; the registry-completeness negative proof holds) | identity-isolation-w133.log |
| migrations.db.spec.ts (schema_version = manifest; check-rls on the real schema; the negative proof) | **7/7 GREEN** (schema_version 187 = the manifest; check-rls over the 437-table catalog) | migrations-db-w133.log |
| the drift CLI | **431 = 431** (zero drift from the first increment) | drift-w133.log |
| migrations.spec.ts (manifest ↔ journal ↔ files) | 4/4 GREEN (after the last-migration pin flip) | — |
| typecheck (api) | GREEN | typecheck-api-w133.log |
| lint (api) | GREEN | lint-api-w133.log |
| docs:validate | **35/35** | docs-validate-w133.log |

## The two honest catches (self-caught, fixed in the same increment, disclosed)

1. **The migrations-manifest pin** (`migrations.spec.ts`'s `files.at(-1)` pinned
   at 0181): the manifest ↔ files comparison drove the flip — the six new
   entries appended to `MIGRATIONS` + the dated pin note at the assertion site.
2. **The A4 no-update branch for signature_events**: the generated A4 UPDATE
   probe assumed every registered table carries the UPDATE grant; the
   append-only signature_events ledger (INSERT + SELECT only, the 055
   delivery-ledger class) DENIES UPDATE by grants — the probe now rides the
   NO_UPDATE_GRANT set with the dated note + the `note` column probe (the
   serial_movements precedent).

Also disclosed: **the pin-site pre-emption** — the api-key-lifecycle matrix pin
(416 → 431) and the identity-flows seeded-matrix pin (416 → 431) both flipped
in the SAME increment as the seed (the W-113/W-129 catch's own class, this
time done proactively at the foundation wave — the pin sites travel with the
seed, the 0152 lesson).
