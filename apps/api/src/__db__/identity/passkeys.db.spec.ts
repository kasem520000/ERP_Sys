import { createHash, createPublicKey, generateKeyPairSync, sign as cryptoSign } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";
import { isoBase64URL, isoCBOR } from "@simplewebauthn/server/helpers";

import { ensureTestDb, superuserClient } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { reloadEnv } from "../../config/env";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PasswordService } from "../../modules/identity/application/password-service";
import { SessionService } from "../../modules/identity/application/session-service";
import { LoginService } from "../../modules/identity/application/login-service";
import { MfaService } from "../../modules/identity/application/mfa-service";
import { PasskeyService } from "../../modules/identity/application/passkey-service";
import {
  PasskeyAssertionInvalidError,
  PasskeyChallengeInvalidError,
  PasskeyCounterRegressionError,
  PasskeyNotFoundError,
} from "../../modules/identity/domain/passkey-errors";
import {
  mfaMandatedForUser,
  resolveMfaRequiredRoles,
} from "../../modules/identity/domain/mfa-policy";
import {
  resetChallengeStore,
  PASSKEY_CHALLENGE_TTL_MS,
} from "../../modules/identity/infrastructure/passkey-challenge-state";
import * as store from "../../modules/identity/infrastructure/identity.store";
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";

/**
 * PHASE-058 (W-138 — T-06, dated 2026-12-08) · `passkeys.db.spec` — THE
 * PASSKEY PLANE + THE MFA LADDER over real PG16 (the chain 190 applied
 * from zero by the suite's own boot): the WebAuthn ceremonies proven
 * against the REAL @simplewebauthn/server verifier —
 *
 * - THE AUTHENTICATOR HAT (the sso spec's IdP-hat class verbatim): the
 *   spec mints a REAL ECDSA P-256 keypair and builds genuine WebAuthn
 *   artifacts — the attestation (the CBOR "none" format + the COSE
 *   public key through the verifier's own isoCBOR encoder) and the
 *   assertion (the authenticatorData + the clientDataJSON + the ECDSA
 *   signature over their concatenation). NOTHING is stubbed at the
 *   verification seam: the REAL verifier runs on every arm.
 * - THE ENROLLMENT ROUND-TRIP: the options → the single-use challenge →
 *   the attestation verifies (the origin + the RP ID binding) → the
 *   credential lands with the nickname + the counter at zero; a REPLAYED
 *   challenge never enrolls twice; a WRONG-ORIGIN attestation refuses
 *   typed.
 * - THE ASSERTION ROUND-TRIP (the login MFA arm — "a passkey satisfies
 *   MFA exactly as TOTP does"): the public assertion options → the
 *   assertion verifies → the counter + the last-used stamp advance; a
 *   REPLAYED assertion never verifies twice; a TAMPERED signature
 *   refuses typed; A FOREIGN USER'S credential refuses identically.
 * - THE CLONE-DETECTION LAW (the sign-counter regression): an assertion
 *   reporting a counter at or below the stored one refuses TYPED —
 *   never a silent pass.
 * - THE LADDER (D-08 — the additive reading): the resolution's five arms
 *   (absent → the shipped plan/custom resolution rides unchanged; none →
 *   optional tenant-wide; required → mandatory; required + the
 *   exception → the shipped role reading; required + a plan-mandated
 *   role + the exception → STILL mandated — never a narrowing) + the
 *   LOGIN integration (a passkey-holding user logs in WITH the assertion
 *   and NOT with a TOTP code; a non-MFA login under "required" blocks
 *   423 with enrollmentRequired; the exception user rides the shipped
 *   path).
 * - THE RECOVERY PATH (D-07): the revoke deactivates the credential (a
 *   revoked credential never authenticates again); the row SURVIVES (the
 *   honest terminal — this register has NO delete); the A7 pair (an
 *   unknown id refuses typed).
 */

const PLAN_BUSINESS = "30000000-0000-4000-8000-000000000002";
const PASSWORD = "passkey-matrix-passphrase-9";
/** The harness binding (the LDAP connect class — the spec's own origin,
 * never the deployed WEB_BASE_URL). */
const HARNESS = { rpID: "localhost", origin: "https://localhost:5173" } as const;

const audit = new AuditService(new DrizzleAuditStore());
const password = new PasswordService();
const sessions = new SessionService();
const passkeys = new PasskeyService(audit);

let su: Client;
let tenantId: string;
let userAId: string;
let userAEmail: string;

// ---------------------------------------------------------------------------
// THE AUTHENTICATOR HAT — a REAL P-256 credential (nothing stubbed).
// ---------------------------------------------------------------------------

/** THE AUTHENTICATOR CLASS — each enrollment mints a FRESH pair + a
 * fresh credential id (the register's unique constraint is per
 * (tenant, user, credential) — the fixture owns one authenticator per
 * enrollment, exactly like a real device). */
class FixtureAuthenticator {
  readonly credentialId: string;
  private readonly keypair: ReturnType<typeof generateKeyPairSync>;
  private readonly jwk: { x: string; y: string };

  constructor() {
    this.keypair = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    this.jwk = this.keypair.publicKey.export({ format: "jwk" }) as { x: string; y: string };
    this.credentialId = Buffer.from(generateUuidV7() + generateUuidV7(), "utf8")
      .toString("base64url")
      .slice(0, 64);
  }

  /** The COSE public key (ES256: kty 2 · alg -7 · crv 1 · x · y). */
  private cosePublicKey(): Uint8Array {
    const xBytes = Buffer.from(this.jwk.x, "base64url");
    const yBytes = Buffer.from(this.jwk.y, "base64url");
    return isoCBOR.encode(
      new Map<number, number | Uint8Array>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, xBytes],
        [-3, yBytes],
      ]),
    );
  }

  /** The registration authData: rpIdHash + flags(UP|UV|AT) + counter(0) +
   * aaguid + the credential id + the COSE public key. */
  private registrationAuthData(): Buffer {
    const rpIdHash = sha256(Buffer.from(HARNESS.rpID, "utf8"));
    const aaguid = Buffer.alloc(16, 0);
    const credIdBuf = Buffer.from(this.credentialId, "base64url");
    const head = Buffer.concat([
      rpIdHash,
      Buffer.from([0x45]), // UP | UV | AT — the verifier demands user verification
      Buffer.from([0, 0, 0, 0]), // the counter at zero
      aaguid,
    ]);
    const len = Buffer.alloc(2);
    len.writeUInt16BE(credIdBuf.length, 0);
    return Buffer.concat([head, len, credIdBuf, Buffer.from(this.cosePublicKey())]);
  }

  /** The "none"-format attestation object (the genuine CBOR shape). */
  private attestationObject(): Uint8Array {
    const map = new Map<string, string | Uint8Array | Map<string, never>>();
    map.set("fmt", "none");
    map.set("attStmt", new Map<string, never>());
    map.set("authData", new Uint8Array(this.registrationAuthData()));
    return isoCBOR.encode(map);
  }

  clientDataJSON(challenge: string, type: "webauthn.create" | "webauthn.get"): string {
    return b64u(
      Buffer.from(
        JSON.stringify({ type, challenge, origin: HARNESS.origin, crossOrigin: false }),
        "utf8",
      ),
    );
  }

  /** The assertion's authenticatorData (flags UP|UV + the counter). */
  private assertionAuthData(counter: number): Buffer {
    const rpIdHash = sha256(Buffer.from(HARNESS.rpID, "utf8"));
    const counterBuf = Buffer.alloc(4);
    counterBuf.writeUInt32BE(counter, 0);
    return Buffer.concat([rpIdHash, Buffer.from([0x05]), counterBuf]);
  }

  /** The ES256 signature over authenticatorData || SHA-256(clientDataJSON)
   * (Node's ECDSA produces the DER form the COSE convention expects). */
  private signAssertion(counter: number, challenge: string): string {
    const authData = this.assertionAuthData(counter);
    const clientHash = sha256(Buffer.from(this.clientDataJSON(challenge, "webauthn.get"), "base64url"));
    return b64u(cryptoSign("sha256", Buffer.concat([authData, clientHash]), this.keypair.privateKey));
  }

  attestationResponse(challenge: string): RegistrationResponseJSON {
    return {
      id: this.credentialId,
      rawId: this.credentialId,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: this.clientDataJSON(challenge, "webauthn.create"),
        attestationObject: b64u(this.attestationObject()),
        transports: ["internal"],
      },
    } as unknown as RegistrationResponseJSON;
  }

  assertionResponse(counter: number, challenge: string, userHandleFor: string): AuthenticationResponseJSON {
    return {
      id: this.credentialId,
      rawId: this.credentialId,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: this.clientDataJSON(challenge, "webauthn.get"),
        authenticatorData: b64u(this.assertionAuthData(counter)),
        signature: this.signAssertion(counter, challenge),
        userHandle: b64u(Buffer.from(userHandleFor, "utf8")),
      },
    } as unknown as AuthenticationResponseJSON;
  }
}


function sha256(data: Buffer): Buffer {
  return createHash("sha256").update(data).digest();
}

function b64u(bytes: Uint8Array | Buffer): string {
  const normalized =
    bytes instanceof Buffer ? new Uint8Array(bytes) : (bytes as Uint8Array<ArrayBuffer>);
  return isoBase64URL.fromBuffer(normalized);
}

// ---------------------------------------------------------------------------
// The seeding (the mfa-policy spec's own pattern).
// ---------------------------------------------------------------------------

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  su = await superuserClient();
  tenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES ($1, 'Passkey Tenant', 'مستأجر المفاتيح', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  await su.query(
    `INSERT INTO subscriptions (id, tenant_id, plan_id, period_start, period_end)
     VALUES ($1, $2, $3, '2026-01-01', '2026-12-31')`,
    [generateUuidV7(), tenantId, PLAN_BUSINESS],
  );
  const hash = await password.hashFromNewPassword(PASSWORD);
  userAEmail = `passkey-holder-${Date.now().toString(36)}@fixture.test`;
  const user = await store.insertUser({
    email: userAEmail,
    fullName: "Passkey Holder",
    passwordHash: hash,
    status: "ACTIVE",
  });
  userAId = user.id;
  const roleId = generateUuidV7();
  const template = await su.query<{ id: string }>(
    `SELECT id FROM roles WHERE tenant_id IS NULL AND key = 'accountant'`,
  );
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar) VALUES ($1, $2, 'accountant', 'Accountant', 'محاسب')`,
    [roleId, tenantId],
  );
  await su.query(
    `INSERT INTO role_permissions (role_id, tenant_id, permission_id)
     SELECT $1, $2, rp.permission_id FROM role_permissions rp WHERE rp.role_id = $3`,
    [roleId, tenantId, template.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO memberships (id, tenant_id, user_id, role_id, status) VALUES ($1, $2, $3, $4, 'ACTIVE')`,
    [generateUuidV7(), tenantId, userAId, roleId],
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

async function setPolicy(value: Record<string, unknown> | null): Promise<void> {
  if (value === null) {
    await su.query(`DELETE FROM tenant_settings WHERE tenant_id = $1 AND key = 'identity.mfa.policy'`, [tenantId]);
    return;
  }
  await su.query(
    `INSERT INTO tenant_settings (id, tenant_id, key, value)
     VALUES ($1, $2, 'identity.mfa.policy', $3::jsonb)
     ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
    [generateUuidV7(), tenantId, JSON.stringify(value)],
  );
}

/** A full enrollment through the REAL ceremony (a FRESH authenticator +
 * a fresh challenge each call — the single-use law). */
async function enrollFixturePasskey(): Promise<{
  auth: InstanceType<typeof FixtureAuthenticator>;
  rowId: string;
}> {
  const auth = new FixtureAuthenticator();
  const options = await passkeys.startEnrollment(tenantId, userAId, userAEmail, HARNESS);
  const row = await passkeys.completeEnrollment(
    userAId,
    tenantId,
    userAId,
    `Fixture key ${Date.now().toString(36)}`,
    auth.attestationResponse(options.challenge),
    HARNESS,
  );
  return { auth, rowId: row.id };
}

describe("the enrollment round-trip (the REAL verifier — the authenticator hat)", () => {
  it("the options carry the binding + the challenge; the attestation lands the credential", async () => {
    const auth = new FixtureAuthenticator();
    const options = await passkeys.startEnrollment(tenantId, userAId, userAEmail, HARNESS);
    expect(options.rp.id).toBe(HARNESS.rpID);
    expect(options.challenge.length).toBeGreaterThan(20);
    const row = await passkeys.completeEnrollment(
      userAId,
      tenantId,
      userAId,
      "YubiKey-ish",
      auth.attestationResponse(options.challenge),
      HARNESS,
    );
    expect(row.nickname).toBe("YubiKey-ish");
    expect(row.signCount).toBe(0);
    expect(row.active).toBe(true);
    // The register read NEVER renders the public key material.
    expect(Object.keys(row)).not.toContain("publicKey");
    // The audit event rides the enrollment.
    const events = await su.query(
      `SELECT 1 FROM audit_events WHERE entity_type = 'user_passkey' AND entity_id = $1 AND action = 'passkey.enrolled'`,
      [row.id],
    );
    expect(events.rows.length).toBe(1);
  });

  it("a REPLAYED challenge never enrolls twice (the single-use law)", async () => {
    const auth = new FixtureAuthenticator();
    const options = await passkeys.startEnrollment(tenantId, userAId, userAEmail, HARNESS);
    await passkeys.completeEnrollment(
      userAId,
      tenantId,
      userAId,
      "First",
      auth.attestationResponse(options.challenge),
      HARNESS,
    );
    await expect(
      passkeys.completeEnrollment(
        userAId,
        tenantId,
        userAId,
        "Replay",
        auth.attestationResponse(options.challenge),
        HARNESS,
      ),
    ).rejects.toBeInstanceOf(PasskeyChallengeInvalidError);
  });

  it("a WRONG-ORIGIN attestation refuses typed (the origin + RP ID binding)", async () => {
    const auth = new FixtureAuthenticator();
    const options = await passkeys.startEnrollment(tenantId, userAId, userAEmail, HARNESS);
    const genuine = auth.attestationResponse(options.challenge);
    const forged = {
      ...genuine,
      response: {
        ...genuine.response,
        clientDataJSON: b64u(
          Buffer.from(
            JSON.stringify({
              type: "webauthn.create",
              challenge: options.challenge,
              origin: "https://evil.example",
              crossOrigin: false,
            }),
            "utf8",
          ),
        ),
      },
    } as RegistrationResponseJSON;
    await expect(
      passkeys.completeEnrollment(userAId, tenantId, userAId, "Evil", forged, HARNESS),
    ).rejects.toThrowError(/origin/i);
    // The challenge consumed by the forged attempt never re-enrolls either.
    await expect(
      passkeys.completeEnrollment(
        userAId,
        tenantId,
        userAId,
        "After-forgery",
        auth.attestationResponse(options.challenge),
        HARNESS,
      ),
    ).rejects.toBeInstanceOf(PasskeyChallengeInvalidError);
  });

  it("the challenge TTL bounds the window (the register's own law)", () => {
    expect(PASSKEY_CHALLENGE_TTL_MS).toBe(5 * 60_000);
  });
});

describe("the assertion round-trip (the login MFA arm — a passkey satisfies MFA exactly as TOTP does)", () => {
  let credentialRowId: string;
  let auth: InstanceType<typeof FixtureAuthenticator>;

  beforeAll(async () => {
    const enrolled = await enrollFixturePasskey();
    credentialRowId = enrolled.rowId;
    auth = enrolled.auth;
  });

  it("the assertion verifies against the REAL verifier; the counter + last-used advance", async () => {
    const options = await passkeys.startAssertion(HARNESS);
    await expect(
      passkeys.verifyAssertion(tenantId, userAId, auth.assertionResponse(7, options.challenge, userAId), HARNESS),
    ).resolves.toBeUndefined();
    const rows = await passkeys.listPasskeys(tenantId, userAId);
    const row = rows.find((candidate) => candidate.id === credentialRowId);
    expect(row?.signCount).toBe(7);
    expect(row?.lastUsedAt).not.toBeNull();
  });

  it("a REPLAYED assertion never verifies twice (the single-use law)", async () => {
    const options = await passkeys.startAssertion(HARNESS);
    await passkeys.verifyAssertion(tenantId, userAId, auth.assertionResponse(8, options.challenge, userAId), HARNESS);
    await expect(
      passkeys.verifyAssertion(tenantId, userAId, auth.assertionResponse(8, options.challenge, userAId), HARNESS),
    ).rejects.toBeInstanceOf(PasskeyChallengeInvalidError);
  });

  it("THE CLONE-DETECTION LAW: a non-increasing counter refuses typed", async () => {
    const options = await passkeys.startAssertion(HARNESS);
    // The stored counter is 8 — an assertion reporting 8 again (or lower)
    // is a cloned credential.
    await expect(
      passkeys.verifyAssertion(tenantId, userAId, auth.assertionResponse(8, options.challenge, userAId), HARNESS),
    ).rejects.toBeInstanceOf(PasskeyCounterRegressionError);
  });

  it("a TAMPERED signature refuses typed (the REAL verification)", async () => {
    const options = await passkeys.startAssertion(HARNESS);
    const authentic = auth.assertionResponse(9, options.challenge, userAId);
    const tampered = {
      ...authentic,
      response: {
        ...authentic.response,
        signature: b64u(Buffer.from("tampered-signature-material-0000000000000000", "utf8")),
      },
    } as AuthenticationResponseJSON;
    await expect(
      passkeys.verifyAssertion(tenantId, userAId, tampered, HARNESS),
    ).rejects.toBeInstanceOf(PasskeyAssertionInvalidError);
  });

  it("A FOREIGN USER'S credential refuses identically (the A7 discipline)", async () => {
    const options = await passkeys.startAssertion(HARNESS);
    const foreignUserId = generateUuidV7();
    await expect(
      passkeys.verifyAssertion(tenantId, foreignUserId, auth.assertionResponse(10, options.challenge, userAId), HARNESS),
    ).rejects.toBeInstanceOf(PasskeyAssertionInvalidError);
  });
});

describe("the recovery path (D-07 — the revoke; the EXISTING stack is the recovery)", () => {
  it("the revoke deactivates the credential; a revoked credential never authenticates again; the row SURVIVES", async () => {
    const rows = await passkeys.listPasskeys(tenantId, userAId);
    expect(rows.length).toBeGreaterThan(0);
    const victim = rows[0]!;
    await passkeys.revokePasskey(userAId, tenantId, userAId, victim.id);
    const after = await passkeys.listPasskeys(tenantId, userAId);
    expect(after.find((candidate) => candidate.id === victim.id)).toBeUndefined();
    // The row survives as evidence (the honest terminal — NO delete).
    const stored = await su.query(`SELECT active FROM user_passkeys WHERE id = $1`, [victim.id]);
    expect(stored.rows[0]!.active).toBe(false);
    // The A7 pair: an unknown id refuses typed.
    await expect(
      passkeys.revokePasskey(userAId, tenantId, userAId, generateUuidV7()),
    ).rejects.toBeInstanceOf(PasskeyNotFoundError);
  });
});

describe("the MFA ladder (D-08 — the additive reading)", () => {
  it("the resolution's five arms (the pure ladder)", () => {
    const planMandatesAccountant = ["accountant"];
    // ABSENT enforcement → the shipped plan/custom resolution rides.
    expect(
      mfaMandatedForUser({
        tenantPolicy: { mode: "custom", required_roles: [] },
        planRequiredRoleKeys: planMandatesAccountant,
        roleKey: "accountant",
        userId: userAId,
      }),
    ).toBe(false);
    expect(
      mfaMandatedForUser({
        tenantPolicy: { mode: "plan", required_roles: [] },
        planRequiredRoleKeys: planMandatesAccountant,
        roleKey: "accountant",
        userId: userAId,
      }),
    ).toBe(true);
    // "none" → optional tenant-wide (never a block).
    expect(
      mfaMandatedForUser({
        tenantPolicy: { mode: "plan", required_roles: [], enforcement: "none" },
        planRequiredRoleKeys: planMandatesAccountant,
        roleKey: "accountant",
        userId: userAId,
      }),
    ).toBe(false);
    // "required" → mandatory.
    expect(
      mfaMandatedForUser({
        tenantPolicy: { mode: "plan", required_roles: [], enforcement: "required" },
        planRequiredRoleKeys: [],
        roleKey: "accountant",
        userId: userAId,
      }),
    ).toBe(true);
    // "required" + the exception → the shipped role reading (the plan's
    // mandate still holds for a mandated role — never a narrowing).
    expect(
      mfaMandatedForUser({
        tenantPolicy: { mode: "plan", required_roles: [], enforcement: "required", except_user_ids: [userAId] },
        planRequiredRoleKeys: [],
        roleKey: "accountant",
        userId: userAId,
      }),
    ).toBe(false);
    expect(
      mfaMandatedForUser({
        tenantPolicy: { mode: "plan", required_roles: [], enforcement: "required", except_user_ids: [userAId] },
        planRequiredRoleKeys: planMandatesAccountant,
        roleKey: "accountant",
        userId: userAId,
      }),
    ).toBe(true);
    // The shipped resolver's own arms stay untouched.
    expect(
      resolveMfaRequiredRoles({
        planRequiredRoleKeys: planMandatesAccountant,
        tenantPolicy: { mode: "custom", required_roles: ["sales"] },
      }),
    ).toEqual(["sales"]);
  });

  it("THE LOGIN INTEGRATION: a passkey-holding user logs in WITH the assertion; the non-MFA refusal + the exception ride the ladder", async () => {
    await setPolicy(null);
    // A fresh enrolled passkey for the holder.
    const loginAuth = new FixtureAuthenticator();
    const options = await passkeys.startEnrollment(tenantId, userAId, userAEmail, HARNESS);
    await passkeys.completeEnrollment(
      userAId,
      tenantId,
      userAId,
      "Login key",
      loginAuth.attestationResponse(options.challenge),
      HARNESS,
    );
    const login = new LoginService({
      password,
      sessions,
      mfa: new MfaService(audit),
      passkeys,
      passkeyHarness: HARNESS,
      audit,
      notifyLogin: async () => undefined,
    });
    // 1. The passkey login: credentials + the assertion (NO mfaCode) —
    // the MFA gate passes through the passkey arm.
    const assertionOptions = await passkeys.startAssertion(HARNESS);
    const result = await login.login({
      email: userAEmail,
      password: PASSWORD,
      passkeyResponse: loginAuth.assertionResponse(20, assertionOptions.challenge, userAId),
      ip: "127.0.0.1",
    });
    expect(result.token.length).toBeGreaterThan(0);
    // 2. "required": a passkey-holding user presenting NEITHER a code NOR
    // an assertion refuses the same 423 MFA_REQUIRED.
    await setPolicy({ mode: "plan", required_roles: [], enforcement: "required" });
    await expect(
      login.login({ email: userAEmail, password: PASSWORD, ip: "127.0.0.1" }),
    ).rejects.toMatchObject({ code: "MFA_REQUIRED" });
    // 3. The exception user rides the shipped path (no factor demanded
    // beyond the passkey they hold — presenting the assertion passes).
    await setPolicy({
      mode: "plan",
      required_roles: [],
      enforcement: "required",
      except_user_ids: [userAId],
    });
    const exceptionOptions = await passkeys.startAssertion(HARNESS);
    const exceptionResult = await login.login({
      email: userAEmail,
      password: PASSWORD,
      passkeyResponse: loginAuth.assertionResponse(21, exceptionOptions.challenge, userAId),
      ip: "127.0.0.1",
    });
    expect(exceptionResult.token.length).toBeGreaterThan(0);
    // 4. "required" with NO factor at all (a fresh user) → the enrollment
    // bootstrap case (423 with enrollmentRequired — the shipped class).
    const freshEmail = `passkey-fresh-${Date.now().toString(36)}@fixture.test`;
    const freshHash = await password.hashFromNewPassword(PASSWORD);
    const freshUser = await store.insertUser({
      email: freshEmail,
      fullName: "Fresh Holder",
      passwordHash: freshHash,
      status: "ACTIVE",
    });
    await su.query(
      `INSERT INTO memberships (id, tenant_id, user_id, role_id, status)
       SELECT $1, $2, $3, r.id, 'ACTIVE' FROM roles r WHERE r.tenant_id = $2 AND r.key = 'accountant'`,
      [generateUuidV7(), tenantId, freshUser.id],
    );
    await expect(
      login.login({ email: freshEmail, password: PASSWORD, ip: "127.0.0.1" }),
    ).rejects.toMatchObject({ code: "MFA_REQUIRED", details: { enrollmentRequired: true } });
    // The cleanup (the cross-spec hygiene): the ladder returns to the
    // shipped default.
    await setPolicy(null);
  });
});

// The challenge store's test-plane reset (the spec isolation seam).
void resetChallengeStore;
void createPublicKey;
