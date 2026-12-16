import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import {
  requireTenantContext,
  type TenantContext,
} from "../../../../infra/db/tenant-context";

/**
 * PHASE-064 (W-263 — T-15, dated 2026-12-18) · the ai query surface for
 * the ONE 064 report contract (registry/ai/): `ai.activity-report` — the
 * registry query-service convention (the 063 season-comparison / 059
 * platform-ops pattern verbatim): read-only over the ambient tenant
 * transaction, composing the module's own registers VERBATIM (the
 * DATA-SLOT law — zero parallel computation; every figure is a fold over
 * the 0233 registers the module's services write), stateless, zero
 * injected dependencies — the tenantTx() pattern from the family's own
 * store (ai.store.ts), RLS preserved by construction.
 *
 * THE WINDOW LAW: dateFrom ≤ dateTo, inclusive on both edges — the
 * timestamptz registers (ai_interactions/ai_suggestions) ride the
 * created_at day window [dateFrom 00:00, dateTo + 1 day); the cost
 * register rides its own accounting-period axis (period_start BETWEEN
 * dateFrom AND dateTo — the 0233 ledger's own month key, never the
 * timestamptz).
 *
 * THE DECIMAL LAW: every money figure renders from the SQL's own
 * numeric text (round(...,4) on the cost folds — never a JavaScript
 * float on any axis; the count/token folds are the DB's own ints).
 *
 * THE BOUNDED REGISTER LAW: the raw interaction/suggestion rows render
 * newest-first at the disclosed LIMIT 500 cap (the register view's own
 * bound — the interactions read carries the FULL in-window count so
 * the rendered board never under-reports the ledger it summarizes).
 */

/** One audit-ledger row (ai_interactions verbatim — the review board's own columns). */
export interface AiInteractionActivityRow {
  /** The call's own moment (the audit ledger's created_at, as text). */
  readonly occurredAt: string;
  readonly feature: string;
  readonly providerId: string;
  readonly model: string;
  /** The 0233 closed set {answered, refused, error, staged, suggested, skipped}. */
  readonly disposition: string;
  readonly actorUserId: string | null;
  readonly promptTokens: number | null;
  readonly completionTokens: number | null;
  readonly durationMs: number | null;
}

/** One staged-suggestion row (ai_suggestions verbatim — the review pair's own columns). */
export interface AiSuggestionActivityRow {
  /** The staging moment (the register's created_at, as text). */
  readonly createdAt: string;
  readonly type: string;
  /** The 0233 closed set {pending, accepted, rejected, dismissed}. */
  readonly status: string;
  /** The register's own confidence at the DB's numeric text; an un-scored row carries the honest NULL. */
  readonly confidence: string | null;
  readonly reviewedBy: string | null;
}

/** One per-(feature, period) cost fold — the D-19 ledger's own figures (all folds inside the SQL). */
export interface AiCostByFeatureRow {
  readonly feature: string;
  readonly periodStart: string;
  /** count(*) over the period's rows for the feature — the DB's own int. */
  readonly calls: number;
  /** Σ input_tokens (COALESCE 0) — the DB's own int. */
  readonly tokensIn: number;
  /** Σ output_tokens (COALESCE 0) — the DB's own int. */
  readonly tokensOut: number;
  /** round(Σ cost_amount, 4) — the DB's own 4-dp money text. */
  readonly costAmount: string;
}

/** The activity read: the bounded registers + the SQL cost folds + the grand total. */
export interface AiActivityRead {
  /** The audit ledger: the FULL in-window count + the newest rows at the disclosed 500 cap. */
  readonly interactions: {
    readonly rows: readonly AiInteractionActivityRow[];
    readonly count: number;
  };
  /** The staged suggestions: the newest rows at the disclosed 500 cap. */
  readonly suggestions: readonly AiSuggestionActivityRow[];
  /** The per-(feature, period) cost folds + the window's grand total (the SQL's own 4-dp text). */
  readonly costByFeature: {
    readonly rows: readonly AiCostByFeatureRow[];
    readonly grandTotal: string;
  };
}

@Injectable()
export class AiActivityQueriesService {
  private requireTx(): NonNullable<TenantContext["tx"]> {
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("ai activity queries require an ambient tenant scope");
    }
    return context.tx;
  }

  /**
   * `ai.activity-report` — the tenant-admin review read over the three
   * registers: the bounded audit ledger (interactions) + the bounded
   * staged-suggestions register + the per-(feature, period) cost folds
   * with the grand total — every fold inside the SQL, never a second
   * pass in JavaScript.
   */
  async aiActivityQueries(input: {
    readonly dateFrom: string;
    readonly dateTo: string;
  }): Promise<AiActivityRead> {
    const tx = this.requireTx();
    const tenantId = requireTenantContext().tenantId;

    // (a) the audit ledger — the newest in-window rows (bounded 500) +
    // the FULL in-window count (the board's own disclosure).
    const interactions = (await tx.execute(sql`
      SELECT i.created_at::text AS "occurredAt", i.feature, i.provider_id AS "providerId",
             i.model, i.disposition, i.actor_user_id AS "actorUserId",
             i.prompt_tokens AS "promptTokens", i.completion_tokens AS "completionTokens",
             i.duration_ms AS "durationMs"
        FROM ai_interactions i
       WHERE i.tenant_id = ${tenantId}
         AND i.created_at >= ${input.dateFrom}::date
         AND i.created_at < (${input.dateTo}::date + 1)
       ORDER BY i.created_at DESC, i.id DESC
       LIMIT 500
    `)) as unknown as { rows: AiInteractionActivityRow[] };
    const interactionsCount = (await tx.execute(sql`
      SELECT count(*)::int AS n
        FROM ai_interactions i
       WHERE i.tenant_id = ${tenantId}
         AND i.created_at >= ${input.dateFrom}::date
         AND i.created_at < (${input.dateTo}::date + 1)
    `)) as unknown as { rows: { n: number }[] };

    // (b) the staged suggestions — the newest in-window rows (bounded 500).
    const suggestions = (await tx.execute(sql`
      SELECT s.created_at::text AS "createdAt", s.type, s.status,
             s.confidence::text AS "confidence", s.reviewed_by AS "reviewedBy"
        FROM ai_suggestions s
       WHERE s.tenant_id = ${tenantId}
         AND s.created_at >= ${input.dateFrom}::date
         AND s.created_at < (${input.dateTo}::date + 1)
       ORDER BY s.created_at DESC, s.id DESC
       LIMIT 500
    `)) as unknown as { rows: AiSuggestionActivityRow[] };

    // (c) the cost folds per (feature, period) — Σ calls/tokens/cost ALL
    // inside the SQL (the DATA-SLOT law), the money at the DB's own
    // 4-dp round (the W-157 quota-band class).
    const costRows = (await tx.execute(sql`
      SELECT c.feature, c.period_start::text AS "periodStart",
             count(*)::int AS calls,
             COALESCE(sum(c.input_tokens), 0)::int AS "tokensIn",
             COALESCE(sum(c.output_tokens), 0)::int AS "tokensOut",
             round(sum(c.cost_amount), 4)::text AS "costAmount"
        FROM ai_cost_ledgers c
       WHERE c.tenant_id = ${tenantId}
         AND c.period_start >= ${input.dateFrom}::date
         AND c.period_start <= ${input.dateTo}::date
       GROUP BY c.feature, c.period_start
       ORDER BY c.period_start, c.feature
       LIMIT 500
    `)) as unknown as { rows: AiCostByFeatureRow[] };

    // The window's grand total — the SQL's own 4-dp money text (the
    // honest 0.0000 for an empty window, never a NULL).
    const grandTotal = (await tx.execute(sql`
      SELECT COALESCE(round(sum(c.cost_amount), 4), 0.0000)::text AS total
        FROM ai_cost_ledgers c
       WHERE c.tenant_id = ${tenantId}
         AND c.period_start >= ${input.dateFrom}::date
         AND c.period_start <= ${input.dateTo}::date
    `)) as unknown as { rows: { total: string }[] };

    return {
      interactions: {
        rows: interactions.rows,
        count: interactionsCount.rows[0]?.n ?? 0,
      },
      suggestions: suggestions.rows,
      costByFeature: {
        rows: costRows.rows,
        grandTotal: grandTotal.rows[0]?.total ?? "0.0000",
      },
    };
  }
}
