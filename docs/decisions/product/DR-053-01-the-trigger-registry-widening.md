# DR-053-01 — The 0127 trigger-registry widening (4 → 7)

> **Status:** APPROVED BY THE OWNER'S DATED AMENDMENT 2026-11-30 (recorded at
> the PHASE-053 master plan's §1a ruling (ج); the structural widening lands
> with the 0136 slot at W-52) · **Domain:** product/workflow · **Phase:**
> [PHASE-053](../../implementation/phases/PHASE-053.md)

## Context

The 052 launch authorization's ruling (ج) fixed the workflow engine's
trigger registry at the CLOSED four-member binding set
(`manual_journal` · `purchase_order` · `change_order` ·
`duty_drawback_claim`), enforced structurally by the 0127 floor's
`ck_workflow_definitions_trigger_entity` CHECK constraint. The 052
completion report's §7 handoff — the declared base the 053 plan carries —
REQUIRES the three approval-gated treasury documents (the FX revaluation
runs, the netting documents, the intercompany vouchers) to gate their
posting through the WorkflowGateway contract and the 052 chains. A closed
four-member floor cannot host them; the floor must widen, and the widening
amends the 052 ruling (ج)'s closed set — which only the owner may do.

## Decision

The owner's explicit, dated amendment (2026-11-30, the PHASE-053 approval
dispatch §1a ruling (ج)): «أصرّح بتوسيع سجل المحفزات في 0127 من الأعضاء
الأربعة المغلقة إلى السبعة، بإضافة الأعضاء الثلاثة: fx_revaluation_run و
partner_netting_document و intercompany_voucher — وهذا تعديل صريح ومؤرخ
مني لحكم (ج) في إذن إطلاق 052».

1. **The widening:** the trigger registry grows from FOUR to SEVEN members
   with `fx_revaluation_run` · `partner_netting_document` ·
   `intercompany_voucher` — the three approval-gated treasury documents.
   The structural face: an additive, dated ALTER of the 0127 floor's
   `ck_workflow_definitions_trigger_entity` CHECK at the **0136** slot
   (`0136_intercompany_vouchers.sql`), the 0123 source-shape precedent's
   class — the published 0127 migration is NEVER touched (the constants
   law: no renumbering, no editing any published migration; the widening
   is a new dated migration).
2. **The trigger events:** the three new members bind their documents'
   own submit-transition statuses through the vocabulary mapping law —
   never a parallel vocabulary (the DOCUMENT_LIFECYCLE §2 sovereignty
   stands).
3. **The outside-set law:** every document type outside the governed
   seven keeps its existing behavior byte-identical — the legacy
   approval-policy path (the DR-052-01 bridge's compatibility mode)
   stands for them, forever. The travel requests stay on the BR-023
   policy machinery per the phase doc's own letter (the bridged path) —
   NOT trigger-registry members.
4. **The travel-requests exclusion is deliberate:** the phase doc routes
   travel pre-approval through the BR-023 approval-policy machinery (the
   doc's own letter), so no eighth member is implied by the employee-spend
   scope.

## Consequences

- The amendment is recorded at BOTH sites the owner ordered: the master
  plan's §1a (the ruling verbatim) and this decision record.
- The widening's structural arm lands at W-52 (the 0136 slot); the
  runtime binding (the three documents' gate through the chains) lands
  with their engines (W-54 the revaluation runs · W-56 the netting
  documents · W-57 the intercompany vouchers).
- The schema spec rejects a definition on any trigger entity outside the
  seven BY NAME (the 0136 rejection arm), and the pre-widening four-member
  floor is pinned by the standing 0127-era specs untouched.
