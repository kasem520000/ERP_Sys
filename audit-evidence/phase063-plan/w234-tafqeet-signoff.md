# PHASE-063 (W-234 — T-04, D-04) — THE TAFQEET NATIVE-ARABIC REVIEWER SIGN-OFF RECORD

**Status: PENDING — awaiting the owner's native-Arabic review (the honest handoff, never a fabricated sign-off).**

## 1. The gate's own law (the binding wording)

The master plan's W-234 ledger entry: "the versioned pure service (the
currency-unit map as data, fractions, dual/plural grammar) + the golden
test set (numbers → exact Arabic strings incl. the legal-adjacent
cheque amounts) + **the native-Arabic reviewer sign-off BEFORE
merge**". The phase doc's own risk law (§7): "**Tafqeet grammar
correctness** — Arabic number narration (dual/plural forms, currency
agreement, fraction wording) is subtle and legally visible on cheques:
mitigated by the golden test set with **owner sign-off by a
native-Arabic reviewer before merge**, and a versioned pure service so
corrections are deliberate." D-04: "reviewed by a native-Arabic
reviewer BEFORE merge (the phase doc's own risk law — **the sign-off
recorded in the completion report**)".

**How this session honored the letter (the TestFlight-class honest
handoff — the 062 W-223 precedent):** the reviewer is a human
dependency (the OWNER) that cannot be satisfied from this environment —
so the platform + the golden set + THIS RECORD land now with the status
honestly PENDING, the review packet fully prepared, and the sign-off
recorded in the completion report (W-245) once the owner reviews. The
sign-off is never fabricated, never self-signed by the implementing
agent. Until it flips, every service result carries
`reviewStatus: "PENDING_NATIVE_ARABIC_REVIEW"` (machine-checkable —
`TAFQEET_REVIEW_STATUS` in `tafqeet-data.ts` mirrors THIS record, the
single source).

## 2. The review packet (what the reviewer reads)

- **The golden set rendered human-readable** —
  `audit-evidence/phase063-plan/w234-tafqeet-review-table.md`
  (machine-generated: 275 money rows + 34 pure-number rows — every
  number → its exact Arabic narration + the cheque form).
- **The service** — `apps/api/src/modules/localization/domain/tafqeet.ts`
  (the disclosed grammar, every settled choice documented inline) +
  `tafqeet-data.ts` (the currency-unit map as data).
- **The suites** — `tafqeet.spec.ts` (the four arms: the plan anchors ·
  the grammar arms · the edges · the discipline) and
  `tafqeet-golden.spec.ts` (the machine-match: the TS service equals
  the INDEPENDENT Python derivation's output on every row, every run).

## 3. The flagged ambiguous cases (the reviewer's own checklist)

Every case where the plan is silent and the Saudi business-standard
form was chosen — **these are precisely what the native review exists
to confirm or correct**:

1. **The مائة orthography** — D-04's own anchors bind مائتان ·
   ثلاثمائة (the classical cheque convention); the task dispatch's
   example spelled مئتان. The MASTER PLAN WINS (مائة spelling).
2. **The final-1/2 absorption** — a final 1/2 in the units group is
   absorbed into the noun phrase, never a stranded عدد: 101 → «مائة
   وريال واحد» (never «مائة وواحد ريال»), 102 → «مائة وريالان»,
   1001 → «ألف وريال واحد». (For 21+ the واحد stays in the narration:
   «واحد وعشرون ريالاً».)
3. **The feminine agreement on the minor units** — هللة/بيسة are
   feminine, so their numerals take the feminine agreement the
   classical grammar demands: «خمس هللات» · «إحدى عشرة هللةً» ·
   «ست وخمسون هللةً» (some tafqeet implementations skip this and
   write «خمسة هللات» — the grammatically correct agreement was
   chosen).
4. **The tanween on the 11–99 تمييز** — ريالاً · هللةً · فلساً
   (with the fatha tanween, the legal-document convention).
5. **The zero classes** — 0 → «صفر ريال» (singular noun); a zero
   major part is omitted entirely: 0.50 → «خمسون هللةً» (never «صفر
   ريال وخمسون هللةً»).
6. **The group-based scale narration** — 101,000 → «مائة وألف ريال»
   and 102,000 → «مائة وألفا ريال» (the group's own تمييز class —
   the dual ألفان in construct before the currency noun), rather than
   the cascading «مائة ألف وألف».
7. **The فلس plural** — فلوس (the classical plural; some references
   use فلسات).
8. **The cheque framing** — «فقط … لا غير» (the Saudi legal
   standard's wrapping; the bare `words` is also exposed for the
   non-cheque surfaces).
9. **The negative policy** — a typed refusal (NEGATIVE_AMOUNT_REFUSED):
   a legal narration never renders a minus.
10. **The sub-minor precision policy** — a typed refusal
    (PRECISION_BEYOND_CURRENCY_MINOR_UNIT): the narrator never
    silently rounds a legal line (trailing zeros are not precision:
    1234.5600 → the canonical 1234.56).
11. **The magnitude ceiling** — twelve integer digits
    (999,999,999,999.99); a trillion is a typed refusal, never an
    invented تريليون.
12. **The pure-number form** — integer-only (FRACTION_NOT_SUPPORTED
    for real fractions): the money form is the fraction path.

## 4. The sign-off protocol (how the record flips)

1. The owner (or the owner's delegated native-Arabic reviewer) reads
   the review table end-to-end, with §3's checklist in hand.
2. **APPROVED** → fill the block below + flip
   `TAFQEET_REVIEW_STATUS` in `apps/api/src/modules/localization/domain/
   tafqeet-data.ts` to `"REVIEWED"` in the SAME commit (the constant
   mirrors this record — the suite's discipline arm re-proves it).
   A wording correction instead → the golden fixtures regenerate via
   `python3 audit-evidence/phase063-plan/w234-tafqeet-golden.py
   --emit-ts`, the grammar corrected in BOTH implementations (the TS
   service + the Python derivation — the --check drift gate and the
   golden suite enforce the match), and `TAFQEET_METHOD_VERSION`
   bumped (D-04: corrections are deliberate through the version bump).
3. The sign-off is recorded in the phase completion report
   (`reports/PHASE-063-COMPLETION.md`, W-245) — "the Tafqeet golden
   test set with reviewer sign-off".

## 5. The sign-off block (PENDING — the owner fills this)

- Reviewed by (the native-Arabic reviewer's name): **________________**
- Date (UTC): **________________**
- Verdict: ☐ APPROVED (the golden set is the platform's correct legal
  narration) ☐ APPROVED WITH CORRECTIONS (the corrections list —
  §3's numbered cases or new cases):
  **____________________________________________________________**
- The reviewer's notes (any case flagged in §3 that reads wrong on a
  real cheque):
  **____________________________________________________________**

## 6. What W-235 (the money surfaces) must know (the handoff)

- The platform is READY: `tafqeetMoney(amount, currency)` →
  `{ amount (canonical), words, chequeWords, methodVersion,
  reviewStatus }`; `tafqeetNumber(value)` for the integer-only
  narration surfaces. Typed refusals carry the fail-closed policies
  (negative · sub-minor precision · magnitude) — the CALLER rounds or
  refuses at the document boundary, never the narrator.
- **The sign-off gate's honest status rides every result**
  (`reviewStatus: "PENDING_NATIVE_ARABIC_REVIEW"`): the legal-adjacent
  cheque print plane renders the narration while the record is PENDING
  only per the owner's explicit call — this record is the document of
  that handoff (the platform's outputs are machine-proven against the
  independent derivation; the HUMAN sign-off is what remains).
- The `localization.tafqeet` flag (default-ON for Arabic document
  prints with the tenant off-switch, D-04) rides W-230's closed
  catalog — CONSUME it at the surfaces wave, never re-register.
- The ~15 Tafqeet i18n keys the plan budgets are the SURFACE labels
  (the "المبلغ كتابةً" caption class) — they land at W-235, AR/EN
  parity both counts; the currency AR/EN names are DOMAIN DATA in the
  service, never i18n keys.
- If a web mirror is needed (client-side narration), the MIRROR LAW
  applies (the hijri-calendar/prayer-times precedent): apps/web cannot
  import the api — reproduce the service verbatim + the cross-suite
  anchor identity test.
