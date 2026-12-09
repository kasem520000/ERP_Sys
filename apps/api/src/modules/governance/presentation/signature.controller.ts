import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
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
import { SignatureService } from "../application/signature-service";

/**
 * PHASE-058 (W-145 — T-13, CR-28/UX-19+PP-28, dated 2026-12-09): the
 * e-signature register's session-plane routes — the governance board's
 * own family (`/governance/signatures`, the signature flow's backend):
 *
 * - GET  /api/v1/governance/signatures — the register read (the
 *   status + doc filters);
 * - GET  /api/v1/governance/signatures/:id — the request read + THE
 *   APPEND-ONLY EVIDENCE LEDGER (the full event trail with the
 *   hash_verified flags);
 * - POST /api/v1/governance/signatures — the request create (the
 *   document hash anchor + the derived signer resolution + the SENT
 *   evidence event);
 * - POST /api/v1/governance/signatures/:id/viewed — THE VIEWED HOP (the
 *   hash re-verification at every event);
 * - POST /api/v1/governance/signatures/:id/sign — THE SIGNATURE (the
 *   re-verification + the signing-authority record + the completed_at
 *   stamp);
 * - POST /api/v1/governance/signatures/:id/decline — THE DECLINED
 *   TERMINAL (the honest refusal);
 * - GET  /api/v1/governance/signatures/:id/verify — THE VISIBLE
 *   VERIFICATION READ (the honest banner's backend — the stored hash vs
 *   the current hash, no state change).
 *
 * THE HONEST WORDING (binding on every surface): audit-grade
 * e-signature — hash + evidence trail is the deliverable — NEVER a
 * licensed trust-service signature.
 *
 * Every route is permission-guarded (`governance.signatures` — the
 * 0187-seeded key, matrix §3.34) and feature-gated (`governance.suite`).
 */

const createSchema = z.object({
  docType: z.enum(["DOCUMENT", "REPORT_SNAPSHOT"]),
  docRef: z.string().uuid(),
  docLabel: z.string().max(300).nullable().optional(),
  documentHash: z.string().regex(/^[a-f0-9]{64}$/),
  signerType: z.enum(["USER", "PARTNER_CONTACT"]),
  signerUserId: z.string().uuid().nullable().optional(),
  signerPartnerContactId: z.string().uuid().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  notes: z.string().max(4_000).nullable().optional(),
});

const evidenceSchema = z.object({
  ip: z.string().regex(/^[0-9a-fA-F.:]{3,45}$/).nullable().optional(),
  userAgent: z.string().max(500).nullable().optional(),
  currentHash: z.string().regex(/^[a-f0-9]{64}$/),
  note: z.string().max(4_000).nullable().optional(),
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

@Controller("api/v1/governance/signatures")
export class SignatureController {
  constructor(@Inject(SignatureService) private readonly signatures: SignatureService) {}

  @Get()
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.signatures")
  async list(
    @Req() request: Request,
    @Query("status") status?: string,
    @Query("docType") docType?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.signatures.list(identity.activeTenantId, {
        status:
          status === undefined
            ? undefined
            : z
                .enum(["SENT", "VIEWED", "SIGNED", "DECLINED", "EXPIRED", "INVALIDATED"])
                .parse(status),
        docType:
          docType === undefined ? undefined : z.enum(["DOCUMENT", "REPORT_SNAPSHOT"]).parse(docType),
      }),
    );
  }

  @Get(":id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.signatures")
  async get(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(await this.signatures.get(identity.activeTenantId, UUID.parse(id)));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.signatures")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createSchema.parse(body);
    const row = await this.signatures.create(identity.userId, identity.activeTenantId, {
      docType: input.docType,
      docRef: input.docRef,
      docLabel: input.docLabel ?? null,
      documentHash: input.documentHash,
      signerType: input.signerType,
      signerUserId: input.signerUserId ?? null,
      signerPartnerContactId: input.signerPartnerContactId ?? null,
      expiresAt: input.expiresAt ?? null,
      notes: input.notes ?? null,
    });
    return envelope(row);
  }

  @Post(":id/viewed")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.signatures")
  async markViewed(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = evidenceSchema.parse(body);
    return envelope(
      await this.signatures.markViewed(identity.activeTenantId, UUID.parse(id), {
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
        currentHash: input.currentHash,
        note: input.note ?? null,
      }),
    );
  }

  @Post(":id/sign")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.signatures")
  async sign(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = evidenceSchema.parse(body);
    return envelope(
      await this.signatures.sign(identity.activeTenantId, UUID.parse(id), {
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
        currentHash: input.currentHash,
        note: input.note ?? null,
      }),
    );
  }

  @Post(":id/decline")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.signatures")
  async decline(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = evidenceSchema.parse(body);
    return envelope(
      await this.signatures.decline(identity.activeTenantId, UUID.parse(id), {
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
        currentHash: input.currentHash,
        note: input.note ?? null,
      }),
    );
  }

  @Get(":id/verify")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.signatures")
  async verify(
    @Req() request: Request,
    @Param("id") id: string,
    @Query("currentHash") currentHash?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const hash = z.string().regex(/^[a-f0-9]{64}$/).parse(currentHash);
    return envelope(
      await this.signatures.verify(identity.activeTenantId, UUID.parse(id), hash),
    );
  }
}
