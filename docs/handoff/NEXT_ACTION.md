# Next Action

> **Status:** LIVING DOCUMENT — updated at every phase completion ·
> **Updated:** 2026-12-09 (**PHASE-058 (Enterprise Identity & Governance) IN
> FLIGHT — W-133…W-148 DELIVERED (the foundation · the SSO core · the login
> integration · the SCIM 2.0 plane · the LDAP bridge · the passkeys + the MFA
> ladder · the session center + the field-level audit surfaces · the DSR
> register · the consent register · the retention policies · the internal
> audit + risk + fraud · the SoD matrix · the e-signature law · the v3.1
> registers · THE WEB PLANE · THE DOCS (W-148 — ADR-0020 + GOVERNANCE.md +
> SSO_PROVISIONING.md + SECURITY.md + NAVIGATION_MODEL §1.17 + the §3.34
> routes-ledger note + the +2 report contracts D-22 ALL PIN SITES — the
> registry 148 → 150 · the window 57 → 58 · the governance DB spec 7/7)),
> every step pushed at its own commit under the standing order «عند
> الانتهاء من أي خطوة ادفعها إلى المستودع»; W-149 (T-16 — THE FULL LOCAL
> GATES) next; earlier: the PHASE-057 closure 2026-12-08 at the tag
> `phase/057` (`9234012f`))**

## The single next action

**PHASE-058 (Enterprise Identity & Governance) — W-149 (T-16) THE FULL
LOCAL GATES**, each step pushed at its own commit under the owner's standing
orders («عند الانتهاء من أي خطوة ادفعها إلى المستودع» · «تسليم لا قبول»):

1. **The pre-isolation mandate** — the SIXTEEN standing isolates run
   standalone FIRST, before any heavy envelope; the 058 candidates (the
   retention sweep · the LDAP sync · the fraud-eval sweep) join the mandate
   as candidates for the closure's promotion review;
2. **The full DB sweep** (the 36-part discipline at the extended base — the
   chain 191 from zero, every suite, the RLS matrix A1–A10 at the extended
   base, the INV-042 golden proof + the golden close-cycle);
3. **The battery + the evidence envelope** under `audit-evidence/phase058-w149/`;
4. **Then the closure pair**: W-150 (the completion report + the triple flip +
   the ID_LEDGER flip verification — INV-042 implemented) → W-151 (the
   archive `ERP_PLATFORM_PHASE058.zip` FLAT/COMMIT_HASH FIRST + the tag
   `phase/058` — DELIVERY, never acceptance).

The in-flight phase's master plan:
`agent-ctx/PHASE-058-MASTER-PLAN.md` (W-132 — the wave ledger T-00…T-16 +
the acceptance ledger + the honesty laws); the delivered waves: W-133…W-148
(the foundation 0182–0187 + the drift 416 → 431 + the two flags + the four
dependency declarations · the SSO core + the SAML harness + the OIDC
discovery · the login integration + the JIT law + the two public routes ·
the SCIM 2.0 plane + the hashed tokens · the LDAP bridge · the passkeys +
the MFA ladder + the security-profile self plane · the session center +
the history-drawer surfaces · the DSR register + the access export + the
INV-042 anonymization + the SLA clocks · the consent register + the 041
suppression hook · the retention policies + the dry-run + the legal hold
+ the golden close-cycle · the internal audit + the risk register + the
fraud engine + the case queue · the SoD matrix + the grant-time evaluation
+ the exception path · the e-signature law + the append-only events + the
hash verification · the v3.1 registers (the signing-authority matrix + the
delegation + the e-signature binding + the board resolutions + the contract
obligations + the renewal alerts) · THE WEB PLANE (the fourteen boards +
NAV_ITEMS 156 → 170 + the FOURTEENTH nav group + ⌘K + FALLBACK_CRUMBS +
i18n +659) · THE DOCS (ADR-0020 + GOVERNANCE.md + SSO_PROVISIONING.md +
SECURITY.md + NAVIGATION_MODEL §1.17 + AUTHORIZATION_MATRIX §3.34's
routes-ledger note + the REPORT_CATALOG rows + the +2 contracts D-22 ALL
PIN SITES — the registry 148 → 150)).

**NOT production approval — تسليم لا قبول.**

## Post-W-148 context for the next author (2026-12-09)

- **The standing constants at the W-148 delivery head**: the migration
  chain 191 · the entity catalog 437 · the permissions drift 431 = 431 ·
  ROUTE_PERMISSIONS 1,562 + SESSION_ROUTES 41 + PUBLIC_ROUTES 22 ·
  NAV_ITEMS 170 (14 groups) · the report registry 150 (the window 58) ·
  i18n 9,561 = 9,561 · the unit battery 107+103+27+16+6+5+2+3 files ·
  2,754 (api 1,347 · web 567 · mobile 393 · desktop 274 · ui 43 ·
  domain-core 38 · sync-core 36 · contracts 56) · the DB suite 395 files
  (the governance folder TEN suites 63 GREEN incl. the W-148 reports spec);
  implemented G 74 · INV 42 · BR 108 (INV-042 flipped ATOMIC with the
  W-140/W-142 writers per the 054 W-81 law);
- **The 058 discipline gates stand** (CR-36 a…g at the extended base —
  every wave runs the local gates and pushes its own evidence envelope
  under `audit-evidence/phase058-w1xx/`);
- **The standing recalls** (the environmental laws, carried): the
  pnpm-on-PATH shim (`~/.local/bin`, `corepack enable` — 9.15.9 per the
  `packageManager` pin; the shim forces the pinned version) — the DB
  suite's global-setup spawns `pnpm exec drizzle-kit migrate`, so every
  DB-suite invocation exports the shim's directory on PATH first; the
  Playwright chromium-headless-shell install on fresh containers (the
  zatca-qr-decode spec's environmental binary — the W-110 §0a class,
  re-provisioned THIS session), the vitest filter without `--`, the
  foreground-only battery runs + sequential per-package when the parallel
  turbo run crashes the worker IPC (the reaping law), the forced typecheck
  re-runs at the service waves (`pnpm exec turbo run … --force` — never
  `pnpm test --force`, the pnpm flag-parse catch) — every wave's §0a
  carries the full set.
