# Next Action

> **Status:** LIVING DOCUMENT — updated at every phase completion ·
> **Updated:** 2026-12-12 (**PHASE-060 (Sales & CRM Depth) COMPLETE —
> DELIVERED 2026-12-12** (W-173…W-189, every step pushed at its own commit under
> the standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-189 full
> local gates at the **465-catalog head** — the pre-isolation mandate NINETEEN
> standalone + the **0211-chain** from zero twice + the 47-part DB sweep 431 files ·
> **6,101 GREEN**, 0 failed, 0 skipped (the smoke matrix 2,640 at the 465-catalog
> head + the FOUR new 060 chunks d1/d2/d3/d4) + the battery 2,942 + typecheck 8/8
> + lint 8/8 + every CLI gate + **the W-189 trio each repaired + re-proven in the
> same increment** (the three-module indirect cycle repaired STRUCTURALLY —
> ReportingCoreModule extracted per DEPENDENCY_RULES §2.1's own letter «cyclic
> needs move responsibility down», the forwardRef patch-over withdrawn · the
> boot-set known-permission lag · the pin-site lag × NINE stale copies); **the
> ID_LEDGER flip: implemented G 76 · INV 43 · BR 108 — G-75 (the rebate accrual,
> W-179) + G-76 (the drop-ship COGS-at-ship-confirm, W-184) + INV-043 (the ONE
> shared pipeline derivation, W-185) each landed ATOMIC with its writer wave**;
> the closure W-190 + the archive `ERP_PLATFORM_PHASE060.zip` + the tag
> `phase/060` as the closure's remaining steps; earlier: the PHASE-059 closure
> 2026-12-11 at the tag `phase/059` (`3d4447d3`))**

## The single next action

**PHASE-061 (POS & Retail Depth) — the owner's dispatch
awaited**, each step pushed at its own commit under the owner's standing
orders («عند الانتهاء من أي خطوة ادفعها إلى المستودع» · «تسليم لا قبول»):

1. **The master-plan-first protocol** on the PHASE-060 closure head —
   `agent-ctx/PHASE-061-MASTER-PLAN.md` (the plan-first precedent: the
   canon task spine + the settled readings + the honest migration
   inventory + the reservations per the ID_LEDGER §2 row — **G-77…G-78
   + INV-044 are PHASE-061's own allocations, لا كتابة خارجها**);
2. **The register's scope** (COMPLETENESS_ROADMAP §2, Wave 4):
   the POS & retail depth gaps **S-08/S-09 · IN-11/IN-12 · N-16/N-19** —
   the loyalty programs (points/tiers/expiry with the earn/redeem/expiry
   ledger), the gift cards as a real tender with liability accounting,
   the e-receipts (email/WhatsApp), the external POS integrations, the
   cashier hardware integration (thermal printers · cash drawers ·
   customer displays · scales), and the POS API for third parties —
   building ON the delivered POS module (016), the 041 communications
   hub, the 056 payments plane, and THIS phase's sales/CRM depth (the
   pipeline/pricing/credit registers feed the retail motion);
3. **The transferred open items ride their records** (the 060 completion
   report §5): the hosted-tier load obligations
   (PERFORMANCE_TEST_PLAN §10.4 — the §8 O-1…O-5 ladder) and the SOC
   2/ISO 27001 readiness-matrix generator (the compliance-plane waves'
   natural home) + **the D-17 quartet reconciliation** (the campaign-ROI
   + target-achievement families delivered as the consoles' own native
   panels — the recorded shape, never a silent drop) + **the hardened
   runner as the standing evidence floor**.

The closed phase's master plan: `agent-ctx/PHASE-060-MASTER-PLAN.md`
(W-173 — the wave ledger T-00…T-16 + the settled readings D-01…D-21 +
the honest inventory + the reservations G-75…G-76 + INV-043 as the
phase's OWN allocations); the completion report:
`docs/implementation/phases/reports/PHASE-060-COMPLETION.md` (the wave
ledger W-173…W-191 with every commit, the ten criteria CLOSED, the
honesty record with the W-189 trio, the open-items transfer, the
sync-surface N/A record, the mandatory code-evidence checklist).

**Then: PHASE-061 is the next eligible phase** — the owner continues
with «ابدأ تنفيذ المرحلة PHASE-061» — NOT production approval —
تسليم لا قبول.

## Post-PHASE-060 context for the next author (2026-12-12)

- **The standing constants at the W-189 closure head**: the migration
  chain **211** · the entity catalog **465** · the permissions drift
  **454 = 454** · ROUTE_PERMISSIONS **1,693** + SESSION_ROUTES **42** +
  PUBLIC_ROUTES **31** · NAV_ITEMS **188** (**16 groups** — the CRM group
  at position 3 + التسعير the SIXTEENTH) · the report registry **154**
  (the window 60) · i18n **10,208 = 10,208** + mobile 371 · the unit
  battery **2,942** standing · the DB suite **431** files · **6,101**
  GREEN at the final head (the mandate carries NINETEEN standing
  isolates — unchanged);
- **THE HARDENED RUNNER IS THE STANDING EVIDENCE FLOOR** (the W-170
  exit-code pathology): vitest under the DB config exits 0 despite
  failed tests on the Node-24 container class — every DB-suite
  invocation derives its verdict from the PARSED SUMMARY (the
  `run-part.sh` v2 pattern in `audit-evidence/phase060-w189/`), never
  from the process exit code alone;
- **THE DEPCRUISE NO-CIRCULAR GATE IS A CLOSURE GATE** (the W-189
  lesson): the full-AppModule boots surface indirect module cycles the
  per-wave subset boots never enter (the W-186 Sales → PlatformOps →
  Reporting → Sales loop invisible until the soak/fcm isolates) —
  `forwardRef` patches the runtime but NEVER the static graph; the fix
  moves responsibility DOWN (ReportingCoreModule — the extracted engine,
  the W-157 seam precedent one level up);
- **The 060 discipline gates stand** (CR-36 a…g at the extended base —
  every wave runs the local gates and pushes its own evidence envelope
  under `audit-evidence/phase061-w*/`);
- **The standing recalls** (the environmental laws, carried): the
  pnpm-on-PATH shim (`~/.local/bin`) — the DB suite's global-setup
  spawns `pnpm exec drizzle-kit migrate`, so every DB-suite invocation
  exports the shim's directory on PATH first; the Playwright
  chromium-headless-shell install on fresh containers (re-provisioned at
  1248 THIS session — the standing container-purge law); the vitest
  filter without `--`; the foreground-only battery runs + sequential
  per-package when the parallel turbo run crashes the worker IPC (the
  reaping law); the turbo-NATIVE invocation for the forced typecheck
  re-runs (`pnpm typecheck --force --concurrency=1` — never the pnpm
  `--`-passthrough misfire, the W-170/W-189 re-hit) + **the sequential
  `--concurrency=1` shape on the 2-CPU/3.9-GiB container class** (the
  api's full tsc needs the heap ceiling `NODE_OPTIONS
  --max-old-space-size=2560` AND the ~1.27 GB the sandbox preview server
  holds — stop it for the gates window, restart after; the standing
  W-170/W-173/W-189 class);
- **The 060 registers read verbatim** (the DATA-SLOT law): the pipeline
  stages/opportunities, the campaigns/members/costs, the
  targets/territories, the rebate agreements/accruals (G-75), the price
  agreements/rules/channels (the resolution precedence + the trace
  breadcrumb), the drop-ship links (G-76), the portal accounts (the
  12h-HMAC plane — never a staff session), the credit scores (the
  0057-columns tie) — 061's retail motion builds on these, never
  re-derives them.
