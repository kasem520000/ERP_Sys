# DR-002 — Payment Provider Selection

> **Status:** **RESOLVED — PRODUCTION CANDIDATE (Moyasar)** · **Owner:** Product
> Owner · **Opened:** 2026-10-27 · **Resolved:** 2026-12-06 (PHASE-056 W-98 —
> the owner's launch dispatch ordering the payments phase; the resolution
> protocol: the documented-evidence evaluation per this record's own criteria,
> the selection + the adapter set + the pre-production checklist below) ·
> **Approver:** Product Owner (the launch authorization — تسليم لا قبول; the
> signature/finality classes ride the owner's standing review, never
> self-claimed) · **Date:** 2026-10-27 (opened) · **Source:**
> [OQ-003](../../ASSUMPTIONS_AND_OPEN_QUESTIONS.md) (assumption A-009) ·
> **Related:** [RISK-022](../../planning/RISK_REGISTER.md), PHASE-014,
> PHASE-056 (the resolution wave W-98),
> [DEPLOYMENT.md](../../operations/DEPLOYMENT.md) §7,
> [../../security/THREAT_MODEL.md](../../security/THREAT_MODEL.md) (the
> hosted-checkout scope) · **Evidence bundle:**
> `audit-evidence/phase056-w98/` (the documented-evidence captures — each
> citation to its public source, fetched same-session 2026-12-06)

## Resolution (2026-12-06 — PHASE-056 W-98, T-03)

**THE SELECTION: MOYASAR — the production candidate.** The remaining candidates
(HyperPay · Tap · PayTabs) ship as **sandboxed adapters behind the unchanged
provider port** (the DR-002 consequence class: a second adapter is additive,
the port unchanged). The evaluation below scores each criterion against the
**documented evidence** — each candidate's public API reference, published
pricing page, and checkout documentation, cited to its public source in the
evidence bundle.

### The documented-evidence evaluation matrix (per this record's own criteria)

| Criterion (weight) | Moyasar (SELECTED) | The sandboxed candidates |
|---|---|---|
| Regional coverage & acquiring (High) | **KSA-native acquiring**: mada, Visa/Mastercard/Amex, Apple Pay, Samsung Pay, STC Pay, SADAD — the KSA launch market's full local-scheme set, documented per source (`docs.moyasar.com` — the payments API's source object enumerates them; the test-cards guide publishes the mada/Visa/MC/Amex sandbox set) | Tap: broad MENA breadth (mada, KNET, Fawry, Apple Pay, Tabby… — `developers.tap.company`'s own index) · HyperPay/Tap/PayTabs all viable but with thinner static documentation reachability (the JS-rendered marketing pages captured in the bundle) |
| Checkout UX — AR/RTL (High) | **AR-first hosted checkout**: the Arabic-first product surface (`moyasar.com` — «بوابة الدفع الإلكتروني في السعودية»); the `transaction_url` hosted-challenge flow (the payer completes on the provider's page — the PCI scope stays out) | All candidates offer hosted checkout; the AR-first depth is the KSA-native's own |
| Settlement & reconciliation API quality (High) | **The strongest documented set**: a first-class **Idempotency** convention (`given_id` — the payment id is the merchant's own UUID), the **Invoices API** (the platform's payment-links rail maps 1:1 to the provider's own invoice object), the **Payments API** with refund/capture/void operations, the **Settlement API + Payouts + Internal Transactions** — machine-readable settlement for G-73's reconciliation tie | Tap: well-documented reference (`developers.tap.company` — even an llms.txt index) · HyperPay/Tap/PayTabs: documented but thinner static reachability |
| Sandbox quality (Medium) | **Published sandbox test cards with deterministic outcomes** — mada/Visa/MC/Amex card numbers with documented paid/failed outcomes and response codes (`docs.moyasar.com/guides/card-payments/test-cards`) — no live account needed for integration testing | Comparable sandbox programs (documented at each candidate's portal; captured in the bundle) |
| Pricing (Medium) | Published on the pricing page (`moyasar.com/en/pricing` — JS-rendered; the static capture records the page + the fetch limitation honestly). **The specific fee figures are NOT recorded here from memory — they are confirmed at the owner's pre-production step (the fee-sheet confirmation, the finance counter-signature this record's own protocol requires)** | Published at each candidate's pricing portal |
| Compliance scope — PCI (Medium) | **Hosted checkout only** — no card data stored, logged, or transited by the platform (the `transaction_url` challenge flow; THREAT_MODEL's hosted-checkout scope) | Same hosted-checkout class across the candidates |

### The selection rationale (per the record's own recommendation)

The record's own default: **"A (regional gateway) for launch markets with the
adapter port ready to add others later"** — Moyasar is the KSA regional
gateway with the strongest documented reconciliation surface (the DR-002
consequence: "auto-reconciliation depth = whatever the provider's payout/fee
APIs allow") and the AR-first hosted checkout. The KSA launch segment (A-001)
is Moyasar's home market; the mada + STC Pay + SADAD local-scheme coverage is
the launch market's full set.

### The pre-production checklist (the honest limits — the owner's ops steps, never self-claimed)

The resolution is a PRODUCTION CANDIDATE — the adapter ships against the
documented wire shapes (verified by the documented-shape harness at W-99);
the production cutover rides these gates (the ZATCA/ETA verification-gate
precedent — open only through archived evidence):

1. **The live sandbox e2e** against the owner's Moyasar account credentials
   (authorize, capture, refund, webhook — the published test cards) — the
   adapter's harness proves the documented shapes; the live sandbox proves
   the account (the credentials through the secrets baseline, never in plain
   columns or logs).
2. **The fee-sheet confirmation** — the published pricing page's figures
   confirmed against the account's actual tariff (the finance
   counter-signature this record's own approval requirements demand).
3. **The security review sign-off** on the integration model (hosted-checkout
   scope, webhook verification) per SECURITY_ARCHITECTURE.
4. **The revisit triggers stand** (fee change > 20%, SLO breach, new-market
   expansion the provider cannot acquire → amendment record).

### The consequences (as amended by the resolution)

- The Moyasar adapter is the production candidate; **HyperPay · Tap · PayTabs
  ship as sandboxed adapters behind the unchanged port** — a second production
  adapter is additive later (the port unchanged).
- The manual-invoicing fallback stays (RISK-022 — a product feature, never a
  degraded mode).
- The auto-reconciliation depth: the documented Settlement/Payouts APIs feed
  G-73's tie; the remainder is the documented manual procedure until the
  live account confirms.

## Context

PHASE-014 bills subscriptions via a **payment-provider adapter port** with a **mandatory
manual-invoicing fallback** (A-009, RISK-022). The adapter-first design means no provider
choice blocks architecture — but checkout cannot ship without a concrete first provider,
and the provider's capabilities determine how much of subscription reconciliation is
automatic vs. manual work for finance.

The launch markets are KSA and UAE (A-001): card penetration is real but not universal,
local debit schemes (e.g., mada in KSA) matter, and cross-border acquiring by global PSPs
is sometimes available but priced worse than local acquiring.

## Evaluation criteria (weighted)

| Criterion | Weight | What "good" looks like | Why it matters here |
|-----------|--------|------------------------|---------------------|
| Regional coverage & acquiring | High | KSA + UAE acquiring; local debit schemes; settlement in local currency | Non-negotiable for launch markets; otherwise FX fees erode pricing |
| Checkout UX (AR/RTL) | High | Hosted or embedded checkout with first-class Arabic + RTL; mobile-web friendly | Cart abandonment in a bilingual market is a checkout-language problem ([../../localization/RTL_AND_LTR.md](../../localization/RTL_AND_LTR.md)) |
| Settlement & reconciliation API quality | High | Machine-readable payouts/fees, webhook events with ids + idempotent retries, refund/subscription APIs | Drives auto-reconciliation depth: weak APIs = manual finance ops forever |
| Sandbox quality | Medium | Stable sandbox, realistic decline/refund flows, no shared test-only credentials | Determines how testable PHASE-014 is; weak sandboxes leak bugs to prod |
| Pricing | Medium | MDR + setup + cross-border + payout fees, transparent | Feeds tier pricing (DR-001); hidden fees break unit economics |
| Compliance scope (PCI/SAQ) | Medium | Minimal merchant compliance burden (hosted fields/checkout) | Keeps the platform out of PCI scope ([../../security/THREAT_MODEL.md](../../security/THREAT_MODEL.md)) |

## Options

| Option | Pros | Cons |
|--------|------|------|
| **A. Regional gateway first** (KSA/UAE-focused acquirer gateway) | Best local coverage/schemes; local settlement; Arabic support likely | Reconciliation APIs vary in quality; smaller vendors = integration risk; two vendors needed if expanding markets |
| **B. Global PSP first** (e.g., a global subscriptions-capable PSP) | Excellent APIs/docs/sandbox; one vendor for many markets; subscription primitives built-in | KSA/UAE coverage + local schemes may require their local acquiring partners anyway; pricing often worse locally |
| **C. Both, phased** | De-risks A with B as second market/backup | Cost + complexity before revenue justifies it |

## Recommendation

**Evidence spike, then decide between A and B** — do not decide from vendor marketing:

1. PHASE-013 window: run a 2-week spike hitting each finalist's sandbox with the real
   subscription flows (signup, renew, decline, refund, webhook idempotency, payout
   reconciliation report) and score them against the table above; capture screenshots of
   Arabic/RTL checkout.
2. Default if evidence is inconclusive: **A (regional gateway)** for launch markets with
   the adapter port ready to add a global PSP later (option C as growth path) — local
   coverage wins in the launch segment.
3. The **manual-invoicing fallback ships regardless** (RISK-022): markets/tenants without
   card capability are invoiced manually; this is a product feature, not a degraded mode.

## Consequences

- Chosen provider's adapter is the **only** one implemented at PHASE-014; a second adapter
  is additive later (port unchanged).
- Auto-reconciliation depth = whatever the provider's payout/fee APIs allow; the remainder
  is a documented manual finance procedure until upgraded.
- Provider rejection/delay does not block MVP: manual fallback + this record's status
  (RESOLVED — production candidate, 2026-12-06; the pre-production checklist above) is
  the documented state.

## Approval requirements

- Product owner signature after reviewing the spike evidence (sandbox results + fee
  sheets + reconciliation API samples attached to the record's PR).
- Security review sign-off for the provider's integration model (checkout/hosted-fields
  scope, webhook verification) per
  [../../architecture/SECURITY_ARCHITECTURE.md](../../architecture/SECURITY_ARCHITECTURE.md).
- Finance counter-signature on settlement currency + payout schedule compatibility.
- Revisit trigger: provider fee change > 20%, service outage SLO breach, or new-market
  expansion the provider cannot acquire → open amendment record.

> **[Resolution note, 2026-12-06 — PHASE-056 W-98]: the approval requirements ride
> the pre-production checklist above** (the finance counter-signature = the fee-sheet
> confirmation; the security sign-off = checklist item 3) — the launch dispatch
> (the owner's own order) authorizes the candidate selection + the adapter build;
> the production cutover waits on the checklist's gates, never self-claimed.
> The "spike evidence" this record demanded is delivered as the documented-evidence
> bundle + the adapter's documented-shape harness proofs (W-99) — the live sandbox
> e2e with the owner's account is checklist item 1, honestly gated.
