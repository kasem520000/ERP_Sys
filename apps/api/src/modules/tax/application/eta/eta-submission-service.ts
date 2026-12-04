import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { createHash } from "node:crypto";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../../infra/db/client";
import { requireTenantContext } from "../../../../infra/db/tenant-context";
import { AuditService } from "../../../audit/api/audit";
import { FilesService } from "../../../files/application/files.service";
import { registerArtifactFile } from "../../submissions/artifact-files";
import { sealArtifact } from "../../submissions/secret-artifact";
import { findSalesInvoiceById } from "../../../sales/infrastructure/sales.store";
import { findTaxRegistrationByCountry } from "../../infrastructure/tax.store";
import { findPartnerById } from "../../../partners/infrastructure/partners.store";
import { ownTenantName } from "../../../../infra/settings/setting-reader";
import type { SubmissionOutcome } from "../../domain/adapter-port";
import { EtaRegimeUnverifiedError, EtaSubmissionStateError } from "../../domain/eta/eta-errors";
import { EtaSubmissionClient, ETA2_UNMET_GATE_ITEMS } from "./eta-client";

/**
 * PHASE-054 (W-78 — T-13, X-09/D-15): THE EGYPT ETA SUBMISSION PIPELINE —
 * the 0150 `eta_submissions` register's write path, the MIRROR of the
 * W-77 ZATCA-2 pipeline shape (the provider-swap law: the same pipeline —
 * status ladder, retry chain, one-live law, re-drive law, race
 * hardening — over the mirror register; activation is a CONSTRUCTOR
 * SWAP at the client's transport seam, never a rework):
 *
 * - THE STATUS PIPELINE: SUBMITTED → ACCEPTED (the register's single
 *   acceptance channel — the 0150 mirror has NO clearance/reporting
 *   split: the e-invoice vs e-receipt scope question is DR-003's own
 *   DEFERRED record, and this pipeline never guesses a channel) with
 *   the structured rejection triage (the authority's reason codes
 *   surfaced for user action) — a REJECTED row is TERMINAL for its
 *   row; a resubmission after fixing the document is a NEW row chained
 *   via retry_of (history append-only, the 023 state-machine law).
 *
 * - THE GATE LAW (DR-003 standing): the live submission rides the
 *   gated client — while the regime stays unverified the typed
 *   UNVERIFIED refusal (naming the unmet gate items GATE-1…GATE-4)
 *   fires BEFORE anything persists: no row, no artifact (zero
 *   residue); the pipeline's own state floors (the document · the
 *   retry chain) refuse typed independently of the gate.
 *
 * - THE DOCUMENT FLOOR (the mirror's own honest subset — NO ETA wire
 *   format exists, so none is fabricated): only a POSTED invoice with
 *   an issued number, and the tenant's EG VAT registration must
 *   resolve REGISTERED (an authority-bound document never carries a
 *   guessed identification — the BR-060 honesty). The stored artifact
 *   is the ADAPTER-NEUTRAL submission document — the invoice's own
 *   read-model facts (totals, the posting's own INV-012 tax summary,
 *   the seller/buyer registers' own facts) as canonical JSON, SEALED
 *   through the artifact envelope at rest; the wire format is the
 *   TRANSPORT's own concern under the gate (NO-FABRICATION §4 — the
 *   e-invoice/e-receipt split stays DR-003's to decide by record).
 *
 * - THE HARDENED ONE-LIVE + RE-DRIVE LAWS (the 0150 floors' own face):
 *   ONE LIVE submission per source document (the partial unique over
 *   SUBMITTED/ACCEPTED — the concurrent-submission race loser refused
 *   typed) + a FAILED row is RE-DRIVEN on the SAME row (the stored
 *   artifact retransmitted — never a second row for the document).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("eta submission access requires an ambient tenant scope");
  }
  return context.tx;
}

/** 23505 = unique_violation; unwraps driver causes (the bridge
 * precedent) — the concurrent-submission hardening's race arm. */
function isUniqueViolation(error: unknown): boolean {
  let candidate: unknown = error;
  for (let depth = 0; depth < 4 && candidate !== null && candidate !== undefined; depth += 1) {
    if (typeof candidate === "object" && (candidate as { code?: string }).code === "23505") {
      return true;
    }
    candidate = (candidate as { cause?: unknown }).cause;
  }
  return false;
}

export interface EtaSubmissionRow {
  readonly id: string;
  readonly submissionNo: string;
  readonly sourceType: string;
  readonly sourceId: string;
  readonly invoiceNo: string;
  readonly documentDigest: string;
  readonly documentArtifactUri: string;
  readonly authorityUuid: string | null;
  readonly status: "SUBMITTED" | "ACCEPTED" | "REJECTED" | "FAILED";
  readonly acceptedAt: string | null;
  readonly rejection: {
    readonly codes: readonly string[];
    readonly note: string;
    readonly receivedAt: string;
  } | null;
  readonly responseBag: Record<string, unknown>;
  readonly retryOfSubmissionId: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdAt: string;
  readonly version: number;
}

const SUBMISSION_COLUMNS = sql`id, submission_no AS "submissionNo", source_type AS "sourceType",
  source_id AS "sourceId", invoice_no AS "invoiceNo", document_digest AS "documentDigest",
  document_artifact_uri AS "documentArtifactUri", authority_uuid AS "authorityUuid", status,
  accepted_at::text AS "acceptedAt", rejection, response_bag AS "responseBag",
  retry_of_submission_id AS "retryOfSubmissionId", description, description_ar AS "descriptionAr",
  created_at::text AS "createdAt", version`;

const SOURCE_TYPE = "sales_invoice";

/**
 * THE ADAPTER-NEUTRAL SUBMISSION DOCUMENT (the mirror's own honest
 * artifact — NO ETA wire format is fabricated): the invoice's own
 * read-model facts + the posting's own INV-012 tax summary + the
 * seller/buyer registers' own facts, canonical JSON (fixed key order).
 * The transport owns the wire format under the gate (NO-FABRICATION).
 */
export interface EtaSubmissionDocument {
  readonly invoiceId: string;
  readonly invoiceNo: string;
  readonly postedAt: string;
  readonly currencyCode: string;
  readonly totals: {
    readonly net: string;
    readonly tax: string;
    readonly gross: string;
  };
  readonly taxSummary: Readonly<Record<string, unknown>> | null;
  readonly seller: {
    readonly name: string;
    readonly vatRegistrationNumber: string;
  };
  readonly buyer: {
    readonly name: string;
    readonly taxNumber: string | null;
  };
}

@Injectable()
export class EtaSubmissionService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(EtaSubmissionClient) private readonly client: EtaSubmissionClient,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  /**
   * THE SUBMISSION ACT: the document's own floors (the POSTED invoice +
   * the EG registration) → THE GATE (the client's UNVERIFIED refusal —
   * zero residue) → the ADAPTER-NEUTRAL artifact (canonical JSON,
   * SEALED at rest) → the row (SUBMITTED — the one-live + race floors)
   * → the client call → the outcome mapping (ACCEPTED · REJECTED with
   * the structured triage · FAILED — re-drivable on the SAME row).
   */
  async submit(input: {
    invoiceId: string;
    retryOf?: string | null;
    actorId: string | null;
  }): Promise<EtaSubmissionRow> {
    // THE RETRY CHAIN FLOOR: only a REJECTED row chains a resubmission
    // (a live row never re-submits; a FAILED row is re-driven on its own
    // row — this call, not a new one).
    if (input.retryOf !== undefined && input.retryOf !== null && input.retryOf !== "") {
      const parent = await this.findInternal(input.retryOf);
      if (parent.status !== "REJECTED") {
        throw new EtaSubmissionStateError(
          `submission ${input.retryOf} is ${parent.status} — only a REJECTED row chains a resubmission via retry_of (fix the document, submit the new invoice chained to the rejection; history append-only)`,
          { retryOf: input.retryOf, status: parent.status },
        );
      }
    }
    // THE DOCUMENT FLOOR: the POSTED invoice + the tenant's EG VAT
    // registration (an authority-bound document never carries a guessed
    // identification — the BR-060 honesty, the W-75 seam's own law).
    const document = await this.assembleDocument(input.invoiceId);
    // THE GATE (W-78's client): the explicit UNVERIFIED refusal naming
    // the unmet gate items — BEFORE anything persists (zero residue: no
    // row, no artifact).
    this.assertGate();
    // THE EXISTING-ROW FLOORS (the one-live + re-drive laws): a live
    // row refuses; a REJECTED row points at the resubmission chain; a
    // FAILED row is RE-DRIVEN on the SAME row.
    const live = await this.findBySource(document.invoiceId, ["SUBMITTED", "ACCEPTED"]);
    if (live !== undefined) {
      throw new EtaSubmissionStateError(
        `a ${live.status} submission (${live.submissionNo}) already stands for invoice ${document.invoiceNo} — ONE LIVE submission per document (the 0150 one-live law); an accepted document never resubmits`,
        { submissionNo: live.submissionNo, status: live.status, invoiceId: document.invoiceId },
      );
    }
    const rejected = await this.findBySource(document.invoiceId, ["REJECTED"]);
    if (rejected !== undefined) {
      throw new EtaSubmissionStateError(
        `submission ${rejected.submissionNo} for invoice ${document.invoiceNo} was REJECTED (${rejected.rejection?.codes.join(", ") ?? "codes unrecorded"}) — fix the document and submit the new invoice chained via retryOf=${rejected.id} (history append-only; the rejected row is terminal for its row)`,
        { submissionNo: rejected.submissionNo, retryOf: rejected.id, invoiceId: document.invoiceId },
      );
    }
    const failed = await this.findBySource(document.invoiceId, ["FAILED"]);
    if (failed !== undefined) {
      return this.redriveInternal(failed.id, input.actorId);
    }
    // THE ADAPTER-NEUTRAL ARTIFACT: the canonical JSON document SEALED
    // through the artifact envelope, stored under the tenant prefix.
    const submissionId = generateUuidV7();
    const canonicalJson = canonicalSubmissionJson(document);
    const artifactUri = await registerArtifactFile(this.files, {
      tenantId: requireTenantContext().tenantId,
      ownerType: "EINVOICE_PAYLOAD",
      ownerId: submissionId,
      filename: `eta-${document.invoiceNo}.submission-document.sealed`,
      body: sealArtifact(Buffer.from(canonicalJson, "utf8")),
    });
    const submissionNo = `ESUB-${document.invoiceNo}`;
    if (!/^[A-Za-z0-9_.:/-]{1,60}$/.test(submissionNo)) {
      throw new EtaSubmissionStateError(
        `the derived submission number ${submissionNo} violates the 0150 ck_eta_submissions_no_shape floor (^[A-Za-z0-9_.:/-]{1,60}$) — the invoice's own numbering must stay within the register's shape`,
        { submissionNo },
      );
    }
    const documentDigest = createHash("sha256")
      .update(Buffer.from(canonicalJson, "utf8"))
      .digest("hex");
    // THE ROW (SUBMITTED) — the one-live race floor is the 0150
    // partial unique; the 23505 is mapped to the typed one-live refusal
    // (the bridge precedent's unwrapping).
    try {
      await tenantTx().execute(sql`
        INSERT INTO eta_submissions (id, tenant_id, created_by, submission_no, source_type,
          source_id, invoice_no, document_digest, document_artifact_uri, status,
          response_bag, retry_of_submission_id)
        VALUES (${submissionId}, erp.current_tenant_id(), ${input.actorId}, ${submissionNo},
          ${SOURCE_TYPE}, ${document.invoiceId}, ${document.invoiceNo},
          ${documentDigest}, ${artifactUri}, 'SUBMITTED', '{}'::jsonb,
          ${input.retryOf ?? null})
      `);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new EtaSubmissionStateError(
          `a concurrent submission landed first for invoice ${document.invoiceNo} — ONE LIVE submission per document (the 0150 hardened floor; the race loser refuses typed, never a double acceptance)`,
          { invoiceId: document.invoiceId },
        );
      }
      throw error;
    }
    await this.audit.record({
      action: "tax.eta_submission_created",
      entityType: "eta_submission",
      entityId: submissionId,
      actorId: input.actorId ?? undefined,
      after: {
        submissionNo,
        status: "SUBMITTED",
        invoiceNo: document.invoiceNo,
        documentDigest,
      },
    });
    return this.driveOutcome(submissionId, input.actorId);
  }

  /** FIND (the A7 not-found: unknown == foreign, typed identically). */
  async find(id: string): Promise<EtaSubmissionRow> {
    return this.findInternal(id);
  }

  async list(filter: { status?: string } = {}): Promise<EtaSubmissionRow[]> {
    const rows = await tenantTx().execute(sql`
      SELECT ${SUBMISSION_COLUMNS} FROM eta_submissions
      WHERE (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
      ORDER BY created_at DESC LIMIT 200
    `);
    return rows.rows as unknown as EtaSubmissionRow[];
  }

  // -- internals -------------------------------------------------------------------

  /** THE GATE (the client's own state — never a guess). */
  private assertGate(): void {
    if (this.client.regimeVerified !== true) {
      throw new EtaRegimeUnverifiedError({
        unmetGateItems: ETA2_UNMET_GATE_ITEMS,
      });
    }
  }

  /**
   * THE DOCUMENT ASSEMBLY (the mirror's own honest subset): the POSTED
   * invoice's own read-model facts + the posting's INV-012 tax summary
   * + the seller's EG VAT registration + the buyer register's own
   * facts. NO ETA wire format is encoded — the artifact is the
   * adapter-neutral submission document (the transport's input, never
   * a claimed wire shape).
   */
  private async assembleDocument(invoiceId: string): Promise<EtaSubmissionDocument> {
    const invoice = await findSalesInvoiceById(invoiceId);
    if (invoice === undefined) {
      throw new EtaSubmissionStateError(
        `invoice ${invoiceId} does not exist in this tenant (A7: unknown == foreign)`,
        { invoiceId },
      );
    }
    if (invoice.status !== "POSTED" || invoice.invoiceNo === null || invoice.postedAt === null) {
      throw new EtaSubmissionStateError(
        `invoice ${invoiceId} is ${invoice.status} — only a POSTED invoice with an issued number submits to the authority (the document floor: the authority sees issued documents only)`,
        { invoiceId, status: invoice.status },
      );
    }
    const registration = await findTaxRegistrationByCountry("EG");
    if (
      registration === undefined ||
      registration.status !== "REGISTERED" ||
      registration.registrationNumber === null
    ) {
      throw new EtaSubmissionStateError(
        "the tenant's EG VAT registration is missing or not REGISTERED — an authority-bound submission document never carries a guessed identification (the BR-060 honesty)",
        { seller: "EG", registrationStatus: registration?.status ?? "MISSING" },
      );
    }
    const tenantName = await ownTenantName();
    const buyer = await findPartnerById(invoice.customerId);
    if (buyer === undefined) {
      throw new EtaSubmissionStateError(
        `the invoice's customer ${invoice.customerId} does not exist in the register (data corruption — the FK makes this unreachable)`,
        { invoiceId, customerId: invoice.customerId },
      );
    }
    return {
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      postedAt: invoice.postedAt,
      currencyCode: invoice.currencyCode,
      totals: {
        net: invoice.totalNet,
        tax: invoice.totalTax,
        gross: invoice.totalGross,
      },
      taxSummary: invoice.taxSummary,
      seller: {
        name: tenantName.nameAr?.trim() || tenantName.name,
        vatRegistrationNumber: registration.registrationNumber,
      },
      buyer: {
        name: buyer.nameAr?.trim() || buyer.name,
        taxNumber: buyer.taxNumber ?? null,
      },
    };
  }

  private async findInternal(id: string): Promise<EtaSubmissionRow> {
    const rows = await tenantTx().execute(sql`
      SELECT ${SUBMISSION_COLUMNS} FROM eta_submissions WHERE id = ${id} LIMIT 1
    `);
    const row = (rows.rows as unknown as EtaSubmissionRow[])[0];
    if (row === undefined) {
      throw new EtaSubmissionStateError(
        `submission ${id} does not exist in this tenant (A7: unknown == foreign)`,
        { id },
      );
    }
    return row;
  }

  private async findBySource(
    sourceId: string,
    statuses: readonly string[],
  ): Promise<EtaSubmissionRow | undefined> {
    const statusList = sql.join(
      statuses.map((status) => sql`${status}`),
      sql`, `,
    );
    const rows = await tenantTx().execute(sql`
      SELECT ${SUBMISSION_COLUMNS} FROM eta_submissions
      WHERE source_type = ${SOURCE_TYPE} AND source_id = ${sourceId}
        AND status IN (${statusList})
      ORDER BY created_at DESC LIMIT 1
    `);
    return (rows.rows as unknown as EtaSubmissionRow[])[0];
  }

  /**
   * THE RE-DRIVE (the one-live law's own completion): a FAILED row is
   * re-attempted on the SAME row — the STORED artifact retransmitted,
   * never a second row for the document. The gate is re-checked (the
   * regime's state is the gate's own fact).
   */
  private async redriveInternal(
    submissionId: string,
    actorId: string | null,
  ): Promise<EtaSubmissionRow> {
    this.assertGate();
    await tenantTx().execute(sql`
      UPDATE eta_submissions
      SET status = 'SUBMITTED', response_bag = '{}'::jsonb, updated_at = now(),
          version = version + 1, updated_by = ${actorId}
      WHERE id = ${submissionId} AND status = 'FAILED'
    `);
    await this.audit.record({
      action: "tax.eta_submission_redriven",
      entityType: "eta_submission",
      entityId: submissionId,
      actorId: actorId ?? undefined,
      before: { status: "FAILED" },
      after: {
        status: "SUBMITTED",
        note: "the stored artifact retransmitted — never a second row for the document",
      },
    });
    return this.driveOutcome(submissionId, actorId);
  }

  /**
   * THE OUTCOME MAPPING: ACCEPTED → the register's single acceptance
   * channel (accepted_at + the authority UUID) · REJECTED → the
   * structured rejection triage (the codes surfaced for user action) ·
   * FAILED → the transport-failure bag (re-drivable on the SAME row).
   */
  private async driveOutcome(
    submissionId: string,
    actorId: string | null,
  ): Promise<EtaSubmissionRow> {
    const row = await this.findInternal(submissionId);
    const outcome: SubmissionOutcome = await this.client.submit({
      countryCode: "EG",
      sourceType: SOURCE_TYPE,
      sourceId: row.sourceId,
      document: {
        invoiceNo: row.invoiceNo,
        documentDigest: row.documentDigest,
        submissionNo: row.submissionNo,
      },
    });
    const at = new Date().toISOString();
    const responseBag: Record<string, unknown> = {
      status: outcome.status,
      authorityReference: outcome.authorityReference,
      error: outcome.error,
      at,
    };
    if (outcome.status === "ACCEPTED") {
      await tenantTx().execute(sql`
        UPDATE eta_submissions
        SET status = 'ACCEPTED', authority_uuid = ${outcome.authorityReference},
            accepted_at = now(),
            response_bag = ${JSON.stringify(responseBag)}::jsonb,
            updated_at = now(), version = version + 1, updated_by = ${actorId}
        WHERE id = ${submissionId} AND status = 'SUBMITTED'
      `);
      await this.audit.record({
        action: "tax.eta_submission_accepted",
        entityType: "eta_submission",
        entityId: submissionId,
        actorId: actorId ?? undefined,
        before: { status: "SUBMITTED" },
        after: { status: "ACCEPTED", authorityUuid: outcome.authorityReference },
      });
      return this.findInternal(submissionId);
    }
    if (outcome.status === "REJECTED") {
      const error = outcome.error as
        | { code?: string; reasonCodes?: readonly string[]; note?: string }
        | null;
      const rejection = {
        codes: error?.reasonCodes ?? [String(error?.code ?? "AUTHORITY_REJECTED")],
        note: String(
          error?.note ?? "the authority rejected the document (user action required)",
        ),
        receivedAt: at,
      };
      await tenantTx().execute(sql`
        UPDATE eta_submissions
        SET status = 'REJECTED', rejection = ${JSON.stringify(rejection)}::jsonb,
            response_bag = ${JSON.stringify(responseBag)}::jsonb,
            updated_at = now(), version = version + 1, updated_by = ${actorId}
        WHERE id = ${submissionId} AND status = 'SUBMITTED'
      `);
      await this.audit.record({
        action: "tax.eta_submission_rejected",
        entityType: "eta_submission",
        entityId: submissionId,
        actorId: actorId ?? undefined,
        before: { status: "SUBMITTED" },
        after: { status: "REJECTED", codes: rejection.codes },
      });
      return this.findInternal(submissionId);
    }
    // FAILED (the transport-failure class — the fake authority's
    // timeout/poison scripts) + any non-terminal port shape: the
    // honest transport-failure bag; the row is re-drivable on the
    // SAME row (the stored artifact stands).
    await tenantTx().execute(sql`
      UPDATE eta_submissions
      SET status = 'FAILED', response_bag = ${JSON.stringify(responseBag)}::jsonb,
          updated_at = now(), version = version + 1, updated_by = ${actorId}
      WHERE id = ${submissionId} AND status = 'SUBMITTED'
    `);
    await this.audit.record({
      action: "tax.eta_submission_failed",
      entityType: "eta_submission",
      entityId: submissionId,
      actorId: actorId ?? undefined,
      before: { status: "SUBMITTED" },
      after: { status: "FAILED", error: outcome.error },
    });
    return this.findInternal(submissionId);
  }
}

/**
 * THE CANONICAL ENCODING (the digest's own input): the adapter-neutral
 * submission document as JSON with a FIXED key order — the same
 * document always digests identically (the artifact's determinism
 * floor, the W-75 UBL law's mirror for the neutral shape).
 */
export function canonicalSubmissionJson(document: EtaSubmissionDocument): string {
  return JSON.stringify(
    {
      kind: "erp.eta-submission-document.v1",
      authoritative: false,
      invoice: {
        invoiceId: document.invoiceId,
        invoiceNo: document.invoiceNo,
        postedAt: document.postedAt,
        currencyCode: document.currencyCode,
        totals: document.totals,
        taxSummary: document.taxSummary,
      },
      seller: document.seller,
      buyer: document.buyer,
    },
    null,
    2,
  );
}
