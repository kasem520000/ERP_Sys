import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import {
  requireTenantContext,
  type TenantContext,
} from "../../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09) · the governance query
 * surface for the two W-148 report contracts (registry/governance/):
 * `governance.dsr-register` · `governance.fraud-case-summary` —
 * the registry query-service convention (the 057 analytics / 052 workflow /
 * 055 api-platform / 056 payments-integrations pattern verbatim): read-only
 * over the ambient tenant transaction, composing the governance module's
 * own registers VERBATIM (the DATA-SLOT law — zero parallel computation;
 * every figure is the register's own read), stateless, zero injected
 * dependencies.
 *
 * THE CLOCK LAW (carried verbatim from the 052 convention): the report
 * renders the registers' own rows only — no JavaScript clock anywhere in
 * this file; the SLA aging + the case ages fold inside the SQL at the
 * DATABASE'S OWN CLOCK (the slaAging precedent), and the clocks the
 * register itself stamped (received_at · due_at · opened_at · closed_at)
 * render exactly as they were written.
 *
 * THE SEALED-COLUMN LAW: the export_artifact + anonymization_evidence
 * jsonb columns are NEVER selected (the DSR board's own evidence viewers
 * own their rendering — a register export renders the register's axes,
 * never the evidence payloads); the fraud detail jsonb renders only
 * through its recorded summary axis, never the raw detail.
 */

/** One DSR register row: the request register's own axes + the SLA aging
 * folded at the DB's own clock (the 052 slaAging precedent —
 * daysRemaining is the register's own due_at against the database's
 * CURRENT_TIMESTAMP inside the SQL, never a JavaScript clock; a row with
 * no due_at carries null — the honest absent clock, never a fabricated
 * zero). */
export interface DsrRegisterRow {
  readonly requestId: string;
  readonly requestNo: string;
  readonly subjectType: string;
  readonly subjectEmail: string | null;
  readonly requestType: string;
  readonly status: string;
  readonly identityVerified: boolean;
  readonly legalHold: boolean;
  readonly receivedAt: string;
  readonly verifiedAt: string | null;
  readonly dueAt: string | null;
  readonly fulfilledAt: string | null;
  /** The SLA aging at the database's own clock, in whole days (floor):
   * positive = days remaining, negative = days overdue, null = the row
   * carries no due clock (the honest absent, never a fabricated zero). */
  readonly slaDaysRemaining: number | null;
  /** The register's own honest aging band, folded inside the SQL:
   * DUE when overdue (negative remaining), DUE_SOON inside the
   * seven-day window, ON_TRACK otherwise, NONE when no clock. */
  readonly slaBand: string;
}

/** One fraud case-summary row: the case queue's own face — the case's
 * own axes + the firing rule's brief axes joined from the rules register
 * (ruleNo · name · severity — the rule's own recorded labels, never
 * recomputed), the case's age at the DB's own clock, and the
 * investigation status + disposition EXACTLY as the engine + the
 * investigators recorded them. */
export interface FraudCaseSummaryRow {
  readonly caseId: string;
  readonly caseNo: string;
  readonly ruleNo: string;
  readonly ruleName: string;
  readonly ruleSeverity: string;
  readonly subjectType: string;
  readonly subjectRef: string;
  readonly summary: string;
  readonly status: string;
  readonly disposition: string | null;
  readonly assignedTo: string | null;
  readonly openedAt: string;
  readonly closedAt: string | null;
  /** The case's age in whole days at the database's own clock (null when
   * the case is closed — the closed row renders closed_at, never a
   * fabricated open age). */
  readonly openDays: number | null;
}

@Injectable()
export class GovernanceReportQueriesService {
  private requireTx(): NonNullable<TenantContext["tx"]> {
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("governance report queries require an ambient tenant scope");
    }
    return context.tx;
  }

  /** `governance.dsr-register` — the DSR register export with the SLA
   * aging: one row per data-subject request in the received window, with
   * the register's own axes (the request number · the subject axes · the
   * type · the status ladder · the legal-hold flag · the four clocks)
   * and the aging folded inside the SQL at the DB's own clock (the
   * register's own due_at, never a recomputed window). The evidence
   * payloads (export_artifact · anonymization_evidence) are NEVER
   * selected — the register's axes render, the evidence viewers own
   * their payloads. */
  async dsrRegister(range: {
    from: string;
    to: string;
  }): Promise<readonly DsrRegisterRow[]> {
    const rows = await this.requireTx().execute(sql`
      SELECT id AS "requestId", request_no AS "requestNo",
             subject_type AS "subjectType", subject_email AS "subjectEmail",
             request_type AS "requestType", status,
             identity_verified AS "identityVerified",
             legal_hold AS "legalHold",
             received_at::text AS "receivedAt", verified_at::text AS "verifiedAt",
             due_at::text AS "dueAt", fulfilled_at::text AS "fulfilledAt",
             CASE WHEN due_at IS NULL THEN NULL
                  ELSE floor(extract(epoch FROM (due_at - now())) / 86400)::int
             END AS "slaDaysRemaining",
             CASE WHEN due_at IS NULL THEN 'NONE'
                  WHEN due_at < now() THEN 'DUE'
                  WHEN due_at < now() + interval '7 days' THEN 'DUE_SOON'
                  ELSE 'ON_TRACK'
             END AS "slaBand"
      FROM data_subject_requests
      WHERE received_at >= ${range.from}::date
        AND received_at < (${range.to}::date + 1)
      ORDER BY received_at DESC, request_no
      LIMIT 500
    `);
    return rows.rows as unknown as DsrRegisterRow[];
  }

  /** `governance.fraud-case-summary` — the case queue's own summary: one
   * row per fraud case in the opened window with the firing rule's own
   * brief axes joined (ruleNo · name · severity — the rules register's
   * own recorded labels) + the investigation status + the disposition
   * exactly as recorded + the case's age at the DB's own clock (the
   * closed row renders its closed_at, never a fabricated open age). The
   * detail jsonb is never selected — the summary axis the engine wrote
   * renders, the evidence stays in the queue's own viewer. */
  async fraudCaseSummary(range: {
    from: string;
    to: string;
  }): Promise<readonly FraudCaseSummaryRow[]> {
    const rows = await this.requireTx().execute(sql`
      SELECT c.id AS "caseId", c.case_no AS "caseNo",
             r.rule_no AS "ruleNo", r.name AS "ruleName",
             r.severity AS "ruleSeverity",
             c.subject_type AS "subjectType", c.subject_ref::text AS "subjectRef",
             c.summary, c.status, c.disposition,
             c.assigned_to::text AS "assignedTo",
             c.opened_at::text AS "openedAt", c.closed_at::text AS "closedAt",
             CASE WHEN c.closed_at IS NOT NULL THEN NULL
                  ELSE floor(extract(epoch FROM (now() - c.opened_at)) / 86400)::int
             END AS "openDays"
      FROM fraud_cases c
      JOIN fraud_rules r ON r.id = c.rule_id AND r.tenant_id = c.tenant_id
      WHERE c.opened_at >= ${range.from}::date
        AND c.opened_at < (${range.to}::date + 1)
      ORDER BY c.opened_at DESC, c.case_no
      LIMIT 500
    `);
    return rows.rows as unknown as FraudCaseSummaryRow[];
  }
}
