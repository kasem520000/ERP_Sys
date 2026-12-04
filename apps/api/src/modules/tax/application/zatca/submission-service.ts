import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { createHash } from "node:crypto";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../../infra/db/client";
import { requireTenantContext } from "../../../../infra/db/tenant-context";
import { AuditService } from "../../../audit/api/audit";
import { FilesService } from "../../../files/application/files.service";
import { registerArtifactFile } from "../../submissions/artifact-files";
import { sealArtifact, openArtifact } from "../../submissions/secret-artifact";
import { findSalesInvoiceById } from "../../../sales/infrastructure/sales.store";
import type { SubmissionOutcome } from "../../domain/adapter-port";
import {
  ZatcaRegimeUnverifiedError,
  ZatcaSubmissionStateError,
} from "../../domain/zatca/zatca-errors";
import { UblService } from "./ubl-service";
import { CsidService } from "./csid-service";
import { signUblDocument } from "./xades-signer";
import { ZatcaClearanceClient, ZATCA2_UNMET_GATE_ITEMS } from "./clearance-client";

/**
 * PHASE-054 (W-77 — T-12, X-08/D-14): THE ZATCA-2 CLEARANCE/REPORTING
 * PIPELINE — the 0150 `zatca_submissions` register's write path over
 * the W-74…W-76 artifacts:
 *
 * - THE STATUS PIPELINE: SUBMITTED → CLEARED (the B2B STANDARD
 *   clearance channel) · REPORTED (the B2C SIMPLIFIED reporting
 *   channel) with the structured rejection triage (the authority's
 *   reason codes surfaced for user action) — a REJECTED row is
 *   TERMINAL for its row; a resubmission after fixing the document is
 *   a NEW row chained via retry_of (history append-only, the 023
 *   state-machine law).
 *
 * - THE HARDENED PIH/ICV COUNTERS (the 0150 floors' own face): the
 *   Phase-1 chain's own stamps ride the row VERBATIM (the invoice's
 *   stamped ICV + PIH — never a parallel counter register); ONE LIVE
 *   submission per source document (the partial unique — the
 *   concurrent-submission hardening, the race loser refused typed) +
 *   the IDEMPOTENT submission key (one row per (source, counter) EVER
 *   — a FAILED row is RE-DRIVEN on the SAME row: the stored artifact
 *   retransmitted, the counter never consumed twice).
 *
 * - THE GATE LAW (W-77's client): the live call rides the
 *   regimeVerified-gated client — while the regime stays unverified
 *   the typed UNVERIFIED refusal (naming the unmet gate items) fires
 *   BEFORE anything persists: no row, no artifact, no counter consumed
 *   (zero residue); the pipeline's own state floors (the document ·
 *   the CSID enrollment — the flag AND the state, both required · the
 *   retry chain) refuse typed independently of the gate.
 *
 * - THE SECRETS FLOOR (the 0150 letter, W-76's own law): the CSID's
 *   private key is unsealed ONLY in-memory for the signing act — read
 *   back through the files module's own owner-scoped read, never a
 *   column, never a log.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("zatca submission access requires an ambient tenant scope");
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

/**
 * THE REGISTER'S CANONICAL PIH ENCODING (the 0150 hex-shape floor
 * `^[0-9a-fA-F]{64}$` vs the 037 chain's base64 digest): the SAME 32
 * digest bytes, re-encoded — the round-trip check guarantees the input
 * really was the chain's base64 (never a silent mangle); an empty PIH
 * (no predecessor — the reserve's COALESCE shape) maps to NULL.
 */
function pihToRegisterHex(stampPih: string): string | null {
  if (stampPih === "") {
    return null;
  }
  const bytes = Buffer.from(stampPih, "base64");
  if (bytes.length !== 32 || bytes.toString("base64") !== stampPih) {
    throw new ZatcaSubmissionStateError(
      `the invoice's previous-invoice hash ${stampPih} is not the Phase-1 chain's base64 digest — the register's canonical hex encoding never mangles a foreign shape (the 0150 ck_zatca_submissions_hash_shape floor)`,
      { previousInvoiceHash: stampPih },
    );
  }
  return bytes.toString("hex");
}

export interface ZatcaSubmissionRow {
  readonly id: string;
  readonly submissionNo: string;
  readonly sourceType: string;
  readonly sourceId: string;
  readonly invoiceNo: string;
  readonly certificateId: string;
  readonly invoiceCounter: number;
  readonly previousInvoiceHash: string | null;
  readonly ublDigest: string;
  readonly ublArtifactUri: string;
  readonly authorityUuid: string | null;
  readonly status: "SUBMITTED" | "CLEARED" | "REPORTED" | "REJECTED" | "FAILED";
  readonly clearedAt: string | null;
  readonly reportedAt: string | null;
  readonly rejection: {
    readonly codes: readonly string[];
    readonly note: string;
    readonly receivedAt: string;
  } | null;
  readonly warnings: Record<string, unknown> | null;
  readonly responseBag: Record<string, unknown>;
  readonly retryOfSubmissionId: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdAt: string;
  readonly version: number;
}

const SUBMISSION_COLUMNS = sql`id, submission_no AS "submissionNo", source_type AS "sourceType",
  source_id AS "sourceId", invoice_no AS "invoiceNo", certificate_id AS "certificateId",
  invoice_counter AS "invoiceCounter", previous_invoice_hash AS "previousInvoiceHash",
  ubl_digest AS "ublDigest", ubl_artifact_uri AS "ublArtifactUri",
  authority_uuid AS "authorityUuid", status, cleared_at::text AS "clearedAt",
  reported_at::text AS "reportedAt", rejection, warnings, response_bag AS "responseBag",
  retry_of_submission_id AS "retryOfSubmissionId", description, description_ar AS "descriptionAr",
  created_at::text AS "createdAt", version`;

const SOURCE_TYPE = "sales_invoice";

@Injectable()
export class ZatcaSubmissionService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ZatcaClearanceClient) private readonly client: ZatcaClearanceClient,
    @Inject(UblService) private readonly ubl: UblService,
    @Inject(CsidService) private readonly csid: CsidService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  /**
   * THE SUBMISSION ACT: the document's own floors (the W-75 assembly)
   * → THE GATE (the client's UNVERIFIED refusal — zero residue) → the
   * REAL artifacts (sign + seal + store) → the row (SUBMITTED — the
   * one-live + the idempotent-counter floors) → the client call → the
   * outcome mapping (CLEARED · REPORTED · REJECTED with the structured
   * triage · FAILED — re-drivable on the SAME row).
   */
  async submit(input: {
    invoiceId: string;
    environment?: "SIMULATION" | "PRODUCTION";
    retryOf?: string | null;
    actorId: string | null;
  }): Promise<ZatcaSubmissionRow> {
    const environment = input.environment ?? "SIMULATION";
    // THE RETRY CHAIN FLOOR: only a REJECTED row chains a resubmission
    // (a live row never re-submits; a FAILED row is re-driven on its own
    // row — this call, not a new one).
    if (input.retryOf !== undefined && input.retryOf !== null && input.retryOf !== "") {
      const parent = await this.findInternal(input.retryOf);
      if (parent.status !== "REJECTED") {
        throw new ZatcaSubmissionStateError(
          `submission ${input.retryOf} is ${parent.status} — only a REJECTED row chains a resubmission via retry_of (fix the document, submit the new invoice chained to the rejection; history append-only)`,
          { retryOf: input.retryOf, status: parent.status },
        );
      }
    }
    // THE CSID ENROLLMENT FLOOR (the flag AND the state, both required —
    // the phase doc §4's own letter): the pipeline reads the tenant's
    // ACTIVE certificate for the environment.
    const activeCert = await this.csid.findActive(environment);
    if (activeCert === undefined) {
      throw new ZatcaSubmissionStateError(
        `no ACTIVE CSID certificate stands for this tenant in the ${environment} environment — record + activate the portal-issued certificate first (the enrollment state gate: the pipeline never submits unauthenticated)`,
        { environment },
      );
    }
    // THE DOCUMENT FLOOR: the W-75 assembly's own typed family (the
    // POSTED + stamped + registered-seller + classification-channel
    // floors) — the pipeline consumes the pure generation.
    const document = await this.ubl.generateForInvoice(input.invoiceId);
    // THE GATE (W-77's client): the explicit UNVERIFIED refusal naming
    // the unmet gate items — BEFORE anything persists (zero residue: no
    // row, no artifact, no counter consumed).
    this.assertGate(document.mode);
    // THE EXISTING-ROW FLOORS (the hardened counters' code-side face):
    // a live row refuses (the one-live law); a REJECTED row points at
    // the resubmission chain; a FAILED row is RE-DRIVEN on the SAME row.
    const live = await this.findBySource(document.invoiceId, [
      "SUBMITTED",
      "CLEARED",
      "REPORTED",
    ]);
    if (live !== undefined) {
      throw new ZatcaSubmissionStateError(
        `a ${live.status} submission (${live.submissionNo}) already stands for invoice ${document.invoiceNo} — ONE LIVE submission per document (the 0150 one-live law); a cleared/reported document never resubmits`,
        { submissionNo: live.submissionNo, status: live.status, invoiceId: document.invoiceId },
      );
    }
    const rejected = await this.findBySource(document.invoiceId, ["REJECTED"]);
    if (rejected !== undefined) {
      throw new ZatcaSubmissionStateError(
        `submission ${rejected.submissionNo} for invoice ${document.invoiceNo} was REJECTED (${rejected.rejection?.codes.join(", ") ?? "codes unrecorded"}) — fix the document and submit the new invoice chained via retryOf=${rejected.id} (history append-only; the rejected row is terminal for its row)`,
        { submissionNo: rejected.submissionNo, retryOf: rejected.id, invoiceId: document.invoiceId },
      );
    }
    const failed = await this.findBySource(document.invoiceId, ["FAILED"]);
    if (failed !== undefined) {
      return this.redriveInternal(failed.id, environment, input.actorId);
    }
    // THE REAL ARTIFACTS: the CSID's sealed private key read back
    // through the files module's owner-scoped read (in-memory only),
    // the XAdES-EPES signature over the document's exact bytes, and
    // the SEALED signed artifact stored under the tenant prefix.
    const privateKeyPem = await this.readSealedPrivateKey(activeCert.id);
    const signed = signUblDocument({
      xml: document.xml,
      certificatePem: activeCert.certificatePem,
      privateKeyPem,
      signingInstant: new Date().toISOString(),
    });
    const submissionId = generateUuidV7();
    const artifactUri = await registerArtifactFile(this.files, {
      tenantId: requireTenantContext().tenantId,
      ownerType: "EINVOICE_PAYLOAD",
      ownerId: submissionId,
      filename: `zatca-${document.invoiceNo}-icv${String(document.stamp.icv)}.signed-ubl.sealed`,
      body: sealArtifact(Buffer.from(signed.signedXml, "utf8")),
    });
    const submissionNo = `ZSUB-${document.invoiceNo}-ICV${String(document.stamp.icv)}`;
    if (!/^[A-Za-z0-9_.:/-]{1,60}$/.test(submissionNo)) {
      throw new ZatcaSubmissionStateError(
        `the derived submission number ${submissionNo} violates the 0150 ck_zatca_submissions_no_shape floor (^[A-Za-z0-9_.:/-]{1,60}$) — the invoice's own numbering must stay within the register's shape`,
        { submissionNo },
      );
    }
    const ublDigest = createHash("sha256")
      .update(Buffer.from(signed.signedXml, "utf8"))
      .digest("hex");
    // THE REGISTER'S CANONICAL PIH (the 0150 hex floor): the chain's
    // base64 digest re-encoded — the same 32 bytes, the register's shape.
    const registerPih = pihToRegisterHex(document.stamp.previousInvoiceHash);
    // THE ROW (SUBMITTED) — the one-live + the idempotent-counter race
    // floors are the 0150 partial/total uniques; the 23505 is mapped to
    // the typed one-live refusal (the bridge precedent's unwrapping).
    try {
      await tenantTx().execute(sql`
        INSERT INTO zatca_submissions (id, tenant_id, created_by, submission_no, source_type,
          source_id, invoice_no, certificate_id, invoice_counter, previous_invoice_hash,
          ubl_digest, ubl_artifact_uri, status, response_bag, retry_of_submission_id)
        VALUES (${submissionId}, erp.current_tenant_id(), ${input.actorId}, ${submissionNo},
          ${SOURCE_TYPE}, ${document.invoiceId}, ${document.invoiceNo}, ${activeCert.id},
          ${document.stamp.icv}, ${registerPih},
          ${ublDigest}, ${artifactUri}, 'SUBMITTED', '{}'::jsonb,
          ${input.retryOf ?? null})
      `);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ZatcaSubmissionStateError(
          `a concurrent submission landed first for invoice ${document.invoiceNo} — ONE LIVE submission per document, one row per (document, counter) (the 0150 hardened floors; the race loser refuses typed, never a double clearance)`,
          { invoiceId: document.invoiceId, icv: document.stamp.icv },
        );
      }
      throw error;
    }
    await this.audit.record({
      action: "tax.zatca_submission_created",
      entityType: "zatca_submission",
      entityId: submissionId,
      actorId: input.actorId ?? undefined,
      after: {
        submissionNo,
        status: "SUBMITTED",
        mode: document.mode,
        invoiceNo: document.invoiceNo,
        invoiceCounter: document.stamp.icv,
        certificateSerial: activeCert.serialNo,
      },
    });
    return this.driveOutcome(
      submissionId,
      document.mode,
      environment,
      activeCert.serialNo,
      input.actorId,
    );
  }

  /** FIND (the A7 not-found: unknown == foreign, typed identically). */
  async find(id: string): Promise<ZatcaSubmissionRow> {
    return this.findInternal(id);
  }

  async list(filter: { status?: string } = {}): Promise<ZatcaSubmissionRow[]> {
    const rows = await tenantTx().execute(sql`
      SELECT ${SUBMISSION_COLUMNS} FROM zatca_submissions
      WHERE (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
      ORDER BY created_at DESC LIMIT 200
    `);
    return rows.rows as unknown as ZatcaSubmissionRow[];
  }

  // -- internals -------------------------------------------------------------------

  /** THE GATE (the client's own state — never a guess). */
  private assertGate(mode: "clearance" | "reporting"): void {
    if (this.client.regimeVerified !== true) {
      throw new ZatcaRegimeUnverifiedError({
        unmetGateItems: ZATCA2_UNMET_GATE_ITEMS,
        mode,
      });
    }
  }

  private async findInternal(id: string): Promise<ZatcaSubmissionRow> {
    const rows = await tenantTx().execute(sql`
      SELECT ${SUBMISSION_COLUMNS} FROM zatca_submissions WHERE id = ${id} LIMIT 1
    `);
    const row = (rows.rows as unknown as ZatcaSubmissionRow[])[0];
    if (row === undefined) {
      throw new ZatcaSubmissionStateError(
        `submission ${id} does not exist in this tenant (A7: unknown == foreign)`,
        { id },
      );
    }
    return row;
  }

  private async findBySource(
    sourceId: string,
    statuses: readonly string[],
  ): Promise<ZatcaSubmissionRow | undefined> {
    const statusList = sql.join(
      statuses.map((status) => sql`${status}`),
      sql`, `,
    );
    const rows = await tenantTx().execute(sql`
      SELECT ${SUBMISSION_COLUMNS} FROM zatca_submissions
      WHERE source_type = ${SOURCE_TYPE} AND source_id = ${sourceId}
        AND status IN (${statusList})
      ORDER BY created_at DESC LIMIT 1
    `);
    return (rows.rows as unknown as ZatcaSubmissionRow[])[0];
  }

  /**
   * THE RE-DRIVE (the idempotent-counter law's own completion): a
   * FAILED row is re-attempted on the SAME row — the STORED artifact
   * retransmitted, the counter never consumed twice. The gate is
   * re-checked (the regime's state is the gate's own fact); the
   * channel + the certificate's serial ride the row's own provenance
   * (the stored document's binding — no re-assembly, the W-75
   * generation is immutable).
   */
  private async redriveInternal(
    submissionId: string,
    environment: "SIMULATION" | "PRODUCTION",
    actorId: string | null,
  ): Promise<ZatcaSubmissionRow> {
    const row = await this.findInternal(submissionId);
    // The channel: the invoice's own classification binding (immutable).
    const invoice = await findSalesInvoiceById(row.sourceId);
    const mode: "clearance" | "reporting" =
      invoice?.classification === "SIMPLIFIED" ? "reporting" : "clearance";
    this.assertGate(mode);
    const serial = await this.certificateSerial(row.certificateId);
    await tenantTx().execute(sql`
      UPDATE zatca_submissions
      SET status = 'SUBMITTED', response_bag = '{}'::jsonb, updated_at = now(),
          version = version + 1, updated_by = ${actorId}
      WHERE id = ${submissionId} AND status = 'FAILED'
    `);
    await this.audit.record({
      action: "tax.zatca_submission_redriven",
      entityType: "zatca_submission",
      entityId: submissionId,
      actorId: actorId ?? undefined,
      before: { status: "FAILED" },
      after: {
        status: "SUBMITTED",
        note: "the stored artifact retransmitted — the counter never consumed twice",
      },
    });
    return this.driveOutcome(submissionId, mode, environment, serial, actorId);
  }

  /** The row's linked certificate's serial (the provenance read). */
  private async certificateSerial(certificateId: string): Promise<string> {
    const rows = await tenantTx().execute(sql`
      SELECT serial_no AS "serialNo" FROM zatca_certificates WHERE id = ${certificateId} LIMIT 1
    `);
    const row = (rows.rows as unknown as { serialNo: string }[])[0];
    return row?.serialNo ?? certificateId;
  }

  /**
   * THE OUTCOME MAPPING: ACCEPTED → CLEARED (the clearance channel) ·
   * REPORTED (the reporting channel) with the authority UUID · REJECTED
   * → the structured rejection triage (the codes surfaced for user
   * action) · FAILED → the transport-failure bag (re-drivable on the
   * SAME row).
   */
  private async driveOutcome(
    submissionId: string,
    mode: "clearance" | "reporting",
    environment: "SIMULATION" | "PRODUCTION",
    certificateSerial: string,
    actorId: string | null,
  ): Promise<ZatcaSubmissionRow> {
    const row = await this.findInternal(submissionId);
    const outcome: SubmissionOutcome = await this.client.submit({
      countryCode: "SA",
      sourceType: SOURCE_TYPE,
      sourceId: row.sourceId,
      document: {
        mode,
        invoiceNo: row.invoiceNo,
        ublDigest: row.ublDigest,
        certificateSerial,
        invoiceCounter: row.invoiceCounter,
        previousInvoiceHash: row.previousInvoiceHash,
        environment,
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
      const target = mode === "reporting" ? "REPORTED" : "CLEARED";
      await tenantTx().execute(sql`
        UPDATE zatca_submissions
        SET status = ${target}, authority_uuid = ${outcome.authorityReference},
            ${mode === "reporting" ? sql`reported_at = now()` : sql`cleared_at = now()`},
            response_bag = ${JSON.stringify(responseBag)}::jsonb,
            updated_at = now(), version = version + 1, updated_by = ${actorId}
        WHERE id = ${submissionId} AND status = 'SUBMITTED'
      `);
      await this.audit.record({
        action: `tax.zatca_submission_${target.toLowerCase()}`,
        entityType: "zatca_submission",
        entityId: submissionId,
        actorId: actorId ?? undefined,
        before: { status: "SUBMITTED" },
        after: { status: target, authorityUuid: outcome.authorityReference, mode },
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
        UPDATE zatca_submissions
        SET status = 'REJECTED', rejection = ${JSON.stringify(rejection)}::jsonb,
            response_bag = ${JSON.stringify(responseBag)}::jsonb,
            updated_at = now(), version = version + 1, updated_by = ${actorId}
        WHERE id = ${submissionId} AND status = 'SUBMITTED'
      `);
      await this.audit.record({
        action: "tax.zatca_submission_rejected",
        entityType: "zatca_submission",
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
      UPDATE zatca_submissions
      SET status = 'FAILED', response_bag = ${JSON.stringify(responseBag)}::jsonb,
          updated_at = now(), version = version + 1, updated_by = ${actorId}
      WHERE id = ${submissionId} AND status = 'SUBMITTED'
    `);
    await this.audit.record({
      action: "tax.zatca_submission_failed",
      entityType: "zatca_submission",
      entityId: submissionId,
      actorId: actorId ?? undefined,
      before: { status: "SUBMITTED" },
      after: { status: "FAILED", error: outcome.error },
    });
    return this.findInternal(submissionId);
  }

  /**
   * THE SEALED PRIVATE KEY'S READ-BACK (the signing act's own input):
   * the CSID's file_objects row (the EINVOICING_CERT owner) → the
   * storage key → the files module's tenant-scoped read → the envelope
   * opened in-memory (the key NEVER a column, never a log, never a
   * persisted plaintext).
   */
  private async readSealedPrivateKey(certificateId: string): Promise<string> {
    const rows = await tenantTx().execute(sql`
      SELECT storage_key FROM file_objects
      WHERE owner_type = 'EINVOICING_CERT' AND owner_id = ${certificateId}
        AND deleted_at IS NULL
      ORDER BY created_at DESC LIMIT 1
    `);
    const row = (rows.rows as unknown as { storage_key: string }[])[0];
    if (row === undefined) {
      throw new ZatcaSubmissionStateError(
        `the CSID certificate ${certificateId} carries no sealed key artifact — re-record the certificate (the 0150 secrets floor: the key material is required for the signing act)`,
        { certificateId },
      );
    }
    const object = await this.files.readObject(
      requireTenantContext().tenantId,
      row.storage_key,
    );
    return openArtifact(object.body).toString("utf8");
  }
}
