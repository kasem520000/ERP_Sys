/**
 * PHASE-064 (W-260 — T-12, dated 2026-12-18) — THE ANOMALY
 * DETECTION SERVICE (the master plan's D-06 THE DETERMINISTIC
 * SUBSTRATE; the phase doc §2 item 5 + G-07 + acceptance #6): the
 * outlier scoring of the tenant's recent POSTED journal lines against
 * the tenant's own history on the four disclosed axes (amounts ·
 * accounts · timing · partners), with the hits opening CASES in the
 * 058 fraud queue through the queue's OWN substrate (insertCase + the
 * open-case dedupe law — an ACTIVE-state case for the same rule +
 * subject never duplicates).
 *
 * THE LAW: ADVISORY ONLY — the run READS the posted ledger and opens
 * cases; it NEVER blocks a posting, never writes the GL, never stages
 * an ai_suggestions row (the cases ARE the record; the D-06 proof: no
 * model call, no interaction row, no cost row). The case subject: the
 * ACCOUNT (the anomalous lines grouped per account — one case per
 * anomalous account, the dedupe law honored per subject).
 *
 * THE RULE (the queue's own substrate): the cases reference a
 * fraud_rules row (the FK law) — the service find-or-creates the
 * dedicated AI anomaly rule (kind DEVIATION — the outlier scoring IS
 * deviation detection; target GL; the params the fraud service's own
 * closed DEVIATION shape { windowHours, zScore } + the source marker),
 * looked up by its fixed NAME (the register's own sequence numbers
 * are never the AI rule's identity).
 */
import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import * as fraudStore from "../../governance/infrastructure/fraud.store";
import type { TenantDb } from "../../../infra/db/tenant-context";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import {
  ANOMALY_CUT,
  detectAnomalies,
  type ScoredAnomalyLine,
} from "../domain/anomaly-detection";
import * as store from "../infrastructure/ai.store";

/** The ambient transaction (the stores' own local-helper pattern —
 * insertCase/insertRule take the tx explicitly). */
function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("the anomaly run requires an ambient tenant scope");
  }
  return context.tx;
}

/** The history window (the baseline's own rows — the tenant's recent
 * posted lines). */
const HISTORY_LIMIT = 500;

/** The evaluation window (the most recent posted lines scored against
 * the baseline). */
const EVALUATE_LIMIT = 25;

/** The floor below which the run honestly returns nothing (a handful
 * of posted lines is not a baseline). */
const MIN_HISTORY_LINES = 10;

export const ANOMALY_RULE_NAME = "AI anomaly detection (smart outlier scoring)";
export const ANOMALY_RULE_NAME_AR = "كشف الشذوذ بالذكاء الاصطناعي (التقييم الذكي للقيم الشاذة)";
export const ANOMALY_SOURCE = "ai.anomaly";

/** The run's own result (the route returns it as the evidence
 * envelope). */
export interface AnomalyRunResult {
  readonly evaluated: number;
  readonly anomalies: number;
  readonly casesOpened: number;
  readonly skippedOpen: number;
  readonly ruleId: string;
  readonly anomaliesByAccount: readonly {
    readonly accountId: string;
    readonly lines: readonly {
      readonly partnerId: string | null;
      readonly amount: string;
      readonly entryDate: string;
      readonly axes: ScoredAnomalyLine["axes"];
      readonly combined: number;
    }[];
  }[];
}

@Injectable()
export class AnomalyService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /**
   * THE RUN (on demand, advisory): the history read → the baseline →
   * the four-axis scoring of the most recent lines → the per-account
   * grouping → ONE case per anomalous account through the 058 queue's
   * own insertCase (the dedupe law honored; the audit row per open).
   */
  async run(input: { readonly actorId: string | null }): Promise<AnomalyRunResult> {
    // (1) THE HISTORY + THE EVALUATION WINDOW (the posted ledger only
    // — the run never touches the posting path).
    const history = await store.listAnomalyHistory(HISTORY_LIMIT + EVALUATE_LIMIT);
    if (history.length < MIN_HISTORY_LINES) {
      // The honest empty: a handful of posted lines is not a baseline.
      const ruleId = await this.ensureRule(input.actorId);
      return {
        evaluated: 0,
        anomalies: 0,
        casesOpened: 0,
        skippedOpen: 0,
        ruleId,
        anomaliesByAccount: [],
      };
    }
    const evaluate = history.slice(0, EVALUATE_LIMIT);
    const baselineWindow = history.slice(EVALUATE_LIMIT);

    // (2) THE DETERMINISTIC SCORING (D-06 — the pure kernel).
    const anomalies = detectAnomalies(baselineWindow, evaluate);

    // (3) THE PER-ACCOUNT GROUPING (the case subject = the ACCOUNT;
    // one case per anomalous account, the lines in the detail).
    const byAccount = new Map<string, ScoredAnomalyLine[]>();
    for (const line of anomalies) {
      const list = byAccount.get(line.accountId) ?? [];
      list.push(line);
      byAccount.set(line.accountId, list);
    }

    // (4) THE RULE (find-or-create the dedicated AI row — the cases'
    // FK anchor).
    const ruleId = await this.ensureRule(input.actorId);

    // (5) THE CASE OPENS (the 058 queue's own substrate + the dedupe
    // law + the audit row per open).
    let casesOpened = 0;
    let skippedOpen = 0;
    const anomaliesByAccount: {
      readonly accountId: string;
      readonly lines: readonly {
        readonly partnerId: string | null;
        readonly amount: string;
        readonly entryDate: string;
        readonly axes: ScoredAnomalyLine["axes"];
        readonly combined: number;
      }[];
    }[] = [];
    for (const [accountId, lines] of byAccount) {
      anomaliesByAccount.push({
        accountId,
        lines: lines.map((line) => ({
          partnerId: line.partnerId,
          amount: line.amount,
          entryDate: line.entryDate,
          axes: line.axes,
          combined: line.combined,
        })),
      });
      if (await fraudStore.hasActiveCaseFor(ruleId, accountId)) {
        skippedOpen += 1;
        continue;
      }
      const summary =
        `AI anomaly: ${lines.length} recent journal line(s) on one account score ≥ ${ANOMALY_CUT} ` +
        `against the tenant's own history (amounts · accounts · timing · partners)`;
      await fraudStore.insertCase(tenantTx(), {
        ruleId,
        subjectType: "ACCOUNT",
        subjectRef: accountId,
        summary: summary.slice(0, 500),
        detail: {
          source: ANOMALY_SOURCE,
          cut: ANOMALY_CUT,
          historyLines: baselineWindow.length,
          evaluatedLines: evaluate.length,
          lines: lines.map((line) => ({
            partnerId: line.partnerId,
            amount: line.amount,
            entryDate: line.entryDate,
            axes: line.axes,
            combined: line.combined,
          })),
        },
        createdBy: input.actorId,
      });
      casesOpened += 1;
      await this.audit.record({
        action: "fraud.case.opened",
        entityType: "fraud_case",
        entityId: ruleId,
        actorId: input.actorId ?? undefined,
        after: {
          source: ANOMALY_SOURCE,
          subjectRef: accountId,
          anomalies: lines.length,
        },
      });
    }

    return {
      evaluated: evaluate.length,
      anomalies: anomalies.length,
      casesOpened,
      skippedOpen,
      ruleId,
      anomaliesByAccount,
    };
  }

  /** The dedicated rule's find-or-create (by the fixed NAME — the
   * register's own sequence numbers are never the AI rule's identity;
   * the kind DEVIATION + the target GL + the closed params shape the
   * fraud service's own validation accepts). */
  private async ensureRule(actorId: string | null): Promise<string> {
    const existing = (await fraudStore.listRules()).find(
      (rule) => rule.name === ANOMALY_RULE_NAME,
    );
    if (existing !== undefined) {
      return existing.id;
    }
    return fraudStore.insertRule(tenantTx(), {
      name: ANOMALY_RULE_NAME,
      nameAr: ANOMALY_RULE_NAME_AR,
      kind: "DEVIATION",
      target: "GL",
      params: { windowHours: 720, zScore: 3, source: ANOMALY_SOURCE },
      scheduleCron: "0 */4 * * *",
      severity: "MEDIUM",
      createdBy: actorId,
    });
  }
}
