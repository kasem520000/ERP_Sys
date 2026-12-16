/**
 * PHASE-064 (W-253 — T-06): THE OCR ROUTES — the upload path + the
 * review-queue family (the phase doc §2 item 2 + acceptance #5):
 *
 * - POST /api/v1/ai/ocr/ingest — the upload path (a photo/PDF in, the
 *   staged suggestion + the extraction + the partner-match PROPOSAL
 *   out — never a write; the typed AI refusals surface through the
 *   error filter's AI family).
 * - GET  /api/v1/ai/ocr/queue?status=&type= — the review board's list.
 * - GET  /api/v1/ai/ocr/suggestions/:id — one staged suggestion (the
 *   review drawer's own read).
 * - POST /api/v1/ai/ocr/suggestions/:id/confirm — THE HUMAN
 *   CONFIRMATION GATE: the user's edits over the staged extraction →
 *   the AP DRAFT through the EXISTING SupplierInvoiceService under
 *   the confirming user's identity (INV-045 clauses (1)+(2) — a
 *   DRAFT, never auto-posted).
 * - POST /api/v1/ai/ocr/suggestions/:id/discard — {reason?}.
 * - POST /api/v1/ai/ocr/suggestions/:id/reject — {reason?}.
 *
 * THE TRIPLE GATE (the W-252 copilot precedent): the feature flag
 * `ai.ocr` (the W-248-registered closed-catalog flag, default OFF) +
 * the permission `ai.ocr.use` (the 0234-seeded surface key) + the
 * opt-in/cap pre-call gate inside the service (the typed refusals).
 * The confirm's OWN floor is the human principal: the draft's actorId
 * is the confirming user, never an AI identity (INV-045 clause (2)).
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { OcrService } from "../application/ocr-service";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date (YYYY-MM-DD)");
const QTY = z.string().regex(/^\d+(\.\d{1,6})?$/, "positive decimal (≤ 6dp)");
const PRICE = z.string().regex(/^\d+(\.\d{1,6})?$/, "non-negative decimal (≤ 6dp)");

/** The upload bound: a photographed/PDF supplier invoice as base64
 * (≤ ~11 MB decoded at the 15,000,000-char floor — the W-253 law). */
const ingestSchema = z.object({
  mimeType: z.enum(["image/png", "image/jpeg", "application/pdf"]),
  dataBase64: z.string().min(1).max(15_000_000),
});

/** The confirm's edits: the full reviewed draft shape (the branch +
 * the supplier are the user's OWN inputs — the extraction proposes,
 * the user disposes; the accountIds complete what the extraction
 * cannot know). A line without an accountId rides the existing
 * create() validation (its own honest refusal — the single validation
 * authority law). */
const confirmEditsSchema = z.object({
  branchId: UUID,
  supplierId: UUID,
  invoiceNo: z.string().min(1).max(60).optional(),
  invoiceDate: ISO_DATE.optional(),
  dueDate: ISO_DATE.nullable().optional(),
  currencyCode: z.string().length(3).optional(),
  exchangeRate: z
    .string()
    .regex(/^\d+(\.\d{1,8})?$/, "positive rate")
    .nullable()
    .optional(),
  lines: z
    .array(
      z.object({
        description: z.string().min(1).max(300),
        qty: QTY,
        unitPrice: PRICE,
        accountId: UUID.optional(),
      }),
    )
    .min(1)
    .max(200)
    .optional(),
});

const confirmSchema = z.object({ edits: confirmEditsSchema });

const reasonSchema = z.object({
  reason: z.string().min(1).max(500).optional(),
});

const QUEUE_STATUSES = new Set(["pending", "accepted", "rejected", "dismissed"]);

@Controller("api/v1/ai")
export class OcrController {
  constructor(private readonly ocr: OcrService) {}

  @Post("ocr/ingest")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.ocr")
  @RequirePermissions("ai.ocr.use")
  async ingest(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = ingestSchema.parse(body);
    return envelope(
      await this.ocr.ingest({
        actorUserId: identity.userId,
        mimeType: input.mimeType,
        dataBase64: input.dataBase64,
        source: "inline",
      }),
    );
  }

  @Get("ocr/queue")
  @RequireFeature("ai.ocr")
  @RequirePermissions("ai.ocr.use")
  async queue(
    @Req() request: Request,
    @Query("status") status?: string,
    @Query("type") type?: string,
  ) {
    requireTenantIdentity(request);
    const filter =
      status !== undefined && QUEUE_STATUSES.has(status)
        ? { status, type }
        : { status: undefined, type };
    return envelope(await this.ocr.queue(filter));
  }

  @Get("ocr/suggestions/:id")
  @RequireFeature("ai.ocr")
  @RequirePermissions("ai.ocr.use")
  async suggestion(@Req() request: Request, @Param("id") id: string) {
    requireTenantIdentity(request);
    return envelope(await this.ocr.suggestion(id));
  }

  @Post("ocr/suggestions/:id/confirm")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.ocr")
  @RequirePermissions("ai.ocr.use")
  async confirm(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = confirmSchema.parse(body);
    return envelope(
      await this.ocr.confirm({
        actorUserId: identity.userId,
        suggestionId: id,
        edits: input.edits,
      }),
    );
  }

  @Post("ocr/suggestions/:id/discard")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.ocr")
  @RequirePermissions("ai.ocr.use")
  async discard(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = reasonSchema.parse(body ?? {});
    await this.ocr.discard({
      actorUserId: identity.userId,
      suggestionId: id,
      reason: input.reason,
    });
    return envelope({ discarded: true });
  }

  @Post("ocr/suggestions/:id/reject")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.ocr")
  @RequirePermissions("ai.ocr.use")
  async reject(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = reasonSchema.parse(body ?? {});
    await this.ocr.rejectSuggestion({
      actorUserId: identity.userId,
      suggestionId: id,
      reason: input.reason,
    });
    return envelope({ rejected: true });
  }
}
