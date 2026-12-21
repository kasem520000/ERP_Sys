import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { ContractNotFoundError } from "../domain/crm-errors";
import {
  EscalationContractStateError,
  SubscriptionInputInvalidError,
} from "../domain/subscription-depth/subscription-errors";
import {
  escalatedPriceAt,
  escalationStepsUpTo,
  normalizeEscalationClause,
  type EscalationClause,
} from "../domain/subscription-depth/escalation-ladder";
import * as crmStore from "../infrastructure/crm.store";

/**
 * PHASE-068 (W-327 — T-09, CR-44) · **THE ESCALATION-CLAUSE ENGINE**
 * over migration 0271's additive columns on `service_contracts` (the
 * 012/019 cluster EXTENDED, never re-implemented — the fences §8 law):
 *
 * - **THE AUTHORING ACT** — one effective-dated price-escalation
 *   clause per contract (FIXED_STEP — a % or absolute step at each
 *   ANNUAL anniversary or PERIOD boundary · INDEXED — the sourced
 *   user-supplied factor, never a fabricated index number); the act
 *   re-prices the contract's PLANNED billing tail FROM the clause's
 *   effective date (the D-05 future-only amendment law: the unposted
 *   tail re-grids, posted INVOICED history NEVER rewritten; a
 *   pre-effective-date billing run prices at the OLD price — the
 *   effective-dating is materialized in the grid itself, the
 *   fee-item home the billing run already reads);
 * - **THE CLAUSE READ** — the stored clause + the priced tail fold
 *   (each PLANNED period's re-priced amount + the ladder step count
 *   landed at its bill date);
 * - the clause's shape floors mirror migration 0271's CHECKs at the
 *   service boundary (the typed 422 refusals); the audit event
 *   `sales.escalation_authored` carries the before-clause + the
 *   re-priced fold.
 */

/** The stored clause projection (all-NULL kind = no clause). */
export interface EscalationClauseRead {
  readonly kind: string | null;
  readonly effectiveDate: string | null;
  readonly cadence: string | null;
  readonly stepPercent: string | null;
  readonly stepAmount: string | null;
  readonly indexFactor: string | null;
  readonly indexSource: string | null;
}

/** One priced-tail row of the clause fold. */
export interface EscalationTailRow {
  readonly entryId: string;
  readonly entryType: string;
  readonly periodKey: string | null;
  readonly milestoneLabel: string | null;
  readonly billDate: string;
  readonly amount: string | null;
  readonly steps: number;
}

export interface EscalationRead {
  readonly contractId: string;
  readonly contractNo: string | null;
  readonly clause: EscalationClauseRead;
  /** The re-priced PLANNED tail (billDate-ordered) — the future billing
   * runs' own pricing home. */
  readonly pricedTail: readonly EscalationTailRow[];
}

/** The stored row → the domain clause (null when no clause stored). */
export function clauseOf(contract: crmStore.ContractRow): EscalationClause | null {
  if (contract.escalationKind === null) return null;
  return {
    kind: contract.escalationKind as EscalationClause["kind"],
    effectiveDate: contract.escalationEffectiveDate!,
    cadence: (contract.escalationCadence as EscalationClause["cadence"]) ?? null,
    stepPercent: contract.escalationStepPercent,
    stepAmount: contract.escalationStepAmount,
    indexFactor: contract.escalationIndexFactor,
    indexSource: contract.escalationIndexSource,
  };
}

function clauseRead(clause: EscalationClause | null): EscalationClauseRead {
  if (clause === null) {
    return {
      kind: null,
      effectiveDate: null,
      cadence: null,
      stepPercent: null,
      stepAmount: null,
      indexFactor: null,
      indexSource: null,
    };
  }
  return {
    kind: clause.kind,
    effectiveDate: clause.effectiveDate,
    cadence: clause.cadence,
    stepPercent: clause.stepPercent,
    stepAmount: clause.stepAmount,
    indexFactor: clause.indexFactor,
    indexSource: clause.indexSource,
  };
}

@Injectable()
export class EscalationService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /**
   * **THE AUTHORING ACT** — the clause lands on the contract + the
   * PLANNED tail re-prices from the clause's effective date (each row
   * at its own bill date's ladder step; posted INVOICED rows are
   * untouchable facts; the pre-effective-date rows keep the old
   * price). Only an ACTIVE contract escalates (a DRAFT's prices edit
   * through the shipped update path — the amendment posture).
   */
  async author(
    actorId: string | null,
    contractId: string,
    input: {
      kind: string;
      effectiveDate: string;
      cadence?: string | null;
      stepPercent?: string | null;
      stepAmount?: string | null;
      indexFactor?: string | null;
      indexSource?: string | null;
    },
  ): Promise<EscalationRead> {
    const contract = await crmStore.findContractById(contractId);
    if (contract === undefined) throw new ContractNotFoundError(contractId);
    if (contract.status !== "ACTIVE") {
      throw new EscalationContractStateError({ contractId, status: contract.status });
    }
    const normalized = normalizeEscalationClause(input);
    if ("reason" in normalized) {
      throw new SubscriptionInputInvalidError(normalized.reason, { contractId });
    }
    const clause = normalized.clause;
    const priorClause = clauseOf(contract);

    // THE FUTURE-ONLY RE-PRICE (D-05): the PLANNED tail from the
    // effective date, each row at its own ladder step — never an
    // INVOICED row (posted history), never a SKIPPED row (dead).
    const grid = await crmStore.listScheduleByContract(contractId);
    const repriced: {
      entryId: string;
      periodKey: string | null;
      milestoneLabel: string | null;
      billDate: string;
      from: string;
      to: string;
    }[] = [];
    for (const row of grid) {
      if (row.status !== "PLANNED") continue;
      if (row.billDate < clause.effectiveDate) continue;
      if (row.amount === null) continue; // the HOURLY arrears shape — no fabricated rate
      const to = escalatedPriceAt(clause, row.amount, row.billDate);
      if (to !== row.amount) {
        await crmStore.patchScheduleEntry({ id: row.id, amount: to });
      }
      repriced.push({
        entryId: row.id,
        periodKey: row.periodKey,
        milestoneLabel: row.milestoneLabel,
        billDate: row.billDate,
        from: row.amount,
        to,
      });
    }

    await crmStore.patchContract({
      id: contractId,
      escalation: {
        kind: clause.kind,
        effectiveDate: clause.effectiveDate,
        cadence: clause.cadence,
        stepPercent: clause.stepPercent,
        stepAmount: clause.stepAmount,
        indexFactor: clause.indexFactor,
        indexSource: clause.indexSource,
      },
    });

    await this.audit.record({
      action: "sales.escalation_authored",
      entityType: "service_contract",
      entityId: contractId,
      actorId: actorId ?? undefined,
      before: { clause: clauseRead(priorClause) },
      after: {
        clause: clauseRead(clause),
        repricedPeriods: repriced.length,
        repriced: repriced.map((row) => ({
          entryId: row.entryId,
          periodKey: row.periodKey,
          billDate: row.billDate,
          from: row.from,
          to: row.to,
        })),
      },
    });
    return this.read(contractId);
  }

  /** **THE CLAUSE READ** — the stored clause + the priced tail fold. */
  async read(contractId: string): Promise<EscalationRead> {
    const contract = await crmStore.findContractById(contractId);
    if (contract === undefined) throw new ContractNotFoundError(contractId);
    const clause = clauseOf(contract);
    const grid = await crmStore.listScheduleByContract(contractId);
    const pricedTail: EscalationTailRow[] = [];
    for (const row of grid) {
      if (row.status !== "PLANNED" || row.amount === null) continue;
      pricedTail.push({
        entryId: row.id,
        entryType: row.entryType,
        periodKey: row.periodKey,
        milestoneLabel: row.milestoneLabel,
        billDate: row.billDate,
        amount: row.amount,
        steps: clause === null ? 0 : escalationStepsUpTo(clause, row.billDate),
      });
    }
    return {
      contractId,
      contractNo: contract.contractNo,
      clause: clauseRead(clause),
      pricedTail,
    };
  }
}
