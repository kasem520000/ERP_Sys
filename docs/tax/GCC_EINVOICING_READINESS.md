# GCC E-Invoicing Readiness Matrix

> **Status:** STARTED (PHASE-037) — **the PHASE-063 documentation completion delivered (W-242,
> DF-54)** per
> [COMPLETENESS_REGISTER.md](../planning/COMPLETENESS_REGISTER.md) CR-33: the Jordan
> (JoFotara) reference row + the BH/KW/OM/QA staged reuse plan below — the
> **documentation**, never an adapter; the regime FACTS stay `REQUIRES_VERIFICATION` until
> the verification protocol completes against official sources · **Owner:** Tax &
> Compliance Architecture · **Updated:** 2026-12-15
> **Evidence base:** DF-54 ([../planning/gap-analysis/ERP_FULL_GAP_ANALYSIS.md](../planning/gap-analysis/ERP_FULL_GAP_ANALYSIS.md))
> · [PHASE-037](../implementation/phases/PHASE-037.md) (the KSA Phase-1 delivery) ·
> [../localization/E_INVOICING_ARCHITECTURE.md](../localization/E_INVOICING_ARCHITECTURE.md)
> · the jurisdiction compliance matrices
> ([../localization/compliance-matrix/](../localization/compliance-matrix/README.md))

The single place that answers, per GCC jurisdiction: *what does the platform actually do
today, what is staged, and what is honestly unknown*. Two standing rules bind every row:

1. **RISK-005 no-fabrication**: no regime fact, date, threshold, or format is asserted
   without a verified official source. Every unverified cell carries
   `REQUIRES_VERIFICATION` — the same discipline as the compliance matrices (research-date
   baseline knowledge; nothing reaches `VERIFIED` until the verification protocol
   completes against the authority's official publications).
2. **BR-061 honest vocabulary** ([../product/BUSINESS_RULES.md](../product/BUSINESS_RULES.md)):
   an adapter state column may only claim what the code does. Phase-1 generation is pure
   computation; no clearance/reporting/acceptance claim exists before an adapter passes
   the [GATE-1..4 discipline](../decisions/compliance/GATE-DISCIPLINE-ZATCA.md).

## 1. The matrix

| Country | Regime status | Phase-1 generation | Phase-2 clearance | Adapter state | Notes |
|---------|---------------|--------------------|-------------------|---------------|-------|
| **SA** (Saudi Arabia) | VAT in force (`VAT_IN_FORCE`, sa.md) | **GENERATION LIVE** — PHASE-037: the TLV-base64 QR payload (five mandated fields, tags 1..5), the per-device ICV counter + PIH hash chain (INV-027), the fail-closed B2C guard (BR-060), and a scannable QR image in the print templates | **STAGED for PHASE-054** — CSID lifecycle, UBL 2.1 digest (re-derives the walk under a new `invoice_hash_version`), XAdES signing, clearance/reporting APIs | `ZatcaGenerationAdapter` — `GENERATED`/`FAILED` only (BR-061); `submit()` is a typed `ZATCA_PHASE2_NOT_IMPLEMENTED` refusal carrying the unmet GATE-1..4 pack | Phase-2 is gated on the GATE-1..4 verification discipline (preserved from PHASE-023 — [GATE-DISCIPLINE-ZATCA.md](../decisions/compliance/GATE-DISCIPLINE-ZATCA.md)); the wave/threshold question stays with DR-001 ([../decisions/compliance/DR-001-zatca-scope-and-timing.md](../decisions/compliance/DR-001-zatca-scope-and-timing.md), OPEN) |
| **BH** (Bahrain) | VAT in force (`VAT_IN_FORCE`, bh.md) | Not applicable yet — no verified Phase-1 mandate at the research baseline | Not applicable yet | No adapter — the payload builder produces compliance-ready archives labeled **non-authoritative** (E_INVOICING_ARCHITECTURE §5) | The National Bureau for Revenue's e-invoicing initiative is a monitored planning signal — **REQUIRES_VERIFICATION** (nbr.gov.bh): mandate status, regime shape, and dates are **not asserted here** |
| **KW** (Kuwait) | No VAT in force at the research baseline (kw.md) | Not applicable — no VAT, no verified e-invoicing mandate | Not applicable yet | No adapter — the no-VAT pack ships standard invoicing only | Any e-invoicing initiative (Ministry of Finance — mof.gov.kw TBC) is **REQUIRES_VERIFICATION**; the pack's VAT status itself must be re-verified before launch (kw.md) |
| **OM** (Oman) | VAT in force (`VAT_IN_FORCE`, om.md) | Not applicable yet — no verified Phase-1 mandate at the research baseline | Not applicable yet | No adapter — compliance-ready archives labeled non-authoritative (E_INVOICING_ARCHITECTURE §5) | The Tax Authority's e-invoicing initiative is a monitored planning signal — **REQUIRES_VERIFICATION** (taxoman.gov.om): mandate status, regime shape, and dates are **not asserted here** |
| **QA** (Qatar) | VAT planned (`VAT_PLANNED` — no rate rows exist to assert, qa.md) | Not applicable — no VAT in force, no verified e-invoicing mandate | Not applicable yet | No adapter — the pack behaves NOT_SUBJECT until a verified version ships | Any General Tax Authority e-invoicing initiative is **REQUIRES_VERIFICATION** (gta.gov.qa); the VAT introduction itself carries no asserted date (qa.md) |
| **AE** (UAE) | VAT in force (`VAT_IN_FORCE`); the pack carries the e-invoicing slot `VAT_PLANNED_EINVOICING` (ae.md) | Not applicable yet — the announced program is not a verifiable mandate at the research baseline | Not applicable yet | Dormant adapter slot (PHASE-023) — refuses submissions until official specs exist | The Ministry of Finance's e-invoicing program is announced/planned, **not yet mandatory as of the research date** — **REQUIRES_VERIFICATION** (mof.gov.ae + tax.gov.ae); regime details, format, and dates come from official publications only (ae.md) |
| **JO** (Jordan) — the non-GCC reference row (the pattern the staged plans below follow) | VAT in force — GST *modeled* as VAT (`VAT_IN_FORCE`, jo.md); no mandatory e-invoicing regime identified in baseline research (**REQUIRES_VERIFICATION**, istd.gov.jo / taxes.gov.jo) | **STUB GENERATION (PHASE-063 W-240, D-08)** — the draft payload computation at the api seam: the UBL 2.1 payload shapes (the public OASIS element vocabulary as a typed draft), the counter-chain stamp (the per-device counter + previous-invoice-hash + the draft digest), and the QR block over the 037 real-QR substrate. **NOT the invoice print pipeline** — wiring generation into the documents/print plane rides the verification lift (the honest BR-061 vocabulary: `DRAFTED`/`REFUSED` are the only outcomes this stub can ever produce) | **ALWAYS REFUSED** — every clearance-shaped surface (`POST /localization/jofotara/clearance`, validate, status) fails CLOSED with the typed `JOFOTARA_REQUIRES_VERIFICATION` error naming the four unmet gate items | `JofotaraStubService` — stub-gated on the `localization.jofotara` flag; ZERO tables, ZERO credentials, ZERO live calls (the GATE law); the GATE record is the only status surface (`GET /localization/jofotara/gate`) | The ZATCA GATE discipline followed exactly (the 037 pattern): stub-until-verified, fail-closed, typed errors; the verification lift is a future owner-driven change against the verified published JoFotara documentation (the owner's on-site credentials/endpoint — never in the repo); [compliance-matrix/jo.md §9](../localization/compliance-matrix/jo.md) carries the stub's own implementation row |

Matrix reading: "generation live" means the artifact is computed and printed/scannable —
it is **never** a claim that an authority received or accepted anything. Only the SA row
has a live leg; the JO row carries the **stub's draft computation** (W-240 — a pure api
seam, never the print pipeline); every other row is planning-state and stays that way
until a phase completes the verification protocol against official sources.

## 2. The staged reuse plan — BH/KW/OM/QA (PHASE-063 · DF-54, W-242)

The documented staged plan for the four remaining GCC jurisdictions: **which platform
pieces each mandate reuses, in the ZATCA/JoFotara pattern — documentation, NOT adapters**
(the phase doc's own letter). Nothing in this section asserts a mandate, a date, a format,
or a requirement for any jurisdiction: every regime fact stays
`REQUIRES_VERIFICATION` (rule 1 above), and the staging describes what the platform
ALREADY ships that a future verified mandate would bind — the same pieces the SA
Phase-1 delivery and the JO stub exercise today.

| # | The platform piece (already shipped) | What a future verified mandate binds |
|---|--------------------------------------|--------------------------------------|
| 1 | **The jurisdiction pack substrate** ([../localization/COUNTRY_PACKS.md](../localization/COUNTRY_PACKS.md) — the versioned pack + the effective-dated `jurisdiction_tax_rates` windows, seeded PHASE-009) | The country's verified rates/fields/formats freeze at the verification protocol (pack lifecycle AUTHOR → VERIFY; a rate change = a new `effective_from` row, never an edit) |
| 2 | **The payload builder** ([../localization/E_INVOICING_ARCHITECTURE.md](../localization/E_INVOICING_ARCHITECTURE.md) §5 — compliance-ready archives labeled **non-authoritative**) | The verified regime's document shape binds the builder's jurisdiction ruleset; the non-authoritative label lifts only with verified official specs |
| 3 | **The generation-side scaffold pattern** (the W-240 JoFotara stub class: the UBL payload shapes + the counter chain + the QR block over the 037 TLV/real-QR substrate — [GATE-DISCIPLINE-ZATCA.md](../decisions/compliance/GATE-DISCIPLINE-ZATCA.md)) | A new country's adapter starts as the SAME stub-until-verified shape: typed `REQUIRES_VERIFICATION` failures closing every clearance surface, zero tables/credentials/live calls until GATE-1..4 close |
| 4 | **The counter chain + real-QR substrate** (PHASE-037: the per-device ICV counter + PIH hash chain INV-027, the TLV codec) | Reused verbatim per the country's verified counter/QR semantics (never a second chain engine — the one-owner-per-gap law) |
| 5 | **The VAT return worksheet** (`tax.vat-return` — the existing engine's both-sides computation, jurisdiction-parameterized; the OM/BH worksheet depth documented at [om.md §8](../localization/compliance-matrix/om.md)/[bh.md §8](../localization/compliance-matrix/bh.md)) | The jurisdiction's verified return form maps onto the engine's own treatment/rate grouping — the official box structure is frozen only at verification, never fabricated before |
| 6 | **The GATE-1..4 verification discipline** (the decision record + the compliance-matrix verification log flips) | The go-live gate for every country: no entitlement lights up an unverified integration (the no-fabrication gate) |

Per-country staging state (every cell `REQUIRES_VERIFICATION` until the protocol completes):

- **BH** — VAT in force (10% since 2022-01, baseline; the 5%→10% rate-change boundary is
  the seeded pack's own fixture, bh.md); the National Bureau for Revenue's e-invoicing
  initiative stays a **monitored planning signal** (nbr.gov.bh): mandate status, regime
  shape, and dates are **not asserted here**. A verified mandate reuses pieces 1–6
  (the payload builder + the stub pattern first; the worksheet already carries the
  BHD 3-decimal depth).
- **KW** — no VAT in force at the research baseline (kw.md): the pack ships standard
  invoicing (the `NO_VAT` mode — documents print without VAT fields, no VAT postings,
  `NOT_SUBJECT` treatments). Any VAT law first re-verifies the pack's `vat_status`
  itself (a pack version bump through the lifecycle — never a silent edit); any
  e-invoicing initiative (mof.gov.kw, TBC) is **REQUIRES_VERIFICATION**. A verified
  mandate reuses pieces 1–6 from the `NO_VAT` floor upward.
- **OM** — VAT in force (5% since 2021-04, baseline, om.md); the Tax Authority's
  e-invoicing initiative stays a **monitored planning signal** (taxoman.gov.om): mandate
  status, regime shape, and dates are **not asserted here**. A verified mandate reuses
  pieces 1–6 (the worksheet already carries the OMR 3-decimal baisa depth).
- **QA** — VAT planned, no rate rows exist to assert (qa.md — `VAT_PLANNED`, no date);
  the pack behaves `NOT_SUBJECT` until a verified version ships. Any General Tax
  Authority e-invoicing initiative is **REQUIRES_VERIFICATION** (gta.gov.qa). A verified
  mandate reuses pieces 1–6 after the VAT introduction itself verifies.

## 3. REQUIRES_VERIFICATION register (Phase-1 specifics)

The KSA Phase-1 delivery (PHASE-037) pinned the ZATCA-documented **sample** encodings for
the five mandated TLV fields as unit vectors — the parts of the spec a sample can prove.
Every Phase-1 detail that could NOT be verified against an official sample is registered
below, exactly per the phase's §7 risk discipline. None of these blocks the Phase-1
generation (the mitigation is in code), and each is a PHASE-054 resolution item.

| # | Spec detail | Why it could not be verified this phase | Status | Mitigation delivered (PHASE-037 §7) |
|---|-------------|------------------------------------------|--------|--------------------------------------|
| RV-1 | **TLV sample equivalence beyond the documented samples** — the sample vectors prove the encoder for the documented field values; the full ZATCA field-level validation rules (lengths, character-set edge cases, tag ordering nuances beyond the samples) were not verifiable against an official sample set | No official sample corpus beyond the documented encodings was available to pin | REQUIRES_VERIFICATION (resolves in PHASE-054 with the official spec/SDK pinned — GATE-1) | Pinned unit vectors for the documented samples (`zatcaDocumentedSampleFields()`); `PAYLOAD_SPEC_VERSION` = `phase1-tlv-v1` — any future delta re-versions the payload marker, never silently rewrites |
| RV-2 | **Non-SAR currency semantics in the QR amount fields** — the five mandated fields carry the invoice total incl. VAT and the VAT amount "in SAR"; the semantics for a multi-currency document (what a non-SAR invoice must embed) are not covered by the pinned samples | The documented samples are single-currency (SAR); the official rule for foreign-currency invoices was not verifiable this phase | REQUIRES_VERIFICATION (resolves in PHASE-054 with GATE-4 legal review) | The digest and payload carry version markers; the chain re-derivation path is documented — a semantic correction is a versioned change, not a history rewrite |
| RV-3 | **Timestamp timezone nuance** — the QR timestamp field is an ISO-8601 instant; the exact timezone expectations of ZATCA readers (local KSA time vs UTC vs offset-carrying instants) beyond the sample forms are not verifiable from samples alone | The samples pin the format, not the authority's timezone enforcement behavior | REQUIRES_VERIFICATION (resolves in PHASE-054 — GATE-2 sandbox evidence) | The stamp uses the invoice's STORED `posted_at` rendered as an ISO-8601 instant (`zInstantOf`); the digest serialization is version-marked (`invoice-hash-v1`) with the documented re-derive path so a timezone-semantics fix in 054 re-derives the walk without breaking PIH links |

Register rules: a REQUIRES_VERIFICATION item never silently becomes verified — the
resolving phase records the official source and evidence in the compliance-matrix
verification log
([../localization/compliance-matrix/verification-log.md](../localization/compliance-matrix/verification-log.md))
and flips the flag in this table with a dated note.

## 4. What completes this document — and what stays open

**[Dated 2026-12-15 (PHASE-063 W-242 — T-12, DF-54): the matrix's own documentation
scope DELIVERED.]** The Jordan (JoFotara) reference row landed (the W-240 stub's GATE
record — §1 above, with the compliance file's own implementation row at
[jo.md §9](../localization/compliance-matrix/jo.md)); the BH/KW/OM/QA staged reuse plan
landed (§2 — the platform pieces each future verified mandate reuses, the
ZATCA/JoFotara pattern; documentation, never adapters); the OM/BH VAT return-worksheet
depth on the existing tax engine is documented at
[om.md §8](../localization/compliance-matrix/om.md)/[bh.md §8](../localization/compliance-matrix/bh.md)
(the `tax.vat-return` contract's jurisdiction-parameterized both-sides computation).
The phase acceptance criterion's own letter — *the GCC readiness matrix document
exists and covers BH/KW/OM/QA* (PHASE-063 §6.7, DF-54) — is satisfied by §1 + §2 with
**zero fabricated dates or requirements**: every regime cell above stays
`REQUIRES_VERIFICATION` until the verification protocol completes.

Still open (the honest remaining scope, in the doc's own original order):

- BH/KW/OM/QA/AE regime facts re-verified against official sources — flags flipped
  with evidence, not assumed; the matrix rows flip their adapter-state cells only
  then.
- Phase-2 status for SA after PHASE-054 (the clearance/reporting leg + GATE-1..4
  evidence or the honest NOT_DELIVERED state).
- The JoFotara verification lift (the four GATE items in §1's JO row — a future
  owner-driven change against the verified published JoFotara documentation).
- Egypt ETA (054) and any non-GCC rows the register extends — out of scope here until
  their phases run.

Until those close, this document stays **STARTED**: the SA Phase-1 row is the only
live claim, the JO row is the shipped stub (generation-side draft computation only),
and every other cell is either staged, dormant, or flagged.
