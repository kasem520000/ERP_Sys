/**
 * PHASE-057 (W-126 — T-11, CR-27; D-11 of the master plan + PP-27): the
 * report-share service — the scoped, expiring, read-only share tokens.
 *
 * THE LAWS:
 *
 * 1. THE SEALED-TOKEN LAW (the 055/056 discipline, the 0176 §3 register):
 *    the plaintext token is a fresh 256-bit random hex (never a guessable
 *    sequence), stored ONLY as its SHA-256 hash; the plaintext is shown
 *    to the caller EXACTLY ONCE at issuance (the create response), never
 *    again — no register read ever carries it.
 * 2. THE READ-ONLY RESOLUTION (acceptance #7): the PUBLIC resolve rides
 *    the 0181 pre-GUC SECURITY DEFINER projection (the presented token
 *    IS the credential — no session, no key; the service hashes it, the
 *    projection resolves the exact hash to exactly one row), then the
 *    definition's read-only render runs under withTenant on the resolved
 *    tenant (RLS) through the SAME runDefinition the builder rides. NO
 *    share ever mutates anything (read-only by construction).
 * 3. THE 404 LAWS (the no-existence-oracle discipline, A7 parity): a
 *    revoked share, an expired share, an unknown token, and a malformed
 *    token ALL render the IDENTICAL 404 — never a distinction between
 *    them. The EXPIRED reading is runtime (never a stored transition —
 *    the 0170 hosted-checkout law verbatim).
 * 4. THE FROZEN PARAMS (D-11: "definition + params snapshot"): the
 *    share freezes the parameter overrides at creation; the resolve
 *    re-runs the definition with the FROZEN overrides — the share's
 *    rendering stays stable even as the tenant re-runs the live report
 *    with different parameters.
 * 5. THE REVOKE (the honest terminal): a share is NEVER deleted (the
 *    0176 register grants no DELETE — an access artifact is frozen
 *    evidence); the revoke sets revoked_at, idempotently (a revoked share
 *    re-revokes to itself, never a second transition).
 */

import { createHash, randomBytes } from "node:crypto";

import { generateUuidV7, DomainError } from "@erp/domain-core";
import { z } from "zod";

import { withTenant } from "../../../infra/db/tenant-context";
import { NumberingService } from "../../accounting/application/numbering-service";
import type { BuilderService } from "./builder-service";
import type { DatasetQueryResult } from "./dataset-executor";
import * as store from "../infrastructure/analytics.store";

export const SHARE_NUMBER_FORMAT = "RS-{YYYY}-{SEQ:6}";

/** The share's own parameter snapshot — the SAME structured filter shape
 * the run overrides ride (the raw-SQL ban at every seam). */
export const shareParamsSchema = z
  .object({
    filters: z
      .array(
        z.object({
          filterId: z.string().min(1).max(64),
          operator: z.enum([
            "eq",
            "neq",
            "in",
            "gt",
            "gte",
            "lt",
            "lte",
            "between",
            "is_null",
            "not_null",
          ]),
          values: z
            .array(z.union([z.string().max(254), z.number(), z.boolean(), z.null()]))
            .max(100),
        }),
      )
      .max(24)
      .optional(),
    limit: z.number().int().min(1).max(10000).optional(),
  })
  .strict();

export const createShareSchema = z
  .object({
    definitionId: z.string().uuid(),
    params: shareParamsSchema.optional(),
    locale: z.enum(["ar", "en"]).default("ar"),
    /** The expiry window in days (1…365 — the documented honest floor). */
    expiresInDays: z.number().int().min(1).max(365).default(30),
  })
  .strict();

/** A fresh 64-hex share token (256-bit random — never a guessable
 * sequence; the payment-link token law verbatim). */
export function generateShareToken(): string {
  return randomBytes(32).toString("hex");
}

/** The token's at-rest form — the SHA-256 hex (never the plaintext). */
export function hashShareToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export class ShareNotFoundError extends DomainError {
  constructor() {
    // The IDENTICAL shape for every refusal class (no existence oracle):
    // unknown, malformed, revoked, expired — all 404, all alike.
    super(
      "analytics/share-not-found",
      "The share does not resolve (unknown, malformed, revoked, or expired).",
      {},
    );
  }
}

/** The resolve's response — the definition's read-only render (the frozen
 * params' re-run under the share's own tenant; the register's own
 * metadata stays tenant-scoped — the public envelope carries the render
 * and the locale, never the register's rows). */
export interface SharedSnapshot {
  readonly definitionId: string;
  readonly locale: string;
  readonly result: DatasetQueryResult;
}

/** The register's OWN metadata read — the token hash is NEVER exposed
 * (not exposable material; the plaintext rode exactly once). */
export interface ShareMetadata {
  readonly id: string;
  readonly shareNo: string;
  readonly definitionId: string;
  readonly locale: string;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
  readonly createdBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

/** The metadata projection — NEVER the hash, never the plaintext. */
function toMetadata(row: store.ReportShareRow): ShareMetadata {
  return {
    id: row.id,
    shareNo: row.shareNo,
    definitionId: row.definitionId,
    locale: row.locale,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    version: row.version,
  };
}

/** The create's response — the plaintext token rides EXACTLY ONCE (never
 * a register read); the register read carries the metadata ONLY. */
export interface ShareIssuance {
  readonly share: ShareMetadata;
  readonly token: string;
}

export class ShareService {
  constructor(
    private readonly numbering: NumberingService,
    private readonly builder: BuilderService,
  ) {}

  /**
   * THE ISSUANCE (the sealed-token law): the definition must resolve
   * (typed not-found), the official RS- number rides the numbering engine,
   * the fresh 256-bit token stores ONLY as its hash, and the plaintext
   * returns EXACTLY ONCE.
   */
  async createShare(input: {
    definitionId: string;
    params: z.infer<typeof shareParamsSchema>;
    locale: "ar" | "en";
    expiresInDays: number;
    actorId: string | null;
  }): Promise<ShareIssuance> {
    // The definition read rides the builder's own typed not-found (the
    // closed-catalog law).
    await this.builder.getDefinition(input.definitionId);
    const year = new Date().getUTCFullYear().toString();
    const acquired = await this.numbering.reserve({
      docType: "report_share",
      branchId: null,
      periodKey: null,
      format: SHARE_NUMBER_FORMAT,
      prefix: "RS",
      year,
    });
    const token = generateShareToken();
    const expiresAt = new Date(
      Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000,
    );
    const share = await store.insertShare({
      id: generateUuidV7(),
      shareNo: acquired.number,
      definitionId: input.definitionId,
      tokenHash: hashShareToken(token),
      params: input.params as Record<string, unknown>,
      locale: input.locale,
      expiresAt,
      createdBy: input.actorId,
    });
    // The plaintext rides EXACTLY ONCE (this response and nowhere else);
    // the share carries the metadata ONLY — never the hash.
    return { share: toMetadata(share), token };
  }

  /** The register read (the metadata ONLY — never the token hash, never
   * the plaintext; the hash is not exposable material). */
  async listShares(input: {
    definitionId?: string;
    limit: number;
  }): Promise<ShareMetadata[]> {
    return (await store.listShares(input)).map(toMetadata);
  }

  /** THE REVOKE — the honest terminal, idempotent (a revoked share
   * re-revokes to itself; the register carries NO delete). */
  async revokeShare(shareId: string): Promise<ShareMetadata> {
    const existing = await store.findShareById(shareId);
    if (existing === undefined) {
      throw new ShareNotFoundError();
    }
    const revoked = await store.revokeShare(shareId);
    if (revoked === undefined) {
      throw new ShareNotFoundError();
    }
    return toMetadata(revoked);
  }

  /**
   * THE PUBLIC RESOLVE (acceptance #7): the pre-GUC projection resolves
   * the presented token's hash (the token IS the credential), the floors
   * (revoked/expired/unknown/malformed → the IDENTICAL 404), then the
   * definition's read-only render runs under the SHARE'S OWN tenant (RLS)
   * through the SAME runDefinition the builder rides — with the FROZEN
   * params (never the current defaults). No share ever mutates anything.
   */
  async resolveSharedSnapshot(
    presentedToken: string,
  ): Promise<SharedSnapshot> {
    // The shape floor (a malformed token renders the SAME 404 — never an
    // existence oracle).
    if (!/^[a-f0-9]{64}$/.test(presentedToken)) {
      throw new ShareNotFoundError();
    }
    const resolved = await store.resolveShareByTokenHash(
      hashShareToken(presentedToken),
    );
    if (
      resolved === undefined ||
      // THE FLOORS (the runtime readings — revoked/expired never a stored
      // transition; every refusal class renders the IDENTICAL 404).
      resolved.revokedAt !== null ||
      Date.now() >= Date.parse(resolved.expiresAt)
    ) {
      throw new ShareNotFoundError();
    }
    const params = shareParamsSchema.parse(resolved.params ?? {});
    // THE READ-ONLY RENDER under the share's OWN tenant (RLS) — the frozen
    // params' re-run through the SAME executor the builder rides; the
    // requestedBy is null (the public resolve carries no session user).
    const run = await withTenant(resolved.tenantId, () =>
      this.builder.runDefinition(resolved.definitionId, {
        filters: params.filters as never,
        limit: params.limit,
        requestedBy: null,
      }),
    );
    return {
      definitionId: resolved.definitionId,
      locale: resolved.locale,
      result: run.result,
    };
  }
}
