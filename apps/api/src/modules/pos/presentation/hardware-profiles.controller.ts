import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { HardwareProfileService } from "../application/hardware-profile-service";

/**
 * PHASE-061 (W-202 — T-11/T-12, D-11; matrix §3.37): THE HARDWARE
 * PROFILE CONSOLE — the session plane's register CRUD behind the
 * 0215-seeded `pos.hardware` key (the hardware family's OWN key —
 * "the hardware console" the plan §0b seeded at the foundation wave),
 * feature-gated on `pos.retail_suite`, Idempotency-Key'd by the global
 * POST guard, and returning the success envelope. Foreign or unknown
 * ids are 404-shaped (A7 — no existence disclosure). The panel's TEST
 * ACTIONS run CLIENT-SIDE (the W-200 web service over
 * WebUSB/WebSerial/the bridge — a browser act with no server
 * counterpart); the panel reports the typed ack back through the
 * test-result stamp, the register keeps the evidence trail.
 *
 * THE LABEL KIND (D-10): the LABEL device kind rides the SAME raw-bytes
 * hardware path (the profile's connection + the W-200 service's
 * transports); the TEMPLATE design stays 062 — the honest split
 * recorded in the phase doc §2.7's own letter.
 */

const UUID = z.string().uuid();
const LIMIT = z.coerce.number().int().min(1).max(500);

const createProfileSchema = z.object({
  terminalId: UUID,
  deviceKind: z.enum(["PRINTER", "DRAWER", "DISPLAY", "SCALE", "LABEL"]),
  connection: z.enum(["WEBUSB", "WEBSERIAL", "BRIDGE"]).default("BRIDGE"),
  vendorId: z.coerce.number().int().min(0).max(65535).nullable().optional(),
  productId: z.coerce.number().int().min(0).max(65535).nullable().optional(),
  serialPath: z.string().min(1).max(200).nullable().optional(),
  label: z.string().min(1).max(200),
  labelAr: z.string().min(1).max(300).nullable().optional(),
  overrides: z.record(z.string(), z.unknown()).default({}),
  note: z.string().min(1).max(2000).nullable().optional(),
  noteAr: z.string().min(1).max(3000).nullable().optional(),
});

const updateProfileSchema = z.object({
  connection: z.enum(["WEBUSB", "WEBSERIAL", "BRIDGE"]).nullable().optional(),
  vendorId: z.coerce.number().int().min(0).max(65535).nullable().optional(),
  productId: z.coerce.number().int().min(0).max(65535).nullable().optional(),
  serialPath: z.string().min(1).max(200).nullable().optional(),
  label: z.string().min(1).max(200).nullable().optional(),
  labelAr: z.string().min(1).max(300).nullable().optional(),
  overrides: z.record(z.string(), z.unknown()).nullable().optional(),
  isActive: z.boolean().nullable().optional(),
  note: z.string().min(1).max(2000).nullable().optional(),
  noteAr: z.string().min(1).max(3000).nullable().optional(),
});

const testResultSchema = z.object({
  result: z.string().min(1).max(200),
});

/** The active-tenant-narrowed session (the UnauthenticatedError floor). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

@Controller("api/v1/pos/hardware/profiles")
export class HardwareProfilesController {
  constructor(
    // PHASE-061 (W-199 — the honest DI repair, carried): the EXPLICIT
    // @Inject on every constructor param.
    @Inject(HardwareProfileService) private readonly profiles: HardwareProfileService,
  ) {}

  @Get()
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.hardware")
  async list(
    @Req() request: Request,
    @Query("terminalId") terminalId?: string,
    @Query("limit") limit?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.profiles.list(
        identity.activeTenantId,
        terminalId === undefined || terminalId === "" ? null : UUID.parse(terminalId),
        LIMIT.parse(limit ?? 100),
      ),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.hardware")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createProfileSchema.parse(body);
    return envelope(
      await this.profiles.create(identity.userId, {
        terminalId: input.terminalId,
        deviceKind: input.deviceKind,
        connection: input.connection,
        vendorId: input.vendorId ?? null,
        productId: input.productId ?? null,
        serialPath: input.serialPath ?? null,
        label: input.label,
        labelAr: input.labelAr ?? null,
        overrides: input.overrides,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
      }),
    );
  }

  @Put(":id")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.hardware")
  async update(@Req() request: Request, @Param("id") id: string, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = updateProfileSchema.parse(body);
    return envelope(
      await this.profiles.update(identity.userId, UUID.parse(id), {
        connection: input.connection ?? undefined,
        vendorId: input.vendorId === undefined ? undefined : input.vendorId,
        productId: input.productId === undefined ? undefined : input.productId,
        serialPath: input.serialPath === undefined ? undefined : input.serialPath,
        label: input.label ?? undefined,
        labelAr: input.labelAr === undefined ? undefined : input.labelAr,
        overrides: input.overrides === undefined || input.overrides === null ? undefined : input.overrides,
        isActive: input.isActive === undefined || input.isActive === null ? undefined : input.isActive,
        note: input.note === undefined ? undefined : input.note,
        noteAr: input.noteAr === undefined ? undefined : input.noteAr,
      }),
    );
  }

  /** The test-ack stamp — the panel's client-side test action (the W-200
   * service) reports its typed ack; the register keeps the evidence
   * trail (lastTestedAt + lastTestResult, verbatim to 200 chars). */
  @Post(":id/test-result")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.hardware")
  async recordTestResult(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = testResultSchema.parse(body);
    return envelope(
      await this.profiles.recordTestResult(identity.userId, UUID.parse(id), input.result),
    );
  }
}
