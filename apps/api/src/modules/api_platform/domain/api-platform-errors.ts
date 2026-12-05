import { DomainError } from "@erp/domain-core";

/**
 * PHASE-055 (W-83 — T-03, IN-20/H-21) API-platform domain errors. Codes are
 * stable API contracts (ERROR_MODEL §4) — the HTTP layer maps each to its
 * status; A7-sensitive not-founds render identically for unknown-vs-foreign
 * ids (no existence disclosure). INV-040 is the phase's only reserved id —
 * this module NEVER posts (ledger-free by design, red line §6.3).
 */

export class ApiKeyNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("API_KEY_NOT_FOUND", `api key ${id} does not exist in this tenant`);
  }
}

/** The generic credential refusal — no existence disclosure at the
 * credential plane (the A7 discipline; unknown and foreign keys render
 * identically). */
export class ApiKeyInvalidError extends DomainError {
  constructor() {
    super("API_KEY_INVALID", "the presented api key is invalid");
  }
}

/** The public plane's presentation refusal — no key on the request. */
export class ApiKeyRequiredError extends DomainError {
  constructor() {
    super("API_KEY_REQUIRED", "the /api/public plane requires an api key (Authorization: Bearer erp_… or X-API-Key)");
  }
}

/** The public plane's eligibility refusal — the path has no public twin
 * (the D-09 filter: the platform/identity/tenancy planes are excluded). */
export class ApiKeyRouteNotPublicError extends DomainError {
  constructor(publicPath: string) {
    super(
      "API_KEY_ROUTE_NOT_PUBLIC",
      `the route ${publicPath} is not part of the public api surface`,
      { publicPath },
    );
  }
}

/** The scope enforcement floor (INV-040's second face, acceptance #2):
 * the route's permission is named in the payload — the key's scopes never
 * reach it. */
export class ApiKeyScopeRequiredError extends DomainError {
  constructor(keyId: string, requiredScope: string) {
    super(
      "API_KEY_SCOPE_REQUIRED",
      `this route requires the scope ${requiredScope} — the presented key does not carry it`,
      { keyId, requiredScope },
    );
  }
}

/** PHASE-055 (W-85 — T-05, D-10): the rate-limit floor — the 429 typed
 * envelope with the window-reset semantics: the retryAfterSeconds carried
 * in the details AND as the property (the Retry-After header rides the
 * error filter's retryAfterOf mapping — the RATE_LIMITED precedent). */
export class ApiKeyRateLimitedError extends DomainError {
  constructor(
    readonly keyId: string,
    readonly retryAfterSeconds: number,
  ) {
    super(
      "API_KEY_RATE_LIMITED",
      `the presented api key exceeded its rate-limit window — retry after ${retryAfterSeconds} seconds`,
      { keyId, retryAfterSeconds },
    );
  }
}

/** PHASE-055 (W-85 — T-05, D-10 — the exact-match law): the IP allowlist
 * floor — the empty list = allow-all; a non-empty list requires the
 * source IP to match one entry EXACTLY (CIDR deliberately not shipped —
 * the exact-match law, never a silent parse). */
export class ApiKeyIpNotAllowedError extends DomainError {
  constructor(keyId: string) {
    super(
      "API_KEY_IP_NOT_ALLOWED",
      "the request's source address is not on the presented key's ip allowlist",
      { keyId },
    );
  }
}

export class ApiKeyRevokedError extends DomainError {
  constructor(id: string) {
    super("API_KEY_REVOKED", `api key ${id} is revoked — the credential is refused`, { id });
  }
}

export class ApiKeyExpiredError extends DomainError {
  constructor(id: string, expiredAt: string) {
    super("API_KEY_EXPIRED", `api key ${id} expired at ${expiredAt} — the credential is refused`, {
      id,
      expiredAt,
    });
  }
}

export class ApiKeyRotationPairError extends DomainError {
  constructor(id: string) {
    super(
      "API_KEY_ROTATION_PAIR_INVALID",
      `api key ${id} is not in the rotation-pair shape (a rotated key is REVOKED with its successor linked in the SAME transaction)`,
      { id },
    );
  }
}

export class ApiScopeUnknownError extends DomainError {
  constructor(scope: string) {
    super(
      "API_SCOPE_UNKNOWN",
      `scope ${scope} is not in the permissions matrix — a key can never hold a scope outside it (INV-040's scope floor)`,
      { scope },
    );
  }
}

export class ApiScopePrivilegeFloorError extends DomainError {
  constructor(details: { scope: string }) {
    super(
      "API_SCOPE_PRIVILEGE_FLOOR",
      `scope ${details.scope} exceeds the issuing principal's own permissions — a key can never hold a scope its issuer lacks`,
      details,
    );
  }
}

export class ApiKeyScopesRequiredError extends DomainError {
  constructor() {
    super("API_KEY_SCOPES_REQUIRED", "an api key must carry at least one scope");
  }
}

export class ApiKeyNameRequiredError extends DomainError {
  constructor() {
    super("API_KEY_NAME_REQUIRED", "an api key must carry a display name");
  }
}

/** PHASE-055 (W-88 — T-08, D-12): the webhook engine's typed family.
 * Codes are stable API contracts (ERROR_MODEL §4) — the A7 discipline
 * holds: not-found renders identically for unknown-vs-foreign ids. */

export class WebhookUrlError extends DomainError {
  constructor(url: string) {
    super(
      "WEBHOOK_URL_INVALID",
      `the webhook url ${url} is not an https endpoint (the transport floor — http is never shipped)`,
      { url },
    );
  }
}

export class WebhookEventTypesRequiredError extends DomainError {
  constructor() {
    super("WEBHOOK_EVENT_TYPES_REQUIRED", "a webhook endpoint must subscribe to at least one event type");
  }
}

export class WebhookEventTypeUnknownError extends DomainError {
  constructor(eventType: string) {
    super(
      "WEBHOOK_EVENT_TYPE_UNKNOWN",
      `event type ${eventType} is not a declared platform event (the eight workflow.* topics + the CDC entity events — the eligibility floor, never a silent subscription)`,
      { eventType },
    );
  }
}

export class WebhookNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("WEBHOOK_NOT_FOUND", `webhook endpoint ${id} does not exist in this tenant`);
  }
}

export class WebhookEndpointDisabledError extends DomainError {
  constructor(id: string) {
    super(
      "WEBHOOK_ENDPOINT_DISABLED",
      `webhook endpoint ${id} is DISABLED — re-enable it before this act (the resend never fires a disabled endpoint)`,
      { id },
    );
  }
}

export class WebhookDeliveryNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("WEBHOOK_DELIVERY_NOT_FOUND", `webhook delivery ${id} does not exist for this endpoint`);
  }
}

/** PHASE-055 (W-89 — T-09, D-13): the CDC change streams' typed family. */

export class StreamEntityUnknownError extends DomainError {
  constructor(entity: string) {
    super(
      "STREAM_ENTITY_UNKNOWN",
      `the entity ${entity} is not a whitelisted CDC stream (the three: invoice · payment · partner — D-13's own whitelist, never a silent stream)`,
      { entity },
    );
  }
}

export class StreamEndpointRequiredError extends DomainError {
  constructor() {
    super(
      "STREAM_ENDPOINT_REQUIRED",
      "the stream replay requires the endpoint query parameter (the delivery ledger's own replay source is an endpoint's own sequence — never an implicit cross-endpoint merge)",
    );
  }
}

export class StreamEndpointNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("STREAM_ENDPOINT_NOT_FOUND", `stream endpoint ${id} does not exist in this tenant`);
  }
}
