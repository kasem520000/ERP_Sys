/**
 * PHASE-053 (W-53 — T-03, A-11): the budget-availability port — the
 * sanctioned MODULE_BOUNDARIES seam (the partner-subledger-port's own
 * class): the ACCOUNTING module declares the seam, the BUDGETING module
 * implements it (its tables, its availability reads), bound at the
 * composition root.
 *
 * DR-004's letter (the posting engine untouched) holds: the PURE engine
 * (`PostingEngine.post`) has no budget call site — the enforcement lives
 * at the APPLICATION layer (PostService), between the engine's returned
 * plan and the write phase. The option is a tenant OPT-IN (the settings
 * mode `budgeting.controls.mode = ENFORCE_POSTING`), per-account by
 * construction (only accounts carrying an ACTIVE budget row are ever
 * enforced — never a global ledger-wide block), typed and audited
 * (BR-051's visible-reason law, amended by the PHASE-053 plan A-11 with
 * the owner's approval, 2026-11-30 — see DR-004's dated amendment).
 */

/** One posting line's budget-enforcement projection (base amounts — the
 * plan's own 4dp strings; the natural-direction sign is the BUDGETING
 * side's own computation, its account-type read). */
export interface BudgetPostingLine {
  readonly accountId: string;
  readonly costCenterId?: string | null;
  readonly projectId?: string | null;
  readonly branchId?: string | null;
  readonly direction: "DEBIT" | "CREDIT";
  /** The line's BASE-currency amount (4dp string, > 0). */
  readonly baseAmount: string;
}

export interface BudgetAvailabilityPort {
  /**
   * The A-11 per-account enforcement: resolves silently (zero residue,
   * zero reads beyond the mode probe) when the tenant has not opted in
   * (any mode but ENFORCE_POSTING, or no active budgets); refuses typed
   * (BudgetExceededError — the budgeting taxonomy's own registered
   * refusal, audited `budgeting.posting_block`) when an enforced line
   * exceeds its budget's availability. NEVER called on the reversal
   * path (a reversal un-consumes — blocking it would double-count).
   */
  enforcePostingAvailability(input: {
    source: { docType: string; docId: string | null };
    fiscalPeriodId: string;
    lines: readonly BudgetPostingLine[];
  }): Promise<void>;
}

export const BUDGET_AVAILABILITY_PORT = Symbol("BUDGET_AVAILABILITY_PORT");
