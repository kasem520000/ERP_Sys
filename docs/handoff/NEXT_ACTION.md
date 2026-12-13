# Next Action

> **Status:** LIVING DOCUMENT — updated at every phase completion ·
> **Updated:** 2026-12-13 (**PHASE-061 (POS & Retail Depth) COMPLETE —
> DELIVERED 2026-12-12…13** (W-192…W-205, every step pushed at its own commit under
> the standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»; the W-206 closure
> + the W-207 archive `ERP_PLATFORM_PHASE061.zip` + the tag `phase/061`; the W-205 full
> local gates at the **472-catalog head** — the pre-isolation mandate TWENTY standalone
> (the 19 standing + isolate-pos-explain) + the **0219-chain** from zero twice + the
> 49-part DB sweep 446 file-entries · **6,211 GREEN**, 0 failed, 0 skipped (the smoke
> matrix 2,682 at the 472 head + the e1-pos-retail chunk 60/60) + the battery 3,035 +
> typecheck 8/8 + lint 8/8 + every CLI + **the W-205 trio each repaired + re-proven in
> the same increment** (the api-key-lifecycle pin-site lag 454 → 459 · the
> readonly-sweep R-04 TENANT_LIMITER crossing fixed through the limiter's own
> TEST-ONLY per-key reset · the ga-full-load queue-drain window flake re-run green);
> **the ID_LEDGER flip: implemented G 78 · INV 44 · BR 108 — G-77 (the loyalty ledger
> equation, W-194) + G-78 (the gift-card liability close tie, W-197) + INV-044 (the
> never-negative gift-card balance incl. the offline over-spend auto-reversal, W-196)
> each landed ATOMIC with its writer wave**; earlier: the PHASE-060 closure 2026-12-12
> at the tag `phase/060` (`f130f5bb`))**

## The single next action

**PHASE-062 (UX Excellence & Document Design) — the owner's dispatch
awaited**, each step pushed at its own commit under the owner's standing
orders («عند الانتهاء من أي خطوة ادفعها إلى المستودع» · «تسليم لا قبول»):

1. **The master-plan-first protocol** on the PHASE-061 closure head —
   `agent-ctx/PHASE-062-MASTER-PLAN.md` (the plan-first precedent: the
   canon task spine + the settled readings + the honest migration
   inventory + the reservations per the ID_LEDGER §2 row — **062 carries
   NO golden/invariant reservations of its own; the neighbor phases' ids
   are never written there, لا كتابة خارجها**);
2. **The register's scope** (COMPLETENESS_ROADMAP §2, Wave 4 — CR-32):
   the audit's single largest UX cluster — **TB-01…TB-18/TB-22/TB-34 ·
   FD-01…FD-17/FD-21…FD-29/FD-34/FD-35 · PP-01…PP-10/PP-13/PP-14/
   PP-18/PP-19/PP-29…PP-34 · UX-02…UX-09/UX-11…UX-18 · H-23** — the
   app-wide dark mode (TB-01) + the plan-gated white-label theming
   (TB-03) + the bulk-actions framework (FD-01, the L1-21 home) +
   column chooser/saved views/unified server-side pagination (FD-02…FD-06)
   + the tabbed entity cards with the related-records graph + the record
   timeline over `audit_events` + comments with mentions + the unified
   attachments panel (FD-11…FD-17) + **the tenant print-template designer
   incl. the missing payslip template, watermarks, batch print,
   reprint-with-reason, and barcode labels (FD-21…FD-29, UX-18 — the
   designer CONSUMES the W-202 label-printer hardware path)** + ⌘K
   expanded to all entities + the realtime WebSocket channel + the PWA
   shell (TB-05/TB-12/TB-02) + the guidance layer (tours, onboarding,
   help center, changelog, report-a-problem — TB-15…TB-18/TB-22/FD-34) +
   the platform locales framework (H-23) + the Arabic-Indic numeral
   groundwork (OA-01) + the iOS client via TestFlight (UX-11 — the
   deferred delivery decision honored by shipping it here);
3. **The transferred open items ride their records** (the 061 completion
   report §5): **the physical hardware acks — the owner's on-site
   checklist** (the panel's TEST actions are the on-site proof
   instruments — print/drawer/display, each ack stamped back to the
   register row) + the hosted-tier load obligations
   (PERFORMANCE_TEST_PLAN §10.4) + the SOC 2/ISO 27001 readiness-matrix
   generator (its standing record) + **the hardened runner as the
   standing evidence floor**.

The closed phase's master plan: `agent-ctx/PHASE-061-MASTER-PLAN.md`
(W-192 — the wave ledger T-00…T-15 + the settled readings D-01…D-18 +
the honest inventory + the reservations G-77…G-78 + INV-044 as the
phase's OWN allocations — each discharged ATOMIC with its writer wave);
the completion report:
`docs/implementation/phases/reports/PHASE-061-COMPLETION.md` (the wave
ledger W-192…W-207 with every commit, the ten criteria CLOSED, the
honesty record — the W-204 sync-handler tender-drop catch the deepest,
the open-items transfer, the OA-02 sync-surface assessment RECORDED (the
additive tender extension + the re-validation/reversal policy + the
residual risk), the mandatory code-evidence checklist).

**Then: PHASE-062 is the next eligible phase** — the owner continues
with «ابدأ تنفيذ المرحلة PHASE-062» — NOT production approval —
تسليم لا قبول.

## Post-PHASE-061 context for the next author (2026-12-13)

- **The standing constants at the W-206 closure head**: the migration
  chain **219** · the entity catalog **472** · the permissions drift
  **459 = 459** · ROUTE_PERMISSIONS **1,719** + SESSION_ROUTES **42** +
  PUBLIC_ROUTES **32** · NAV_ITEMS **191** (**17 groups** — the pos group
  at position 4) · the report registry **156** (the window 61) · i18n
  **10,378 = 10,378** + mobile 371 · the unit battery **3,035** standing ·
  the DB suite **446** file-entries · **6,211** GREEN at the final head
  (the mandate carries TWENTY standing isolates — the nineteen standing +
  isolate-pos-explain);
- **THE HARDENED RUNNER IS THE STANDING EVIDENCE FLOOR** (the W-170
  exit-code pathology, reproduced again in the very W-205 sweep — both RED
  runs carried EXIT=0): every DB-suite invocation derives its verdict from
  the PARSED SUMMARY (the `run-part.sh` v2 pattern in
  `audit-evidence/phase061-w205/`), never from the process exit code
  alone;
- **THE DEPCRUISE NO-CIRCULAR GATE IS A CLOSURE GATE** (the W-189 lesson
  standing): the full-AppModule boots surface indirect module cycles the
  per-wave subset boots never enter — `forwardRef` patches the runtime
  but NEVER the static graph; the fix moves responsibility DOWN;
- **The 061 discipline gates stand** (CR-36 a…g at the extended base —
  every wave runs the local gates and pushes its own evidence envelope
  under `audit-evidence/phase062-w*/`);
- **The standing recalls** (the environmental laws, carried): the
  pnpm-on-PATH shim (`~/.local/bin` — corepack at the packageManager pin
  pnpm@9.15.9; the DB suite's global-setup spawns `pnpm exec drizzle-kit
  migrate`, so every DB-suite invocation exports the shim's directory on
  PATH first) · the Playwright chromium-headless-shell install on fresh
  containers · the vitest filter without `--` · the foreground-only
  battery runs + sequential per-package when the parallel turbo run
  crashes the worker IPC (the reaping law) · the turbo-NATIVE invocation
  for the forced typecheck re-runs (`pnpm typecheck --force
  --concurrency=1` — never the pnpm `--`-passthrough misfire) + **the
  sequential `--concurrency=1` shape on the 2-CPU/3.9-GiB container
  class** (the api's full tsc needs the heap ceiling `NODE_OPTIONS
  --max-old-space-size=2560` AND the ~1.27 GB the sandbox preview server
  holds — stop it for the gates window, restart after);
- **The 061 registers read verbatim** (the DATA-SLOT law): the loyalty
  programs/accounts/ledger (**G-77** — the ONE fold derivation) · the
  gift cards + their liability (**G-78** + INV-044's three floors) · the
  e-receipt settings + the 041-channel dispatch (the outbox row IS the
  dispatch record) · the `pos_api_tokens` + the external order-push (the
  token IS the credential) · the hardware profiles + the web-local
  ESC/POS builders + **the label printer path (062's template designer
  consumes it — the W-202 handoff note rides in the specimen bytes)** ·
  the scale prefix rules — 062's surfaces build on these, never
  re-derive them.
