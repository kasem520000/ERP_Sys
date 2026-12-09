# PHASE-058 · W-148 (T-15) — THE DOCS · evidence envelope

Wave: W-148 (T-15, dated 2026-12-09). Register: CR-28 (Enterprise
Identity & Governance, D-22/D-23's own readings). The standing order honored —
this step pushed at its own completion.

§0a first: the fresh-environment recovery — the sandbox was purged
between sessions (the §0a class, disclosed in full): the clone
re-provisioned on the owner's credentials, the pnpm shim re-provisioned
at `~/.local/bin` (9.15.9 per the `packageManager` pin — the shim forces
the pinned version), `pnpm install --frozen-lockfile` green (23.5s), and
the Playwright chromium-headless-shell re-provisioned at the api's own
resolved version (1248 — the W-110 §0a class, disclosed at the catch
below).

## THE DELIVERY (T-15 — D-23 the docs canon + D-22 the +2 contracts)

- **ADR-0020 — THE IDENTITY-FEDERATION ARCHITECTURE**
  (`docs/architecture/ADR/ADR-0020-identity-federation.md`): the protocol
  adapters (SAML metadata-first + the strict-verification harness · OIDC
  discovery + the mandatory PKCE), the EXPLICIT account-linking policy
  (a verified domain before any link; the JIT three-way AND), the SCIM
  trust model (hashed-at-rest bearer tokens through their OWN middleware),
  the SERVER-SIDE-ONLY LDAP bridge, the WebAuthn passkeys + the additive
  MFA ladder, and the session center — with the alternatives-rejected
  table (the hosted-IdP broker · JWT federation · SCIM over the public
  tokens · browser LDAP · the event-sourced provisioning) + the
  ARCHITECTURE_DECISIONS index row + the validator range 0001..0019 →
  0001..0020 (check 4b, the same increment) + the README cross-reference
  rule + the record counts.
- **GOVERNANCE.md** (`docs/legal/GOVERNANCE.md`): the governance suite
  operating model — the DSR ladder with the INV-042 anonymization
  wording (journal-bearing records stay posted + balanced; the legal hold
  blocks with the block RECORDED), the consent register + the 041
  suppression hook, the retention law (the journal-bearing classes pinned
  to ANONYMIZE at the validation seam), the internal audit + the
  corporate-risk register, the DETERMINISTIC fraud engine (the 064
  fence), the SoD matrix (grant-time evaluation + the auto-lapsing
  exception), **the e-signature HONEST WORDING (audit-grade, NEVER a
  licensed trust-service signature — binding on the UI, this document,
  and the completion report)**, the signing-authority matrix (the
  L1-13 generalization + the time-boxed delegation + the e-signature
  binding), the board resolutions (L1-17, the append-only amendments),
  the contract obligations (L1-19, the renewal alerts), the operating
  cadence, and the related-docs web.
- **SSO_PROVISIONING.md** (`docs/security/SSO_PROVISIONING.md`): the
  SAML/OIDC/SCIM/LDAP configuration guide over the REAL fields'
  own shapes (samlMetadata/oidcDiscoveryUrl + client pair · the
  test-this-configuration button as the ladder's ONLY VERIFIED driver ·
  the honest no-delete terminal · the SCIM one-time reveal + the
  rotation lineage · the LDAP sealed bind + the honest sync state) + the
  troubleshooting ladder (every refusal typed).
- **SECURITY.md** (`docs/security/SECURITY.md`): the platform security
  overview — the shipped stack (do-not-touch), the federation extension,
  the passkeys + the additive MFA ladder, the session center, the §3.34
  authorization surface, the INV-042 retention law, the sealed-at-rest
  discipline, the honest compliance posture, and the verification
  evidence web.
- **NAVIGATION_MODEL §1.17**: the FOURTEENTH governance group's ELEVEN
  boards + the settings federation trio — the §1 table insertion (the
  producer → consumer adjacency note + the renumbering 11→14) + the
  registry-additions table (the 054/055 board conventions per row) +
  the dated header.
- **AUTHORIZATION_MATRIX §3.34's routes-ledger note**: the W-133 record's
  own promise honored — the federation + governance families LANDED
  (ROUTE_PERMISSIONS 1,473 → 1,562 · SESSION_ROUTES 35 → 41 ·
  PUBLIC_ROUTES 19 → 22 — the SCIM plane through its OWN middleware, the
  SSO redirect/callback as the pre-session class) + the W-148 report
  contracts' key reuse (governance.dsr · governance.fraud).
- **THE +2 REPORT CONTRACTS (D-22 — ALL PIN SITES TOGETHER, the W-128
  pattern)**: `governance.dsr-register` (the DSR register export with
  the SLA aging band folded inside the SQL at the DB's own clock —
  DUE · DUE_SOON · ON_TRACK · NONE; the `dsr-sla-clock-law`
  block-on-fail ties the bands to the register's own due clocks; the
  evidence payloads — exportArtifact · anonymizationEvidence — NEVER
  selected) + `governance.fraud-case-summary` (the case queue's own
  summary with the firing rule's brief axes joined from the rules
  register's own labels + the investigation states + the disposition
  exactly as recorded + the case's age at the DB's own clock; the
  `case-disposition-law` block-on-fail; the detail jsonb never selected
  — the 064 fence). The pin sites: the `governance` category + the
  `governance` data-source module (the unions + the zod enums) +
  MODULE_DATA_PHASE 58 + the window 57 → 58 (declared) + the registry
  148 → 150 (**the count pins re-pinned at ALL SIXTEEN sites** —
  report-pack-wiring · reporting-unit ×2 · consolidation-contracts ×2 ·
  golden ×2 · industry-018 · industry-019 · depth-reports ·
  quality-reviews-hazards · trade-reports · cmms-reports · the payments
  + api-platform + analytics proof packs) + the known-permission
  catalogs (the boot list + the db fixtures + the two unit-spec copies)
  + REPORT_CATALOG (the dated header + the §9 rows + the §13 row + the
  §16 reconciliation item 12) + the DB spec
  (`src/__db__/governance/reports.db.spec.ts`, SEVEN arms: the registry
  rows · the four-band DSR render · the filters · the three-case fraud
  ladder · the deny paths · the isolation floor · the §13 window seam).
- **THE CATALOG VERIFICATIONS (delivered at W-133, re-verified this
  wave)**: FEATURE_CATALOG's two flags + ENTITY_CATALOG 420 → 437 (the
  SEVENTEEN governance tables' own rows) + the §3.34 key table itself —
  verified present + consistent, no re-delivery needed (the honest
  scope note).

## THE HONEST CATCHES (caught by this wave's own runs, fixed in the same increment, disclosed in full)

1. **The journal source_type CHECK catch** — the DB spec's first world
   insert used `w148_reports` as the fixture source_type; the 0011
   `ck_journal_entries_source_shape` CHECK pins
   `^[a-z_]{2,40}$` (lowercase + underscore ONLY — digits refuse).
   Caught by the spec's own boot; fixed to `governance_reports`.
2. **The aggregation.measures floor catch** — the two contracts' first
   drafts declared `measures: []` (pure register exports); the contract
   shape schema demands ≥1 measure. Caught by the window-seam arm (the
   §13 cross-check at validateRegistry); fixed with the honest count
   measures (`requestCount`/`caseCount`).
3. **The known-permission catalog lag catch** — the three KNOWN_PERMISSIONS
   copies (the unit spec + the consolidation spec + the db fixtures)
   still carried the 148-era catalogs and refused the two governance
   keys. Caught by the api unit battery (the boot-validation meta-tests);
   extended in the SAME increment — the W-111 lesson's own class.
4. **The environmental playwright binary** — the zatca-qr-decode spec's
   chromium-headless-shell was missing at the api's resolved version on
   the fresh sandbox (1248 vs the 1200 present — the W-110 §0a class);
   re-provisioned before the api battery re-run.

## THE GATES (every log in this envelope)

| Gate | Result | Log |
|---|---|---|
| The W-148 governance reports DB spec (7 arms) | 7/7 GREEN | `db-governance-w148.log` |
| The governance DB folder (the TEN suites) | 63/63 GREEN (56 → 63 with the W-148 +7) | `db-governance-w148.log` |
| The golden + analytics + cmms DB count pins | 6 + 6 + 8 GREEN | `db-governance-w148.log` |
| The api unit battery | 107 files · 1,347 GREEN (the standing count) | `unit-w148.log` |
| The web battery | 103 files · 567 GREEN | `unit-w148.log` |
| The mobile battery | 27 files · 393 GREEN | `unit-w148.log` |
| The desktop battery | 16 files · 274 GREEN | `unit-w148.log` |
| The ui package battery | 43 GREEN | `unit-w148.log` |
| The contracts package battery | 56 GREEN | `unit-w148.log` |
| The domain-core battery | 38 GREEN | `unit-w148.log` |
| The sync-core battery | 36 GREEN | `unit-w148.log` |
| typecheck (all packages, turbo --force) | 8/8, 0 errors | `typecheck-lint-w148.log` |
| lint (all packages, turbo --force) | 8/8, 0 problems | `typecheck-lint-w148.log` |
| docs:validate | **35/35** (the ADR range extended to 0001..0020) | `gates-w148.log` |
| The drift CLI | matrix 431 = seed 431 | `gates-w148.log` |
| i18n parity | 9,561 = 9,561, 100%, no empties | `gates-w148.log` |
| The id-ledger CLI | implemented G 74 · INV 42 · BR 108 — 0 errors (INV-042 flipped ATOMIC with the W-140/W-142 writers) | `gates-w148.log` |
| The capabilities matrix | rows PASS 25 · every implemented claim carries a gate | `gates-w148.log` |
| The route constants (the recount) | ROUTE_PERMISSIONS 1,562 · SESSION_ROUTES 41 · PUBLIC_ROUTES 22 (all unchanged — the docs wave adds zero routes) | `gates-w148.log` |

## THE RESERVATIONS (carried, not this wave's)

- The full local gates (T-16) ride W-149: the pre-isolation mandate
  SIXTEEN standalone FIRST + the 058 candidates (the retention sweep ·
  the LDAP sync · the fraud-eval sweep) + the full DB sweep at the
  extended base (the chain 191 from zero) + the RLS matrix A1–A10 + the
  INV-042 golden proof + the battery + the envelope.
- The closure pair rides W-150/W-151 (the completion report + the triple
  flip + the archive + the tag `phase/058`).
- The session-center web surface + the passkey self-plane web extension
  stay W-149's promotion-review scope (D-20's settings plane: the
  existing /sessions + /mfa screens carry the surfaces today).
