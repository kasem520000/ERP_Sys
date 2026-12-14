import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { effectivePermissions } from "../../identity/infrastructure/identity.store";
import { UnauthenticatedError } from "../../identity/api/identity";
import { envelope } from "../../../infra/http/envelope";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PrintStudioService, type UpsertLabelInput } from "../application/print-studio-service";

/**
 * PHASE-062 (W-218 — T-10, D-09): THE PRINT STUDIO — the document-design
 * plane's routes (CR-32 — FD-21…FD-29):
 *
 * - `GET  /api/v1/ux/print/templates` — SESSION: the tenant's designer
 *   rows (the doc surfaces apply them; every tenant member reads — the
 *   branding-read precedent).
 * - `PUT  /api/v1/ux/print/templates/:docType` — ux.print-templates.manage
 *   + the ux.print_studio flag (CR-36 f — a non-entitled tenant's write
 *   fails closed at the decorator).
 * - `GET  /api/v1/ux/print/events` — SESSION: the print register's scan
 *   (the RLS-scoped tenant history — the bulk-operations read precedent).
 * - `POST /api/v1/ux/print/events` — SESSION: the print act's own record
 *   (printed_by is the session's user, NEVER the body; a REPRINT without
 *   a reason refuses at the service — the FD-26 floor).
 * - `POST /api/v1/ux/print/payslip` — SESSION + the record's own view key
 *   at the service seam (payroll.employees.view — the W-216 record-read
 *   law): the payslip render — the SAME HTML the web preview prints and
 *   the PDF renders (ADR-0011); the optional `kind` records the act.
 * - `POST /api/v1/ux/print/payslip/batch` — SESSION + the same gate: the
 *   run's every-employee bundle (FD-25 — ONE print dialog) + the BATCH
 *   event.
 * - `POST /api/v1/ux/print/payslip/pdf` — SESSION + the same gate: the
 *   PDF export (FD-27) — the render engine over the same render; the
 *   bytes STREAM under the remittance-export precedent (envelope never
 *   wraps a binary body).
 * - `GET  /api/v1/ux/print/labels` — SESSION: the label register (the
 *   label print path picks templates).
 * - `PUT  /api/v1/ux/print/labels` — ux.labels.manage + the
 *   ux.print_studio flag: the label designer's upsert.
 * - `DELETE /api/v1/ux/print/labels/:id` — ux.labels.manage + the flag.
 */
@Controller("api/v1/ux/print")
export class PrintStudioController {
  constructor(private readonly studio: PrintStudioService) {}

  private async gate(request: Request) {
    const identity = identityOf(request);
    if (identity === undefined) {
      throw new UnauthenticatedError();
    }
    const tenantId = identity.activeTenantId ?? "";
    return {
      tenantId,
      actorId: identity.userId,
      permissions:
        identity.permissions ?? (await effectivePermissions(identity.userId, tenantId)),
    };
  }

  private async tenantId(request: Request): Promise<string> {
    const identity = identityOf(request);
    if (identity === undefined) {
      throw new UnauthenticatedError();
    }
    if (identity.activeTenantId === null) {
      throw new UnauthenticatedError();
    }
    return identity.activeTenantId;
  }

  @Get("templates")
  @HttpCode(HttpStatus.OK)
  async listTemplates(@Req() request: Request) {
    await this.tenantId(request);
    return envelope(await this.studio.listTemplates());
  }

  @Put("templates/:docType")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ux.print_studio")
  @RequirePermissions("ux.print-templates.manage")
  async upsertTemplate(
    @Req() request: Request,
    @Param("docType") docType: string,
    @Body() body: unknown,
  ) {
    const tenantId = await this.tenantId(request);
    const input =
      typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(await this.studio.upsertTemplate(tenantId, docType, input));
  }

  @Get("events")
  @HttpCode(HttpStatus.OK)
  async listEvents(
    @Req() request: Request,
    @Query("documentType") documentType: unknown,
    @Query("documentId") documentId: unknown,
  ) {
    await this.tenantId(request);
    return envelope(
      await this.studio.listEvents(
        typeof documentType === "string" && documentType !== "" ? documentType : undefined,
        typeof documentId === "string" && documentId !== "" ? documentId : undefined,
      ),
    );
  }

  @Post("events")
  @HttpCode(HttpStatus.CREATED)
  async recordEvent(@Req() request: Request, @Body() body: unknown) {
    const gate = await this.gate(request);
    const input =
      typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope({
      id: await this.studio.recordEvent(gate.tenantId, gate.actorId, input),
    });
  }

  @Post("payslip")
  @HttpCode(HttpStatus.OK)
  async payslipRender(@Req() request: Request, @Body() body: unknown) {
    const gate = await this.gate(request);
    const input = body as Record<string, unknown>;
    return envelope(await this.studio.payslipRender(gate, input));
  }

  @Post("payslip/batch")
  @HttpCode(HttpStatus.OK)
  async payslipBatch(@Req() request: Request, @Body() body: unknown) {
    const gate = await this.gate(request);
    const input = body as Record<string, unknown>;
    return envelope(await this.studio.payslipBatch(gate, input));
  }

  @Post("payslip/pdf")
  @HttpCode(HttpStatus.OK)
  async payslipPdf(@Req() request: Request, @Res() response: Response, @Body() body: unknown) {
    const gate = await this.gate(request);
    const input = body as Record<string, unknown>;
    const result = await this.studio.payslipPdf(gate, input);
    response.header("Content-Type", "application/pdf");
    response.header(
      "Content-Disposition",
      `attachment; filename="payslip-${encodeURIComponent(result.employeeCode)}.pdf"`,
    );
    response.status(200).send(result.pdf);
  }

  @Get("labels")
  @HttpCode(HttpStatus.OK)
  async listLabels(@Req() request: Request) {
    await this.tenantId(request);
    return envelope(await this.studio.listLabels());
  }

  @Put("labels")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ux.print_studio")
  @RequirePermissions("ux.labels.manage")
  async upsertLabel(@Req() request: Request, @Body() body: unknown) {
    await this.tenantId(request);
    const input = body as UpsertLabelInput;
    return envelope(await this.studio.upsertLabel(input));
  }

  @Delete("labels/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ux.print_studio")
  @RequirePermissions("ux.labels.manage")
  async deleteLabel(@Req() request: Request, @Param("id") id: string) {
    const tenantId = await this.tenantId(request);
    return envelope({ deleted: await this.studio.deleteLabel(tenantId, id) });
  }
}
