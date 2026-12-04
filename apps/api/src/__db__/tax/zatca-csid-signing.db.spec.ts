import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { createHash, createVerify, generateKeyPairSync, X509Certificate } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { FilesService } from "../../modules/files/application/files.service";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { CsidService } from "../../modules/tax/application/zatca/csid-service";
import { signUblDocument } from "../../modules/tax/application/zatca/xades-signer";

/**
 * PHASE-054 (W-76 — T-11, X-08/D-14) — THE CRYPTO MODULE + THE CSID
 * LIFECYCLE DB SPEC:
 *
 * - THE SIGNING STRUCTURE + DETERMINISM ARM: the XAdES-EPES signature
 *   over the W-75 document — REAL crypto (the digests recompute over
 *   the actual bytes; the signature verifies against the embedded
 *   certificate's public key), deterministic by input (the same
 *   (document, key, certificate, instant) → BYTE-IDENTICAL output);
 *
 * - THE CSID LIFECYCLE ARM: record (ENROLLING — the portal-issued
 *   material; the private key SEALED through the artifact envelope +
 *   the files module, the PATH-only column) → activate (ACTIVE, the
 *   single-active floor: the prior ACTIVE superseded EXPIRED in the
 *   same transaction) → the renewal chain (renewed_from) → revoke;
 *
 * - THE FLOORS ARM: the ladder refusals (a non-ENROLLING activation, a
 *   non-ACTIVE revocation), the shape floors (the bad serial, the
 *   non-PEM, the inverted window), the A7 not-found.
 */

const W76_TENANT = "7a7a7a7a-7a7a-4a7a-8a7a-7a7a7a7a7a7a";
const W76_ACTOR = "7a7a7a7a-0000-4000-8000-0000000000a1";

const audit = new AuditService(new DrizzleAuditStore());
let files: FilesService;
let csid: CsidService;

/** The in-test key pair (NEVER authority-issued — the fixture's own). */
function newKeyPair(): { certificatePem: string; privateKeyPem: string } {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  // A self-signed fixture certificate (the X509Certificate facts feed the
  // signature structure — the reference-integrity arms recompute them).
  const dir = mkdtempSync(`${tmpdir()}/w76-`);
  const keyPath = `${dir}/key.pem`;
  const certPath = `${dir}/cert.pem`;
  writeFileSync(
    keyPath,
    privateKey.export({ type: "sec1", format: "pem" }),
  );
  execFileSync("openssl", [
    "req", "-x509", "-new", "-key", keyPath, "-out", certPath,
    "-days", "365", "-subj", "/CN=w76-fixture",
  ]);
  const certificatePem = readFileSync(certPath, "utf8");
  const privateKeyPem = readFileSync(keyPath, "utf8");
  rmSync(dir, { recursive: true, force: true });
  return { certificatePem, privateKeyPem };
}

beforeAll(async () => {
  const { ensureTestDb, superuserClient } = await import("../test-db");
  ensureTestDb();
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'W76 Seller (crypto)', 'بائع W76', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [W76_TENANT],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'w76-actor@fixture.test', 'W76 Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [W76_ACTOR],
  );
  await su.end();
  files = new FilesService(new S3FilesStore());
  csid = new CsidService(audit);
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

const W75_LIKE_UBL = [
  `<?xml version="1.0" encoding="UTF-8"?>`,
  `<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2">`,
  `  <cbc:ID>INV-2026-000001</cbc:ID>`,
  `</Invoice>`,
  ``,
].join("\n");

describe("PHASE-054 W-76 — the crypto module + the CSID lifecycle (T-11)", () => {
  let pair: { certificatePem: string; privateKeyPem: string };
  let csidRow: Awaited<ReturnType<typeof csid.record>> | undefined;

  it("THE SIGNING STRUCTURE + DETERMINISM ARM: REAL crypto, byte-identical by input", () => {
    pair = newKeyPair();
    const result = signUblDocument({
      xml: W75_LIKE_UBL,
      certificatePem: pair.certificatePem,
      privateKeyPem: pair.privateKeyPem,
      signingInstant: "2026-06-01T10:00:00Z",
    });
    // THE DOCUMENT DIGEST recomputes over the input's exact bytes.
    const expectedDocDigest = createHash("sha256")
      .update(Buffer.from(W75_LIKE_UBL, "utf8"))
      .digest("base64");
    expect(result.documentDigest).toBe(expectedDocDigest);
    expect(result.signedXml).toContain(`<ds:DigestValue>${expectedDocDigest}</ds:DigestValue>`);
    // THE SIGNED PROPERTIES: the certificate's own DER digest is embedded.
    const cert = new X509Certificate(pair.certificatePem);
    const certDigest = createHash("sha256").update(cert.raw).digest("base64");
    expect(result.signedXml).toContain(`<ds:DigestValue>${certDigest}</ds:DigestValue>`);
    expect(result.signedXml).toContain(`<ds:X509SerialNumber>${cert.serialNumber}</ds:X509SerialNumber>`);
    // THE SIGNATURE VALUE verifies against the certificate's public key
    // (the reference-integrity arm — the embedded signature is REAL): the
    // signed bytes are the deterministic SignedInfo serialization; the
    // embedded copy carries the SAME lines indented exactly two spaces
    // deeper — the dedent reproduces the signed bytes verbatim.
    const embeddedInfo = result.signedXml.match(/<ds:SignedInfo>[\s\S]*?<\/ds:SignedInfo>/)![0]!;
    const signedBytes = embeddedInfo
      .split("\n")
      .map((line) => (line.startsWith("  ") ? line.slice(2) : line))
      .join("\n");
    const verify = createVerify("sha256");
    verify.update(signedBytes);
    expect(verify.verify(cert.publicKey, Buffer.from(result.signatureValue, "base64"))).toBe(
      true,
    );
    // A tampered SignedInfo never verifies (the fail-closed floor) — the
    // tamper changes a DIGEST VALUE inside the signed bytes themselves.
    const forged = createVerify("sha256");
    forged.update(
      signedBytes.replace(
        /<ds:DigestValue>([A-Za-z0-9+/=]+)<\/ds:DigestValue>/,
        (digest) => digest.replace(/[A-Za-z0-9]/, "X"),
      ),
    );
    expect(
      forged.verify(cert.publicKey, Buffer.from(result.signatureValue, "base64")),
    ).toBe(false);
    // THE STRUCTURE: the UBLExtensions insert + the head's element order.
    expect(result.signedXml.indexOf("<UBLExtensions>")).toBeLessThan(
      result.signedXml.indexOf("<cbc:ID>"),
    );
    expect(result.signedXml).toContain("<xades:SigningTime>2026-06-01T10:00:00Z</xades:SigningTime>");
    expect(result.signedXml).toContain('Id="xades-signedProps"');
    expect(result.signedXml).toContain('URI="#xades-signedProps"');
    // DETERMINISM (the structure): the same input → byte-identical output
    // for EVERY STRUCTURAL PART — the ECDSA signature VALUE is a fresh
    // real signature each run (the algorithm's random nonce; both verify
    // against the same key — the honest class disclosed in the module's
    // own header).
    const again = signUblDocument({
      xml: W75_LIKE_UBL,
      certificatePem: pair.certificatePem,
      privateKeyPem: pair.privateKeyPem,
      signingInstant: "2026-06-01T10:00:00Z",
    });
    expect(again.documentDigest).toBe(result.documentDigest);
    expect(again.signedPropertiesDigest).toBe(result.signedPropertiesDigest);
    expect(
      again.signedXml.replace(/<ds:SignatureValue>[^<]*<\/ds:SignatureValue>/, ""),
    ).toBe(result.signedXml.replace(/<ds:SignatureValue>[^<]*<\/ds:SignatureValue>/, ""));
    const verifyAgain = createVerify("sha256");
    verifyAgain.update(
      again.signedXml
        .match(/<ds:SignedInfo>[\s\S]*?<\/ds:SignedInfo>/)![0]!
        .split("\n")
        .map((line) => (line.startsWith("  ") ? line.slice(2) : line))
        .join("\n"),
    );
    expect(
      verifyAgain.verify(cert.publicKey, Buffer.from(again.signatureValue, "base64")),
    ).toBe(true);
  });

  it("THE CSID LIFECYCLE ARM: record (the SEALED key) → activate (the single-active floor) → renew → revoke", async () => {
    const recorded = await withTenant(W76_TENANT, () =>
      csid.record(files, {
        serialNo: "CSID-W76-001",
        environment: "SIMULATION",
        notBefore: "2026-01-01T00:00:00.000Z",
        notAfter: "2027-01-01T00:00:00.000Z",
        certificatePem: pair.certificatePem,
        privateKeyPem: pair.privateKeyPem,
        enrollmentRequest: { otp: "recorded-out-of-band", source: "the EIAS portal" },
        actorId: W76_ACTOR,
      }),
    );
    csidRow = recorded;
    expect(recorded.status).toBe("ENROLLING");
    expect(recorded.secretKeyRef).toContain("zatca-csid/");
    expect(recorded.secretKeyRef).not.toContain("PRIVATE KEY"); // the PATH only — the key NEVER a column
    expect(recorded.certificatePem.startsWith("-----BEGIN")).toBe(true);
    // ACTIVATE — the ladder's first act.
    const active = await withTenant(W76_TENANT, () => csid.activate(W76_ACTOR, recorded.id));
    expect(active.status).toBe("ACTIVE");
    expect(active.activatedAt).not.toBeNull();
    // findActive reads the tenant's ACTIVE CSID (the pipeline's read).
    expect((await withTenant(W76_TENANT, () => csid.findActive("SIMULATION")))!.id).toBe(active.id);
    // THE RENEWAL CHAIN: a new row with renewed_from + the single-active
    // supersede (the prior ACTIVE → EXPIRED in the SAME transaction).
    const renewedPair = newKeyPair();
    const renewal = await withTenant(W76_TENANT, () =>
      csid.record(files, {
        serialNo: "CSID-W76-002",
        environment: "SIMULATION",
        notBefore: "2026-06-01T00:00:00.000Z",
        notAfter: "2028-01-01T00:00:00.000Z",
        certificatePem: renewedPair.certificatePem,
        privateKeyPem: renewedPair.privateKeyPem,
        renewedFrom: active.id,
        actorId: W76_ACTOR,
      }),
    );
    const activatedRenewal = await withTenant(W76_TENANT, () =>
      csid.activate(W76_ACTOR, renewal.id),
    );
    expect(activatedRenewal.status).toBe("ACTIVE");
    const superseded = await withTenant(W76_TENANT, () => csid.find(active.id));
    expect(superseded.status).toBe("EXPIRED"); // the single-active floor's supersede
    expect((await withTenant(W76_TENANT, () => csid.findActive("SIMULATION")))!.id).toBe(
      renewal.id,
    );
    // REVOKE — the ladder's tail.
    const revoked = await withTenant(W76_TENANT, () =>
      csid.revoke(W76_ACTOR, renewal.id, "compromised in the fixture's world"),
    );
    expect(revoked.status).toBe("REVOKED");
    expect(revoked.revokedAt).not.toBeNull();
    expect(await withTenant(W76_TENANT, () => csid.findActive("SIMULATION"))).toBeUndefined();
  });

  it("THE FLOORS ARM: the ladder refusals + the shape floors + the A7 not-found", async () => {
    // A non-ENROLLING activation refuses typed.
    await expect(
      withTenant(W76_TENANT, () => csid.activate(W76_ACTOR, csidRow!.id)),
    ).rejects.toMatchObject({ code: "ZATCA_CSID_STATE_INVALID" });
    // A non-ACTIVE revocation refuses typed.
    await expect(
      withTenant(W76_TENANT, () => csid.revoke(W76_ACTOR, csidRow!.id, "probe")),
    ).rejects.toMatchObject({ code: "ZATCA_CSID_STATE_INVALID" });
    // The bad serial shape refuses typed.
    await expect(
      withTenant(W76_TENANT, () =>
        csid.record(files, {
          serialNo: "BAD SERIAL!",
          environment: "SIMULATION",
          notBefore: "2026-01-01T00:00:00.000Z",
          notAfter: "2027-01-01T00:00:00.000Z",
          certificatePem: pair.certificatePem,
          privateKeyPem: pair.privateKeyPem,
          actorId: W76_ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "ZATCA_CSID_STATE_INVALID" });
    // The non-PEM certificate refuses typed.
    await expect(
      withTenant(W76_TENANT, () =>
        csid.record(files, {
          serialNo: "CSID-W76-BAD-PEM",
          environment: "SIMULATION",
          notBefore: "2026-01-01T00:00:00.000Z",
          notAfter: "2027-01-01T00:00:00.000Z",
          certificatePem: "not a pem",
          privateKeyPem: pair.privateKeyPem,
          actorId: W76_ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "ZATCA_CSID_STATE_INVALID" });
    // The inverted window refuses typed.
    await expect(
      withTenant(W76_TENANT, () =>
        csid.record(files, {
          serialNo: "CSID-W76-BAD-WINDOW",
          environment: "SIMULATION",
          notBefore: "2027-01-01T00:00:00.000Z",
          notAfter: "2026-01-01T00:00:00.000Z",
          certificatePem: pair.certificatePem,
          privateKeyPem: pair.privateKeyPem,
          actorId: W76_ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "ZATCA_CSID_STATE_INVALID" });
    // The A7 not-found (unknown == foreign).
    await expect(
      withTenant(W76_TENANT, () =>
        csid.find("00000000-0000-4000-8000-0000000000ff"),
      ),
    ).rejects.toMatchObject({ code: "ZATCA_CSID_STATE_INVALID" });
  });
});
