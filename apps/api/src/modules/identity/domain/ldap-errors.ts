import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-137 — T-05, CR-28/IN-29, dated 2026-12-08): the LDAP
 * bridge's typed error family (D-06 — the master plan's settled reading:
 * a SERVER-SIDE connector per tenant — the profile host/LDAPS, bind DN +
 * credentials through the secret envelope, search base, group filters,
 * attribute map, sync schedule; the pg-boss sync job verifies + syncs
 * users on schedule; failures surface with actionable errors; NO direct
 * browser LDAP, ever). Codes are stable API contracts (ERROR_MODEL §4) —
 * the HTTP layer maps each to its status; A7-sensitive not-founds render
 * identically for unknown-vs-foreign ids (no existence disclosure).
 *
 * This module NEVER posts (ledger-free by design — the bridge maps
 * identity records, it never journals; the red line §6.3).
 */

export class LdapConfigNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("LDAP_CONFIG_NOT_FOUND", `ldap configuration ${id} does not exist in this tenant`);
  }
}

/** The display-name floor (the register's own required act). */
export class LdapNameRequiredError extends DomainError {
  constructor() {
    super("LDAP_NAME_REQUIRED", "the connector must carry a display name (1–200 chars)");
  }
}

/** The host floor — a bare hostname (never a URL; the protocol rides
 * use_ldaps, the port rides port — the DB CHECK's own complement). */
export class LdapHostInvalidError extends DomainError {
  constructor(host: string) {
    super("LDAP_HOST_INVALID", `the host ${host} is not a bare LDAP hostname (the protocol rides use_ldaps, the port rides port — never a URL)`, {
      host,
    });
  }
}

/** The bind-DN floor (the DB CHECK's documented service-side complement:
 * `cn=…` prefixed, non-empty). */
export class LdapBindDnInvalidError extends DomainError {
  constructor(dn: string) {
    super("LDAP_BIND_DN_INVALID", `the bind DN ${dn} must start with cn= and carry a real distinguished name`, {
      dn,
    });
  }
}

/** The bind credentials floor — the connector needs the password to
 * verify + sync; an empty string is not a secret. */
export class LdapBindCredentialsInvalidError extends DomainError {
  constructor(cause: string) {
    super("LDAP_BIND_CREDENTIALS_INVALID", `the bind credentials are invalid: ${cause}`, {
      cause,
    });
  }
}

/** The search-base floor. */
export class LdapSearchBaseInvalidError extends DomainError {
  constructor(base: string) {
    super("LDAP_SEARCH_BASE_INVALID", `the search base ${base} must be a distinguished name (3–1024 chars)`, {
      base,
    });
  }
}

/** The sync schedule floor — a five-field cron expression (the DB
 * CHECK's own shape, validated with the readable refusal first). */
export class LdapCronInvalidError extends DomainError {
  constructor(cron: string) {
    super("LDAP_CRON_INVALID", `the sync schedule ${cron} is not a valid five-field cron expression`, {
      cron,
    });
  }
}

/** The user-filter floor — a balanced LDAP filter string (the light
 * shape floor; the connector passes it verbatim to the server, which
 * remains the final judge). */
export class LdapFilterInvalidError extends DomainError {
  constructor(filter: string) {
    super("LDAP_FILTER_INVALID", `the LDAP filter ${filter} is not a balanced filter expression`, {
      filter,
    });
  }
}

/** The group→role map floor: every KEY must be a plausible DN and every
 * VALUE a non-empty role key (≤100). */
export class LdapGroupRoleMapInvalidError extends DomainError {
  constructor(cause: string) {
    super("LDAP_GROUP_ROLE_MAP_INVALID", `the group→role map is invalid: ${cause}`, {
      cause,
    });
  }
}

/** The attribute-map floor — the closed target set (email · fullName ·
 * externalId — never an open string surface). */
export class LdapAttributeMapInvalidError extends DomainError {
  constructor(cause: string) {
    super("LDAP_ATTRIBUTE_MAP_INVALID", `the attribute map is invalid: ${cause}`, {
      cause,
    });
  }
}

/** The group-filters floor — an array of plausible DNs. */
export class LdapGroupFilterInvalidError extends DomainError {
  constructor(cause: string) {
    super("LDAP_GROUP_FILTER_INVALID", `the group filters are invalid: ${cause}`, {
      cause,
    });
  }
}

/** The status ladder (never a silent skip — the tenant's own
 * test-this-configuration button drives DRAFT → VERIFIED). */
export class LdapStatusTransitionError extends DomainError {
  constructor(from: string, to: string, cause: string) {
    super("LDAP_STATUS_TRANSITION_INVALID", `the ldap status ${from} cannot transition to ${to}: ${cause}`, {
      from,
      to,
      cause,
    });
  }
}

/** ONE ACTIVE connector per tenant (the partial unique's typed face —
 * the incumbent's own number renders in the refusal). */
export class LdapActiveConflictError extends DomainError {
  constructor(incumbentNo: string) {
    super("LDAP_ACTIVE_CONFLICT", `the tenant already runs the ACTIVE ldap connector ${incumbentNo} (one active connector per tenant)`, {
      incumbentNo,
    });
  }
}

/** THE CONNECTION FLOOR (the test button + the sync, the acceptance #3
 * law's actionable-error carrier): the bind/verify refused — the typed
 * message names the host, the port, and the cause the server gave. */
export class LdapConnectionFailedError extends DomainError {
  constructor(url: string, cause: string) {
    super("LDAP_CONNECTION_FAILED", `the ldap server ${url} refused the connector: ${cause}`, {
      url,
      cause,
    });
  }
}

/** THE SYNC FLOOR — a directory entry that fails the mapping (no email
 * attribute, or a duplicate email the directory itself carries). */
export class LdapSyncEntryInvalidError extends DomainError {
  constructor(dn: string, cause: string) {
    super("LDAP_SYNC_ENTRY_INVALID", `the directory entry ${dn} cannot map: ${cause}`, {
      dn,
      cause,
    });
  }
}
