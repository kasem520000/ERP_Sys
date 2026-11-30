import { Inject, Injectable } from "@nestjs/common";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import { readEffectiveSetting } from "../../../infra/settings/setting-reader";
import { AuditService } from "../../audit/api/audit";
import type {
  BudgetAvailabilityPort,
  BudgetPostingLine,
} from "../../accounting/application/budget-availability-port";
import { addExact, compareExact, subExact } from "../../accounting/application/decimal-strings";
import { BudgetExceededError, type BudgetExceededKey } from "../domain/budgeting-errors";
import { activeBudgetsForTenant, findAccount } from "../infrastructure/budgeting.store";
import { evaluateBudgetLine, matchBudget } from "./control-guard";

/**
 * PHASE-053 (W-53 — T-03, A-11): THE POSTING BUDGET GUARD — the
 * budget-availability port's implementation (the accounting module's
 * declared seam, bound at the composition root — the
 * partner-subledger-port's own class).
 *
 * THE LAW (the PHASE-053 plan's A-11, the owner's approval 2026-11-30;
 * DR-004's dated amendment): BR-051's advisory surface becomes
 * ENFORCEABLE AT POSTING when the tenant opts in — the settings mode
 * `budgeting.controls.mode = ENFORCE_POSTING` — and ONLY per-account:
 * an account with no ACTIVE budget row is NEVER blocked (never a
 * global ledger gate). The refusal is typed (BUDGET_EXCEEDED — the
 * registered taxonomy) and AUDITED (`budgeting.posting_block` — the
 * visible-reason law). The PURE engine stays budget-free (DR-004's
 * letter); this guard runs at the APPLICATION layer, between the
 * engine's plan and the write phase — zero residue by construction.
 *
 * THE SIGN LAW: the projected contribution is natural-direction signed
 * (the consumption service's own convention — actual = debit − credit
 * for ASSET/EXPENSE, credit − debit for LIABILITY/EQUITY/REVENUE): a
 * DEBIT on an expense account consumes; a CREDIT on the same account
 * GIVES BACK. A posting that mixes both directions nets before the
 * threshold comparison.
 *
 * Zero-overhead discipline (the control guard's own): tenants that have
 * not opted in pay exactly ONE cached settings read — no budget reads,
 * no actuals reads.
 */
@Injectable()
export class PostingBudgetGuard implements BudgetAvailabilityPort {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async enforcePostingAvailability(input: {
    source: { docType: string; docId: string | null };
    fiscalPeriodId: string;
    lines: readonly BudgetPostingLine[];
  }): Promise<void> {
    const mode = await readEffectiveSetting<"ADVISORY" | "ENFORCE_DRAFT" | "ENFORCE_POSTING">(
      "budgeting.controls.mode",
    );
    if (mode !== "ENFORCE_POSTING") {
      // The declared neutral behavior: ADVISORY and ENFORCE_DRAFT keep
      // their PHASE-028 semantics at posting — NEVER a block (DR-004's
      // standing letter; only the explicit ENFORCE_POSTING opt-in arms
      // this guard).
      return;
    }
    if (input.lines.length === 0) {
      return;
    }
    requireTenantContext();
    const budgets = await activeBudgetsForTenant();
    if (budgets.length === 0) {
      return;
    }
    const thresholdPercent = await readEffectiveSetting<number>(
      "budgeting.controls.warn_threshold_percent",
    );
    const accountTypes = new Map<string, string>();
    const exceeded: BudgetExceededKey[] = [];
    for (const line of input.lines) {
      let type = accountTypes.get(line.accountId);
      if (type === undefined) {
        const account = await findAccount(line.accountId);
        type = account?.type ?? "EXPENSE";
        accountTypes.set(line.accountId, type);
      }
      const projected = signedContribution(type, line);
      if (compareExact(projected, "0") === 0) {
        continue;
      }
      const controlLine = {
        accountId: line.accountId,
        costCenterId: line.costCenterId ?? null,
        projectId: line.projectId ?? null,
        branchId: line.branchId ?? null,
        projectedAmount: projected,
      };
      const budget = matchBudget(budgets, controlLine);
      if (budget === undefined) {
        continue;
      }
      const evaluation = await evaluateBudgetLine(
        budget,
        controlLine,
        input.fiscalPeriodId,
        thresholdPercent,
      );
      if (evaluation !== undefined) {
        exceeded.push(evaluation.key);
      }
    }
    if (exceeded.length === 0) {
      return;
    }
    // The typed, visible, AUDITED reason (BR-051's letter; DR-004's
    // amendment keeps the visibility + auditability requirements) — the
    // posting's own source key is the audited reference (nothing is
    // written: zero residue).
    await this.audit.record({
      action: "budgeting.posting_block",
      entityType: input.source.docType,
      entityId: input.source.docId ?? "standalone",
      after: { reason: "BUDGET_EXCEEDED", keys: exceeded },
    });
    throw new BudgetExceededError(exceeded);
  }
}

/** The natural-direction sign of one posting line's contribution. */
function signedContribution(accountType: string, line: BudgetPostingLine): string {
  const creditNatured =
    accountType === "LIABILITY" || accountType === "EQUITY" || accountType === "REVENUE";
  const adds = creditNatured ? line.direction === "CREDIT" : line.direction === "DEBIT";
  return adds ? addExact("0", line.baseAmount) : subExact("0", line.baseAmount);
}
