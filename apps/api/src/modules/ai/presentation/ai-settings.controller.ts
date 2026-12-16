/**
 * PHASE-064 (W-250 — T-03): THE AI SETTINGS + AUDIT ROUTES — the
 * family's FIRST route rows (the family's earlier wave was the port,
 * a pure plane):
 *
 * - GET /api/v1/ai/settings — the settings view (the fail-closed
 *   default when no row exists: opt_in FALSE, cap 0, provider
 *   'scripted' — a fresh tenant is OFF by construction)
 * - PUT /api/v1/ai/settings — the owner's write (the provider law: the
 *   no-training ack REQUIRED for the live provider; the apiKey SEALED
 *   at write time — never returned; every write audited)
 * - GET /api/v1/ai/audit/interactions — the audit ledger (paginated)
 * - GET /api/v1/ai/audit/costs — the cost ledger (per-period filter)
 * - GET /api/v1/ai/audit/summary — the month-to-date spend + the cap
 *
 * THE GATES: every route rides its OWN seeded key (0234 §1 —
 * ai.settings.manage for the settings pair; ai.audit.view for the
 * audit trio) — NO family flag this wave (the plan's own reading,
 * disclosed: the settings are the owner's control plane — the
 * entitlement flags gate the FEATURE surfaces at their waves, and an
 * unentitled tenant configures but never uses: the flags + the opt_in
 * + the cap stand together, INV-045's three floors).
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import { AiSettingsService } from "../application/ai-settings-service";
import { AiUsageService } from "../application/ai-usage-service";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const MONEY = z
  .string()
  .regex(/^\d+(\.\d{1,4})?$/, "money: canonical decimal string, 0-4 dp");
const PCT = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/, "pct: canonical decimal string, 0-2 dp");
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date (YYYY-MM-DD)");

const providerConfigSchema = z.object({
  model: z.string().min(1).max(120).optional(),
  baseUrl: z.string().url().max(500).optional(),
  apiKey: z.string().min(1).max(500).optional(),
  inputCostPer1kTokens: MONEY.optional(),
  outputCostPer1kTokens: MONEY.optional(),
  extractionCostPerCall: MONEY.optional(),
  transcriptionCostPerCall: MONEY.optional(),
  notes: z.string().max(2000).optional(),
});

const updateSettingsSchema = z.object({
  optIn: z.boolean(),
  providerId: z.string().min(1).max(60),
  providerConfig: providerConfigSchema.default({}),
  monthlyCostCap: MONEY,
  alertThresholdPct: PCT,
  costCurrency: z.string().length(3),
  noTrainingAck: z.boolean(),
  note: z.string().max(2000).optional(),
  noteAr: z.string().max(2000).optional(),
});

@Controller("api/v1/ai")
export class AiSettingsController {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly usage: AiUsageService,
  ) {}

  @Get("settings")
  @RequirePermissions("ai.settings.manage")
  async view(@Req() request: Request) {
    requireTenantIdentity(request);
    return envelope(await this.settings.view());
  }

  @Put("settings")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("ai.settings.manage")
  async update(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = updateSettingsSchema.parse(body);
    return envelope(
      await this.settings.update(identity.userId, {
        optIn: input.optIn,
        providerId: input.providerId,
        providerConfig: input.providerConfig,
        monthlyCostCap: input.monthlyCostCap,
        alertThresholdPct: input.alertThresholdPct,
        costCurrency: input.costCurrency,
        noTrainingAck: input.noTrainingAck,
        note: input.note ?? undefined,
        noteAr: input.noteAr ?? undefined,
      }),
    );
  }

  @Get("audit/interactions")
  @RequirePermissions("ai.audit.view")
  async interactions(
    @Req() request: Request,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    requireTenantIdentity(request);
    const parsedLimit = Math.min(Math.max(Number.parseInt(limit ?? "50", 10) || 50, 1), 200);
    const parsedOffset = Math.max(Number.parseInt(offset ?? "0", 10) || 0, 0);
    return envelope(
      await this.usage.listInteractions(parsedLimit, parsedOffset),
    );
  }

  @Get("audit/costs")
  @RequirePermissions("ai.audit.view")
  async costs(
    @Req() request: Request,
    @Query("period") period?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
  ) {
    requireTenantIdentity(request);
    const parsedLimit = Math.min(Math.max(Number.parseInt(limit ?? "50", 10) || 50, 1), 200);
    const parsedOffset = Math.max(Number.parseInt(offset ?? "0", 10) || 0, 0);
    const periodStart = period !== undefined ? ISO_DATE.parse(period) : undefined;
    return envelope(await this.usage.listCostLedger(periodStart, parsedLimit, parsedOffset));
  }

  @Get("audit/summary")
  @RequirePermissions("ai.audit.view")
  async summary(@Req() request: Request) {
    requireTenantIdentity(request);
    return envelope(await this.usage.monthToDate());
  }
}
