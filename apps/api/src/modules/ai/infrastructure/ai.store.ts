/**
 * PHASE-064 (W-250 — T-03) — the AI family's store: the ONLY
 * reader/writer of the four registers (the stores-before pattern; every
 * query rides the ambient tenant UoW — RLS preserved by construction).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";

export interface AiSettingsRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly opt_in: boolean;
  readonly provider_id: string;
  readonly provider_config: Record<string, unknown>;
  readonly monthly_cost_cap: string;
  readonly alert_threshold_pct: string;
  readonly cost_currency: string;
  readonly note: string | null;
  readonly note_ar: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly version: number;
}

export interface InsertInteractionInput {
  readonly actorUserId: string | null;
  readonly feature: string;
  readonly providerId: string;
  readonly model: string;
  readonly promptTokens: number | null;
  readonly completionTokens: number | null;
  readonly toolCalls: unknown;
  readonly outcome: Record<string, unknown>;
  readonly disposition: string;
  readonly durationMs: number | null;
}

export interface InsertCostInput {
  readonly interactionId: string | null;
  readonly feature: string;
  readonly providerId: string;
  readonly model: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costAmount: string;
  readonly currencyCode: string;
  readonly periodStart: string;
}

function tenantTx() {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ai store access requires an ambient tenant scope");
  }
  return context.tx;
}

export async function readSettings(): Promise<AiSettingsRow | null> {
  const rows = (await tenantTx().execute(
    sql`SELECT * FROM ai_settings WHERE tenant_id = ${requireTenantContext().tenantId} LIMIT 1`,
  )) as unknown as { rows: AiSettingsRow[] };
  return rows.rows[0] ?? null;
}

/** The fail-closed DEFAULT (a tenant with NO row is OFF by construction —
 * INV-045's own floor; the service resolves this shape when the row is
 * absent, never inventing an opt-in). */
export const DEFAULT_SETTINGS_SHAPE: Omit<AiSettingsRow, "id" | "tenant_id" | "created_at" | "updated_at" | "version"> = Object.freeze({
  opt_in: false,
  provider_id: "scripted",
  provider_config: {},
  monthly_cost_cap: "0",
  alert_threshold_pct: "80.00",
  cost_currency: "USD",
  note: null,
  note_ar: null,
});

export async function upsertSettings(input: {
  readonly optIn: boolean;
  readonly providerId: string;
  readonly providerConfig: Record<string, unknown>;
  readonly monthlyCostCap: string;
  readonly alertThresholdPct: string;
  readonly costCurrency: string;
  readonly note: string | null;
  readonly noteAr: string | null;
}): Promise<AiSettingsRow> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    INSERT INTO ai_settings (id, tenant_id, opt_in, provider_id, provider_config,
        monthly_cost_cap, alert_threshold_pct, cost_currency, note, note_ar)
    VALUES (${generateUuidV7()}, ${tenantId}, ${input.optIn}, ${input.providerId},
            ${JSON.stringify(input.providerConfig)}::jsonb, ${input.monthlyCostCap},
            ${input.alertThresholdPct}, ${input.costCurrency}, ${input.note}, ${input.noteAr})
    ON CONFLICT (tenant_id) DO UPDATE SET
      opt_in = EXCLUDED.opt_in,
      provider_id = EXCLUDED.provider_id,
      provider_config = EXCLUDED.provider_config,
      monthly_cost_cap = EXCLUDED.monthly_cost_cap,
      alert_threshold_pct = EXCLUDED.alert_threshold_pct,
      cost_currency = EXCLUDED.cost_currency,
      note = EXCLUDED.note,
      note_ar = EXCLUDED.note_ar,
      updated_at = now(),
      version = ai_settings.version + 1
    RETURNING *
  `)) as unknown as { rows: AiSettingsRow[] };
  return rows.rows[0]!;
}

export async function insertInteraction(
  input: InsertInteractionInput,
): Promise<string> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    INSERT INTO ai_interactions (id, tenant_id, actor_user_id, feature, provider_id,
        model, prompt_tokens, completion_tokens, tool_calls, outcome, disposition, duration_ms)
    VALUES (${generateUuidV7()}, ${tenantId}, ${input.actorUserId}, ${input.feature}, ${input.providerId},
            ${input.model}, ${input.promptTokens}, ${input.completionTokens},
            ${JSON.stringify(input.toolCalls ?? [])}::jsonb,
            ${JSON.stringify(input.outcome ?? {})}::jsonb,
            ${input.disposition}, ${input.durationMs})
    RETURNING id
  `)) as unknown as { rows: { id: string }[] };
  return rows.rows[0]!.id;
}

export async function insertCost(input: InsertCostInput): Promise<void> {
  const tenantId = requireTenantContext().tenantId;
  await tenantTx().execute(sql`
    INSERT INTO ai_cost_ledgers (id, tenant_id, ai_interaction_id, feature, provider_id,
        model, input_tokens, output_tokens, cost_amount, currency_code, period_start)
    VALUES (${generateUuidV7()}, ${tenantId}, ${input.interactionId}, ${input.feature}, ${input.providerId},
            ${input.model}, ${input.inputTokens}, ${input.outputTokens},
            ${input.costAmount}, ${input.currencyCode}, ${input.periodStart})
  `);
}

/** The month-to-date spend (the hard-stop's own source — the current
 * period's rows; INV-045 clause (4)). */
export async function monthToDateSpend(periodStart: string): Promise<string> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT COALESCE(sum(cost_amount), 0)::text AS spent
      FROM ai_cost_ledgers
     WHERE tenant_id = ${tenantId} AND period_start = ${periodStart}
  `)) as unknown as { rows: { spent: string }[] };
  return rows.rows[0]?.spent ?? "0";
}

export async function listInteractions(filter: {
  readonly limit: number;
  readonly offset: number;
}): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT * FROM ai_interactions WHERE tenant_id = ${tenantId}
     ORDER BY created_at DESC LIMIT ${filter.limit} OFFSET ${filter.offset}
  `)) as unknown as { rows: Record<string, unknown>[] };
  const total = (await tenantTx().execute(sql`
    SELECT count(*)::int AS n FROM ai_interactions WHERE tenant_id = ${tenantId}
  `)) as unknown as { rows: { n: number }[] };
  return { rows: rows.rows, total: total.rows[0]?.n ?? 0 };
}

export async function listCostLedger(filter: {
  readonly periodStart?: string;
  readonly limit: number;
  readonly offset: number;
}): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  const tenantId = requireTenantContext().tenantId;
  const periodClause =
    filter.periodStart === undefined
      ? sql`TRUE`
      : sql`period_start = ${filter.periodStart}`;
  const rows = (await tenantTx().execute(sql`
    SELECT * FROM ai_cost_ledgers
     WHERE tenant_id = ${tenantId} AND ${periodClause}
     ORDER BY created_at DESC LIMIT ${filter.limit} OFFSET ${filter.offset}
  `)) as unknown as { rows: Record<string, unknown>[] };
  const total = (await tenantTx().execute(sql`
    SELECT count(*)::int AS n FROM ai_cost_ledgers
     WHERE tenant_id = ${tenantId} AND ${periodClause}
  `)) as unknown as { rows: { n: number }[] };
  return { rows: rows.rows, total: total.rows[0]?.n ?? 0 };
}
