import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { SsoConfigService } from "../application/sso-config-service";
import type { SsoConfigRow } from "../infrastructure/sso.store";

/**
 * PHASE-058 (W-134 — T-02, CR-28/H-20/IN-28, dated 2026-12-08): the SSO
 * configuration register's session-plane routes — the settings screen's own
 * family (`/settings/sso`, the W-147 web plane's backend):
 *
 * - GET    /api/v1/identity/federation/sso — the register read;
 * - POST   /api/v1/identity/federation/sso — the create (the SAML
 *   metadata import parsed + shape-validated at save / the OIDC discovery
 *   fetched + validated at save);
 * - GET    /api/v1/identity/federation/sso/:id — the detail;
 * - PATCH  /api/v1/identity/federation/sso/:id — the update (the tested-
 *   artifact law: a payload change reverts a VERIFIED/ACTIVE configuration
 *   to DRAFT — the tenant re-runs the test button);
 * - POST   /api/v1/identity/federation/sso/:id/test — THE
 *   TEST-THIS-CONFIGURATION BUTTON (the ladder's only DRAFT → VERIFIED
 *   driver — the phase doc §7's own mitigation);
 * - POST   /api/v1/identity/federation/sso/:id/activate — VERIFIED →
 *   ACTIVE (one active per protocol);
 * - POST   /api/v1/identity/federation/sso/:id/suspend — ACTIVE →
 *   SUSPENDED (the honest terminal — this register has NO delete);
 * - POST   /api/v1/identity/federation/sso/:id/resume — SUSPENDED →
 *   ACTIVE (the same conflict floor).
 *
 * Every route is permission-guarded (`identity.sso` — the 0187-seeded key,
 * matrix §3.34) and feature-gated (`identity.enterprise_sso` — the
 * entitlement plane, business/enterprise per 0187 §2). The SEALED client
 * secret NEVER leaves the server: the register read deliberately omits
 * the envelope column (the store's own read face carries only
 * `hasSealedSecret`); the write accepts the plaintext exactly once and
 * seals it at the service (the 055/056 sealed-credential law).
 *
 * The SSO login redirect + callback are NOT here — they are the W-135
 * login-integration wave's PUBLIC routes (the pre-session class; the
 * callback resolves the tenant + configuration BEFORE any session
 * exists — matrix §3.34's own route-plane reading).
 */

const createSchema = z
  .object({
    name: z.string().min(1).max(200),
    nameAr: z.string().min(1).max(200).nullable().optional(),
    protocol: z.enum(["SAML", "OIDC"]),
    samlMetadata: z.string().min(1).max(200_000).nullable().optional(),
    oidcDiscoveryUrl: z.string().url().max(2048).nullable().optional(),
    oidcClientId: z.string().min(1).max(200).nullable().optional(),
    clientSecret: z.string().min(1).max(2048).nullable().optional(),
    attributeMapping: z.record(z.string(), z.string().min(1).max(200)).optional(),
    jitRules: z.record(z.string(), z.string().min(1).max(200)).optional(),
    verifiedDomains: z.array(z.string().min(3).max(253)).max(50).optional(),
  })
  .superRefine((value, ctx) => {
    // The protocol-payload XOR floor at the input boundary (the typed
    // service error is the deeper floor; zod renders the first readable
    // refusal — the phase doc's own SAML-pitfalls mitigation).
    if (value.protocol === "SAML" && (value.samlMetadata === null || value.samlMetadata === undefined)) {
      ctx.addIssue({
        code: "custom",
        message: "a SAML configuration requires the IdP metadata XML",
      });
    }
    if (value.protocol === "OIDC" && (value.oidcDiscoveryUrl === null || value.oidcDiscoveryUrl === undefined)) {
      ctx.addIssue({
        code: "custom",
        message: "an OIDC configuration requires the discovery URL",
      });
    }
  });

const updateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  samlMetadata: z.string().min(1).max(200_000).optional(),
  oidcDiscoveryUrl: z.string().url().max(2048).optional(),
  oidcClientId: z.string().min(1).max(200).nullable().optional(),
  clientSecret: z.string().min(1).max(2048).nullable().optional(),
  attributeMapping: z.record(z.string(), z.string().min(1).max(200)).optional(),
  jitRules: z.record(z.string(), z.string().min(1).max(200)).optional(),
  verifiedDomains: z.array(z.string().min(3).max(253)).max(50).optional(),
  displayOrder: z.number().int().min(0).max(9999).optional(),
});

const UUID = z.string().uuid();

/** The active-tenant-narrowed session (the UnauthenticatedError floor for
 * the anonymous + the tenant-less shapes — the module's own pattern). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

function renderConfig(row: SsoConfigRow): Record<string, unknown> {
  return {
    ...row,
    // The sealed envelope never renders (the store's read face already
    // omits the column; the flag renders so the settings screen shows a
    // secret IS sealed without ever exposing it).
    hasSealedSecret: row.hasSealedSecret,
  };
}

@Controller("api/v1/identity/federation/sso")
export class SsoConfigsController {
  constructor(@Inject(SsoConfigService) private readonly sso: SsoConfigService) {}

  @Get()
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.sso")
  async list(@Req() request: Request): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      (await this.sso.list(identity.activeTenantId)).map(renderConfig),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.sso")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createSchema.parse(body);
    const row = await this.sso.create(
      identity.userId,
      identity.activeTenantId,
      {
        name: input.name,
        nameAr: input.nameAr ?? null,
        protocol: input.protocol,
        samlMetadata: input.samlMetadata ?? null,
        oidcDiscoveryUrl: input.oidcDiscoveryUrl ?? null,
        oidcClientId: input.oidcClientId ?? null,
        clientSecret: input.clientSecret ?? null,
        attributeMapping: input.attributeMapping ?? {},
        jitRules: input.jitRules ?? {},
        verifiedDomains: input.verifiedDomains ?? [],
      },
    );
    return envelope(renderConfig(row));
  }

  @Get(":id")
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.sso")
  async get(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(renderConfig(await this.sso.get(identity.activeTenantId, UUID.parse(id))));
  }

  @Patch(":id")
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.sso")
  async update(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = updateSchema.parse(body);
    const row = await this.sso.update(
      identity.userId,
      identity.activeTenantId,
      UUID.parse(id),
      {
        name: input.name,
        nameAr: input.nameAr,
        samlMetadata: input.samlMetadata,
        oidcDiscoveryUrl: input.oidcDiscoveryUrl,
        oidcClientId: input.oidcClientId,
        clientSecret: input.clientSecret,
        attributeMapping: input.attributeMapping,
        jitRules: input.jitRules,
        verifiedDomains: input.verifiedDomains,
        displayOrder: input.displayOrder,
      },
    );
    return envelope(renderConfig(row));
  }

  @Post(":id/test")
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.sso")
  async test(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    const result = await this.sso.test(identity.userId, identity.activeTenantId, UUID.parse(id));
    return envelope(result);
  }

  @Post(":id/activate")
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.sso")
  async activate(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      renderConfig(await this.sso.activate(identity.userId, identity.activeTenantId, UUID.parse(id))),
    );
  }

  @Post(":id/suspend")
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.sso")
  async suspend(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      renderConfig(await this.sso.suspend(identity.userId, identity.activeTenantId, UUID.parse(id))),
    );
  }

  @Post(":id/resume")
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.sso")
  async resume(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      renderConfig(await this.sso.resume(identity.userId, identity.activeTenantId, UUID.parse(id))),
    );
  }
}
