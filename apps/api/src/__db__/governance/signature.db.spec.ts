import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { createHash } from "node:crypto";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { SignatureService } from "../../modules/governance/application/signature-service";
import {
  SignatureHashDriftError,
  SignatureRequestNotFoundError,
  SignatureSignerAxisError,
  SignatureSignerNotFoundError,
  SignatureStatusTransitionError,
} from "../../modules/governance/domain/signature-errors";

/**
 * PHASE-058 (W-145 — T-13, dated 2026-12-09) · `signature.db.spec` — THE
 * AUDIT-GRADE E-SIGNATURE LAW (D-17 — the document hash anchor + the
 * append-only evidence ledger + the re-verification at EVERY event + the
 * visible invalidation on drift) over real PG16 (the chain 190 applied
 * from zero by the suite's own boot):
 *
 * - THE HONEST WORDING (binding): audit-grade e-signature — hash +
 *   evidence trail is the deliverable — NEVER a licensed trust-service
 *   signature.
 *
 * - THE CREATE + THE SENT EVENT: the derived signer resolution (the
 *   user's own name/email through the identity api with the ACTIVE
 *   membership verified; the partner contact through the DSR store's
 *   own read — never caller-fabricated); the signer XOR floor; the
 *   unknown-signer A7 refusal; the SENT evidence event as the ledger's
 *   first entry.
 *
 * - THE FULL SIGN FLOW (the acceptance #8 law): SENT → VIEWED → SIGNED
 *   with the hash re-verification at every hop (hash_verified true),
 *   the IP/UA evidence, the completed_at stamp, and the
 *   signing-authority record (the L1-13 seam — NOT_APPLICABLE at this
 *   wave, D-18's matrix binds at W-146).
 *
 * - THE VISIBLE INVALIDATION (the drift): the document changes → the
 *   INVALIDATED evidence event (hash_verified false) + the INVALIDATED
 *   terminal + the typed refusal — the honest banner, never a silent
 *   pass; the signature NEVER lands on a drifted document.
 *
 * - THE EXPIRY: the lazy check at the hop (the EXPIRED terminal
 *   recorded + the typed refusal) + the daily sweep's own act.
 *
 * - THE APPEND-ONLY DISCIPLINE (the structural proof: no UPDATE, no
 *   DELETE grants on the evidence ledger).
 *
 * - The tenant isolation (RLS + the A7 detail).
 */

const audit = new AuditService(new DrizzleAuditStore());
const signatures = new SignatureService(audit);

let su: Client;
let tenantId: string;
let actorId: string;
let signerUserId: string;
let partnerContactId: string;

const HASH_A = createHash("sha256").update("the contract text v1").digest("hex");
const HASH_B = createHash("sha256").update("the contract text v2 — MUTATED").digest("hex");
const OTHER_TENANT_HASH = createHash("sha256").update("another document").digest("hex");

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  // A DEDICATED tenant (the W-129 shared-tenant lesson).
  tenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Signature Tenant', 'مستأجر التوقيع', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  const run = Date.now().toString(36);
  const actor = await su.query<{ id: string }>(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Signature Actor', 'x-sig-fixture-not-a-real-hash', 'ACTIVE')
     RETURNING id`,
    [generateUuidV7(), `sig-actor-${run}@fixture.test`],
  );
  actorId = actor.rows[0]!.id;
  const signer = await su.query<{ id: string }>(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Contract Signer', 'x-sig-fixture-not-a-real-hash', 'ACTIVE')
     RETURNING id`,
    [generateUuidV7(), `sig-signer-${run}@fixture.test`],
  );
  signerUserId = signer.rows[0]!.id;
  // The tenant's own member role FIRST (the membership's composite FK
  // needs a real tenant role — the registration precedent's own shape).
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
     VALUES ($1, $2, 'sig_member', 'Signature Member', 'عضو التوقيع', false)`,
    [generateUuidV7(), tenantId],
  );
  // The signer's ACTIVE membership in the tenant (the resolution's own
  // floor).
  await su.query(
    `INSERT INTO memberships (id, tenant_id, user_id, role_id, status)
     VALUES ($1, $2, $3,
       (SELECT id FROM roles WHERE tenant_id = $2 AND key = 'sig_member' LIMIT 1),
       'ACTIVE')`,
    [generateUuidV7(), tenantId, signerUserId],
  );
  // The partner + contact (the PARTNER_CONTACT signer's resolution).
  const partner = await su.query<{ id: string }>(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'SIG-P-01', 'Signature Partner')
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  const contact = await su.query<{ id: string }>(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name, phone, email, role)
     VALUES ($1, $2, $3, 'Contact Signer', '+966504444444', 'contact.signer@fixture.test', 'CEO')
     RETURNING id`,
    [generateUuidV7(), tenantId, partner.rows[0]!.id],
  );
  partnerContactId = contact.rows[0]!.id;
});

afterAll(async () => {
  await su.end();
});

function evidence(hash: string) {
  return {
    ip: "2001:db8::1",
    userAgent: "fixture-agent/1.0",
    currentHash: hash,
    note: null,
  };
}

describe("THE CREATE + THE SENT EVENT (the derived signer resolution)", () => {
  it("the user signer's name/email DERIVED; the XOR floor; the unknown-signer A7 refusal; the SENT evidence event", async () => {
    // THE XOR FLOOR: both axes set refuses typed; neither refuses typed.
    await expect(
      signatures.create(actorId, tenantId, {
        docType: "DOCUMENT",
        docRef: generateUuidV7(),
        docLabel: "the service contract",
        documentHash: HASH_A,
        signerType: "USER",
        signerUserId: signerUserId,
        signerPartnerContactId: partnerContactId,
        expiresAt: null,
        notes: null,
      }),
    ).rejects.toBeInstanceOf(SignatureSignerAxisError);
    await expect(
      signatures.create(actorId, tenantId, {
        docType: "DOCUMENT",
        docRef: generateUuidV7(),
        docLabel: "the service contract",
        documentHash: HASH_A,
        signerType: "USER",
        signerUserId: null,
        signerPartnerContactId: null,
        expiresAt: null,
        notes: null,
      }),
    ).rejects.toBeInstanceOf(SignatureSignerAxisError);
    // THE UNKNOWN-SIGNER A7 REFUSAL: a user with no membership in this
    // tenant never resolves as a signer.
    await expect(
      signatures.create(actorId, tenantId, {
        docType: "DOCUMENT",
        docRef: generateUuidV7(),
        docLabel: "the service contract",
        documentHash: HASH_A,
        signerType: "USER",
        signerUserId: actorId,
        signerPartnerContactId: null,
        expiresAt: null,
        notes: null,
      }),
    ).rejects.toBeInstanceOf(SignatureSignerNotFoundError);
    // THE USER-SIGNER CREATE: the derived resolution (never
    // caller-fabricated).
    const request = await signatures.create(actorId, tenantId, {
      docType: "DOCUMENT",
      docRef: generateUuidV7(),
      docLabel: "the service contract",
      documentHash: HASH_A,
      signerType: "USER",
      signerUserId: signerUserId,
      signerPartnerContactId: null,
      expiresAt: null,
      notes: "the audit-grade request",
    });
    expect(request.requestNo).toMatch(/^SG-\d{4}-\d{6}$/);
    expect(request.status).toBe("SENT");
    expect(request.signerName).toBe("Contract Signer");
    expect(request.signerEmail).toContain("@fixture.test");
    expect(request.documentHash).toBe(HASH_A);
    // THE SENT EVIDENCE EVENT — the ledger's first entry (the request
    // never exists without its evidence).
    const trail = await signatures.get(tenantId, request.id);
    expect(trail.events.length).toBe(1);
    expect(trail.events[0]!.eventKind).toBe("SENT");
    expect(trail.events[0]!.hashVerified).toBe(true);
    // THE PARTNER-CONTACT SIGNER: the derived resolution through the DSR
    // store's own read.
    const partnerRequest = await signatures.create(actorId, tenantId, {
      docType: "REPORT_SNAPSHOT",
      docRef: generateUuidV7(),
      docLabel: "the FY2027 board pack",
      documentHash: HASH_A,
      signerType: "PARTNER_CONTACT",
      signerUserId: null,
      signerPartnerContactId: partnerContactId,
      expiresAt: null,
      notes: null,
    });
    expect(partnerRequest.signerName).toBe("Contact Signer");
    expect(partnerRequest.signerEmail).toBe("contact.signer@fixture.test");
  });
});

describe("THE FULL SIGN FLOW (the acceptance #8 law)", () => {
  it("SENT → VIEWED → SIGNED with the re-verification at every hop + the authority record", async () => {
    const request = await signatures.create(actorId, tenantId, {
      docType: "DOCUMENT",
      docRef: generateUuidV7(),
      docLabel: "the employment contract",
      documentHash: HASH_A,
      signerType: "USER",
      signerUserId: signerUserId,
      signerPartnerContactId: null,
      expiresAt: null,
      notes: null,
    });
    // THE VIEWED HOP (the re-verification: the current hash matches).
    const viewed = await signatures.markViewed(tenantId, request.id, evidence(HASH_A));
    expect(viewed.status).toBe("VIEWED");
    // THE SIGNATURE (the re-verification + the authority record).
    const signed = await signatures.sign(tenantId, request.id, evidence(HASH_A));
    expect(signed.status).toBe("SIGNED");
    expect(signed.completedAt).not.toBeNull();
    // THE SIGNING-AUTHORITY RECORD (the L1-13 seam — NOT_APPLICABLE at
    // this wave, D-18's matrix binds at W-146).
    expect(signed.authorityOutcome).toBe("NOT_APPLICABLE");
    expect(signed.authorityCheckedAt).not.toBeNull();
    // THE APPEND-ONLY EVIDENCE LEDGER: SENT → VIEWED → SIGNED, every
    // hop hash_verified true, the IP/UA evidence recorded.
    const trail = await signatures.get(tenantId, request.id);
    expect(trail.events.map((event) => event.eventKind)).toEqual([
      "SENT",
      "VIEWED",
      "SIGNED",
    ]);
    expect(trail.events.every((event) => event.hashVerified)).toBe(true);
    expect(trail.events[1]!.ip).toBe("2001:db8::1");
    // THE TERMINAL'S OWN FLOOR: no hops out of SIGNED.
    await expect(
      signatures.decline(tenantId, request.id, evidence(HASH_A)),
    ).rejects.toBeInstanceOf(SignatureStatusTransitionError);
  });
});

describe("THE VISIBLE INVALIDATION (the drift — D-17's own carrier)", () => {
  it("the mutated document refuses the sign typed; the INVALIDATED evidence event + terminal recorded; the signature NEVER lands", async () => {
    const request = await signatures.create(actorId, tenantId, {
      docType: "DOCUMENT",
      docRef: generateUuidV7(),
      docLabel: "the purchase agreement",
      documentHash: HASH_A,
      signerType: "USER",
      signerUserId: signerUserId,
      signerPartnerContactId: null,
      expiresAt: null,
      notes: null,
    });
    // THE DOCUMENT MUTATES (the current hash no longer matches the
    // stored anchor) → the typed refusal with the honest banner.
    await expect(
      signatures.sign(tenantId, request.id, evidence(HASH_B)),
    ).rejects.toBeInstanceOf(SignatureHashDriftError);
    // THE RECORDED DRIFT: the INVALIDATED evidence event (hash_verified
    // false) + the INVALIDATED terminal — the recorded evidence
    // SURVIVED the typed refusal (its own committed UoW).
    const trail = await signatures.get(tenantId, request.id);
    expect(trail.status).toBe("INVALIDATED");
    expect(trail.completedAt).not.toBeNull();
    const driftEvent = trail.events[trail.events.length - 1]!;
    expect(driftEvent.eventKind).toBe("INVALIDATED");
    expect(driftEvent.hashVerified).toBe(false);
    expect(driftEvent.note).toContain("drift");
    // THE SIGNATURE NEVER LANDS on a drifted document (the terminal's
    // own floor).
    await expect(
      signatures.sign(tenantId, request.id, evidence(HASH_A)),
    ).rejects.toBeInstanceOf(SignatureStatusTransitionError);
    // THE VISIBLE VERIFICATION READ (the honest banner's backend — the
    // stored hash vs the current hash, no state change).
    const banner = await signatures.verify(tenantId, request.id, HASH_B);
    expect(banner.matches).toBe(false);
    const bannerMatch = await signatures.verify(tenantId, request.id, HASH_A);
    expect(bannerMatch.matches).toBe(true);
  });
});

describe("THE EXPIRY (the honest terminal)", () => {
  it("the lazy check at the hop records the EXPIRED terminal + refuses typed; the sweep marks the overdue rows", async () => {
    const request = await signatures.create(actorId, tenantId, {
      docType: "DOCUMENT",
      docRef: generateUuidV7(),
      docLabel: "the expired NDA",
      documentHash: HASH_A,
      signerType: "USER",
      signerUserId: signerUserId,
      signerPartnerContactId: null,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      notes: null,
    });
    // Backdate the window (the 0185 CHECK forbids creating an
    // already-expired request — the honest shape; the superuser
    // data-repair path backdates the pair for the overdue fixture).
    await su.query(
      `UPDATE signature_requests SET created_at = now() - interval '3 hours',
         expires_at = now() - interval '1 hour' WHERE id = $1`,
      [request.id],
    );
    // THE LAZY CHECK: the hop on an expired window records the terminal
    // + refuses typed (the honest end, never a silent pass).
    const { SignatureExpiredError } = await import(
      "../../modules/governance/domain/signature-errors"
    );
    await expect(
      signatures.markViewed(tenantId, request.id, evidence(HASH_A)),
    ).rejects.toBeInstanceOf(SignatureExpiredError);
    const expired = await signatures.get(tenantId, request.id);
    expect(expired.status).toBe("EXPIRED");
    expect(expired.completedAt).not.toBeNull();
    // THE SWEEP'S OWN ACT: a second overdue row is marked by the daily
    // sweep.
    const second = await signatures.create(actorId, tenantId, {
      docType: "DOCUMENT",
      docRef: generateUuidV7(),
      docLabel: "the swept NDA",
      documentHash: HASH_A,
      signerType: "USER",
      signerUserId: signerUserId,
      signerPartnerContactId: null,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      notes: null,
    });
    await su.query(
      `UPDATE signature_requests SET created_at = now() - interval '3 hours',
         expires_at = now() - interval '30 minutes' WHERE id = $1`,
      [second.id],
    );
    const swept = await signatures.expireOverdue(tenantId);
    expect(swept).toBeGreaterThanOrEqual(1);
    const after = await signatures.get(tenantId, second.id);
    expect(after.status).toBe("EXPIRED");
    // THE APPEND-ONLY DISCIPLINE (the structural proof): the evidence
    // ledger carries no UPDATE and no DELETE grants for the app role.
    const grants = await su.query(
      `SELECT privilege_type FROM information_schema.role_table_grants
       WHERE grantee = 'erp_app' AND table_name = 'signature_events'
         AND privilege_type IN ('UPDATE', 'DELETE')`,
    );
    expect(grants.rows.length).toBe(0);
  });
});

describe("the tenant isolation (RLS)", () => {
  it("tenant B never renders the register's rows; the foreign detail renders the A7 not-found", async () => {
    const own = await signatures.list(tenantId);
    expect(own.length).toBeGreaterThan(0);
    const inB = await signatures.list(TENANT_B);
    const ownIds = new Set(own.map((row) => row.id));
    expect(inB.some((row) => ownIds.has(row.id))).toBe(false);
    await expect(signatures.get(TENANT_B, own[0]!.id)).rejects.toBeInstanceOf(
      SignatureRequestNotFoundError,
    );
    // The foreign create never resolves the signer (the A7 detail).
    await expect(
      signatures.create(actorId, TENANT_B, {
        docType: "DOCUMENT",
        docRef: generateUuidV7(),
        docLabel: "cross-tenant probe",
        documentHash: OTHER_TENANT_HASH,
        signerType: "USER",
        signerUserId: signerUserId,
        signerPartnerContactId: null,
        expiresAt: null,
        notes: null,
      }),
    ).rejects.toBeInstanceOf(SignatureSignerNotFoundError);
  });
});
