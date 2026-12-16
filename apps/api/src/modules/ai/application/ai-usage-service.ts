/**
 * PHASE-064 (W-250 — T-03) — the usage plane: the audit ledger (every
 * model call recorded — INV-045 clause (3)) + the cost accounting
 * (every call a cost row — clause (4)) + THE HARD STOP (the typed
 * AiCostCapExceededError) + the threshold-fraction operator notices
 * (the 041 outbox — the crossing-edge law: a notice fires when a call
 * CROSSES the threshold or the cap, at most once each per period by
 * construction).
 */
import { Injectable } from "@nestjs/common";

import { OutboxService } from "../../communication/application/outbox/outbox-service";
import { TemplateService } from "../../communication/application/template-service";
import { AI_COST_CAP_TEMPLATE_KEY } from "../../communication/application/template-catalog";
import * as store from "../infrastructure/ai.store";
import { AiSettingsService } from "./ai-settings-service";
import { AiCostCapExceededError, AiNotOptedInError } from "../domain/ai-errors";

/** The month key of a timestamp (the period axis — 'YYYY-MM-01'). */
export function periodStartOf(now: Date): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** The canonical 4-dp money string (the money-decimals law). */
function money(value: number): string {
  return value.toFixed(4);
}

/**
 * THE CROSSING-EDGE LAW (pure — the unit battery's own arm): a notice
 * fires when THIS call's cost crosses the spend into the threshold band
 * or the cap — at most once each per period BY CONSTRUCTION (the spend
 * only grows inside a period; the edges are the unique crossing
 * moments). The unit spec pins the edge cases.
 */
export function computeCrossingNotices(input: {
  readonly spentBefore: number;
  readonly thisCost: number;
  readonly cap: number;
  readonly thresholdPct: number;
}): { crossedThreshold: boolean; crossedCap: boolean } {
  if (input.cap <= 0) {
    return { crossedThreshold: false, crossedCap: false };
  }
  const after = input.spentBefore + input.thisCost;
  const threshold = input.cap * (input.thresholdPct / 100);
  return {
    crossedThreshold: input.spentBefore < threshold && after >= threshold,
    crossedCap: input.spentBefore < input.cap && after >= input.cap,
  };
}

/** The hard-stop verdict BEFORE a call (INV-045 clause (4) + the
 * opt-in floor): the typed refusals, never a silent skip. */
export interface PreCallVerdict {
  readonly allowed: true;
}

@Injectable()
export class AiUsageService {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly outbox: OutboxService,
    private readonly templates: TemplateService,
  ) {}

  /** THE PRE-CALL GATE: the opt-in floor + the hard stop. Throws the
   * typed errors (the callers surface them; the audit rows record the
   * refusal path at the feature planes). */
  async assertCanSpend(): Promise<PreCallVerdict> {
    const guardrails = await this.settings.guardrails();
    if (!guardrails.optIn) {
      throw new AiNotOptedInError();
    }
    const spent = await store.monthToDateSpend(periodStartOf(new Date()));
    if (Number.parseFloat(spent) >= Number.parseFloat(guardrails.cap)) {
      throw new AiCostCapExceededError(spent, guardrails.cap);
    }
    return { allowed: true };
  }

  /** Record one model call: the audit row + the cost row + the
   * crossing-edge notices. Returns the interaction id (the callers'
   * provenance link). */
  async recordCall(input: {
    readonly actorUserId: string | null;
    readonly feature: string;
    readonly providerId: string;
    readonly model: string;
    readonly promptTokens: number | null;
    readonly completionTokens: number | null;
    readonly toolCalls?: unknown;
    readonly outcome?: Record<string, unknown>;
    readonly disposition: string;
    readonly durationMs?: number;
    readonly costAmount: string;
    readonly currencyCode: string;
  }): Promise<string> {
    const now = new Date();
    const periodStart = periodStartOf(now);
    const interactionId = await store.insertInteraction({
      actorUserId: AiSettingsService.isActorId(input.actorUserId) ? input.actorUserId : null,
      feature: input.feature,
      providerId: input.providerId,
      model: input.model,
      promptTokens: input.promptTokens,
      completionTokens: input.completionTokens,
      toolCalls: input.toolCalls ?? [],
      outcome: input.outcome ?? {},
      disposition: input.disposition,
      durationMs: input.durationMs ?? null,
    });
    // The crossing BEFORE this call's cost lands (the edge is unique:
    // a notice fires exactly when the pre-call spend crosses the
    // threshold or the cap — at most once each per period).
    const guardrails = await this.settings.guardrails();
    const spentBefore = Number.parseFloat(await store.monthToDateSpend(periodStart));
    const thisCost = Number.parseFloat(input.costAmount);
    const cap = Number.parseFloat(guardrails.cap);
    await store.insertCost({
      interactionId,
      feature: input.feature,
      providerId: input.providerId,
      model: input.model,
      inputTokens: input.promptTokens ?? 0,
      outputTokens: input.completionTokens ?? 0,
      costAmount: input.costAmount,
      currencyCode: input.currencyCode,
      periodStart,
    });
    const { crossedThreshold, crossedCap } = computeCrossingNotices({
      spentBefore,
      thisCost,
      cap,
      thresholdPct: Number.parseFloat(guardrails.thresholdPct),
    });
    if (crossedThreshold || crossedCap) {
      await this.notifyOwner({
        kind: crossedCap ? "CAP" : "THRESHOLD",
        spent: money(spentBefore + thisCost),
        cap: guardrails.cap,
        currency: guardrails.currency,
        periodStart,
      });
    }
    return interactionId;
  }

  /** The crossing-edge owner notice through the 041 outbox (the
   * template `ai.cost-cap` — EMAIL ar/en; the SANDBOX default means
   * zero external calls until a provider is configured — BR-067). */
  private async notifyOwner(input: {
    kind: "THRESHOLD" | "CAP";
    spent: string;
    cap: string;
    currency: string;
    periodStart: string;
  }): Promise<void> {
    const ownerEmail = await this.ownerEmail();
    if (ownerEmail === null) return;
    const rendered = await this.templates.render(AI_COST_CAP_TEMPLATE_KEY, "EMAIL", "ar", {
      spent_amount: input.spent,
      cap_amount: input.cap,
      cost_currency: input.currency,
      period: input.periodStart.slice(0, 7),
      alert_kind: input.kind === "CAP" ? "السقف الصارم" : "حد التنبيه",
    });
    await this.outbox.enqueue({
      channel: "EMAIL",
      recipient: ownerEmail,
      locale: "ar",
      templateKey: AI_COST_CAP_TEMPLATE_KEY,
      module: "ai",
      subject: rendered.subject ?? null,
      body: rendered.body,
      sourceType: "AI_COST_ALERT",
      sourceId: null,
      data: {
        alert_kind: input.kind,
        period: input.periodStart.slice(0, 7),
        spent_amount: input.spent,
        cap_amount: input.cap,
      },
    });
  }

  /** The tenant owner's email (the reorder digest's own lookup — the
   * first owner-role membership, read-only). */
  private async ownerEmail(): Promise<string | null> {
    // The store's own tenant-scoped query surface (RLS preserved).
    const { requireTenantContext } = await import("../../../infra/db/tenant-context");
    const { sql } = await import("drizzle-orm");
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("ai usage ownerEmail requires an ambient tenant scope");
    }
    const rows = (await context.tx.execute(sql`
      SELECT u.email
        FROM memberships m
        JOIN users u ON u.id = m.user_id
        JOIN roles r ON r.id = m.role_id AND r.tenant_id = m.tenant_id
       WHERE m.tenant_id = ${requireTenantContext().tenantId} AND r.key = 'owner'
       ORDER BY m.created_at
       LIMIT 1
    `)) as unknown as { rows: { email: string }[] };
    return rows.rows[0]?.email ?? null;
  }

  /** The audit listings (the ai.audit.view surface). */
  async listInteractions(limit: number, offset: number) {
    return store.listInteractions({ limit, offset });
  }

  async listCostLedger(periodStart: string | undefined, limit: number, offset: number) {
    return store.listCostLedger({ periodStart, limit, offset });
  }

  async monthToDate(): Promise<{ spent: string; periodStart: string }> {
    const periodStart = periodStartOf(new Date());
    return { spent: await store.monthToDateSpend(periodStart), periodStart };
  }
}
