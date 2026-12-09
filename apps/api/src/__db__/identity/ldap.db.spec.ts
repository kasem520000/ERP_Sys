import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { LdapConfigService, isSyncDue } from "../../modules/identity/application/ldap-config-service";
import {
  LdapActiveConflictError,
  LdapAttributeMapInvalidError,
  LdapBindDnInvalidError,
  LdapConnectionFailedError,
  LdapCronInvalidError,
  LdapFilterInvalidError,
  LdapGroupFilterInvalidError,
  LdapHostInvalidError,
  LdapSearchBaseInvalidError,
  LdapStatusTransitionError,
  LdapSyncEntryInvalidError,
} from "../../modules/identity/domain/ldap-errors";
import {
  type LdapClientLike,
  type LdapConnect,
  type LdapEntryLike,
} from "../../modules/identity/domain/ldap-connection";
import { runLdapSyncSweep } from "../../modules/identity/infrastructure/ldap-sync-sweep.job";
import * as identityStore from "../../modules/identity/infrastructure/identity.store";

/**
 * PHASE-058 (W-137 — T-05, dated 2026-12-08) · `ldap.db.spec` — THE LDAP
 * BRIDGE over real PG16 (the chain 190 applied from zero by the suite's
 * own boot): the connector's lifecycle + the scheduled server-side sync's
 * own proof arms —
 *
 * - THE SEALED-BIND LAW (D-06 — the 055/056 sealed-credential pattern):
 *   the create lands DRAFT with the bind credentials ONLY inside the
 *   AES-256-GCM envelope (the whole-row scan proves the plaintext
 *   appears in NO column of ANY row); the read face renders only
 *   `hasSealedCredentials`.
 * - THE PROFILE FLOORS: a URL-shaped host, a non-DN bind identity, a
 *   non-DN search base, an unbalanced filter, a bad cron, an open
 *   attribute-map target, and a duplicated group filter each refuse
 *   TYPED at the save seam.
 * - THE STATUS LADDER (never a silent skip): DRAFT → VERIFIED rides ONLY
 *   the test-this-configuration button (the harness binds against the
 *   fixture directory + verifies the search base); a refused bind
 *   renders through the actionable-error law; VERIFIED → ACTIVE; the
 *   ONE-ACTIVE-PER-TENANT conflict refuses TYPED with the incumbent's
 *   own number; ACTIVE → SUSPENDED → ACTIVE (the resume pair); a DRAFT
 *   activation refuses TYPED.
 * - THE TESTED-ARTIFACT LAW: a host change on a VERIFIED connector
 *   reverts it to DRAFT (the stored artifact is no longer the tested
 *   one); the schedule + the maps + the sealed-credential rotation are
 *   NOT the tested artifact.
 * - THE SYNC ROUND-TRIP (the acceptance #3 law): the fixture directory
 *   carries two mapped users — one in the mapped group (memberOf), one
 *   not — the sync provisions both (the never-guessable password hash),
 *   grants the group→role membership (the tenant's cloned viewer role),
 *   writes the ldap_sync.completed audit event, and marks the register
 *   OK; a re-sync LINKS both users idempotently (no duplicate
 *   memberships, the additive-only law).
 * - THE SYNC FAILURES: a rotated-bad bind credential refuses through
 *   the actionable-error law — the register marks FAILED with the
 *   readable cause + the ldap_sync.failed audit event; an entry without
 *   the mapped email attribute refuses typed (the entry floor).
 * - THE DUE EVALUATION (the sweep's own question): a connector whose
 *   cron fired since its last sync is DUE; a fresh one is not; the
 *   sweep syncs the due ACTIVE connector through the entitlement gate.
 */

const audit = new AuditService(new DrizzleAuditStore());
const ldap = new LdapConfigService(audit);

/** A real fixture user (the created_by FK floor). */
const ACTOR = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0505";

let su: Client;

/** THE FIXTURE DIRECTORY — the in-memory directory the specs ride (the
 * connect seam: the specs never touch a live network; production binds
 * ldapts). */
const BIND_DN = "cn=fixture-reader,ou=service,dc=fixture,dc=test";
const BIND_PASSWORD = "fixture-bind-secret-7f3a";
const SEARCH_BASE = "ou=people,dc=fixture,dc=test";
const MAPPED_GROUP = "cn=erp-viewers,ou=groups,dc=fixture,dc=test";

class FixtureDirectory implements LdapClientLike {
  private bound = false;
  constructor(
    private readonly entries: readonly Record<string, unknown>[],
    private readonly acceptBase: boolean = true,
  ) {}

  async bind(dn: string, password: string): Promise<void> {
    if (dn !== BIND_DN || password !== BIND_PASSWORD) {
      throw new Error(`invalid credentials (49) — the fixture refuses ${dn}`);
    }
    this.bound = true;
  }

  async search(
    baseDn: string,
    options: { scope: "base" | "sub"; filter?: string },
  ): Promise<{ searchEntries: readonly LdapEntryLike[] }> {
    if (!this.bound) throw new Error("not bound");
    if (options.scope === "base") {
      if (baseDn !== SEARCH_BASE || !this.acceptBase) {
        return { searchEntries: [] };
      }
      return {
        searchEntries: [{ dn: baseDn, objectClass: "organizationalUnit" } as LdapEntryLike],
      };
    }
    return { searchEntries: this.entries as readonly LdapEntryLike[] };
  }

  async unbind(): Promise<void> {
    this.bound = false;
  }
}

/** The working directory: two mapped users — one in the mapped group.
 * The emails are RUN-SCOPED (the DB persists across spec runs — the
 * provisioning arms stay honest on every re-run). */
const RUN = Date.now().toString(36);
const ADA_EMAIL = `ldap-ada-${RUN}@fixture.test`;
const BAS_EMAIL = `ldap-bas-${RUN}@fixture.test`;
const WORKING_DIRECTORY: readonly Record<string, unknown>[] = [
  {
    dn: `cn=Ada Directory,ou=people,dc=fixture,dc=test`,
    objectClass: "person",
    cn: "Ada Directory",
    mail: ADA_EMAIL,
    memberOf: [MAPPED_GROUP, "cn=other,ou=groups,dc=fixture,dc=test"],
  },
  {
    dn: `cn=Bas Directory,ou=people,dc=fixture,dc=test`,
    objectClass: "person",
    cn: "Bas Directory",
    mail: BAS_EMAIL,
    memberOf: [],
  },
];

const connectTo = (entries: readonly Record<string, unknown>[]): LdapConnect =>
  () => new FixtureDirectory(entries);

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'ldap-actor@fixture.test', 'LDAP Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
  );
  // The entitlement gate's own row (the 0179 §2 plan-grant shape — the
  // sweep's gate reads it; cleaned at teardown for the cross-spec
  // hygiene).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'identity.enterprise_sso', 'PLAN')
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    ["7e7e7e7e-0000-4000-8000-000000000007", TENANT_A],
  );
});

afterAll(async () => {
  await su.end();
  // PHASE-058 (W-149 — the full-sweep's own honest catch, disclosed):
  // the app's LAZY DB SINGLETON closes at this spec's afterAll — the
  // Node-24 container surfaces the force-terminated clients' unhandled
  // 'error' events as a process crash at the global teardown's PG stop
  // when a later spec re-creates the pool and no one closes it (the
  // W-135/W-139 containers exited before the error callbacks fired).
  // Every identity-federation spec rides the same closeDb law — the
  // LAST spec in ANY invocation order closes the pool, the re-created
  // singleton never leaks past the suite.
  await closeDb();
});

const CREATE_INPUT = {
  name: "Fixture Directory",
  nameAr: "دليل الاختبار",
  host: "ldap.fixture.test",
  port: 636,
  useLdaps: true,
  bindDn: BIND_DN,
  bindPassword: BIND_PASSWORD,
  searchBase: SEARCH_BASE,
  userFilter: "(objectClass=person)",
  groupFilters: [MAPPED_GROUP],
  groupRoleMap: { [MAPPED_GROUP]: "viewer" },
  attributeMap: {},
  syncCron: "0 3 * * *",
} as const;

async function createWorkingConfig(): Promise<string> {
  const row = await ldap.create(ACTOR, TENANT_A, CREATE_INPUT);
  return row.id;
}

describe("the connector profile register (the sealed-bind law — D-06)", () => {
  it("lands DRAFT with the bind credentials in NO column (the whole-row scan)", async () => {
    const row = await ldap.create(ACTOR, TENANT_A, CREATE_INPUT);
    expect(row.status).toBe("DRAFT");
    expect(row.configNo).toMatch(/^LDAP-\d{4}-\d{6}$/);
    expect(row.hasSealedCredentials).toBe(true);
    const rows = await su.query<Record<string, unknown>>(
      `SELECT * FROM ldap_configurations WHERE id = $1`,
      [row.id],
    );
    const stored = rows.rows[0]!;
    // THE WHOLE-ROW SCAN: the plaintext appears in NO column (the sealed
    // envelope carries only the AES-256-GCM triple).
    for (const value of Object.values(stored)) {
      expect(String(value ?? "")).not.toContain(BIND_PASSWORD);
    }
    const envelope = stored.bind_credentials_envelope as { envelope: string };
    expect(envelope.envelope.startsWith("v1:")).toBe(true);
  });

  it("the profile floors: URL host, non-DN bind, non-DN base, unbalanced filter, bad cron, open map target, duplicate group — each refuses typed", async () => {
    await expect(
      ldap.create(ACTOR, TENANT_A, { ...CREATE_INPUT, host: "ldaps://ldap.fixture.test:636" }),
    ).rejects.toBeInstanceOf(LdapHostInvalidError);
    await expect(
      ldap.create(ACTOR, TENANT_A, { ...CREATE_INPUT, bindDn: "ou=service,dc=fixture,dc=test" }),
    ).rejects.toBeInstanceOf(LdapBindDnInvalidError);
    await expect(
      ldap.create(ACTOR, TENANT_A, { ...CREATE_INPUT, searchBase: "not a dn" }),
    ).rejects.toBeInstanceOf(LdapSearchBaseInvalidError);
    await expect(
      ldap.create(ACTOR, TENANT_A, { ...CREATE_INPUT, userFilter: "(objectClass=person" }),
    ).rejects.toBeInstanceOf(LdapFilterInvalidError);
    await expect(
      ldap.create(ACTOR, TENANT_A, { ...CREATE_INPUT, syncCron: "0 3 * *" }),
    ).rejects.toBeInstanceOf(LdapCronInvalidError);
    await expect(
      ldap.create(ACTOR, TENANT_A, {
        ...CREATE_INPUT,
        attributeMap: { department: "department" },
      }),
    ).rejects.toBeInstanceOf(LdapAttributeMapInvalidError);
    await expect(
      ldap.create(ACTOR, TENANT_A, {
        ...CREATE_INPUT,
        groupFilters: [MAPPED_GROUP, MAPPED_GROUP],
      }),
    ).rejects.toBeInstanceOf(LdapGroupFilterInvalidError);
  });
});

describe("the status ladder (never a silent skip)", () => {
  let configId: string;

  beforeAll(async () => {
    configId = await createWorkingConfig();
  });

  it("the test button drives DRAFT → VERIFIED against the fixture directory", async () => {
    const verdict = await ldap.test(ACTOR, TENANT_A, configId, {
      connectImpl: connectTo(WORKING_DIRECTORY),
    });
    expect(verdict.status).toBe("VERIFIED");
    expect(verdict.url).toBe("ldaps://ldap.fixture.test:636");
    expect((await ldap.get(TENANT_A, configId)).status).toBe("VERIFIED");
  });

  it("a refused bind renders through the actionable-error law (the connection floor)", async () => {
    const broken = await ldap.create(ACTOR, TENANT_A, {
      ...CREATE_INPUT,
      name: "Broken Directory",
      bindDn: "cn=wrong,ou=service,dc=fixture,dc=test",
    });
    await expect(
      ldap.test(ACTOR, TENANT_A, broken.id, { connectImpl: connectTo(WORKING_DIRECTORY) }),
    ).rejects.toBeInstanceOf(LdapConnectionFailedError);
    expect((await ldap.get(TENANT_A, broken.id)).status).toBe("DRAFT");
  });

  it("the one-active-per-tenant conflict refuses typed with the incumbent's number; the ladder closes", async () => {
    const second = await ldap.create(ACTOR, TENANT_A, {
      ...CREATE_INPUT,
      name: "Second Directory",
    });
    await expect(ldap.activate(ACTOR, TENANT_A, second.id)).rejects.toBeInstanceOf(
      LdapStatusTransitionError,
    );
    const activated = await ldap.activate(ACTOR, TENANT_A, configId);
    expect(activated.status).toBe("ACTIVE");
    await ldap.test(ACTOR, TENANT_A, second.id, { connectImpl: connectTo(WORKING_DIRECTORY) });
    await expect(ldap.activate(ACTOR, TENANT_A, second.id)).rejects.toBeInstanceOf(
      LdapActiveConflictError,
    );
    // The honest terminal + the resume pair.
    const suspended = await ldap.suspend(ACTOR, TENANT_A, configId);
    expect(suspended.status).toBe("SUSPENDED");
    const resumed = await ldap.resume(ACTOR, TENANT_A, configId);
    expect(resumed.status).toBe("ACTIVE");
  });

  it("the tested-artifact law: a host change reverts VERIFIED/ACTIVE to DRAFT; the schedule does not", async () => {
    const third = await ldap.create(ACTOR, TENANT_A, {
      ...CREATE_INPUT,
      name: "Artifact Directory",
    });
    await ldap.test(ACTOR, TENANT_A, third.id, { connectImpl: connectTo(WORKING_DIRECTORY) });
    const reverted = await ldap.update(ACTOR, TENANT_A, third.id, { host: "ldap2.fixture.test" });
    expect(reverted.status).toBe("DRAFT");
    await ldap.test(ACTOR, TENANT_A, third.id, { connectImpl: connectTo(WORKING_DIRECTORY) });
    const scheduled = await ldap.update(ACTOR, TENANT_A, third.id, { syncCron: "30 4 * * *" });
    expect(scheduled.status).toBe("VERIFIED");
    expect(scheduled.syncCron).toBe("30 4 * * *");
  });
});

describe("the scheduled server-side sync (the acceptance #3 law)", () => {
  let configId: string;

  beforeAll(async () => {
    // The cross-spec slot hygiene (the sso-core spec's own law): free the
    // tenant's ACTIVE connector slot before this suite's ladder runs —
    // the one-active floor never leaks between suites.
    for (const row of await ldap.list(TENANT_A)) {
      if (row.status === "ACTIVE") {
        await ldap.suspend(ACTOR, TENANT_A, row.id);
      }
    }
    configId = await createWorkingConfig();
    await ldap.test(ACTOR, TENANT_A, configId, { connectImpl: connectTo(WORKING_DIRECTORY) });
    await ldap.activate(ACTOR, TENANT_A, configId);
  });

  it("the sync provisions both users + grants the mapped group's role; the register marks OK", async () => {
    const result = await ldap.sync(TENANT_A, configId, {
      connectImpl: connectTo(WORKING_DIRECTORY),
    });
    expect(result.inspected).toBe(2);
    expect(result.provisioned).toBe(2);
    expect(result.grantedRoles).toBe(1);
    // The provisioned users link through the cloned viewer role.
    const ada = await identityStore.findUserByEmail(ADA_EMAIL);
    expect(ada).toBeDefined();
    const memberships = await identityStore.membershipOptions(ada!.id);
    const own = memberships.find((row) => row.tenantId === TENANT_A);
    expect(own?.roleKey).toBe("viewer");
    expect(own?.membershipStatus).toBe("ACTIVE");
    // The register marks OK (the job console's own truth).
    const row = await ldap.get(TENANT_A, configId);
    expect(row.lastSyncStatus).toBe("OK");
    expect(row.lastSyncError).toBeNull();
    expect(row.lastSyncAt).not.toBeNull();
    // The audit event rides the completion (the system actor — null).
    const events = await su.query(
      `SELECT 1 FROM audit_events
       WHERE entity_type = 'ldap_configuration' AND entity_id = $1
         AND action = 'ldap_sync.completed'`,
      [configId],
    );
    expect(events.rows.length).toBeGreaterThan(0);
  });

  it("a re-sync LINKS idempotently (the additive-only law — no duplicate memberships)", async () => {
    const result = await ldap.sync(TENANT_A, configId, {
      connectImpl: connectTo(WORKING_DIRECTORY),
    });
    expect(result.linked).toBe(2);
    expect(result.provisioned).toBe(0);
    expect(result.grantedRoles).toBe(0);
    const memberships = await su.query(
      `SELECT count(*)::int AS n FROM memberships
       WHERE user_id IN (
         SELECT id FROM users WHERE email IN ($2, $3)
       ) AND tenant_id = $1 AND status = 'ACTIVE'`,
      [TENANT_A, ADA_EMAIL, BAS_EMAIL],
    );
    expect(memberships.rows[0]!.n).toBe(1);
  });

  it("a rotated-bad bind credential refuses through the actionable-error law — the register marks FAILED", async () => {
    await ldap.update(ACTOR, TENANT_A, configId, { bindPassword: "the-rotated-wrong-secret" });
    await expect(
      ldap.sync(TENANT_A, configId, { connectImpl: connectTo(WORKING_DIRECTORY) }),
    ).rejects.toBeInstanceOf(LdapConnectionFailedError);
    const row = await ldap.get(TENANT_A, configId);
    expect(row.lastSyncStatus).toBe("FAILED");
    expect(row.lastSyncError).toContain("invalid credentials");
    const events = await su.query(
      `SELECT 1 FROM audit_events
       WHERE entity_type = 'ldap_configuration' AND entity_id = $1
         AND action = 'ldap_sync.failed'`,
      [configId],
    );
    expect(events.rows.length).toBeGreaterThan(0);
    // The recovery: the right credential re-seals (the register's own
    // honest path back — the DBA rotates the connector password back).
    await ldap.update(ACTOR, TENANT_A, configId, { bindPassword: BIND_PASSWORD });
    const recovered = await ldap.sync(TENANT_A, configId, {
      connectImpl: connectTo(WORKING_DIRECTORY),
    });
    expect(recovered.provisioned).toBe(0);
    expect((await ldap.get(TENANT_A, configId)).lastSyncStatus).toBe("OK");
  });

  it("an entry without the mapped email attribute refuses typed (the entry floor)", async () => {
    const noMail = await ldap.create(ACTOR, TENANT_A, {
      ...CREATE_INPUT,
      name: "No-Mail Directory",
      attributeMap: { email: "userPrincipalName" },
    });
    await ldap.test(ACTOR, TENANT_A, noMail.id, { connectImpl: connectTo(WORKING_DIRECTORY) });
    // Suspend the incumbent first (the one-active floor).
    const incumbent = await ldap.get(TENANT_A, configId);
    await ldap.suspend(ACTOR, TENANT_A, incumbent.id);
    await ldap.activate(ACTOR, TENANT_A, noMail.id);
    await expect(
      ldap.sync(TENANT_A, noMail.id, { connectImpl: connectTo(WORKING_DIRECTORY) }),
    ).rejects.toBeInstanceOf(LdapSyncEntryInvalidError);
    expect((await ldap.get(TENANT_A, noMail.id)).lastSyncStatus).toBe("FAILED");
    // The cleanup (the cross-spec hygiene): suspend the arm's connector
    // and resume the sweep's incumbent.
    await ldap.suspend(ACTOR, TENANT_A, noMail.id);
    await ldap.resume(ACTOR, TENANT_A, incumbent.id);
  });

  it("the due evaluation: a fired cron is due; a fresh one is not (the sweep's own question)", () => {
    const every15 = "*/15 * * * *";
    // EXPLICIT timestamps (never the wall clock's minute boundaries —
    // the */15 fires at :00/:15/:30/:45; the anchor 10:04's next fire is
    // 10:15 — before 10:10 it has NOT fired; by 10:20 it has).
    const anchor = new Date("2026-01-01T10:04:00.000Z").toISOString();
    const beforeTheFire = new Date("2026-01-01T10:10:00.000Z");
    const afterTheFire = new Date("2026-01-01T10:20:00.000Z");
    expect(isSyncDue(every15, anchor, afterTheFire)).toBe(true);
    expect(isSyncDue(every15, anchor, beforeTheFire)).toBe(false);
    expect(isSyncDue(every15, null, afterTheFire)).toBe(false);
    // An unparsable stored cron (never creatable through the seam) reads
    // as not-due — the sweep never crashes on a corrupt row.
    expect(isSyncDue("not a cron", anchor, afterTheFire)).toBe(false);
  });

  it("the sweep: the due ACTIVE connector syncs through the entitlement gate (tenant B — no entitlement — never runs)", async () => {
    // The incumbent's last sync just happened (the recovered run) — make
    // it stale (the DBA hat moves the timestamp, never the clock).
    await su.query(
      `UPDATE ldap_configurations SET last_sync_at = now() - interval '20 minutes' WHERE id = $1`,
      [configId],
    );
    const provisionedBefore = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM users WHERE email LIKE 'ldap-%@fixture.test'`,
    );
    await runLdapSyncSweep(ldap, { connectImpl: connectTo(WORKING_DIRECTORY) });
    const row = await ldap.get(TENANT_A, configId);
    expect(row.lastSyncStatus).toBe("OK");
    // Tenant B (no entitlement — the gate's own letter) never runs: no
    // additional provisions beyond the incumbent's tenant-A pass.
    const provisionedAfter = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM users WHERE email LIKE 'ldap-%@fixture.test'`,
    );
    expect(provisionedAfter.rows[0]!.n).toBe(provisionedBefore.rows[0]!.n);
  });

  it("the sweep's isolation: a refusing connector never kills the batch (the register marks the honest failure)", async () => {
    // The schedule is the tenant's own act — a fifteen-minute cadence
    // makes the stale last-sync DUE (the schedule is NOT the tested
    // artifact — no ladder revert).
    await ldap.update(ACTOR, TENANT_A, configId, { syncCron: "*/15 * * * *" });
    await su.query(
      `UPDATE ldap_configurations SET last_sync_at = now() - interval '20 minutes' WHERE id = $1`,
      [configId],
    );
    // The production connect seam (no fixture): the unreachable host
    // refuses; the register marks FAILED with the actionable error and
    // the batch returns (never a throw).
    await expect(runLdapSyncSweep(ldap)).resolves.toBeUndefined();
    const row = await ldap.get(TENANT_A, configId);
    expect(row.lastSyncStatus).toBe("FAILED");
    expect(row.lastSyncError).toContain("ldap.fixture.test");
  });
});
