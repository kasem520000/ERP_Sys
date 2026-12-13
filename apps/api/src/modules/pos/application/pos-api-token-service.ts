import { createHash, randomBytes } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  PosTokenExpiredError,
  PosTokenInvalidError,
  PosTokenNameRequiredError,
  PosTokenNotFoundError,
  PosTokenRevokedError,
  PosTokenRotationPairError,
  PosTokenScopeRequiredError,
  PosTokenScopeUnknownError,
  PosTokenScopesRequiredError,
} from "../domain/pos-external-errors";
import * as store from "../infrastructure/pos-api-token.store";
import { LAST_USED_THROTTLE_MS } from "../infrastructure/pos-token-rate-limiter";

/**
 * PHASE-061 (W-199 — T-07, D-07 — the 055 api-key service adapted to the
 * POS plane): THE EXTERNAL-POS TOKEN SERVICE — the token lifecycle:
 *
 * - THE CREATION (the 055 hash-only first floor, carried verbatim): the
 *   raw token is generated at the server (`pos_live_` + 256 bits of
 *   entropy, base64url — 52 chars total) and returned EXACTLY ONCE in
 *   the creation/rotation response; the ONLY stored form is its SHA-256
 *   hash (the GLOBALLY unique `key_hash` — one presented token resolves
 *   to exactly one row); the `key_prefix` is the non-secret display
 *   fragment. The raw material never passes through a write path, never
 *   lands in a column, never reaches a log line.
 *
 * - THE SCOPE MODEL (the 0214 header's own letter): the seeded
 *   vocabulary — `orders:push` | `catalog:read` — validated at the
 *   service (an unknown scope refuses typed, never a silent drop). THE
 *   PRIVILEGE FLOOR's honest adaptation, disclosed: the 055 scopes
 *   mirror the permissions matrix (a scope IS a permission key — the
 *   issuer's own set bounds the offered set); the POS vocabulary is its
 *   OWN token-plane vocabulary (never matrix keys), so the floor maps
 *   to the ADMIN KEY itself — only an issuer holding `pos.api_tokens`
 *   (the 0215-seeded key, enforced by the route guard) reaches these
 *   acts at all.
 *
 * - THE ROTATION PAIR LAW (D-07): a rotation issues the successor and
 *   revokes the old token in ONE transaction — the pair linked by
 *   `rotated_to`; the raw successor shown once, exactly as at creation.
 *
 * - THE REVOCATION: immediate — `revoked_at` + `revoked_by`; a revoked
 *   token refuses typed `POS_TOKEN_REVOKED` at every later resolution.
 *
 * - THE `last_used` TRACKING: the throttled write only (the 055 D-06 law
 *   — the per-request path never writes; the push endpoint's throttle
 *   window decides).
 *
 * - THE EXPIRY: `expires_at` is the runtime reading — a lapsed token
 *   refuses typed `POS_TOKEN_EXPIRED` at every later resolution.
 *
 * THE RED LINE: this service NEVER posts (ledger-free by design — the
 * tokens gate, they never journal; the 055 INV-040 note's own class).
 */

/** The raw token shape: pos_live_ + 256 bits of entropy (base64url, 43
 * chars) — the prefix is the display fragment (≤12 chars per the 0214
 * CHECK — the "pos_live_" fragment itself). */
const RAW_TOKEN_PREFIX = "pos_live_";

export function generateRawPosToken(): string {
  return `${RAW_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

/** The ONLY stored credential form (the hash-only law). */
export function sha256Hex(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

/** The seeded scope vocabulary (the 0214 register's own set — the
 * service-side validation source, never a parallel list the register
 * does not know). */
export const POS_TOKEN_SCOPES: readonly string[] = Object.freeze(["orders:push", "catalog:read"]);

export interface CreateTokenInput {
  readonly name: string;
  readonly nameAr: string | null;
  readonly scopes: readonly string[];
  readonly rateLimitPerMinute: number;
  readonly expiresAt: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

export interface RotateTokenInput {
  readonly name: string | null;
  readonly scopes: readonly string[] | null;
  readonly expiresAt: string | null;
}

export interface CreateTokenResult {
  /** THE SHOW-ONCE RAW — this is the ONLY place it surfaces. */
  readonly rawToken: string;
  readonly row: store.PosApiTokenRow;
}

/** The vocabulary floor (the seeded set — unknown scopes refuse typed). */
function assertScopes(scopes: readonly string[]): void {
  if (scopes.length === 0) {
    throw new PosTokenScopesRequiredError();
  }
  const vocabulary = new Set(POS_TOKEN_SCOPES);
  for (const scope of scopes) {
    if (!vocabulary.has(scope)) {
      throw new PosTokenScopeUnknownError(scope);
    }
  }
}

@Injectable()
export class PosApiTokenService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async issue(actorId: string | null, tenantId: string, input: CreateTokenInput): Promise<CreateTokenResult> {
    if (input.name.trim().length === 0) {
      throw new PosTokenNameRequiredError();
    }
    assertScopes(input.scopes);
    const rawToken = generateRawPosToken();
    const keyHash = sha256Hex(rawToken);
    const row = await withTenant(tenantId, async (tx) => {
      const id = await store.insertToken(tx, {
        keyPrefix: RAW_TOKEN_PREFIX,
        keyHash,
        name: input.name,
        nameAr: input.nameAr,
        scopes: input.scopes,
        rateLimitPerMinute: input.rateLimitPerMinute,
        expiresAt: input.expiresAt,
        createdBy: actorId,
        description: input.description,
        descriptionAr: input.descriptionAr,
      });
      await this.audit.record({
        action: "pos_api_token.created",
        entityType: "pos_api_token",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { keyPrefix: RAW_TOKEN_PREFIX, scopes: input.scopes, rateLimitPerMinute: input.rateLimitPerMinute },
      });
      const created = await store.findTokenById(id);
      if (created === undefined) {
        throw new PosTokenNotFoundError(id);
      }
      return created;
    });
    return { rawToken, row };
  }

  async rotate(
    actorId: string | null,
    tenantId: string,
    tokenId: string,
    input: RotateTokenInput,
  ): Promise<CreateTokenResult> {
    const rawToken = generateRawPosToken();
    const keyHash = sha256Hex(rawToken);
    const row = await withTenant(tenantId, async (tx) => {
      const current = await store.findTokenById(tokenId);
      if (current === undefined) {
        throw new PosTokenNotFoundError(tokenId);
      }
      if (current.status !== "ACTIVE") {
        throw new PosTokenRotationPairError(tokenId);
      }
      const scopes = input.scopes ?? current.scopes;
      const name = input.name ?? current.name;
      assertScopes(scopes);
      // THE ROTATION PAIR LAW: the successor insert + the old token's
      // revocation + the link land in THIS ONE transaction.
      const successorId = await store.insertToken(tx, {
        keyPrefix: RAW_TOKEN_PREFIX,
        keyHash,
        name,
        nameAr: current.nameAr,
        scopes,
        rateLimitPerMinute: current.rateLimitPerMinute,
        expiresAt: input.expiresAt ?? current.expiresAt,
        createdBy: actorId,
        description: current.description,
        descriptionAr: current.descriptionAr,
      });
      await store.markRotated(tokenId, successorId, actorId);
      await this.audit.record({
        action: "pos_api_token.rotated",
        entityType: "pos_api_token",
        entityId: successorId,
        actorId: actorId ?? undefined,
        after: { rotatedFrom: tokenId, scopes },
      });
      const created = await store.findTokenById(successorId);
      if (created === undefined) {
        throw new PosTokenNotFoundError(successorId);
      }
      return created;
    });
    return { rawToken, row };
  }

  async revoke(actorId: string | null, tenantId: string, tokenId: string): Promise<void> {
    await withTenant(tenantId, async () => {
      const current = await store.findTokenById(tokenId);
      if (current === undefined) {
        throw new PosTokenNotFoundError(tokenId);
      }
      await store.revokeToken(tokenId, actorId);
      await this.audit.record({
        action: "pos_api_token.revoked",
        entityType: "pos_api_token",
        entityId: tokenId,
        actorId: actorId ?? undefined,
      });
    });
  }

  async list(tenantId: string, limit: number): Promise<readonly store.PosApiTokenRow[]> {
    return withTenant(tenantId, () => store.listTokens(limit));
  }

  /**
   * THE ACTIVE RESOLUTION (the push endpoint's face): the raw token
   * resolves through the exact-hash definer projection (migration 0217);
   * the status/expiry floors refuse typed (a revoked token NEVER resolves
   * active again — frozen evidence; a lapsed expiry likewise). An
   * unknown token refuses the GENERIC invalid-credential error (no
   * existence disclosure — the A7 discipline at the credential plane,
   * the 055 resolveActive shape verbatim).
   */
  async resolveActive(rawToken: string): Promise<store.ResolvedPosToken> {
    const resolved = await store.resolveTokenByHash(sha256Hex(rawToken));
    if (resolved === undefined) {
      throw new PosTokenInvalidError();
    }
    if (resolved.status !== "ACTIVE") {
      throw new PosTokenRevokedError(resolved.id);
    }
    if (resolved.expiresAt !== null && Date.parse(resolved.expiresAt) <= Date.now()) {
      throw new PosTokenExpiredError(resolved.id, resolved.expiresAt);
    }
    return resolved;
  }

  /** The throttled `last_used` touch (D-06's law — the push endpoint's
   * own resolution stamp decides; never a per-request write). */
  async touchLastUsedThrottled(resolved: store.ResolvedPosToken): Promise<void> {
    const now = Date.now();
    const lastUsedMs =
      resolved.lastUsedAt === null ? Number.NEGATIVE_INFINITY : Date.parse(resolved.lastUsedAt);
    if (now - lastUsedMs >= LAST_USED_THROTTLE_MS) {
      await withTenant(resolved.tenantId, () => store.touchLastUsed(resolved.id));
    }
  }

  /** The scope floor (the push endpoint's own step — the required scope
   * is named in the typed refusal). */
  requireScope(resolved: store.ResolvedPosToken, requiredScope: string): void {
    if (!resolved.scopes.includes(requiredScope)) {
      throw new PosTokenScopeRequiredError(resolved.id, requiredScope);
    }
  }
}
