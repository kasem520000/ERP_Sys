import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../../infra/db/client";
import { requireTenantContext } from "../../../../infra/db/tenant-context";
import { AuditService } from "../../../audit/api/audit";
import { FilesService } from "../../../files/application/files.service";
import { registerArtifactFile } from "../../submissions/artifact-files";
import { sealArtifact } from "../../submissions/secret-artifact";
import { CsidStateError } from "../../domain/zatca/zatca-errors";

/**
 * PHASE-054 (W-76 — T-11, X-08/D-14): THE CSID LIFECYCLE SERVICE — the
 * 0150 `zatca_certificates` register's write path (the EIAS
 * enrollment/renewal/status lifecycle) over the PHASE-023 secrets
 * discipline verbatim:
 *
 * - THE RECORDED-ENROLLMENT SHAPE (the GATE discipline's honest
 *   surface): the tenant performs the EIAS portal enrollment OUT OF BAND
 *   (the portal-issued CSID material — the live EIAS API enrollment
 *   rides W-77's regimeVerified-gated client, never here) and RECORDS
 *   the issued material with source evidence; the record is audited.
 *
 * - THE SECRETS FLOOR (the 0150 letter): the private key NEVER lands in
 *   a column or a log — it is SEALED through the AES-256-GCM artifact
 *   envelope and persisted through the files module under the tenant
 *   prefix (the EINVOICING_CERT owner class — the CSID is an e-invoicing
 *   certificate); `secret_key_ref` carries the artifact path only.
 *
 * - THE LADDER: record (ENROLLING) → activate (ACTIVE, activated_at —
 *   the single-active floor: the tenant's prior ACTIVE in the SAME
 *   environment is superseded EXPIRED in the same transaction — the
 *   0150 partial unique is the backstop) → revoke (REVOKED, revoked_at).
 *   The renewal chain: a renewal is a NEW row with renewed_from set
 *   (history append-only, never an edit).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("zatca csid access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface CsidRow {
  readonly id: string;
  readonly serialNo: string;
  readonly environment: "SIMULATION" | "PRODUCTION";
  readonly notBefore: string;
  readonly notAfter: string;
  readonly certificatePem: string;
  readonly secretKeyRef: string;
  readonly enrollmentRequest: Record<string, unknown>;
  readonly enrollmentResponse: Record<string, unknown>;
  readonly renewedFrom: string | null;
  readonly status: "ENROLLING" | "ACTIVE" | "EXPIRED" | "REVOKED";
  readonly activatedAt: string | null;
  readonly revokedAt: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdAt: string;
  readonly version: number;
}

const CSID_COLUMNS = sql`id, serial_no AS "serialNo", environment,
  not_before::text AS "notBefore", not_after::text AS "notAfter",
  certificate_pem AS "certificatePem", secret_key_ref AS "secretKeyRef",
  enrollment_request AS "enrollmentRequest", enrollment_response AS "enrollmentResponse",
  renewed_from AS "renewedFrom", status, activated_at::text AS "activatedAt",
  revoked_at::text AS "revokedAt", description, description_ar AS "descriptionAr",
  created_at::text AS "createdAt", version`;

@Injectable()
export class CsidService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /**
   * RECORD (ENROLLING): the portal-issued CSID material with source
   * evidence — the PEM shapes + the validity window are floored typed;
   * the private key is sealed + stored through the files module; the
   * certificate PEM (public material) lands in its column verbatim.
   */
  async record(
    files: FilesService,
    input: {
      serialNo: string;
      environment: "SIMULATION" | "PRODUCTION";
      notBefore: string;
      notAfter: string;
      certificatePem: string;
      privateKeyPem: string;
      enrollmentRequest?: Record<string, unknown>;
      enrollmentResponse?: Record<string, unknown>;
      renewedFrom?: string | null;
      description?: string | null;
      descriptionAr?: string | null;
      actorId: string | null;
    },
  ): Promise<CsidRow> {
    if (!/^[A-Za-z0-9_.:/-]{1,120}$/.test(input.serialNo)) {
      throw new CsidStateError(
        "serialNo must match ^[A-Za-z0-9_.:/-]{1,120}$ (the 0151 serial shape floor)",
        { field: "serialNo" },
      );
    }
    if (!input.certificatePem.startsWith("-----BEGIN")) {
      throw new CsidStateError(
        "certificatePem must be a PEM block (the 0150 ck_zatca_certificates_pem_shape floor)",
        { field: "certificatePem" },
      );
    }
    if (input.privateKeyPem.trim() === "") {
      throw new CsidStateError("privateKeyPem is required (the sealed key material)", {
        field: "privateKeyPem",
      });
    }
    if (!Number.isNaN(Date.parse(input.notBefore)) !== true || !Number.isNaN(Date.parse(input.notAfter)) !== true) {
      throw new CsidStateError("notBefore/notAfter must be real timestamps", {
        notBefore: input.notBefore,
        notAfter: input.notAfter,
      });
    }
    if (Date.parse(input.notAfter) <= Date.parse(input.notBefore)) {
      throw new CsidStateError(
        "notAfter must be after notBefore (the 0150 window law)",
        { notBefore: input.notBefore, notAfter: input.notAfter },
      );
    }
    const tenantId = requireTenantContext().tenantId;
    const id = generateUuidV7();
    const secretKeyRef = `zatca-csid/${tenantId}/${input.serialNo}`;
    const sealed = sealArtifact(Buffer.from(input.privateKeyPem, "utf8"));
    await registerArtifactFile(files, {
      tenantId,
      ownerType: "EINVOICING_CERT",
      ownerId: id,
      filename: `csid-${input.serialNo}.key.sealed`,
      body: sealed,
    });
    const rows = await tenantTx().execute(sql`
      INSERT INTO zatca_certificates (id, tenant_id, created_by, serial_no, environment,
        not_before, not_after, certificate_pem, secret_key_ref, enrollment_request,
        enrollment_response, renewed_from, status, description, description_ar)
      VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.serialNo},
        ${input.environment}, ${input.notBefore}::timestamptz, ${input.notAfter}::timestamptz,
        ${input.certificatePem}, ${secretKeyRef},
        ${JSON.stringify(input.enrollmentRequest ?? {})}::jsonb,
        ${JSON.stringify(input.enrollmentResponse ?? {})}::jsonb,
        ${input.renewedFrom ?? null}, 'ENROLLING', ${input.description ?? null},
        ${input.descriptionAr ?? null})
      RETURNING ${CSID_COLUMNS}
    `);
    const row = (rows.rows as unknown as CsidRow[])[0]!;
    await this.audit.record({
      action: "tax.zatca_csid_recorded",
      entityType: "zatca_certificate",
      entityId: row.id,
      actorId: input.actorId ?? undefined,
      after: {
        serialNo: row.serialNo,
        environment: row.environment,
        status: row.status, // ENROLLING — the activation is its own act
        secretKeyRef: row.secretKeyRef, // the PATH only — the key NEVER a column or a log
      },
    });
    return row;
  }

  /**
   * ACTIVATE (ENROLLING → ACTIVE): the single-active floor — the tenant's
   * prior ACTIVE row in the SAME environment is superseded EXPIRED in
   * the SAME transaction (the 0150 partial unique is the backstop).
   */
  async activate(actorId: string | null, id: string): Promise<CsidRow> {
    const current = await this.find(id);
    if (current.status !== "ENROLLING") {
      throw new CsidStateError(
        `CSID ${current.serialNo} is ${current.status} — only an ENROLLING row activates (the ladder)`,
        { id, status: current.status },
      );
    }
    const tx = tenantTx();
    await tx.execute(sql`
      UPDATE zatca_certificates SET status = 'EXPIRED', updated_at = now(), version = version + 1
      WHERE tenant_id = erp.current_tenant_id() AND environment = ${current.environment}
        AND status = 'ACTIVE' AND id <> ${id}
    `);
    const rows = await tx.execute(sql`
      UPDATE zatca_certificates
      SET status = 'ACTIVE', activated_at = now(), updated_at = now(), version = version + 1,
          updated_by = ${actorId}
      WHERE id = ${id} AND tenant_id = erp.current_tenant_id() AND status = 'ENROLLING'
      RETURNING ${CSID_COLUMNS}
    `);
    const row = (rows.rows as unknown as CsidRow[])[0];
    if (row === undefined) {
      throw new CsidStateError(
        `CSID ${current.serialNo} left ENROLLING before the activation landed (the concurrent act already ran)`,
        { id },
      );
    }
    await this.audit.record({
      action: "tax.zatca_csid_activated",
      entityType: "zatca_certificate",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "ENROLLING" },
      after: { status: "ACTIVE", environment: row.environment },
    });
    return row;
  }

  /** REVOKE (ACTIVE → REVOKED, revoked_at — history append-only). */
  async revoke(actorId: string | null, id: string, reason: string): Promise<CsidRow> {
    const current = await this.find(id);
    if (current.status !== "ACTIVE") {
      throw new CsidStateError(
        `CSID ${current.serialNo} is ${current.status} — only an ACTIVE row revokes (the ladder)`,
        { id, status: current.status },
      );
    }
    const rows = await tenantTx().execute(sql`
      UPDATE zatca_certificates
      SET status = 'REVOKED', revoked_at = now(), updated_at = now(), version = version + 1,
          updated_by = ${actorId}, description = COALESCE(${reason}, description)
      WHERE id = ${id} AND tenant_id = erp.current_tenant_id() AND status = 'ACTIVE'
      RETURNING ${CSID_COLUMNS}
    `);
    const row = (rows.rows as unknown as CsidRow[])[0];
    if (row === undefined) {
      throw new CsidStateError(
        `CSID ${current.serialNo} left ACTIVE before the revocation landed (the concurrent act already ran)`,
        { id },
      );
    }
    await this.audit.record({
      action: "tax.zatca_csid_revoked",
      entityType: "zatca_certificate",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "ACTIVE" },
      after: { status: "REVOKED", reason },
    });
    return row;
  }

  async find(id: string): Promise<CsidRow> {
    const rows = await tenantTx().execute(sql`
      SELECT ${CSID_COLUMNS} FROM zatca_certificates WHERE id = ${id} LIMIT 1
    `);
    const row = (rows.rows as unknown as CsidRow[])[0];
    if (row === undefined) {
      throw new CsidStateError(`CSID ${id} does not exist in this tenant (A7: unknown == foreign)`, {
        id,
      });
    }
    return row;
  }

  async list(filter: { environment?: string; status?: string } = {}): Promise<CsidRow[]> {
    const rows = await tenantTx().execute(sql`
      SELECT ${CSID_COLUMNS} FROM zatca_certificates
      WHERE (${filter.environment ?? null}::text IS NULL OR environment = ${filter.environment ?? null})
        AND (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
      ORDER BY created_at DESC
    `);
    return rows.rows as unknown as CsidRow[];
  }

  /** The tenant's ACTIVE CSID for an environment (the pipeline's read). */
  async findActive(environment: "SIMULATION" | "PRODUCTION"): Promise<CsidRow | undefined> {
    const rows = await tenantTx().execute(sql`
      SELECT ${CSID_COLUMNS} FROM zatca_certificates
      WHERE environment = ${environment} AND status = 'ACTIVE'
      ORDER BY activated_at DESC LIMIT 1
    `);
    return (rows.rows as unknown as CsidRow[])[0];
  }
}
