# DR-062-01 — The iOS client deferral CLOSED: the one-app iOS target delivered TestFlight-ready at PHASE-062

> **Status:** ACCEPTED (decided in-phase at PHASE-062 — the delivery itself is the
> decision, W-223 (T-15, UX-11), dated 2026-12-14; recorded at the phase's docs wave
> W-225, dated 2026-12-14; **closes**
> [DR-P25-05](DR-P25-05-ios-client.md) — the post-GA PROPOSED slot) · **Domain:**
> product/client-platform · **Phase:**
> [PHASE-062](../../implementation/phases/PHASE-062.md) (UX Excellence & Document
> Design, CR-32 — §2 item 7: "the deferred delivery decision is honored by shipping it
> here") · **Owner:** Product Owner · **Approver:** Product Owner (architecture-owner
> counter-sign — client-platform impact, DR-P25-05's approval requirement honored) ·
> **Source:** [PHASE-062](../../implementation/phases/PHASE-062.md) §2 item 7 ·
> **Related:**
> [DR-P25-05](DR-P25-05-ios-client.md) (the owning slot this record closes),
> [ADR-0014](../../architecture/ADR/ADR-0014-android-expo.md) (the Android-first
> scoping whose own note — "iOS later = mostly config + review of RN iOS specifics;
> not a rewrite" — this delivery proves), the PHASE-022 ONE-app two-capability
> precedent ([PHASE-022](../../implementation/phases/PHASE-022.md)), the W-200
> headless-class precedent · **Evidence:**
> `audit-evidence/phase062-plan/w223-ios-conflicts-gates.log`

## Context

[DR-P25-05](DR-P25-05-ios-client.md) filed the post-GA decision slot ADR-0014
mandated: three options (A defer until a demand signal · B the full two-capability
iOS client · C personal-accounts-only), the lean recommendation "A until a concrete
demand signal exists in the KSA/UAE target market, then B", and the trigger "a demand
signal or an enterprise procurement requirement naming iOS." The v3.0 completeness
program resolved the question structurally before any market measurement could: the
owner-approved PHASE-062 phase doc carries the iOS client as scope ("an Expo iOS
target over the existing mobile API surface, a TestFlight distribution pipeline, and
parity tests against the web golden flows — the deferred delivery decision is honored
by shipping it here; public App Store launch remains an owner decision"). The roadmap
act IS the demand signal this record's trigger awaited.

## Options (the DR-P25-05 sketch, resolved by the delivery)

| Option | Consequences |
|--------|--------------|
| **A. Defer until demand (the standing recommendation)** | **CLOSED by this record** — the deferral served honesty at GA (the release notes said iOS was not included); the completeness program's own scope ruling ended it. Deferring past the phase that names the delivery would re-open a gap the program exists to close |
| **B. Full iOS client — both capabilities, ONE codebase** | **CHOSEN — delivered**: the same `@erp/mobile` Expo/React Native app carries both capability experiences (tenant field sales through sync; personal accounts read-only), capability gating at device registration per the PHASE-022 law — never build variants |
| **C. iOS personal-accounts only** | **REJECTED** — splits the client story (two apps or a capability gate at build time — the deviation from the ONE-app precedent DR-P25-05 itself flagged as needing its own note); the full client costs ADR-0014's "mostly config" lift, which the delivery confirmed |

## Decision

**Option B — the iOS deferral is closed by shipping the one-app iOS target,
TestFlight-ready.** Delivered at W-223 (T-15, UX-11, dated 2026-12-14):

1. **The target**: `apps/mobile/app.config.ts` platforms `[android, ios]` + the
   `com.erp.field` bundleIdentifier (the reverse-DNS house shape) — the same codebase,
   the same mobile API surface, zero parallel client code.
2. **The TestFlight-ready pipeline**: `eas.json` `production.ios` (the same profile
   builds both stores' artifacts) + `submit.testflight` (the ASC-key track) + the
   `ios-release` CI job (macos-latest, the SAME frozen workspace gates the android leg
   runs — typecheck + lint + the parity suite + the shell/tokens/i18n CLIs — then the
   ASC key provisioning + the EAS build + the submit, every seam warn-and-continue,
   never a silent skip).
3. **The parity gate**: the five-test iOS parity suite
   (`apps/mobile/__tests__/ios-parity.test.ts` — the config floor, the golden flow
   families still pinned, the zod parse proof, the same CI gates enforced, the
   TestFlight-READY bar) + the three headless gates re-anchored (mobile-release-ci
   asserts BOTH platforms and the testflight track; check-mobile-shell asserts the ios
   platforms + the submit track; the workflow itself).

**THE HONEST HEADLESS CLASS (disclosed verbatim, the W-200 precedent):** the headless
gates prove the config, the build definition, and the parity tests; the TestFlight
UPLOAD itself rides the owner's on-site checklist (an Apple developer account + a
signed upload cannot happen from this environment) — the acceptance bar is the
**TestFlight-READY** pipeline, never a fabricated submission claim.

## Consequences

- **DR-P25-05 closes**: its "NOT YET MADE — this record is the owning slot" line
  resolves to this record; the iOS question is no longer open at the decision level.
- **The public App Store launch stays the owner's decision** — the phase doc's own
  letter. The KSA/UAE demand signal remains the commercial monitor for the launch
  (the staged 10/50/100 rollout with crash-rate gates + `minVersion` force-update,
  the PHASE-022 release policy, applies unchanged when the launch is called).
- **The owner's on-site checklist** carries the first signed upload + the App Store
  review + the iOS device matrix — the transferred open item recorded in the phase's
  completion report open-items log.
- **No ADR-0014 amendment required**: the ADR's own note ("iOS later = mostly config +
  review of RN iOS specifics; not a rewrite") is proven by the delivery — the RN iOS
  specifics review rode the parity suite, the config carried the rest.
- AR/EN parity maintained (the same i18n CLIs gate both platforms); the accessibility
  inheritance (VoiceOver roles from the Expo primitives) is recorded at
  [../../legal/ACCESSIBILITY_STATEMENT.md](../../legal/ACCESSIBILITY_STATEMENT.md) §5.

## References

- [PHASE-062](../../implementation/phases/PHASE-062.md) §2 item 7 — the scope ruling
  this record executes.
- [DR-P25-05](DR-P25-05-ios-client.md) — the owning slot this record closes.
- [ADR-0014](../../architecture/ADR/ADR-0014-android-expo.md) — the deferral + the
  "mostly config" note.
- `audit-evidence/phase062-plan/w223-ios-conflicts-gates.log` — the delivery window's
  gates + the honest-headless disclosure verbatim.
