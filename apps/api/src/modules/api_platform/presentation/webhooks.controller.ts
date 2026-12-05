import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import { generateSigningSecret, sealSigningSecret, WEBHOOK_EVENT_TYPES } from "../application/webhook-engine";
import * as store from "../infrastructure/webhook.store";
import {
  WebhookEndpointDisabledError,
  WebhookEventTypesRequiredError,
  WebhookEventTypeUnknownError,
  WebhookNotFoundError,
  WebhookDeliveryNotFoundError,
  WebhookUrlError,
} from "../domain/api-platform-errors";

/**
 * PHASE-055 (W-88 — T-08, IN-21/UX-09, D-12, dated 2026-12-05): THE
 * WEBHOOK-MANAGEMENT SURFACE (session plane — the tenant's own settings
 * screens, the `/settings/webhooks` board's own API; the `platform.`
 * path segment is the API-platform MODULE namespace — TENANT-plane
 * routes behind the ordinary session + permission guards, never the
 * platform-staff plane).
 *
 * THE SHOW-ONCE LAW (INV-040's own class): the ONLY responses carrying
 * raw signing-secret material are the creation and rotation responses
 * — issued once, never re-displayed, never stored, never logged. Every
 * other surface renders the register rows verbatim (the sealed triple
 * NEVER leaves the server — the state-only display law, the
 * communication providers' precedent).
 *
 * THE CONSOLE (UX-09): the endpoints board (the listing) · the
 * per-endpoint delivery history (the deliveries board) · the payload
 * viewer (one delivery's own row) · the manual resend (the console's
 * own act, under api.webhooks.manage — the SAME row re-fired: the
 * attempts ladder resets, the seq never moves, the stream replay never
 * duplicates the event) · the sealed rotation.
 */

const KNOWN_EVENT_TYPES = new Set(WEBHOOK_EVENT_TYPES);

const createSchema = z.object({
  url: z.string().min(8).max(500),
  eventTypes: z.array(z.string().min(1).max(100)).min(1).max(64),
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
});

const updateSchema = z.object({
  url: z.string().min(8).max(500).nullable().optional(),
  eventTypes: z.array(z.string().min(1).max(100)).min(1).max(64).nullable().optional(),
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
});

/** The eligibility floor (the declared event surface — the eight
 * workflow.* topics + the CDC entity events; never a silent
 * subscription to a topic nobody emits). */
function assertEventTypes(eventTypes: readonly string[]): void {
  if (eventTypes.length === 0) {
    throw new WebhookEventTypesRequiredError();
  }
  for (const eventType of eventTypes) {
    if (!KNOWN_EVENT_TYPES.has(eventType)) {
      throw new WebhookEventTypeUnknownError(eventType);
    }
  }
}

/** The transport floor — https only, never http. */
function assertHttps(url: string): void {
  if (!/^https:\/\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]{4,500}$/.test(url)) {
    throw new WebhookUrlError(url);
  }
}

/** The active-tenant-narrowed session (the UnauthenticatedError floor —
 * same as the module twins). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

/** The register row the console renders — the sealed triple NEVER
 * leaves the server (the state-only display law). */
function renderEndpoint(row: store.WebhookEndpointRow): Record<string, unknown> {
  return {
    id: row.id,
    endpointNo: row.endpointNo,
    url: row.url,
    eventTypes: row.eventTypes,
    status: row.status,
    disabledAt: row.disabledAt,
    disabledReason: row.disabledReason,
    secretRotatedAt: row.secretRotatedAt,
    lastSuccessAt: row.lastSuccessAt,
    lastFailureAt: row.lastFailureAt,
    description: row.description,
    descriptionAr: row.descriptionAr,
    createdAt: row.createdAt,
  };
}

@Controller("api/v1/platform/webhooks")
export class WebhooksController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Get()
  @RequirePermissions("api.webhooks.manage")
  async list(@Req() request: Request): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      (await withTenant(identity.activeTenantId, () => store.listEndpoints())).map(renderEndpoint),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("api.webhooks.manage")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createSchema.parse(body);
    assertHttps(input.url);
    assertEventTypes(input.eventTypes);
    // THE SHOW-ONCE RAW — generated server-side, sealed at rest, and
    // returned BEFORE any consumer could re-read it (INV-040's own
    // class: the raw material exists exactly once, HERE).
    const rawSecret = generateSigningSecret();
    const sealed = sealSigningSecret(rawSecret);
    const row = await withTenant(identity.activeTenantId, async (tx) => {
      const id = await store.insertEndpoint(tx, {
        endpointNo: await store.nextEndpointNo(tx),
        url: input.url,
        eventTypes: input.eventTypes,
        secretCiphertext: sealed.ciphertext,
        secretIv: sealed.iv,
        secretTag: sealed.tag,
        createdBy: identity.userId,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
      });
      await this.audit.record({
        action: "webhook_endpoint.created",
        entityType: "webhook_endpoint",
        entityId: id,
        actorId: identity.userId,
        after: { url: input.url, eventTypes: input.eventTypes },
      });
      const created = await store.findEndpointById(id);
      if (created === undefined) {
        throw new WebhookNotFoundError(id);
      }
      return created;
    });
    return envelope({ rawSecret, endpoint: renderEndpoint(row) });
  }

  @Put(":id")
  @RequirePermissions("api.webhooks.manage")
  async update(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = updateSchema.parse(body ?? {});
    const row = await withTenant(identity.activeTenantId, async () => {
      const current = await store.findEndpointById(id);
      if (current === undefined) {
        throw new WebhookNotFoundError(id);
      }
      if (input.url !== undefined && input.url !== null) {
        assertHttps(input.url);
      }
      if (input.eventTypes !== undefined && input.eventTypes !== null) {
        assertEventTypes(input.eventTypes);
      }
      await store.updateEndpoint(id, {
        url: input.url ?? undefined,
        eventTypes: input.eventTypes ?? undefined,
        description: input.description ?? undefined,
        descriptionAr: input.descriptionAr ?? undefined,
        updatedBy: identity.userId,
      });
      await this.audit.record({
        action: "webhook_endpoint.updated",
        entityType: "webhook_endpoint",
        entityId: id,
        actorId: identity.userId,
        before: { url: current.url, eventTypes: current.eventTypes },
        after: {
          url: input.url ?? current.url,
          eventTypes: input.eventTypes ?? current.eventTypes,
        },
      });
      const updated = await store.findEndpointById(id);
      if (updated === undefined) {
        throw new WebhookNotFoundError(id);
      }
      return updated;
    });
    return envelope(renderEndpoint(row));
  }

  @Post(":id/disable")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("api.webhooks.manage")
  async disable(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    const row = await withTenant(identity.activeTenantId, async () => {
      const current = await store.findEndpointById(id);
      if (current === undefined) {
        throw new WebhookNotFoundError(id);
      }
      await store.disableEndpoint(id, "disabled manually from the console", identity.userId);
      await this.audit.record({
        action: "webhook_endpoint.disabled",
        entityType: "webhook_endpoint",
        entityId: id,
        actorId: identity.userId,
        before: { status: current.status },
        after: { status: "DISABLED", reason: "manual" },
      });
      const updated = await store.findEndpointById(id);
      if (updated === undefined) {
        throw new WebhookNotFoundError(id);
      }
      return updated;
    });
    return envelope(renderEndpoint(row));
  }

  @Post(":id/enable")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("api.webhooks.manage")
  async enable(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    const row = await withTenant(identity.activeTenantId, async () => {
      const current = await store.findEndpointById(id);
      if (current === undefined) {
        throw new WebhookNotFoundError(id);
      }
      await store.enableEndpoint(id, identity.userId);
      await this.audit.record({
        action: "webhook_endpoint.enabled",
        entityType: "webhook_endpoint",
        entityId: id,
        actorId: identity.userId,
        before: { status: current.status },
        after: { status: "ACTIVE" },
      });
      const updated = await store.findEndpointById(id);
      if (updated === undefined) {
        throw new WebhookNotFoundError(id);
      }
      return updated;
    });
    return envelope(renderEndpoint(row));
  }

  @Post(":id/rotate-secret")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("api.webhooks.manage")
  async rotateSecret(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    // THE SHOW-ONCE RAW — exactly as at creation (INV-040's own class).
    const rawSecret = generateSigningSecret();
    const sealed = sealSigningSecret(rawSecret);
    const row = await withTenant(identity.activeTenantId, async () => {
      const current = await store.findEndpointById(id);
      if (current === undefined) {
        throw new WebhookNotFoundError(id);
      }
      if (current.status !== "ACTIVE") {
        throw new WebhookEndpointDisabledError(id);
      }
      await store.rotateEndpointSecret(id, sealed, identity.userId);
      await this.audit.record({
        action: "webhook_endpoint.secret_rotated",
        entityType: "webhook_endpoint",
        entityId: id,
        actorId: identity.userId,
        after: { rotated: true },
      });
      const updated = await store.findEndpointById(id);
      if (updated === undefined) {
        throw new WebhookNotFoundError(id);
      }
      return updated;
    });
    return envelope({ rawSecret, endpoint: renderEndpoint(row) });
  }

  @Get(":id/deliveries")
  @RequirePermissions("api.deliveries.view")
  async deliveries(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await withTenant(identity.activeTenantId, async () => {
        const endpoint = await store.findEndpointById(id);
        if (endpoint === undefined) {
          throw new WebhookNotFoundError(id);
        }
        return store.listDeliveriesByEndpoint(id, 100);
      }),
    );
  }

  @Get(":id/deliveries/:deliveryId")
  @RequirePermissions("api.deliveries.view")
  async delivery(
    @Req() request: Request,
    @Param("id") id: string,
    @Param("deliveryId") deliveryId: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await withTenant(identity.activeTenantId, async () => {
        const row = await store.findDeliveryById(id, deliveryId);
        if (row === undefined) {
          throw new WebhookDeliveryNotFoundError(deliveryId);
        }
        return row;
      }),
    );
  }

  @Post(":id/deliveries/:deliveryId/resend")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("api.webhooks.manage")
  async resend(
    @Req() request: Request,
    @Param("id") id: string,
    @Param("deliveryId") deliveryId: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await withTenant(identity.activeTenantId, async () => {
        const endpoint = await store.findEndpointById(id);
        if (endpoint === undefined) {
          throw new WebhookNotFoundError(id);
        }
        if (endpoint.status !== "ACTIVE") {
          throw new WebhookEndpointDisabledError(id);
        }
        const delivery = await store.findDeliveryById(id, deliveryId);
        if (delivery === undefined) {
          throw new WebhookDeliveryNotFoundError(deliveryId);
        }
        // THE MANUAL RESEND: the SAME row re-fired — the attempts ladder
        // resets, the seq never moves (the stream replay never
        // duplicates the event); the worker's next pass delivers it.
        await store.resetDeliveryForResend(deliveryId);
        await this.audit.record({
          action: "webhook_delivery.resent",
          entityType: "webhook_delivery",
          entityId: deliveryId,
          actorId: identity.userId,
          after: { endpointId: id, seq: delivery.seq, eventType: delivery.eventType },
        });
        return { resent: deliveryId, seq: delivery.seq };
      }),
    );
  }
}
