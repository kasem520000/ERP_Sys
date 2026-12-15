import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, Post, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { effectivePermissions } from "../../identity/infrastructure/identity.store";
import { UnauthenticatedError } from "../../identity/api/identity";
import { envelope } from "../../../infra/http/envelope";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { FilesService } from "../../files/api/files";
import { RecordPlaneService } from "../application/record-plane-service";

/**
 * PHASE-062 (W-216 — T-08, D-08): THE RECORD PLANE — the per-record
 * collaboration surface over the registry's record types (partner · item ·
 * sales_invoice):
 *
 * - THE TIMELINE (FD-14): `GET /ux/records/:recordType/:recordId/timeline`
 *   — read-only over the DELIVERED audit_events register (zero
 *   audit-mechanism change). SESSION_ROUTES (the read gate is THE
 *   RECORD'S OWN view permission, enforced at the service seam — the
 *   generic surface never gets a blanket key).
 * - THE COMMENTS (FD-15/FD-16): the thread read (session + the record's
 *   gate) · the create (ux.comments.create) · the edit/delete (session +
 *   the service's author-or-moderate floor — a create-only author edits
 *   their OWN comment, the audit letter's own expectation).
 * - THE ATTACHMENTS (FD-17): the unified read (session + the record's
 *   gate — folders + the version chain + fresh signed download URLs
 *   through the files module's own seam) · the folder + supersede acts
 *   (ux.attachments.manage).
 */
@Controller("api/v1/ux/records")
export class RecordPlaneController {
  constructor(
    // PHASE-062 (W-226 — dated 2026-12-15, the DI-regression catch): the
    // EXPLICIT token. This was the app graph's ONLY constructor param that
    // relied on emitDecoratorMetadata's design:paramtypes — tsc compiles the
    // artifact with the metadata (main.ts/AppModule boot fine), but the DB
    // suite's transform (vitest 3.2.7 → vite 7.3.7's esbuild) emits none:
    // `NestFactory.create(AppModule)` died at `RecordPlaneController (?,
    // FilesService)` in every DB spec that boots the real module (15 parts
    // of the W-226 sweep, worker → ERR_IPC_CHANNEL_CLOSED, zero summary
    // lines). Restoring the metadata at the harness level is not possible:
    // vitest's own config layer rebuilds the esbuild options and discards
    // `tsconfigRaw` (verified in cli-api's dist source) — so the house law
    // everywhere else in the app applies here too: every DI site carries its
    // explicit @Inject token (the adjacent FilesService param's own shape).
    @Inject(RecordPlaneService) private readonly records: RecordPlaneService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  private async gate(request: Request) {
    const identity = identityOf(request);
    if (identity === undefined) {
      throw new UnauthenticatedError();
    }
    return {
      tenantId: identity.activeTenantId ?? "",
      actorId: identity.userId,
      permissions:
        identity.permissions ??
        (await effectivePermissions(identity.userId, identity.activeTenantId ?? "")),
    };
  }

  /**
   * PHASE-062 (W-219 — T-11, D-10): the ⌘K palette's DOCUMENT arm — the
   * tenant's file register searched by name (TB-12/UX-08: ⌘K finds
   * documents, not only partners and items). The existing
   * search-endpoint law: the file reads' OWN key (files.view) gates the
   * route; the owner axis rides the row (the palette maps the navigable
   * records — the R-08 central-DMS home's own surface).
   */
  @Get("documents/search")
  @RequirePermissions("files.view")
  async searchDocuments(@Req() request: Request, @Query("q") q: unknown) {
    const gate = await this.gate(request);
    return envelope(await this.records.searchDocuments(gate, typeof q === "string" ? q : ""));
  }

  @Get(":recordType/:recordId/timeline")
  @HttpCode(HttpStatus.OK)
  async timeline(
    @Req() request: Request,
    @Param("recordType") recordType: string,
    @Param("recordId") recordId: string,
  ) {
    const gate = await this.gate(request);
    return envelope(await this.records.timeline(gate, recordType, recordId));
  }

  @Get(":recordType/:recordId/comments")
  @HttpCode(HttpStatus.OK)
  async listComments(
    @Req() request: Request,
    @Param("recordType") recordType: string,
    @Param("recordId") recordId: string,
  ) {
    const gate = await this.gate(request);
    return envelope(await this.records.listComments(gate, recordType, recordId));
  }

  @Post(":recordType/:recordId/comments")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("ux.comments.create")
  async createComment(
    @Req() request: Request,
    @Param("recordType") recordType: string,
    @Param("recordId") recordId: string,
    @Body() body: unknown,
  ) {
    const gate = await this.gate(request);
    const input = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(await this.records.createComment(gate, recordType, recordId, { body: input.body }));
  }

  @Put(":recordType/:recordId/comments/:commentId")
  @HttpCode(HttpStatus.OK)
  async editComment(
    @Req() request: Request,
    @Param("recordType") recordType: string,
    @Param("recordId") recordId: string,
    @Param("commentId") commentId: string,
    @Body() body: unknown,
  ) {
    const gate = await this.gate(request);
    const input = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(
      await this.records.editComment(gate, recordType, recordId, commentId, { body: input.body }),
    );
  }

  @Delete(":recordType/:recordId/comments/:commentId")
  @HttpCode(HttpStatus.OK)
  async deleteComment(
    @Req() request: Request,
    @Param("recordType") recordType: string,
    @Param("recordId") recordId: string,
    @Param("commentId") commentId: string,
  ) {
    const gate = await this.gate(request);
    return envelope(await this.records.deleteComment(gate, recordType, recordId, commentId));
  }

  @Get(":recordType/:recordId/attachments")
  @HttpCode(HttpStatus.OK)
  async listAttachments(
    @Req() request: Request,
    @Param("recordType") recordType: string,
    @Param("recordId") recordId: string,
  ) {
    const gate = await this.gate(request);
    const tenantId = gate.tenantId;
    return envelope(
      await this.records.listAttachments(gate, recordType, recordId, async (storageKey) =>
        this.files.issueDownloadUrl(tenantId, storageKey),
      ),
    );
  }

  @Put(":recordType/:recordId/attachments/:attachmentId/folder")
  @RequirePermissions("ux.attachments.manage")
  @HttpCode(HttpStatus.OK)
  async setFolder(
    @Req() request: Request,
    @Param("recordType") recordType: string,
    @Param("recordId") recordId: string,
    @Param("attachmentId") attachmentId: string,
    @Body() body: unknown,
  ) {
    const gate = await this.gate(request);
    const input = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(
      await this.records.setAttachmentFolder(gate, recordType, recordId, attachmentId, input.folder),
    );
  }

  @Put(":recordType/:recordId/attachments/:attachmentId/supersede")
  @RequirePermissions("ux.attachments.manage")
  @HttpCode(HttpStatus.OK)
  async supersede(
    @Req() request: Request,
    @Param("recordType") recordType: string,
    @Param("recordId") recordId: string,
    @Param("attachmentId") attachmentId: string,
    @Body() body: unknown,
  ) {
    const gate = await this.gate(request);
    const input = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(
      await this.records.supersedeAttachment(
        gate,
        recordType,
        recordId,
        attachmentId,
        typeof input.supersededAttachmentId === "string" ? input.supersededAttachmentId : "",
      ),
    );
  }
}
