import { createHash, randomBytes } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  ScimTokenInvalidError,
  ScimTokenRevokedError,
  ScimTokenExpiredError,
} from "../domain/scim-errors";
import * as store from "../infrastructure/scim.store";

/**
 * PHASE-058 (W-136 — T-04, CR-28/IN-30, dated 2026-12-08): THE SCIM TOKEN
 * CONSOLE SERVICE (D-05 — the 055 api-keys discipline verbatim):
 *
 * - THE SHOW-ONCE LAW: the raw token is generated at the server
 *   (`erp_scim_` + 256 bits, base64url) and returned EXACTLY ONCE in the
 *   issuance/rotation response; the ONLY stored form is its SHA-256 hash
 *   (the GLOBALLY unique token_hash — one presented token resolves to
 *   exactly one row). The raw material never passes through a write path,
 *   never lands in a column, never reaches a log line.
 *
 * - THE ROTATION PAIR LAW: one transaction — the successor issued + the
 *   old token revoked with rotated_from linked.
 *
 * - THE RESOLUTION (the /scim/v2 middleware's face): the exact-hash
 *   projection (0189) resolves; the revoked/expired floors refuse TYPED;
 *   the unknown token refuses the GENERIC invalid (no existence
 *   disclosure — the A7 discipline at the credential plane).
 *
 * This service NEVER posts (ledger-free by design).
 */

const RAW_TOKEN_PREFIX = "erp_scim_";

export function generateRawScimToken(): string {
  return `${RAW_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

export function sha256Hex(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

export interface IssueScimTokenInput {
  readonly name: string;
  readonly expiresAt: string | null;
}

@Injectable()
export class ScimTokenService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async issue(
    actorId: string | null,
    tenantId: string,
    input: IssueScimTokenInput,
  ): Promise<{ rawToken: string; row: store.ScimTokenRow }> {
    const rawToken = generateRawScimToken();
    const tokenHash = sha256Hex(rawToken);
    const row = await withTenant(tenantId, async (tx) => {
      const id = await store.insertToken(tx, {
        name: input.name,
        tokenHash,
        tokenPrefix: RAW_TOKEN_PREFIX,
        rotatedFrom: null,
        expiresAt: input.expiresAt,
        createdBy: actorId,
      });
      await this.audit.record({
        action: "scim_token.issued",
        entityType: "scim_token",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { name: input.name },
      });
      const created = await store.findTokenById(id);
      if (created === undefined) {
        throw new ScimTokenInvalidError();
      }
      return created;
    });
    return { rawToken, row };
  }

  async rotate(
    actorId: string | null,
    tenantId: string,
    tokenId: string,
    input: IssueScimTokenInput,
  ): Promise<{ rawToken: string; row: store.ScimTokenRow }> {
    const rawToken = generateRawScimToken();
    const tokenHash = sha256Hex(rawToken);
    const row = await withTenant(tenantId, async (tx) => {
      const current = await store.findTokenById(tokenId);
      if (current === undefined) {
        throw new ScimTokenInvalidError();
      }
      if (current.revokedAt !== null) {
        throw new ScimTokenRevokedError();
      }
      const successorId = await store.insertToken(tx, {
        name: input.name,
        tokenHash,
        tokenPrefix: RAW_TOKEN_PREFIX,
        rotatedFrom: tokenId,
        expiresAt: input.expiresAt,
        createdBy: actorId,
      });
      await store.markRotated(tokenId, successorId);
      await this.audit.record({
        action: "scim_token.rotated",
        entityType: "scim_token",
        entityId: successorId,
        actorId: actorId ?? undefined,
        after: { rotatedFrom: tokenId },
      });
      const created = await store.findTokenById(successorId);
      if (created === undefined) {
        throw new ScimTokenInvalidError();
      }
      return created;
    });
    return { rawToken, row };
  }

  async revoke(actorId: string | null, tenantId: string, tokenId: string): Promise<void> {
    await withTenant(tenantId, async () => {
      const current = await store.findTokenById(tokenId);
      if (current === undefined) {
        throw new ScimTokenInvalidError();
      }
      await store.revokeToken(tokenId);
      await this.audit.record({
        action: "scim_token.revoked",
        entityType: "scim_token",
        entityId: tokenId,
        actorId: actorId ?? undefined,
      });
    });
  }

  async list(tenantId: string): Promise<readonly store.ScimTokenRow[]> {
    return withTenant(tenantId, () => store.listTokens());
  }

  /**
   * THE ACTIVE RESOLUTION (the /scim/v2 middleware's face): the exact-hash
   * projection resolves the row; the revoked/expired floors refuse typed;
   * the unknown token refuses the GENERIC invalid. THE TENANT FLOORS stay
   * with the middleware (the suspended/sandbox refusals — the same floors
   * the session plane enforces; the service owns ONLY the credential's
   * own faces). The throttled last-used stamp rides the resolution's own
   * short tenant UoW (the 055 D-06 law: never a per-request write — the
   * touch fires at most once per throttle window, and a refused floor
   * never stamps).
   */
  async resolveActive(rawToken: string): Promise<store.ResolvedScimToken> {
    const resolved = await store.resolveTokenByHash(sha256Hex(rawToken));
    if (resolved === undefined) {
      throw new ScimTokenInvalidError();
    }
    if (resolved.revokedAt !== null) {
      throw new ScimTokenRevokedError();
    }
    if (resolved.expiresAt !== null && Date.parse(resolved.expiresAt) <= Date.now()) {
      throw new ScimTokenExpiredError(resolved.expiresAt);
    }
    const lastUsedMs =
      resolved.lastUsedAt === null ? Number.NEGATIVE_INFINITY : Date.parse(resolved.lastUsedAt);
    if (Date.now() - lastUsedMs >= SCIM_LAST_USED_THROTTLE_MS) {
      await withTenant(resolved.tenantId, (tx) => store.touchLastUsed(tx, resolved.tokenId));
    }
    return resolved;
  }
}

/** The 055 D-06 throttle window (the api-keys' own law, carried verbatim):
 * the `last_used` stamp rides at most once per window — the credential's
 * audit axis, never a per-request write. */
export const SCIM_LAST_USED_THROTTLE_MS = 60_000;
