# PHASE-068 W-321 — DEFERRED REVENUE (T-03, CR-44)

The third 068 writer wave (over the W-319 0267 registers + the W-320
allocation-schedule engine, at the parent head `dd80b060`): the
invoice-line deferral flag routing billed amounts to the schedule, the
release journals' release plane, and the liability balance report data.
This envelope holds the wave's own gates log
(`gates-w321.log` — every number from a live same-session run at the
delivered tree).

## The delivered flow (bound to the W-319 schema columns + the master plan — disclosed)

**AUTHORING (at invoice CREATE)** — the deferral authoring rides the
natural existing surface: the invoice-line fields on
`POST /api/v1/sales/sales-invoices` (`lines[].isDeferred` +
`lines[].deferral: { rule, startDate, endDate, lines? }` — no new
authoring route). The W-319 schema (migration 0267 §4) carries only
`is_deferred` + `deferral_schedule_id` on the line — **the schedule IS
the terms' persistence**: for each flagged line the create act authors
its linked DEFERRED_REVENUE allocation schedule through the STANDING
`AllocationScheduleService.create` (kind DEFERRED_REVENUE · amount =
THE LINE'S NET · rule + window from the line's terms · source link
`SALES_INVOICE_LINE` → the pre-generated line id · the posting account
pair = the DEFERRED_REVENUE liability purpose → the line's natural
revenue account) and stamps the 0267 §4 pair in the SAME write, one
ambient transaction.

**ROUTING (at invoice POST)** — the flagged line's net amount leaves the
settlement journal's revenue legs ENTIRELY (both the
SALES_REVENUE/SERVICE_REVENUE purpose fold and the account-line fold)
and lands in ONE aggregate credit leg on the DEFERRED_REVENUE purpose
(the J-DEF shape: neither partner nor project rides the deferred leg) —
the invoice's OWN `sales_invoice:post` entry through the standing
PostingService (D-04 — never a forked path, never a direct journal
INSERT). The G-01/G-02 balance holds by construction (the AR/cash debit
covers totalGross; the revenue + deferred + VAT credits partition it).

**ACTIVATION (at invoice POST, same UoW)** — the pre-linked schedule
activates (DRAFT → ACTIVE — the period-run's scan plane; a DRAFT invoice
owes no liability, so its schedule never releases early). The release
journals themselves (DR deferred-liability / CR revenue per period
slice, BR-117 exactly-once) are the W-320 engine's own act — re-used,
never re-implemented, never re-proven here.

**THE BALANCES READ** — `GET /api/v1/accounting/deferred-balances`
(accounting.allocation.read + the family flag accounting.accrual_engine,
ROUTE_PERMISSIONS 1,982 → 1,983): the per-customer/contract liability
balance fold (the deferred balance Σ scheduled − Σ released · the
released-to-date · the remaining grid — what releases when) over the
POSTED deferred invoice lines' linked schedules, the tie Σ released +
Σ remaining = the schedule amount EXACTLY re-proven per schedule at the
read (the W-320 completeness law — an anomaly is the typed integrity
refusal, never a fabricated balance). The §2.2 liability balance
report's + the W-330 web board's + the W-331
`accounting.deferred-prepaid-balances` contract's own data plane.

## The honest floors (all typed, fail-closed)

The flag without terms (422) · a tenant without the
accounting.accrual_engine entitlement (the service-level gate — never
authors a deferral) · a foreign-currency deferred line (the
base-currency law at authoring — never a stranded unreleaseable
liability) · the DEFERRED_REVENUE / revenue purpose mappings
(PURPOSE_NOT_MAPPED, the J-DEF convention) · at post, a deferred line
without its stamped link (0267 §4's own shape law) + a terminal linked
schedule (never an unreleaseable liability) · the copy-as-template act
DROPS the deferral (the one-shot link law — the copy re-authors its own
terms).

## The gates verdict (the live numbers in gates-w321.log)

New specs 2 files / 22 tests GREEN · the colocated families (sales +
accounting) GREEN · the re-anchored pin sites 18 files re-anchored to
1,983 (jofotara 17/17 + the ifrs family 469 tests + the W-320 spec's own
pin) · typecheck EXIT=0 (heap-2560) · lint zero problems on the touched
scope · drift 512 = 512 · id-ledger 0 errors (G 87 · INV 45 · BR 116 —
the W-329 claims untouched) · docs 35/35 · i18n 12,267 = 12,267. THE
EXTRA DILIGENCE SWEEP: the full unit battery ran (190/191 files · 2,584
tests green) — the ONE failure (zatca-qr-decode — the playwright browser
pin drift in this container) PROVEN pre-existing at the clean parent
head `dd80b060` by a git-stash re-run; disclosed, never papered over.

NOT production approval — تسليم لا قبول.
