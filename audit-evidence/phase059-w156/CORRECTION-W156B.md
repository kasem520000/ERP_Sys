# PHASE-059 W-156 (T-04) — THE SAME-SESSION CORRECTION (W-156b) — the disclosure record

**The concurrent-session event (disclosed, never silent).** While THIS session built its
own W-156 delivery from the W-155 head (`1f5e9b7e`), a PARALLEL session of the same
project pushed its own complete W-156 to `origin/main` (`db9fd7a6`, 2026-12-10 01:12 UTC —
before this session's push). The true line carries one W-156, already pushed; the standing
history law forbids rewriting it. This session's independently-built delivery
(`8de9ec75`, tagged `local-w156-session`, left local — never pushed) was therefore set
aside, the remote delivery adopted as THE W-156, and — per the same-session evidence rule —
the remote head RE-VERIFIED live in this session. The re-verification caught TWO defects
the first delivery's own gates had masked; both are fixed in THIS correction commit
(W-156b), each with its own proof arm.

## Catch 1 — THE CMMS UNION ENUMERATION LAGGED (the W-146-class reader-copy miss, RED confirmed live)

The W-156 delivery widened the `platform` category writer + both CHECK domains (0196) but
did NOT carry the cmms-schema standing union enumeration — the arm's own design went RED
at the first run this session (`cmms-schema.db.spec.ts` — the notifications-category union
arm, exactly as its own law predicts: «the new member goes RED here first, named, then the
enumeration carries it»).

**The fix**: the enumeration carries `platform` (the union 24 → 25) with the dated note at
the claim site. **The proof**: the union arm 32/32 GREEN (`regression-w156b.log` +
the standalone cmms run).

## Catch 2 — THE COMPLETION-TIMINGS OVERWRITE (the register-evidence law; TWO victims of one root cause)

`runDrillJob`'s completion timings REPLACED `phase_timings` wholesale, wiping the stashed
plan keys off the COMPLETED drill row:

1. **The window dedupe broke after a PASSED drill**: the sweep's 7-day window key is
   `latestAutoDrill` matching `phase_timings->>'auto' = 'true'` — a COMPLETED row (flag
   wiped) went invisible, and the next sweep re-launched inside the cadence. The first
   delivery's own A2 arm PASSED FOR THE WRONG REASON: its `autoDrillRows` helper filtered
   by the same wiped flag, so the re-launched row counted as "the one" — the register
   actually carried two auto drills (the helper shared the defect's own blind spot).
2. **The evidence anchor was lost**: a COMPLETED drill row no longer named the artifact it
   verified (`sourceArtifactUri` wiped) — a record that forgot its own subject.

**The fix**: the completion timings carry the plan forward (`auto: plan.auto` +
`sourceArtifactUri: plan.sourceArtifactUri`) — the anchor + the timings land together,
never one overwriting the other. **The proof**: the NEW A2b arm
(`auto-drill-sweep.db.spec.ts`) — the register-level truth: after a PASSED drill the
completed row RETAINS its plan keys, and the in-window re-run of the sweep launches
NOTHING (the `is_drill` register count stays exactly one, counted directly — never through
the flag filter that masked the defect).

## The gates this session (every log in this envelope, `*‑w156b.log`)

- The corrected auto-drill spec: **6/6** (the first delivery's five arms + A2b).
- The platform-ops folder ×4: **27 tests GREEN** (auto-drill 6 · export 5 · budgets 9 ·
  backup-restore 7).
- The cmms union arm GREEN (the catch-1 proof): 32/32.
- The regression twins (`regression-w156b.log`): identity-isolation 2,513 · identity-flows
  21 · jobs 4 · migrations 7 · platform-isolation 12 — **5 files / 2,557 tests GREEN**.
- The unit battery 1,347/1,347 (107 files) · typecheck 8/8 · lint 8/8 · docs:validate 35/35.

The standing nineteen-isolate mandate: the ENVELOPE's isolate logs are the first
delivery's own (18/19 standalone GREEN with its soak environment catch disclosed in its
commit message — `isolates-progress-w156.log`). THIS session additionally ran the
nineteen isolates standalone at its own (set-aside) W-156 build over the same 0196 head —
19/19 GREEN including a clean soak (max queue-depth 6/10, within the widened headroom);
those logs lived in the set-aside commit (`local-w156-session` tag, local only, never
pushed) and are disclosed here as a session fact, not re-filed into this envelope.

NOT production approval — تسليم لا قبول
