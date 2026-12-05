import { createHash, randomBytes } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import type { TenantDb } from "../../../infra/db/client";
import { withTenant } from "../../../infra/db/tenant-context";
import { readEffectiveSetting } from "../../../infra/settings/setting-reader";
import { parseSettingValue } from "../../configuration/domain/settings-schema";
import {
  ApiKeyExpiredError,
  ApiKeyInvalidError,
  ApiKeyNameRequiredError,
  ApiKeyNotFoundError,
  ApiKeyRevokedError,
  ApiKeyRotationPairError,
  ApiKeyScopesRequiredError,
  ApiScopePrivilegeFloorError,
  ApiScopeUnknownError,
} from "../domain/api-platform-errors";
import { type RateLimitWindows, tierWindowsOf } from "./api-rate-limiter";
import * as store from "../infrastructure/api-key.store";

/**
 * PHASE-055 (W-83 — T-03, IN-20/H-21, D-06/D-07): THE API KEY SERVICE —
 * the key lifecycle:
 *
 * - THE CREATION (INV-040's first floor): the raw key is generated at the
 *   server (`erp_live_` + 256 bits of entropy, base64url — 52 chars total)
 *   and returned EXACTLY ONCE in the creation response; the ONLY stored
 *   form is its SHA-256 hash (the GLOBALY unique `key_hash` — one
 *   presented key resolves to exactly one row); the `key_prefix` is the
 *   non-secret display fragment. The raw material never passes through a
 *   write path, never lands in a column, never reaches a log line.
 *
 * - THE SCOPE MODEL (D-07 — T-04's substrate): the scopes mirror the
 *   permissions matrix VERBATIM — a scope IS a permission key; the
 *   membership is validated against the SEEDED permissions table (the
 *   drift CLI's own seed side, never a parallel list) and the privilege
 *   floor binds: a key can never hold a scope its ISSUER lacks (the
 *   offered set IS the issuing principal's own permission set).
 *
 * - THE ROTATION PAIR LAW (D-06): a rotation issues the successor and
 *   revokes the old key in ONE transaction — the pair linked by
 *   `rotated_to`; the raw successor shown once, exactly as at creation.
 *
 * - THE REVOCATION: immediate — `revoked_at` + `revoked_by`; a revoked key
 *   refuses typed `API_KEY_REVOKED` at every later resolution.
 *
 * - THE `last_used` TRACKING: the throttled write only (D-06 — the
 *   per-request path never writes; the guard's throttle window decides).
 *
 * - THE EXPIRY: `expires_at` is the runtime reading — a lapsed key refuses
 *   typed `API_KEY_EXPIRED` at every later resolution.
 *
 * INV-040 is the phase's ONLY reserved id: this service NEVER posts
 * (ledger-free by design — the keys gate, they never journal).
 */

/** The raw key shape: erp_live_ + 256 bits of entropy (base64url, 43
 * chars) — the prefix is the display fragment (≤16 chars per the CHECK). */
const RAW_KEY_PREFIX = "erp_live_";

export function generateRawApiKey(): string {
  return `${RAW_KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
}

/** The ONLY stored credential form (INV-040). */
export function sha256Hex(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

export interface CreateKeyInput {
  readonly name: string;
  readonly nameAr: string | null;
  readonly scopes: readonly string[];
  readonly rateLimitTier: "STARTER" | "BUSINESS" | "ENTERPRISE";
  readonly expiresAt: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

export interface RotateKeyInput {
  readonly name: string | null;
  readonly scopes: readonly string[] | null;
  readonly expiresAt: string | null;
}

export interface CreateKeyResult {
  /** THE SHOW-ONCE RAW (INV-040) — this is the ONLY place it surfaces. */
  readonly rawKey: string;
  readonly row: store.ApiKeyRow;
}

@Injectable()
export class ApiKeyService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The scope validation floor (D-07): ⊆ matrix AND ⊆ the issuer's own
   * permission set (the privilege floor). */
  private async assertScopes(
    tx: TenantDb,
    scopes: readonly string[],
    issuerPermissions: ReadonlySet<string>,
  ): Promise<void> {
    if (scopes.length === 0) {
      throw new ApiKeyScopesRequiredError();
    }
    const matrix = new Set(await store.listMatrixKeys(tx));
    for (const scope of scopes) {
      if (!matrix.has(scope)) {
        throw new ApiScopeUnknownError(scope);
      }
      if (!issuerPermissions.has(scope)) {
        throw new ApiScopePrivilegeFloorError({ scope });
      }
    }
  }

  async issue(
    actorId: string | null,
    tenantId: string,
    issuerPermissions: ReadonlySet<string>,
    input: CreateKeyInput,
  ): Promise<CreateKeyResult> {
    if (input.name.trim().length === 0) {
      throw new ApiKeyNameRequiredError();
    }
    const rawKey = generateRawApiKey();
    const keyHash = sha256Hex(rawKey);
    const row = await withTenant(tenantId, async (tx) => {
      await this.assertScopes(tx, input.scopes, issuerPermissions);
      const id = await store.insertKey(tx, {
        keyPrefix: RAW_KEY_PREFIX,
        keyHash,
        name: input.name,
        nameAr: input.nameAr,
        scopes: input.scopes,
        rateLimitTier: input.rateLimitTier,
        expiresAt: input.expiresAt,
        createdBy: actorId,
        description: input.description,
        descriptionAr: input.descriptionAr,
      });
      await this.audit.record({
        action: "api_key.created",
        entityType: "api_key",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { keyPrefix: RAW_KEY_PREFIX, scopes: input.scopes, tier: input.rateLimitTier },
      });
      const created = await store.findKeyById(id);
      if (created === undefined) {
        throw new ApiKeyNotFoundError(id);
      }
      return created;
    });
    return { rawKey, row };
  }

  async rotate(
    actorId: string | null,
    tenantId: string,
    issuerPermissions: ReadonlySet<string>,
    keyId: string,
    input: RotateKeyInput,
  ): Promise<CreateKeyResult> {
    const rawKey = generateRawApiKey();
    const keyHash = sha256Hex(rawKey);
    const row = await withTenant(tenantId, async (tx) => {
      const current = await store.findKeyById(keyId);
      if (current === undefined) {
        throw new ApiKeyNotFoundError(keyId);
      }
      if (current.status !== "ACTIVE") {
        throw new ApiKeyRotationPairError(keyId);
      }
      const scopes = input.scopes ?? current.scopes;
      const name = input.name ?? current.name;
      await this.assertScopes(tx, scopes, issuerPermissions);
      // THE ROTATION PAIR LAW: the successor insert + the old key's
      // revocation + the link land in THIS ONE transaction.
      const successorId = await store.insertKey(tx, {
        keyPrefix: RAW_KEY_PREFIX,
        keyHash,
        name,
        nameAr: current.nameAr,
        scopes,
        rateLimitTier: current.rateLimitTier,
        expiresAt: input.expiresAt ?? current.expiresAt,
        createdBy: actorId,
        description: current.description,
        descriptionAr: current.descriptionAr,
      });
      await store.markRotated(keyId, successorId, actorId);
      await this.audit.record({
        action: "api_key.rotated",
        entityType: "api_key",
        entityId: successorId,
        actorId: actorId ?? undefined,
        after: { rotatedFrom: keyId, scopes },
      });
      const created = await store.findKeyById(successorId);
      if (created === undefined) {
        throw new ApiKeyNotFoundError(successorId);
      }
      return created;
    });
    return { rawKey, row };
  }

  async revoke(actorId: string | null, tenantId: string, keyId: string): Promise<void> {
    await withTenant(tenantId, async () => {
      const current = await store.findKeyById(keyId);
      if (current === undefined) {
        throw new ApiKeyNotFoundError(keyId);
      }
      await store.revokeKey(keyId, actorId);
      await this.audit.record({
        action: "api_key.revoked",
        entityType: "api_key",
        entityId: keyId,
        actorId: actorId ?? undefined,
      });
    });
  }

  async list(tenantId: string): Promise<readonly store.ApiKeyRow[]> {
    return withTenant(tenantId, () => store.listKeys());
  }

  /**
   * THE SCOPE-SET UPDATE (T-04 — platform.api.scopes.manage's act): the
   * same validation floor as issuance (⊆ the matrix, ⊆ the issuer's own
   * set — the privilege floor holds on every edit, never only the first).
   */
  async updateScopes(
    actorId: string | null,
    tenantId: string,
    issuerPermissions: ReadonlySet<string>,
    keyId: string,
    scopes: readonly string[],
  ): Promise<store.ApiKeyRow> {
    return withTenant(tenantId, async (tx) => {
      const current = await store.findKeyById(keyId);
      if (current === undefined) {
        throw new ApiKeyNotFoundError(keyId);
      }
      await this.assertScopes(tx, scopes, issuerPermissions);
      await store.updateScopes(keyId, scopes);
      await this.audit.record({
        action: "api_key.scopes_updated",
        entityType: "api_key",
        entityId: keyId,
        actorId: actorId ?? undefined,
        before: { scopes: current.scopes },
        after: { scopes },
      });
      const updated = await store.findKeyById(keyId);
      if (updated === undefined) {
        throw new ApiKeyNotFoundError(keyId);
      }
      return updated;
    });
  }

  /**
   * THE ACTIVE RESOLUTION (the W-84 public auth guard's face, proven at
   * W-83): the raw key resolves through the exact-hash projection; the
   * status/expiry floors refuse typed (a revoked key NEVER resolves
   * active again — frozen evidence; a lapsed expiry likewise). An
   * unknown key refuses the GENERIC invalid-credential error (no
   * existence disclosure — the A7 discipline at the credential plane).
   */
  async resolveActive(rawKey: string): Promise<store.ResolvedApiKey> {
    const resolved = await store.resolveKeyByHash(sha256Hex(rawKey));
    if (resolved === undefined) {
      throw new ApiKeyInvalidError();
    }
    if (resolved.status !== "ACTIVE") {
      throw new ApiKeyRevokedError(resolved.id);
    }
    if (resolved.expiresAt !== null && Date.parse(resolved.expiresAt) <= Date.now()) {
      throw new ApiKeyExpiredError(resolved.id, resolved.expiresAt);
    }
    return resolved;
  }

  /**
   * PHASE-055 (W-85 — T-05): THE ALLOWLIST READ — the per-key exact-IP
   * entries verbatim (the empty list = allow-all — the exact-match law's
   * own shape, never a null-vs-empty distinction at the surface).
   */
  async getAllowlist(tenantId: string, keyId: string): Promise<readonly string[]> {
    return withTenant(tenantId, (tx) => store.listAllowlistIps(tx, keyId));
  }

  /**
   * PHASE-055 (W-85 — T-05): THE ALLOWLIST REPLACEMENT (PUT — the whole
   * list in ONE transaction, the before/after pair audited): the entries
   * are exact IP literals (validated at the controller's zod floor —
   * IPv4/IPv6, CIDR deliberately NOT shipped — the exact-match law). An
   * unknown key refuses typed (A7 parity: unknown-vs-foreign render
   * identically).
   */
  async replaceAllowlist(
    actorId: string | null,
    tenantId: string,
    keyId: string,
    ips: readonly string[],
  ): Promise<readonly string[]> {
    return withTenant(tenantId, async (tx) => {
      const current = await store.findKeyById(keyId);
      if (current === undefined) {
        throw new ApiKeyNotFoundError(keyId);
      }
      const before = await store.listAllowlistIps(tx, keyId);
      await store.replaceAllowlist(tx, keyId, ips);
      await this.audit.record({
        action: "api_key.allowlist_replaced",
        entityType: "api_key",
        entityId: keyId,
        actorId: actorId ?? undefined,
        before: { ips: before },
        after: { ips },
      });
      return store.listAllowlistIps(tx, keyId);
    });
  }

  /**
   * PHASE-055 (W-85 — T-05): THE USAGE READ — the recent windows'
   * counters VERBATIM (the DATA-SLOT law: the very rows the limiter
   * bumps — zero client-side recomputation) + the key's tier and the
   * tier's effective window pair (settings-plane product data read
   * through the same merge the limiter reads — the console renders the
   * tier consumption against the same numbers the enforcement used).
   */
  async getUsage(
    tenantId: string,
    keyId: string,
  ): Promise<{
    keyId: string;
    tier: store.ApiKeyRow["rateLimitTier"];
    limits: { perMinute: number; perHour: number };
    windows: readonly store.UsageWindowRow[];
  }> {
    return withTenant(tenantId, async () => {
      const current = await store.findKeyById(keyId);
      if (current === undefined) {
        throw new ApiKeyNotFoundError(keyId);
      }
      const windows = parseSettingValue(
        "api.rate_limit_windows",
        await readEffectiveSetting("api.rate_limit_windows"),
      ) as RateLimitWindows;
      const tier = tierWindowsOf(windows, current.rateLimitTier);
      return {
        keyId,
        tier: current.rateLimitTier,
        limits: { perMinute: tier.perMinute, perHour: tier.perHour },
        windows: await store.listUsageWindows(keyId),
      };
    });
  }
}
