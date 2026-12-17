import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { CampaignContentInvalidError } from "../domain/growth-errors";
import { CampaignService } from "../application/campaign-service";
import type { CampaignStatus } from "../infrastructure/growth.store";

/**
 * PHASE-065 (W-276 — T-09, D-16 THE CAMPAIGN LAW, dated 2026-12-18): THE
 * ANNOUNCEMENT CAMPAIGNS CONSOLE — the platform-OPERATOR plane over the
 * 0237 announcement_campaigns register:
 *
 * - GET /api/v1/platform/growth/campaigns — the board (every status,
 *   newest first; the optional ?status= filter over the closed ladder);
 * - POST /api/v1/platform/growth/campaigns — THE AUTHORING ACT (the
 *   bilingual {ar,en} title/body pair + the five-arm segment + the
 *   channel + the optional schedule → the DRAFT/SCHEDULED row);
 * - PATCH /api/v1/platform/growth/campaigns/:id — the authoring update
 *   (the DRAFT plane only) + the status transition acts (the action
 *   field: activate | retire — the typed ladder's manual lanes);
 * - POST /api/v1/platform/growth/campaigns/:id/deliver — THE MANUAL
 *   DELIVERY ACT (the same implementation the daily sweep rides — the
 *   F-7 one-path law; the idempotent re-run never double-delivers,
 *   the uq_notifications_dedupe law).
 *
 * Every route on the 0239-seeded `growth.campaigns.manage` key (matrix
 * §3.41: platform_admin template ONLY — a tenant user is 403 on every
 * route here, by design) + @PlatformScope (the console plane's GUC) +
 * NO feature flag (the console plane is never feature-gated — the 059
 * law). ROUTE_PERMISSIONS 1,808 → 1,812 (the four rows). The delivery
 * evidence is the register's own stamps (delivered_count + the
 * published/completed pair) + the 062/041 delivery rows the act writes
 * — reads carry no audit row (the SLO precedent); the state-changing
 * acts' evidence is the register row itself (the W-270 partner-console
 * precedent: the store's own stamps carry the acts, the CHECK-closed
 * writer columns never an operator identity).
 */
function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

@Controller("api/v1/platform/growth")
@PlatformScope()
export class CampaignConsoleController {
  constructor(
    @Inject(CampaignService) private readonly campaigns: CampaignService,
  ) {}

  /** The campaigns board (every status by default, newest first). */
  @Get("campaigns")
  @RequirePermissions("growth.campaigns.manage")
  async list(
    @Query("status") status?: string,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    // The status filter is the closed ladder's own vocabulary — an
    // unknown member is the honest unfiltered board (the loose wire
    // reading), never a 500.
    const filter: CampaignStatus | undefined =
      status === "DRAFT" ||
      status === "SCHEDULED" ||
      status === "ACTIVE" ||
      status === "COMPLETED" ||
      status === "RETIRED"
        ? status
        : undefined;
    return envelope(await this.campaigns.list(filter));
  }

  /**
   * THE AUTHORING ACT — the bilingual pair (BOTH locales required) +
   * the five-arm segment + the channel + the optional schedule. The
   * service's zod floors own the validation; a refused shape is the
   * typed CampaignContentInvalidError (never a raw zod error).
   */
  @Post("campaigns")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("growth.campaigns.manage")
  async create(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = readCreateBody(body);
    return envelope(
      await this.campaigns.create({
        kind: input.kind,
        title: input.title,
        body: input.body,
        segment: input.segment,
        channel: input.channel,
        scheduledAt: input.scheduledAt,
        // created_by carries the attested operator identity (the
        // register's own provenance column — the user id).
        createdBy: identity.userId,
      }),
    );
  }

  /**
   * THE UPDATE / STATUS-TRANSITION ACT — the DRAFT-plane authoring
   * patch (title/body/segment/channel/scheduledAt, every member
   * optional) OR one of the ladder's manual transitions (the action
   * field: activate | retire). The two act classes never mix: an
   * action-carrying body ignores the authoring members.
   */
  @Patch("campaigns/:id")
  @RequirePermissions("growth.campaigns.manage")
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const input = readUpdateBody(body);
    if (input.action === "activate") {
      return envelope(await this.campaigns.activate(id));
    }
    if (input.action === "retire") {
      return envelope(await this.campaigns.retire(id));
    }
    return envelope(
      await this.campaigns.update(id, {
        title: input.title,
        body: input.body,
        segment: input.segment,
        channel: input.channel,
        scheduledAt: input.scheduledAt,
      }),
    );
  }

  /**
   * THE MANUAL DELIVERY ACT — the SAME implementation the daily sweep
   * rides (the F-7 one-path law): the matching tenants' OWNER users
   * get the in-app inbox rows (+ the email leg where the channel says
   * IN_APP_EMAIL), idempotent per (campaign, user) by construction.
   */
  @Post("campaigns/:id/deliver")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("growth.campaigns.manage")
  async deliver(
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.campaigns.deliver(id));
  }
}

/** The create body's loose wire shape (the SERVICE's zod floors own
 * the real validation — this reads the wire members only, the
 * partner-console controller's own loose-wire law; a malformed
 * member is the typed content refusal, never a guessed default). */
function readCreateBody(body: unknown): {
  kind: "ANNOUNCEMENT" | "TIP";
  title: unknown;
  body: unknown;
  segment?: unknown;
  channel: "IN_APP" | "IN_APP_EMAIL";
  scheduledAt?: string | null;
} {
  const raw = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const kind = raw.kind;
  const channel = raw.channel;
  if (kind !== "ANNOUNCEMENT" && kind !== "TIP") {
    throw new CampaignContentInvalidError("kind must be ANNOUNCEMENT or TIP");
  }
  if (channel !== "IN_APP" && channel !== "IN_APP_EMAIL") {
    throw new CampaignContentInvalidError("channel must be IN_APP or IN_APP_EMAIL");
  }
  return {
    kind,
    title: raw.title,
    body: raw.body,
    segment: raw.segment,
    channel,
    scheduledAt: readWireSchedule(raw.scheduledAt),
  };
}

/** The update body's loose wire shape (the action field is the ladder
 * act; the authoring members ride only without it). */
function readUpdateBody(body: unknown): {
  action?: "activate" | "retire";
  title?: unknown;
  body?: unknown;
  segment?: unknown;
  channel?: "IN_APP" | "IN_APP_EMAIL";
  scheduledAt?: string | null;
} {
  const raw = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const action = raw.action;
  if (action !== undefined && action !== "activate" && action !== "retire") {
    throw new CampaignContentInvalidError("action must be activate or retire");
  }
  const channel = raw.channel;
  return {
    action,
    title: raw.title,
    body: raw.body,
    segment: raw.segment,
    channel:
      channel === "IN_APP" || channel === "IN_APP_EMAIL" ? channel : undefined,
    scheduledAt: readWireSchedule(raw.scheduledAt),
  };
}

/** The optional schedule member's loose wire reading: absent =
 * undefined (keep), null = the explicit clear, a string = the bound
 * value, anything else = the typed refusal. */
function readWireSchedule(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === "string") return value;
  throw new CampaignContentInvalidError(
    "scheduledAt must be an ISO timestamp string or null",
  );
}
