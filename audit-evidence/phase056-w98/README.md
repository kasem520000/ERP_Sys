# PHASE-056 W-98 — THE DR-002 RESOLUTION — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The documented-evidence captures (the D-06 protocol), fetched
same-session 2026-12-06 — each citation to its public source.

## The evidence bundle (the fetched captures)

| Candidate | The captured public sources | Log |
|---|---|---|
| **Moyasar (SELECTED)** | The Payments API (`POST /payments` — the `given_id` idempotency convention, the `initiated/paid/failed` statuses, the creditcard/Apple Pay/Samsung Pay/STC Pay/SADAD source enumeration, the `callback_url` hosted-challenge flow) · the Invoices API (the payment-links rail's provider twin) · the Authentication page (the API-key pair) · the Test Cards guide (the PUBLISHED mada/Visa/Mastercard/Amex sandbox cards with deterministic paid/failed outcomes + response codes — the sandbox-quality criterion's own evidence) · the pricing page (JS-rendered — the static capture records the page + the fetch limitation honestly; the fee figures confirmed at the owner's pre-production step, never recorded from memory) | `moyasar-documented-evidence.txt` |
| HyperPay · Tap · PayTabs (the sandboxed candidates) | The marketing/docs homepages captured — Tap's developer reference (`developers.tap.company` — the MENA breadth: mada, KNET, Fawry, Apple Pay, Tabby; the well-documented index) · HyperPay's + PayTabs's JS-rendered pages (the static reachability honestly recorded — thinner static documentation, the evaluation matrix's own letter) | `candidates-documented-evidence.txt` |

## The wave's delivery

- **THE DECISION RECORD UPDATED**
  (`docs/decisions/product/DR-002-payment-provider-selection.md`): the status
  OPEN → **RESOLVED — PRODUCTION CANDIDATE (Moyasar)**; the
  documented-evidence evaluation matrix (each criterion scored against the
  cited public sources per the record's own weighted table); the selection
  rationale (the record's own "A — regional gateway first" default for the
  KSA launch market); **the pre-production checklist** (the live sandbox e2e
  with the owner's account credentials · the fee-sheet confirmation · the
  security sign-off · the revisit triggers — the ZATCA/ETA verification-gate
  precedent, never self-claimed); the consequences amended (the adapter set:
  Moyasar the production candidate + HyperPay/Tap/PayTabs sandboxed behind
  the unchanged port).
- **The index rows updated**: docs/decisions/product/README.md (the DR-002 row
  + the DR-P25-03 trigger note) · docs/decisions/README.md (the product
  category row + the OQ-003 row) · docs/handoff/CURRENT_STATE.md (the two
  living-status DR-002 references — the historical completion-report records
  never rewritten).
- **The honest limits recorded**: the live provider sandbox e2e is gated on
  the owner's account credentials (checklist item 1 — the adapter's harness
  proofs land at W-99 against the documented wire shapes); the fee figures
  are NEVER recorded from memory (checklist item 2 — the fee-sheet
  confirmation); no fabricated endpoints, tariffs, or credentials anywhere.
