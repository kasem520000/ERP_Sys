/**
 * PHASE-062 (W-221 — T-13; TB-15): the checklist stamp helper — the
 * ONE client seam the surfaces call at their own SUCCESS moments
 * (the wizard's journey_state precedent): create-an-item, post-an-
 * invoice, run-a-report stamp the caller's OWN first-10-minutes
 * state. The stamp is GUIDANCE state — never a gate — so the call is
 * FIRE-AND-FORGET: a failure never blocks or nags the surface that
 * just succeeded (the .catch floor; the honest disclosure lives at
 * the service seam).
 */
import { bffFetch } from "./client-api";

export type ChecklistAct = "ITEM_CREATED" | "INVOICE_POSTED" | "REPORT_RUN";

export function stampChecklistAct(act: ChecklistAct): void {
  void bffFetch(`ux/onboarding/checklist/${act}`, { method: "POST" }).catch(() => undefined);
}
