import { Body, Controller, Get, HttpCode, HttpStatus, Put, Req } from "@nestjs/common";
import type { Request } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { envelope } from "../../../infra/http/envelope";
import { UiPreferencesService } from "../application/ui-preferences-service";

/**
 * PHASE-062 (W-210 — T-02): the UX preferences self-plane — the routes
 * are SESSION_ROUTES (every authenticated user reads/writes their OWN
 * row; the permission catalog gains NO key — the least-privilege floor
 * the master plan §0b discloses: the self-plane never a permission
 * wall). The userId comes from the session, NEVER the body.
 */
@Controller("api/v1/ux/preferences")
export class UiPreferencesController {
  constructor(private readonly preferences: UiPreferencesService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async read(@Req() request: Request) {
    const identity = identityOf(request);
    if (identity === undefined) {
      throw new UnauthenticatedError();
    }
    return envelope(await this.preferences.read(identity.userId));
  }

  @Put()
  @HttpCode(HttpStatus.OK)
  async update(@Req() request: Request, @Body() body: unknown) {
    const identity = identityOf(request);
    if (identity === undefined) {
      throw new UnauthenticatedError();
    }
    const input =
      typeof body === "object" && body !== null
        ? (body as Record<string, unknown>)
        : {};
    return envelope(await this.preferences.update(identity.userId, input));
  }
}
