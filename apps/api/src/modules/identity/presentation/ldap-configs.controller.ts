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
import { LdapConfigService } from "../application/ldap-config-service";
import type { LdapConfigRow } from "../infrastructure/ldap.store";

/**
 * PHASE-058 (W-137 — T-05, CR-29/IN-29, dated 2026-12-08): the LDAP
 * bridge's session-plane routes — the settings screen's own family
 * (`/settings/ldap`, the W-147 web plane's backend):
 *
 * - GET    /api/v1/identity/federation/ldap — the register read (the
 *   sync state rides every row: last_sync_at · OK | FAILED · the
 *   actionable error text — the job console's own register);
 * - POST   /api/v1/identity/federation/ldap — the create (the connector
 *   profile lands DRAFT; the bind credentials are SEALED at the service
 *   — never a plain column, never rendered on any read);
 * - GET    /api/v1/identity/federation/ldap/:id — the detail;
 * - PATCH  /api/v1/identity/federation/ldap/:id — the update (the
 *   tested-artifact law: a profile change reverts VERIFIED/ACTIVE to
 *   DRAFT — the tenant re-runs the test button);
 * - POST   /api/v1/identity/federation/ldap/:id/test — THE
 *   TEST-THIS-CONFIGURATION BUTTON (the ladder's only DRAFT → VERIFIED
 *   driver: the harness binds against the real directory + verifies the
 *   search base exists);
 * - POST   /api/v1/identity/federation/ldap/:id/activate — VERIFIED →
 *   ACTIVE (ONE ACTIVE connector per tenant);
 * - POST   /api/v1/identity/federation/ldap/:id/suspend — ACTIVE →
 *   SUSPENDED (the honest terminal — this register has NO delete);
 * - POST   /api/v1/identity/federation/ldap/:id/resume — SUSPENDED →
 *   ACTIVE (the same conflict floor);
 * - POST   /api/v1/identity/federation/ldap/:id/sync — THE RUN-NOW
 *   BUTTON (the tenant's own manual sync — the SAME server-side
 *   implementation the scheduled sweep rides; never a browser LDAP
 *   client).
 *
 * Every route is permission-guarded (`identity.ldap` — the 0187-seeded
 * key, matrix §3.34) and feature-gated (`identity.enterprise_sso` — the
 * entitlement plane, business/enterprise per 0187 §2). The connector is
 * SERVER-SIDE ONLY (D-06: `ldapts` never ships to the web — no direct
 * browser LDAP, ever).
 */

const createSchema = z.object({
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  host: z.string().min(1).max(253),
  port: z.number().int().min(1).max(65535),
  useLdaps: z.boolean(),
  bindDn: z.string().min(4).max(1024),
  bindPassword: z.string().min(1).max(2048),
  searchBase: z.string().min(3).max(1024),
  userFilter: z.string().min(1).max(2000),
  groupFilters: z.array(z.string().min(3).max(1024)).max(50).default([]),
  groupRoleMap: z.record(z.string().min(3).max(1024), z.string().min(1).max(100)).default({}),
  attributeMap: z.record(z.string().min(1).max(200), z.string().min(1).max(200)).default({}),
  syncCron: z.string().min(5).max(100),
});

const updateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  host: z.string().min(1).max(253).optional(),
  port: z.number().int().min(1).max(65535).optional(),
  useLdaps: z.boolean().optional(),
  bindDn: z.string().min(4).max(1024).optional(),
  bindPassword: z.string().min(1).max(2048).optional(),
  searchBase: z.string().min(3).max(1024).optional(),
  userFilter: z.string().min(1).max(2000).optional(),
  groupFilters: z.array(z.string().min(3).max(1024)).max(50).optional(),
  groupRoleMap: z.record(z.string().min(3).max(1024), z.string().min(1).max(100)).optional(),
  attributeMap: z.record(z.string().min(1).max(200), z.string().min(1).max(200)).optional(),
  syncCron: z.string().min(5).max(100).optional(),
});

const UUID = z.string().uuid();

/** The active-tenant-narrowed session (the module's own pattern). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

function renderConfig(row: LdapConfigRow): Record<string, unknown> {
  return {
    id: row.id,
    configNo: row.configNo,
    name: row.name,
    nameAr: row.nameAr,
    host: row.host,
    port: row.port,
    useLdaps: row.useLdaps,
    bindDn: row.bindDn,
    searchBase: row.searchBase,
    userFilter: row.userFilter,
    groupFilters: row.groupFilters,
    groupRoleMap: row.groupRoleMap,
    attributeMap: row.attributeMap,
    syncCron: row.syncCron,
    status: row.status,
    lastSyncAt: row.lastSyncAt,
    lastSyncStatus: row.lastSyncStatus,
    lastSyncError: row.lastSyncError,
    hasSealedCredentials: row.hasSealedCredentials,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    version: row.version,
  };
}

@Controller("api/v1/identity/federation/ldap")
export class LdapConfigsController {
  constructor(@Inject(LdapConfigService) private readonly ldap: LdapConfigService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.ldap")
  async list(@Req() request: Request): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope((await this.ldap.list(identity.activeTenantId)).map(renderConfig));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.ldap")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createSchema.parse(body);
    const row = await this.ldap.create(identity.userId, identity.activeTenantId, {
      name: input.name,
      nameAr: input.nameAr ?? null,
      host: input.host,
      port: input.port,
      useLdaps: input.useLdaps,
      bindDn: input.bindDn,
      bindPassword: input.bindPassword,
      searchBase: input.searchBase,
      userFilter: input.userFilter,
      groupFilters: input.groupFilters,
      groupRoleMap: input.groupRoleMap,
      attributeMap: input.attributeMap,
      syncCron: input.syncCron,
    });
    return envelope(renderConfig(row));
  }

  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.ldap")
  async get(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(renderConfig(await this.ldap.get(identity.activeTenantId, UUID.parse(id))));
  }

  @Patch(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.ldap")
  async update(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = updateSchema.parse(body);
    const row = await this.ldap.update(identity.userId, identity.activeTenantId, UUID.parse(id), {
      name: input.name,
      nameAr: input.nameAr,
      host: input.host,
      port: input.port,
      useLdaps: input.useLdaps,
      bindDn: input.bindDn,
      bindPassword: input.bindPassword,
      searchBase: input.searchBase,
      userFilter: input.userFilter,
      groupFilters: input.groupFilters,
      groupRoleMap: input.groupRoleMap,
      attributeMap: input.attributeMap,
      syncCron: input.syncCron,
    });
    return envelope(renderConfig(row));
  }

  /** THE TEST-THIS-CONFIGURATION BUTTON (the ladder's only DRAFT →
   * VERIFIED driver — the harness binds against the real directory +
   * verifies the search base exists). */
  @Post(":id/test")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.ldap")
  async test(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    const result = await this.ldap.test(identity.userId, identity.activeTenantId, UUID.parse(id));
    return envelope(result);
  }

  @Post(":id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.ldap")
  async activate(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      renderConfig(await this.ldap.activate(identity.userId, identity.activeTenantId, UUID.parse(id))),
    );
  }

  @Post(":id/suspend")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.ldap")
  async suspend(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      renderConfig(await this.ldap.suspend(identity.userId, identity.activeTenantId, UUID.parse(id))),
    );
  }

  @Post(":id/resume")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.ldap")
  async resume(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      renderConfig(await this.ldap.resume(identity.userId, identity.activeTenantId, UUID.parse(id))),
    );
  }

  /** THE RUN-NOW BUTTON — the tenant's own manual sync (the SAME
   * server-side implementation the scheduled sweep rides; D-06: never
   * a browser LDAP client). */
  @Post(":id/sync")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("identity.enterprise_sso")
  @RequirePermissions("identity.ldap")
  async sync(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    const result = await this.ldap.sync(identity.activeTenantId, UUID.parse(id));
    return envelope(result);
  }
}
