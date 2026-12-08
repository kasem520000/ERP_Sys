import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { FilesService } from "../../modules/files/api/files";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { hashShareToken } from "../../modules/analytics/application/share-service";
import {
  A_ACTOR as ACTOR,
  buildComparisonService,
  buildShareServices,
  seedAnalyticsTenant,
  TENANT_A as TENANT,
} from "./fixtures";

/**
 * PHASE-057 (W-126 — T-11, CR-27) · the export + shares' DB suite — THE
 * ACCEPTANCE #7 DEMO-OF-RECORD (the phase doc §6: "Share links issue
 * scoped, expiring, read-only tokens (report_shares); a revoked or
 * expired token returns 404"):
 *
 * - THE SEALED-TOKEN LAW: the plaintext token is a fresh 256-bit hex,
 *   the register row stores ONLY its SHA-256 hash, the plaintext rides
 *   EXACTLY ONCE on the issuance response;
 * - THE PUBLIC RESOLVE (the 0181 pre-GUC projection): the presented
 *   token resolves WITHOUT any tenant context (the token IS the
 *   credential), the definition's read-only render runs under the
 *   SHARE'S OWN tenant (RLS) with the FROZEN params through the SAME
 *   runDefinition the builder rides — the run ledger row written;
 * - THE 404 LAWS (A7 parity — no existence oracle): revoked, expired,
 *   unknown, and malformed tokens ALL render the IDENTICAL typed
 *   refusal;
 * - THE REVOKE: the honest terminal (idempotent; the register carries
 *   no delete);
 * - THE EXPORT (PP-26): the artifact IS the W-120 artifact — the same
 *   renderers, the same files-store seam (the sha256 + the bytes + the
 *   signed URL), the same pure projection.
 */

beforeAll(async () => {
  ensureTestDb();
  await seedAnalyticsTenant();
});

describe("PHASE-057 W-126 — the export + the shares (acceptance #7)", () => {
  let definitionId = "";

  beforeAll(async () => {
    const { builder } = buildComparisonService();
    const definition = await withTenant(TENANT, () =>
      builder.createDefinition({
        name: "Shares net by month",
        nameAr: "المشاركة حسب الشهر",
        datasetId: "sales",
        picks: {
          dimensionIds: ["month"],
          measureIds: ["net_total"],
          filters: [],
          limit: 100,
        },
        paramDefaults: {},
        chartType: "table",
        actorId: ACTOR,
      }),
    );
    definitionId = definition.id;
  });

  it("(a) THE SEALED-TOKEN LAW: the plaintext rides ONCE; the register stores ONLY the SHA-256 hash; the RS- numbering", async () => {
    const { shares } = buildShareServices();
    const issued = await withTenant(TENANT, () =>
      shares.createShare({
        definitionId,
        params: {
          filters: [
            { filterId: "date_from", operator: "gte", values: ["2026-01-01"] },
            { filterId: "date_to", operator: "lte", values: ["2026-01-31"] },
          ],
        },
        locale: "ar",
        expiresInDays: 30,
        actorId: ACTOR,
      }),
    );
    // The plaintext is a fresh 64-hex (256-bit — never a guessable
    // sequence).
    expect(issued.token).toMatch(/^[a-f0-9]{64}$/);
    expect(issued.share.shareNo).toMatch(/^RS-\d{4}-\d{6}$/);
    // THE AT-REST FORM: the register row's token_hash IS the SHA-256 of
    // the shown-once plaintext (verified against the DB itself).
    const su = await superuserClient();
    const row = await su.query<{ token_hash: string }>(
      `SELECT token_hash FROM report_shares WHERE id = $1`,
      [issued.share.id],
    );
    await su.end();
    expect(row.rows[0]?.token_hash).toBe(hashShareToken(issued.token));
    // The register read NEVER carries the hash or the plaintext (the
    // metadata only).
    const listed = await withTenant(TENANT, () =>
      shares.listShares({ definitionId, limit: 10 }),
    );
    expect(listed.some((share) => share.id === issued.share.id)).toBe(true);
    expect(
      JSON.stringify(listed).includes(issued.token),
    ).toBe(false);
    expect(
      JSON.stringify(listed).includes(hashShareToken(issued.token)),
    ).toBe(false);
  });

  it("(b) THE PUBLIC RESOLVE: the token resolves pre-GUC (no tenant context) → the read-only render under the share's OWN tenant with the FROZEN params", async () => {
    const { shares } = buildShareServices();
    const issued = await withTenant(TENANT, () =>
      shares.createShare({
        definitionId,
        params: {
          filters: [
            { filterId: "date_from", operator: "gte", values: ["2026-01-01"] },
            { filterId: "date_to", operator: "lte", values: ["2026-01-31"] },
          ],
        },
        locale: "ar",
        expiresInDays: 30,
        actorId: ACTOR,
      }),
    );
    // THE PRE-GUC RESOLUTION: the resolve carries NO ambient tenant (the
    // service resolves the token through the 0181 projection FIRST, then
    // rides withTenant on the SHARE'S OWN tenant — the reader holds no
    // session and no key).
    const snapshot = await shares.resolveSharedSnapshot(issued.token);
    expect(snapshot.definitionId).toBe(definitionId);
    expect(snapshot.locale).toBe("ar");
    // THE FROZEN PARAMS: the share's January window rides the render
    // (NOT the register's full book — January 1,500 only, the freeze is
    // the acceptance's own stability).
    expect(snapshot.result.rows).toEqual([{ d_month: "2026-01", m_net_total: "1500.0000" }]);
    // The resolve wrote its OWN run ledger row through the SAME executor
    // (report_key = builder:{id} — the resolve never bypasses the ledger).
    const su = await superuserClient();
    const runs = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM report_runs WHERE report_key = $1`,
      [`builder:${definitionId}`],
    );
    await su.end();
    expect(runs.rows[0]?.n).toBeGreaterThan(0);
  });

  it("(c) THE 404 LAWS: revoked, expired, unknown, and malformed tokens render the IDENTICAL typed refusal (no existence oracle)", async () => {
    const { shares } = buildShareServices();
    // A REVOKED share.
    const revoked = await withTenant(TENANT, () =>
      shares.createShare({
        definitionId,
        params: {},
        locale: "ar",
        expiresInDays: 30,
        actorId: ACTOR,
      }),
    );
    await withTenant(TENANT, () => shares.revokeShare(revoked.share.id));
    // The revoke is idempotent (the honest terminal — re-revoking keeps
    // the same state, never a second transition).
    await withTenant(TENANT, () => shares.revokeShare(revoked.share.id));

    // AN EXPIRED share (the runtime reading — the row never carries a
    // stored EXPIRED transition). The forced expiry rides the register's
    // own constraint shape (expires_at > created_at — BOTH columns shift
    // back, the constraint holds, the row reads expired at runtime).
    const expired = await withTenant(TENANT, () =>
      shares.createShare({
        definitionId,
        params: {},
        locale: "ar",
        expiresInDays: 1,
        actorId: ACTOR,
      }),
    );
    const su = await superuserClient();
    await su.query(
      `UPDATE report_shares
          SET created_at = now() - interval '2 hours',
              expires_at = now() - interval '1 hour'
        WHERE id = $1`,
      [expired.share.id],
    );
    await su.end();

    // AN UNKNOWN token (the 64-hex shape, matching nothing).
    const unknown = "e".repeat(64);
    // A MALFORMED token.
    const malformed = "not-a-token";

    // EVERY refusal class renders the IDENTICAL typed 404 shape.
    for (const token of [revoked.token, expired.token, unknown, malformed]) {
      await expect(shares.resolveSharedSnapshot(token)).rejects.toMatchObject({
        code: "analytics/share-not-found",
      });
    }
    // The revoked register row carries its honest terminal (the revoke
    // mark, the row NEVER deleted — the access artifact is frozen
    // evidence).
    const listed = await withTenant(TENANT, () =>
      shares.listShares({ definitionId, limit: 50 }),
    );
    const revokedRow = listed.find((share) => share.id === revoked.share.id);
    expect(revokedRow?.revokedAt).not.toBeNull();
  });

  it("(d) THE EXPORT (PP-26): the artifact IS the W-120 artifact — the same renderers, the same files-store seam, all three formats", async () => {
    const { exports } = buildShareServices();
    const files = new FilesService(new S3FilesStore());

    // THE CSV — the BOM + the ar column labels + the January window ride
    // the artifact verbatim (the W-120 assertions' own class).
    const csv = await withTenant(TENANT, () =>
      exports.exportDefinition({
        definitionId,
        format: "csv",
        filters: [
          { filterId: "date_from", operator: "gte", values: ["2026-01-01"] },
          { filterId: "date_to", operator: "lte", values: ["2026-01-31"] },
        ],
        locale: "ar",
        requestedBy: ACTOR,
      }),
    );
    expect(csv.format).toBe("csv");
    expect(csv.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(csv.bytes).toBeGreaterThan(0);
    expect(csv.url).toContain("X-Amz-Signature");
    const csvObject = await withTenant(TENANT, () =>
      files.readObject(TENANT, csv.key),
    );
    expect(csvObject.body.byteLength).toBe(csv.bytes);
    const csvText = csvObject.body.toString("utf8");
    expect(csvText.startsWith("\uFEFF")).toBe(true);
    expect(csvText).toContain("إجمالي الصافي");

    // THE XLSX + THE PDF ride the same seam (the reporting module's own
    // renderers — the bytes + the sha256 + the signed URL verbatim).
    const xlsx = await withTenant(TENANT, () =>
      exports.exportDefinition({
        definitionId,
        format: "xlsx",
        locale: "ar",
        requestedBy: ACTOR,
      }),
    );
    expect(xlsx.format).toBe("xlsx");
    expect(xlsx.bytes).toBeGreaterThan(0);
    const pdf = await withTenant(TENANT, () =>
      exports.exportDefinition({
        definitionId,
        format: "pdf",
        locale: "en",
        requestedBy: ACTOR,
      }),
    );
    expect(pdf.format).toBe("pdf");
    expect(pdf.bytes).toBeGreaterThan(0);

    // The unknown format refuses typed at the seam.
    await expect(
      withTenant(TENANT, () =>
        exports.exportDefinition({
          definitionId,
          format: "exe",
          locale: "ar",
          requestedBy: ACTOR,
        } as never),
      ),
    ).rejects.toMatchObject({ code: "analytics/export-format-invalid" });
  });

  it("(e) THE ISSUANCE FLOORS: the definition must resolve (typed not-found); the ShareService on a fresh wiring stays pure", async () => {
    const { shares } = buildShareServices();
    await expect(
      withTenant(TENANT, () =>
        shares.createShare({
          definitionId: "99999999-9999-4999-8999-999999999999",
          params: {},
          locale: "ar",
          expiresInDays: 30,
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/definition-not-found" });
  });
});
