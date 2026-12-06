/**
 * PHASE-056 (W-104 — T-09, D-10, dated 2026-12-06): THE COMMERCE CONNECTIONS
 * SERVICE — the OAuth token store's own lifecycle:
 *
 * - CONNECT — the documented code exchange through the platform adapter
 *   (WooCommerce: the admin-created keys arrive at connect — no exchange
 *   exists, the documented key shape) → the tokens SEALED at rest
 *   (AES-256-GCM triples — NEVER plain columns) → the CC-YYYY-NNNNNN
 *   official number through the numbering engine → the connection-health
 *   floor starts at the exchange's own REAL outcome (last_call_ok at
 *   connect — never a fabricated healthy face);
 * - REFRESH — the documented refresh grant (Salla/Zid — RFC 6749); the
 *   honest per-platform readings refuse typed where no refresh exists
 *   (Shopify's offline tokens, WooCommerce's admin keys — the re-connect
 *   path, never a fabricated refresh); the sealed rotation in ONE write;
 * - HEALTH — the REAL last-call probe (the adapter's documented orders
 *   surface, per_page=1): the outcome recorded verbatim, an auth failure
 *   carrying the TOKEN_EXPIRED transition;
 * - DISCONNECT — the deliberate act with its stamps (a state, never a
 *   removal — the 0166 grants note's own letter).
 */
import { Inject } from "@nestjs/common";

import { env } from "../../../config/env";
import { NumberingService } from "../../accounting/application/numbering-service";
import { AuditService } from "../../audit/api/audit";
import * as store from "../infrastructure/commerce-connections.store";
import { type CommerceConnectionRow } from "../infrastructure/commerce-connections.store";
import type { CommerceAdapter } from "../adapters/commerce-adapters";
import { WooCommerceCommerceAdapter } from "../adapters/commerce-adapters";
import {
  CommerceConnectionLifecycleConflictError,
  CommerceConnectionNotFoundError,
  CommerceOAuthExchangeFailedError,
  CommercePlatformInvalidError,
  CommerceRefreshUnsupportedError,
  CommerceStoreUrlInvalidError,
} from "../domain/commerce-connection-errors";
import {
  type CommercePlatform,
  type OAuthTokenGrant,
  openCommerceToken,
  sealCommerceToken,
} from "../domain/commerce-oauth";

/** The connection number's own format (the CC- shape's 0166 CHECK). */
export const COMMERCE_CONNECTION_NUMBER_FORMAT = "CC-{YYYY}-{SEQ:6}";

const PLATFORMS: readonly CommercePlatform[] = ["salla", "zid", "shopify", "woocommerce"];

/** The platforms whose documented OAuth issues refreshable tokens. */
const REFRESHABLE_PLATFORMS: readonly CommercePlatform[] = ["salla", "zid"];

function isPlatform(value: string): value is CommercePlatform {
  return (PLATFORMS as readonly string[]).includes(value);
}

function requireHttpsStoreUrl(storeUrl: string | null, platform: CommercePlatform): string | null {
  if (storeUrl === null || storeUrl.length === 0) {
    return null;
  }
  if (!/^https:\/\/.+\..+/.test(storeUrl)) {
    throw new CommerceStoreUrlInvalidError(storeUrl, platform);
  }
  return storeUrl;
}

function tokenExpiryIso(grant: OAuthTokenGrant): string | null {
  return grant.expiresInSeconds === null
    ? null
    : new Date(Date.now() + grant.expiresInSeconds * 1000).toISOString();
}

export interface ConnectInput {
  readonly platform: string;
  readonly storeName: string;
  readonly storeUrl: string | null;
  /** The OAuth authorization code (salla/zid/shopify — the documented authorization-code flow). */
  readonly authorizationCode: string | null;
  /** The OAuth redirect URI (the exchange's own documented parameter). */
  readonly redirectUri: string | null;
  /** The admin-created consumer keys (woocommerce — the documented key shape). */
  readonly consumerKey: string | null;
  readonly consumerSecret: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly actorId: string | null;
}

export class CommerceConnectionsService {
  constructor(
    @Inject("COMMERCE_ADAPTER_REGISTRY")
    private readonly adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
  ) {}

  /**
   * CONNECT — the exchange (or the woocommerce keys' direct arrival) → the
   * sealed insert with the CC- number. Fail-closed: a refused exchange
   * creates NOTHING (zero partial writes — the provider's own retry lands
   * fresh).
   */
  async connect(input: ConnectInput): Promise<CommerceConnectionRow> {
    if (!isPlatform(input.platform)) {
      throw new CommercePlatformInvalidError(input.platform);
    }
    const storeUrl = requireHttpsStoreUrl(input.storeUrl, input.platform);
    const adapter = this.adapters.get(input.platform);
    if (adapter === undefined) {
      // An unregistered adapter is an ENV gap (the credential keys unset) —
      // typed as an exchange refusal, never a silent skip.
      throw new CommerceOAuthExchangeFailedError(
        input.platform,
        "no adapter registered for the platform (set the platform's env credentials)",
      );
    }
    let grant: OAuthTokenGrant;
    if (input.platform === "woocommerce") {
      if (input.consumerKey === null || input.consumerKey.length === 0
        || input.consumerSecret === null || input.consumerSecret.length === 0) {
        throw new CommerceOAuthExchangeFailedError(
          "woocommerce",
          "the admin-created consumer key + secret are required at connect (no OAuth exchange exists)",
        );
      }
      // The documented key shape: the pair sealed as the credential.
      grant = {
        accessToken: WooCommerceCommerceAdapter.keyPair(input.consumerKey, input.consumerSecret),
        refreshToken: null,
        expiresInSeconds: null,
        scopes: [],
      };
    } else {
      if (input.authorizationCode === null || input.authorizationCode.length === 0) {
        throw new CommerceOAuthExchangeFailedError(
          input.platform,
          "the authorization code is required (the documented authorization-code flow)",
        );
      }
      if (input.platform === "shopify" && storeUrl === null) {
        throw new CommerceStoreUrlInvalidError(input.storeUrl ?? "", input.platform);
      }
      try {
        grant = await adapter.exchangeCode({
          code: input.authorizationCode,
          redirectUri: input.redirectUri ?? "",
          storeUrl,
        });
      } catch (error) {
        // The REAL exchange outcome (refused) — the health floor's own law:
        // no connection row, the failure surfaced typed with the detail.
        throw new CommerceOAuthExchangeFailedError(
          input.platform,
          error instanceof Error ? error.message : String(error),
        );
      }
    }
    const accessToken = sealCommerceToken(grant.accessToken);
    const refreshToken = grant.refreshToken === null ? null : sealCommerceToken(grant.refreshToken);
    const year = new Date().getUTCFullYear().toString();
    const acquired = await this.numbering.reserve({
      docType: "commerce_connection",
      branchId: null,
      periodKey: null,
      format: COMMERCE_CONNECTION_NUMBER_FORMAT,
      prefix: "CC",
      year,
    });
    const connection = await store.insertConnection({
      connectionNo: acquired.number,
      platform: input.platform,
      storeName: input.storeName,
      storeUrl,
      accessToken,
      refreshToken,
      grantedScopes: grant.scopes.length > 0 ? [...grant.scopes] : null,
      tokenExpiresAt: tokenExpiryIso(grant),
      lastCallOk: true,
      lastError: null,
      description: input.description,
      descriptionAr: input.descriptionAr,
      createdBy: input.actorId,
    });
    await this.audit.record({
      action: "integrations.commerce_connected",
      entityType: "commerce_channel_connections",
      entityId: connection.id,
      actorId: input.actorId ?? undefined,
      after: {
        connectionNo: connection.connectionNo,
        platform: connection.platform,
        storeName: connection.storeName,
        storeUrl: connection.storeUrl,
        grantedScopes: connection.grantedScopes,
        tokenExpiresAt: connection.tokenExpiresAt,
      },
    });
    return connection;
  }

  async list(filter: {
    platform?: string;
    status?: string;
    limit?: number;
  }): Promise<readonly CommerceConnectionRow[]> {
    return store.listConnections({
      platform: filter.platform,
      status: filter.status,
      limit: filter.limit ?? 200,
    });
  }

  async getConnection(id: string): Promise<CommerceConnectionRow> {
    const row = await store.findConnectionById(id);
    if (row === undefined) {
      throw new CommerceConnectionNotFoundError(id);
    }
    return row;
  }

  /**
   * REFRESH — the documented refresh grant through the adapter (Salla/Zid);
   * the sealed rotation in ONE write. The honest per-platform readings
   * refuse typed where the platform's own tokens do not refresh.
   */
  async refreshTokens(input: {
    readonly connectionId: string;
    readonly actorId: string | null;
  }): Promise<CommerceConnectionRow> {
    const connection = await this.getConnection(input.connectionId);
    if (connection.status === "DISCONNECTED") {
      throw new CommerceConnectionLifecycleConflictError(connection.id, connection.status, "the token refresh");
    }
    if (!REFRESHABLE_PLATFORMS.includes(connection.platform)) {
      throw new CommerceRefreshUnsupportedError(
        connection.platform,
        connection.platform === "shopify"
          ? "the documented offline access tokens do not expire — re-connect instead"
          : "the documented admin-created consumer keys do not expire — re-connect instead",
      );
    }
    if (connection.refreshTokenCiphertext === null
      || connection.refreshTokenIv === null
      || connection.refreshTokenTag === null) {
      throw new CommerceRefreshUnsupportedError(
        connection.platform,
        "the connection carries no sealed refresh token (the platform's grant issued none)",
      );
    }
    const adapter = this.adapters.get(connection.platform);
    if (adapter === undefined || adapter.refreshTokens === undefined) {
      throw new CommerceRefreshUnsupportedError(
        connection.platform,
        "no refresh adapter registered (set the platform's env credentials)",
      );
    }
    const sealedRefresh = {
      ciphertext: connection.refreshTokenCiphertext,
      iv: connection.refreshTokenIv,
      tag: connection.refreshTokenTag,
    };
    const grant = await adapter.refreshTokens({
      refreshToken: openCommerceToken(sealedRefresh),
      storeUrl: connection.storeUrl,
    });
    const accessToken = sealCommerceToken(grant.accessToken);
    const refreshToken = grant.refreshToken === null ? null : sealCommerceToken(grant.refreshToken);
    await store.rotateConnectionTokens({
      connectionId: connection.id,
      accessToken,
      refreshToken,
      tokenExpiresAt: tokenExpiryIso(grant),
      grantedScopes: grant.scopes.length > 0 ? [...grant.scopes] : null,
    });
    const refreshed = await this.getConnection(connection.id);
    await this.audit.record({
      action: "integrations.commerce_tokens_refreshed",
      entityType: "commerce_channel_connections",
      entityId: connection.id,
      actorId: input.actorId ?? undefined,
      after: {
        connectionNo: refreshed.connectionNo,
        tokenRotatedAt: refreshed.tokenRotatedAt,
        tokenExpiresAt: refreshed.tokenExpiresAt,
      },
    });
    return refreshed;
  }

  /**
   * HEALTH — the REAL last-call probe (the documented orders surface at
   * per_page=1): the outcome recorded verbatim; an auth failure carries
   * the TOKEN_EXPIRED transition (the 0166 ladder's own).
   */
  async healthCheck(input: {
    readonly connectionId: string;
    readonly actorId: string | null;
  }): Promise<CommerceConnectionRow> {
    const connection = await this.getConnection(input.connectionId);
    if (connection.status === "DISCONNECTED") {
      throw new CommerceConnectionLifecycleConflictError(connection.id, connection.status, "the health probe");
    }
    const adapter = this.adapters.get(connection.platform);
    if (adapter === undefined) {
      throw new CommerceRefreshUnsupportedError(
        connection.platform,
        "no adapter registered (set the platform's env credentials)",
      );
    }
    const accessToken = openCommerceToken({
      ciphertext: connection.accessTokenCiphertext,
      iv: connection.accessTokenIv,
      tag: connection.accessTokenTag,
    });
    let outcome: { ok: boolean; authFailure: boolean; error?: string };
    try {
      const probed = await adapter.probeHealth({
        accessToken,
        storeUrl: connection.storeUrl,
      });
      outcome = { ok: probed.ok, authFailure: probed.authFailure, error: probed.error };
    } catch (error) {
      // The transport's own failure (abort/timeout) is a REAL failed call —
      // recorded verbatim, never a fabricated healthy face.
      outcome = {
        ok: false,
        authFailure: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
    await store.recordCallOutcome({
      connectionId: connection.id,
      ok: outcome.ok,
      error: outcome.error ?? null,
      authFailure: outcome.authFailure,
    });
    const probedRow = await this.getConnection(connection.id);
    await this.audit.record({
      action: "integrations.commerce_health_probed",
      entityType: "commerce_channel_connections",
      entityId: connection.id,
      actorId: input.actorId ?? undefined,
      after: {
        connectionNo: probedRow.connectionNo,
        lastCallOk: probedRow.lastCallOk,
        lastError: probedRow.lastError,
        status: probedRow.status,
      },
    });
    return probedRow;
  }

  /** DISCONNECT — the deliberate act with its stamps (a state, never a removal). */
  async disconnect(input: {
    readonly connectionId: string;
    readonly actorId: string | null;
  }): Promise<CommerceConnectionRow> {
    const connection = await this.getConnection(input.connectionId);
    if (connection.status === "DISCONNECTED") {
      throw new CommerceConnectionLifecycleConflictError(connection.id, connection.status, "the disconnect");
    }
    await store.disconnectConnection(connection.id, input.actorId ?? connection.id);
    const disconnected = await this.getConnection(connection.id);
    await this.audit.record({
      action: "integrations.commerce_disconnected",
      entityType: "commerce_channel_connections",
      entityId: connection.id,
      actorId: input.actorId ?? undefined,
      after: {
        connectionNo: disconnected.connectionNo,
        status: disconnected.status,
        disconnectedAt: disconnected.disconnectedAt,
      },
    });
    return disconnected;
  }
}

/**
 * The connection's unsealed channel port (W-105/W-106's own seam): the
 * PHASE-023 port arm bound to the connection's unsealed credential — the
 * staging import + the push jobs resolve their adapter through this seam,
 * never a parallel credential path.
 */
export function channelPortForConnection(
  connection: CommerceConnectionRow,
  adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
): ReturnType<CommerceAdapter["channelPortFor"]> {
  const adapter = adapters.get(connection.platform);
  if (adapter === undefined) {
    throw new CommerceRefreshUnsupportedError(
      connection.platform,
      "no adapter registered (set the platform's env credentials)",
    );
  }
  return adapter.channelPortFor({
    accessToken: openCommerceToken({
      ciphertext: connection.accessTokenCiphertext,
      iv: connection.accessTokenIv,
      tag: connection.accessTokenTag,
    }),
    storeUrl: connection.storeUrl,
  });
}

/** The env-typed credential presence probe (the module wiring's own floor). */
export function integrationEnvConfigured(platform: CommercePlatform): boolean {
  switch (platform) {
    case "salla":
      return env.INTEGRATION_SALLA_CLIENT_ID !== undefined && env.INTEGRATION_SALLA_CLIENT_SECRET !== undefined;
    case "zid":
      return env.INTEGRATION_ZID_CLIENT_ID !== undefined && env.INTEGRATION_ZID_CLIENT_SECRET !== undefined;
    case "shopify":
      return env.INTEGRATION_SHOPIFY_CLIENT_ID !== undefined && env.INTEGRATION_SHOPIFY_CLIENT_SECRET !== undefined;
    case "woocommerce":
      return true;
  }
}
