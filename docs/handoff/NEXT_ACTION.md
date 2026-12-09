# Next Action

> **Status:** LIVING DOCUMENT — updated at every phase completion ·
> **Updated:** 2026-12-09 (**PHASE-058 (Enterprise Identity & Governance) COMPLETE —
> DELIVERED 2026-12-09** (W-133…W-150, every step pushed at its own commit under the
> standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-149 full local
> gates — the pre-isolation mandate 19 standalone + the 191-chain from zero twice + the
> 22-part DB sweep 388 files · 5,656 GREEN + the isolates 123 = 407 runs · 5,779 + the
> battery 2,754 + every CLI gate + the four honest catches each repaired + re-proven in
> the same increment; the W-150 closure — the ID_LEDGER verification (implemented G 74 ·
> INV 42 · BR 108 — **INV-042 flipped implemented ATOMIC with the W-140/W-142 writers**)
> + the completion report `docs/implementation/phases/reports/PHASE-058-COMPLETION.md`
> (the ten criteria ALL CLOSED; the three 058 isolate candidates PROMOTED — the mandate
> carries NINETEEN) + THE TRIPLE FLIP; the archive `ERP_PLATFORM_PHASE058.zip` + the tag
> `phase/058` as the closure's remaining steps; earlier: the PHASE-057 closure
> 2026-12-08 at the tag `phase/057` (`9234012f`))**)

## The single next action

**PHASE-059 (Platform Operations & Trust) — the owner's dispatch
awaited**, each step pushed at its own commit under the owner's standing
orders («عند الانتهاء من أي خطوة ادفعها إلى المستودع» · «تسليم لا قبول»):

1. **The master-plan-first protocol** on the PHASE-058 closure head —
   `agent-ctx/PHASE-059-MASTER-PLAN.md` (the plan-first precedent: the
   canon task spine + the settled readings + the honest migration
   inventory + the reservations per the ID_LEDGER §2 row — **G-75…G-76
   + INV-043 stay PHASE-060's, لا كتابة خارجها**);
2. **CR-29's scope**: per-tenant backup/restore, full data
   export/portability, tenant quotas, Redis cache layer,
   background-jobs console UI, secrets management (Vault/KMS),
   audit-log streaming/SIEM export, IP allowlisting at the edge —
   the platform-operations trust plane (the network perimeter controls
   this phase's SSO callback plane extends into, ADR-0020's revisit
   trigger);
3. **The transferred open item rides this scope's natural home**: the
   SOC 2 / ISO 27001 readiness controls-matrix report generator (the
   PHASE-058 completion report §5 — the compliance-readiness record
   the 058 master plan did not schedule; CR-28's register row never
   carried it).

The closed phase's master plan: `agent-ctx/PHASE-058-MASTER-PLAN.md`
(W-132 — the wave ledger T-00…T-16 + the acceptance ledger + the honesty
laws); the completion report:
`docs/implementation/phases/reports/PHASE-058-COMPLETION.md` (the wave
ledger W-133…W-151 with every commit, the ten criteria CLOSED, the
honesty record, the open-items transfer, the mandatory code-evidence
checklist).

**Then: PHASE-059 is the next eligible phase** — the owner continues
with «ابدأ تنفيذ المرحلة PHASE-059» — NOT production approval —
تسليم لا قبول.

## Post-PHASE-058 context for the next author (2026-12-09)

- **The standing constants at the W-150 closure head**: the migration
  chain 191 · the entity catalog 437 · the permissions drift 431 = 431 ·
  ROUTE_PERMISSIONS 1,562 + SESSION_ROUTES 41 + PUBLIC_ROUTES 22 ·
  NAV_ITEMS 170 (14 groups) · the report registry 150 (the window 58) ·
  i18n 9,561 = 9,561 + mobile 393 · the unit battery 2,754 standing ·
  the DB suite 404 files · 5,779 GREEN (388 + the 16 isolates, the
  mandate carries NINETEEN standing isolates — the THIRTEEN + the three
  057 promotions + the three 058 promotions);
- **The 058 discipline gates stand** (CR-36 a…g at the extended base —
  every wave runs the local gates and pushes its own evidence envelope
  under `audit-evidence/phase058-w1xx/`; the 059 waves push under
  `phase059-*`);
- **The standing recalls** (the environmental laws, carried): the
  pnpm-on-PATH shim (`~/.local/bin`, 9.15.9 per the `packageManager`
  pin — the shim forces the pinned version) — the DB suite's
  global-setup spawns `pnpm exec drizzle-kit migrate`, so every
  DB-suite invocation exports the shim's directory on PATH first; the
  Playwright chromium-headless-shell install on fresh containers (the
  zatca-qr-decode spec's environmental binary — the W-110 §0a class,
  re-provisioned at 1248 THIS session); the vitest filter without `--`;
  the foreground-only battery runs + sequential per-package when the
  parallel turbo run crashes the worker IPC (the reaping law); the
  forced typecheck re-runs at the service waves (`pnpm exec turbo run
  … --force` — never `pnpm test --force`, the pnpm flag-parse catch);
  **the lazy-pool closeDb law** (the six identity federation specs
  close the app singleton in afterAll — the Node-24 teardown class;
  any NEW spec whose flows leave checked-out pool clients rides the
  same law) — every wave's §0a carries the full set.
