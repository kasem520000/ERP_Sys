/**
 * PHASE-062 (W-222 — T-14, D-13): THE LOCALE PACKS PLANE — the
 * pluggable additional-locale framework (H-23; the phase doc §2.7's
 * first item). The packs are installable DATA over the session
 * plane's reads:
 *
 * - GET  /api/v1/ux/locale-packs — the installed register (every
 *   tenant member reads the list — the settings surface; the
 *   SESSION plane, the branding read's own precedent);
 * - GET  /api/v1/ux/locale-packs/enabled — the render probe (the
 *   tenant's ENABLED packs in one scan — the ix_locale_packs_
 *   tenant_enabled index's own read; the web render ladder's
 *   server seam);
 * - GET  /api/v1/ux/locale-packs/examples — the substrate examples
 *   catalog (the Urdu rtl + French ltr installable payloads —
 *   H-23's both-direction proofs, served for the one-click
 *   install; data only, never a tenant row);
 * - POST /api/v1/ux/locale-packs — the install-from-data upsert —
 *   platform.locales.manage (the 0228-seeded key) + the plan-gated
 *   flag platform.theming.locales (CR-36 f: a non-entitled tenant
 *   cannot install — the flag check is fail-closed at the
 *   decorator);
 * - PUT  /api/v1/ux/locale-packs/:id — the metadata update (the
 *   enable/disable act + the note) — the same key + flag;
 * - DELETE /api/v1/ux/locale-packs/:id — the uninstall (a DELETE
 *   of installable data, never history) — the same key + flag.
 *
 * The AR/EN parity boundary (the phase doc §4's own law): the packs
 * are DATA, never dictionary keys — the parity rule stays
 * AR/EN-only; the render ladder (pack → en → the key itself, never
 * a crash) lives at the web's dictionary seam.
 */
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Req } from "@nestjs/common";
import type { Request } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import { UnauthenticatedError } from "../../identity/api/identity";
import { LocalePacksService } from "../application/locale-packs-service";

@Controller("api/v1/ux/locale-packs")
export class LocalePacksController {
  constructor(private readonly localePacks: LocalePacksService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async list(@Req() request: Request) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.localePacks.list(identity.activeTenantId));
  }

  /** The render probe — the enabled packs only (the web seam's one
   * scan; every tenant member reads it). */
  @Get("enabled")
  @HttpCode(HttpStatus.OK)
  async listEnabled(@Req() request: Request) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.localePacks.listEnabled(identity.activeTenantId));
  }

  /** The substrate examples catalog — installable DATA (the Urdu rtl
   * + the French ltr payloads), never a tenant row. */
  @Get("examples")
  @HttpCode(HttpStatus.OK)
  async listExamples() {
    return envelope(await this.localePacks.listExamples());
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("platform.theming.locales")
  @RequirePermissions("platform.locales.manage")
  async install(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input =
      typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(
      await this.localePacks.install(identity.activeTenantId, identity.userId, {
        code: input.code,
        name: input.name,
        direction: input.direction,
        messages: input.messages,
        packVersion: input.packVersion,
        note: input.note,
      }),
    );
  }

  @Put(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("platform.theming.locales")
  @RequirePermissions("platform.locales.manage")
  async update(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input =
      typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(
      await this.localePacks.update(identity.activeTenantId, id, {
        isEnabled: input.isEnabled,
        note: input.note,
      }),
    );
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("platform.theming.locales")
  @RequirePermissions("platform.locales.manage")
  async uninstall(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.localePacks.uninstall(identity.activeTenantId, id));
  }
}

/** The tenant-scoped floor (the branding precedent verbatim): no
 * identity or no active tenant → no locale-packs plane — the
 * register is a tenant register. The inline narrowing the branded
 * controller carries, in the helper the family's own shape. */
function requireTenantIdentity(request: Request) {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return { ...identity, activeTenantId: identity.activeTenantId };
}
