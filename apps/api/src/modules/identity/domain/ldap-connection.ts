import { Client } from "ldapts";

import { LdapConnectionFailedError } from "./ldap-errors";

/**
 * PHASE-058 (W-137 — T-05, CR-29/IN-29, dated 2026-12-08): THE LDAP
 * CONNECTION HARNESS — the SERVER-SIDE connector's own substrate (D-06:
 * `ldapts` 9.3.6, the exact resolved version declared; the client NEVER
 * ships to the web — no direct browser LDAP, ever).
 *
 * - THE CLIENT SEAM (`LdapClientLike`): the narrow face the connector
 *   rides — bind · search · unbind, nothing else. Production binds the
 *   ldapts `Client` (the default connect factory); the DB specs inject
 *   the in-memory fixture directory through the SAME seam (the sso
 *   spec's customFetch class — the specs never touch a live network).
 * - THE TIMEOUT LAW: every connector carries an explicit operation +
 *   connect timeout (a wedged directory never wedges the sweep batch).
 * - THE ACTIONABLE-ERROR LAW (the acceptance #3 letter): every refusal
 *   renders through `LdapConnectionFailedError` with the URL and the
 *   cause the server gave — the job console's own readable surface.
 */

/** The narrow client face the connector rides (the ldapts method shape,
 * narrowed to the three operations the bridge ever performs). */
export interface LdapClientLike {
  bind(dn: string, password: string): Promise<void>;
  search(
    baseDn: string,
    options: { scope: "base" | "sub"; filter?: string; attributes?: readonly string[]; sizeLimit?: number },
  ): Promise<{ searchEntries: readonly LdapEntryLike[] }>;
  unbind(): Promise<void>;
}

/** A directory entry (the ldapts `Entry` narrowed: the DN + free-form
 * attribute values — string | string[] | Buffer | Buffer[]). */
export interface LdapEntryLike {
  readonly dn: string;
  readonly [attribute: string]: unknown;
}

/** The connect factory — one client per connector run (the sweep never
 * pools, never shares a bound session across tenants). */
export type LdapConnect = (url: string, options: LdapTimeouts) => LdapClientLike;

/** The explicit timeouts (a wedged directory never wedges the batch). */
export interface LdapTimeouts {
  readonly timeoutMs: number;
}

/** The production connect factory — ldapts 9.3.6 (D-06's declared exact
 * version; the client lives server-side only). */
export const defaultLdapConnect: LdapConnect = (url, options) =>
  new Client({ url, timeout: options.timeoutMs, connectTimeout: options.timeoutMs }) as unknown as LdapClientLike;

/** The connector's default timeouts (the bounded-job law: the sweep's
 * per-config run is bounded in time, never an open hang). */
export const LDAP_CONNECT_TIMEOUT_MS = 10_000;
export const LDAP_OPERATION_TIMEOUT_MS = 30_000;

export function ldapUrlOf(host: string, port: number, useLdaps: boolean): string {
  return `${useLdaps ? "ldaps" : "ldap"}://${host}:${port}`;
}

/** Normalizes an ldapts attribute value (string | string[] | Buffer |
 * Buffer[]) to its first string form (the mapping's own read face). */
export function firstStringOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    const first = value[0];
    if (typeof first === "string") return first;
    if (Buffer.isBuffer(first)) return first.toString("utf8");
    return null;
  }
  if (Buffer.isBuffer(value)) return value.toString("utf8");
  return null;
}

/** Normalizes an attribute value to its string-array form (the memberOf
 * read face). */
export function stringArrayOf(value: unknown): readonly string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) {
    return value
      .map((entry) =>
        typeof entry === "string" ? entry : Buffer.isBuffer(entry) ? entry.toString("utf8") : null,
      )
      .filter((entry): entry is string => entry !== null);
  }
  if (Buffer.isBuffer(value)) return [value.toString("utf8")];
  return [];
}

export interface LdapConnectorProfile {
  readonly host: string;
  readonly port: number;
  readonly useLdaps: boolean;
  readonly bindDn: string;
  readonly bindPassword: string;
  readonly searchBase: string;
  readonly userFilter: string;
}

/**
 * THE VERIFY HARNESS — the test-this-configuration button's own arm
 * (D-06: the tenant's own button verifies BEFORE the ladder opens) and
 * the sweep's verify step: bind with the sealed credentials, then a
 * base-scope search on the search base (the base entry must exist — a
 * typo'd DN surfaces here, at the button, never at 3 AM in the cron).
 * Every refusal renders through the actionable-error law.
 */
export async function runLdapVerify(
  profile: LdapConnectorProfile,
  connect: LdapConnect = defaultLdapConnect,
): Promise<{ url: string; baseExists: boolean }> {
  const url = ldapUrlOf(profile.host, profile.port, profile.useLdaps);
  const client = connect(url, { timeoutMs: LDAP_OPERATION_TIMEOUT_MS });
  let bound = false;
  try {
    try {
      await client.bind(profile.bindDn, profile.bindPassword);
      bound = true;
    } catch (error) {
      throw new LdapConnectionFailedError(
        url,
        error instanceof Error ? error.message : String(error),
      );
    }
    let baseExists = false;
    try {
      const base = await client.search(profile.searchBase, { scope: "base" });
      baseExists = base.searchEntries.length > 0;
    } catch (error) {
      throw new LdapConnectionFailedError(
        url,
        `the search base ${profile.searchBase} did not answer a base lookup: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    if (!baseExists) {
      throw new LdapConnectionFailedError(
        url,
        `the search base ${profile.searchBase} does not exist on this directory`,
      );
    }
    return { url, baseExists };
  } finally {
    if (bound) {
      await client.unbind().catch(() => undefined);
    }
  }
}

/**
 * THE USER SEARCH — the sync's own read: every entry under the search
 * base matching the tenant's user filter (the mapped attributes + the
 * memberOf axis, bounded by sizeLimit — the bounded-job law).
 */
export async function runLdapUserSearch(
  profile: LdapConnectorProfile,
  attributes: readonly string[],
  sizeLimit: number,
  connect: LdapConnect = defaultLdapConnect,
): Promise<readonly LdapEntryLike[]> {
  const url = ldapUrlOf(profile.host, profile.port, profile.useLdaps);
  const client = connect(url, { timeoutMs: LDAP_OPERATION_TIMEOUT_MS });
  let bound = false;
  try {
    try {
      await client.bind(profile.bindDn, profile.bindPassword);
      bound = true;
    } catch (error) {
      throw new LdapConnectionFailedError(
        url,
        error instanceof Error ? error.message : String(error),
      );
    }
    let entries: readonly LdapEntryLike[];
    try {
      const result = await client.search(profile.searchBase, {
        scope: "sub",
        filter: profile.userFilter,
        attributes,
        sizeLimit,
      });
      entries = result.searchEntries;
    } catch (error) {
      throw new LdapConnectionFailedError(
        url,
        `the user search refused: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return entries;
  } finally {
    if (bound) {
      await client.unbind().catch(() => undefined);
    }
  }
}
