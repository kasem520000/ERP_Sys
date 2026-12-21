import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { ApiKeyService, sha256Hex } from "../../modules/api_platform/application/api-key-service";
import * as store from "../../modules/api_platform/infrastructure/api-key.store";
import {
  ApiKeyInvalidError,
  ApiKeyRevokedError,
  ApiKeyRotationPairError,
  ApiKeyExpiredError,
  ApiScopePrivilegeFloorError,
  ApiScopeUnknownError,
} from "../../modules/api_platform/domain/api-platform-errors";

/**
 * PHASE-055 (W-83 — T-03, dated 2026-12-05) · `api-key-lifecycle.db.spec`
 * — THE KEY LIFECYCLE over real PG16 (the whole chain 159 applied from
 * zero by the suite's own boot): the lifecycle ladder with INV-040's
 * first proof arms —
 *
 * - THE HASHED-ONLY CREATION (INV-040's first floor): the raw key is
 *   returned EXACTLY ONCE (the erp_live_ shape, 52 chars), the row
 *   stores ONLY its SHA-256 (the hash column verified against the
 *   service's own digest), and the raw material appears in NO column of
 *   the row — proven by the whole-row scan, not by eye.
 * - THE RESOLUTION: the exact-hash definer projection resolves the row
 *   with its tenant (the pre-auth face — the 0003 invitation_by_token
 *   precedent); an unknown key refuses the GENERIC invalid-credential
 *   error (no existence disclosure).
 * - THE SCOPE FLOOR (D-07): a scope outside the seeded matrix refuses
 *   typed API_SCOPE_UNKNOWN; a real matrix key outside the issuing
 *   principal's own set refuses typed API_SCOPE_PRIVILEGE_FLOOR (the
 *   privilege floor — a key never exceeds its issuer).
 * - THE ROTATION PAIR LAW (D-06): one rotation = the successor ACTIVE +
 *   the old key REVOKED with rotated_to linked — BOTH in the same
 *   transaction; rotating a revoked key refuses typed
 *   API_KEY_ROTATION_PAIR_INVALID (zero residue: no second successor).
 * - THE REVOCATION + THE EXPIRY: the revoked key refuses typed
 *   API_KEY_REVOKED at the resolution face; the lapsed expiry refuses
 *   typed API_KEY_EXPIRED likewise; the throttled last_used write lands.
 */

const audit = new AuditService(new DrizzleAuditStore());
const keys = new ApiKeyService(audit);

/** A synthetic issuing principal holding a real matrix read key (the
 * seeded permissions table is the catalog — the drift CLI's own side). */
const ISSUER = new Set(["sales.invoices.view", "partners.view"]);

/** A real fixture user (the audit + revocation FK floors demand a real
 * actor — the controller always passes a session userId; the spec seeds
 * the same shape the workflow goldens do). */
const ACTOR = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0001";

let su: Client;

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'apikey-actor@fixture.test', 'API Key Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
  );
});

afterAll(async () => {
  await su.end();
});

async function rawColumnScan(rawKey: string): Promise<boolean> {
  // THE INV-040 WHOLE-ROW SCAN: does the raw material appear in ANY
  // text-ish column of ANY api_keys row? (Proven at the DB itself — the
  // closure grep walks the source; this arm walks the data.)
  const result = await su.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM api_keys
     WHERE row_to_json(api_keys)::text LIKE $1`,
    [`%${rawKey}%`],
  );
  return (result.rows[0]?.n ?? 0) > 0;
}

describe("api key lifecycle (T-03 — INV-040's first proof arms)", () => {
  it("the hashed-only creation: the raw returned once, the SHA-256 the only stored form, the whole-row scan clean", async () => {
    const issued = await keys.issue(ACTOR, TENANT_A, ISSUER, {
      name: "Integration key",
      nameAr: "مفتاح التكامل",
      scopes: ["sales.invoices.view"],
      rateLimitTier: "ENTERPRISE",
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });

    // THE SHOW-ONCE RAW: the erp_live_ shape, 52 chars, 256 bits entropy.
    expect(issued.rawKey).toMatch(/^erp_live_[A-Za-z0-9_-]{43}$/);
    // The stored hash IS the raw's SHA-256 (verified against the row).
    const row = await withTenant(TENANT_A, () => store.findKeyById(issued.row.id));
    expect(row?.keyHash).toBe(sha256Hex(issued.rawKey));
    expect(row?.status).toBe("ACTIVE");
    expect(row?.keyNo).toMatch(/^AK-\d{5}$/);
    // INV-040: the raw material appears in NO column of ANY row.
    expect(await rawColumnScan(issued.rawKey)).toBe(false);
  });

  it("the resolution: the exact-hash projection resolves the tenant; the unknown key refuses the generic invalid", async () => {
    const issued = await keys.issue(ACTOR, TENANT_A, ISSUER, {
      name: "Resolution probe",
      nameAr: null,
      scopes: ["sales.invoices.view"],
      rateLimitTier: "BUSINESS",
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });
    const resolved = await keys.resolveActive(issued.rawKey);
    expect(resolved.tenantId).toBe(TENANT_A);
    expect(resolved.scopes).toEqual(["sales.invoices.view"]);

    await expect(keys.resolveActive("erp_live_nope-not-a-real-key-0000000000000")).rejects.toBeInstanceOf(
      ApiKeyInvalidError,
    );
  });

  it("the scope floor: outside the matrix refused typed; inside the matrix but outside the issuer refused typed", async () => {
    await expect(
      keys.issue(ACTOR, TENANT_A, ISSUER, {
        name: "Bad scope",
        nameAr: null,
        scopes: ["not.a.real.scope"],
        rateLimitTier: "BUSINESS",
        expiresAt: null,
        description: null,
        descriptionAr: null,
      }),
    ).rejects.toBeInstanceOf(ApiScopeUnknownError);

    // A REAL matrix key the issuer does not hold (the privilege floor).
    await expect(
      keys.issue(ACTOR, TENANT_A, ISSUER, {
        name: "Privilege probe",
        nameAr: null,
        scopes: ["accounting.journal_entries.post"],
        rateLimitTier: "BUSINESS",
        expiresAt: null,
        description: null,
        descriptionAr: null,
      }),
    ).rejects.toBeInstanceOf(ApiScopePrivilegeFloorError);
  });

  it("the rotation pair law: the successor ACTIVE + the old key REVOKED with the link, one transaction; a revoked key never rotates again", async () => {
    const first = await keys.issue(ACTOR, TENANT_A, ISSUER, {
      name: "Rotation probe",
      nameAr: null,
      scopes: ["sales.invoices.view"],
      rateLimitTier: "BUSINESS",
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });

    const rotated = await keys.rotate(ACTOR, TENANT_A, ISSUER, first.row.id, {
      name: null,
      scopes: null,
      expiresAt: null,
    });

    // THE PAIR: the successor ACTIVE + the old key REVOKED with the link.
    expect(rotated.rawKey).toMatch(/^erp_live_[A-Za-z0-9_-]{43}$/);
    const oldRow = await withTenant(TENANT_A, () => store.findKeyById(first.row.id));
    const newRow = await withTenant(TENANT_A, () => store.findKeyById(rotated.row.id));
    expect(oldRow?.status).toBe("REVOKED");
    expect(oldRow?.rotatedTo).toBe(rotated.row.id);
    expect(newRow?.status).toBe("ACTIVE");
    // The old raw NEVER resolves active again (frozen evidence).
    await expect(keys.resolveActive(first.rawKey)).rejects.toBeInstanceOf(ApiKeyRevokedError);
    // The successor's raw resolves.
    const resolved = await keys.resolveActive(rotated.rawKey);
    expect(resolved.id).toBe(rotated.row.id);

    // ZERO RESIDUE: rotating the already-revoked key refuses typed.
    await expect(
      keys.rotate(ACTOR, TENANT_A, ISSUER, first.row.id, { name: null, scopes: null, expiresAt: null }),
    ).rejects.toBeInstanceOf(ApiKeyRotationPairError);
  });

  it("the revocation + the expiry + the throttled last_used write", async () => {
    const issued = await keys.issue(ACTOR, TENANT_A, ISSUER, {
      name: "Revoke probe",
      nameAr: null,
      scopes: ["sales.invoices.view"],
      rateLimitTier: "BUSINESS",
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });
    await keys.revoke(ACTOR, TENANT_A, issued.row.id);
    const revoked = await keys.resolveActive(issued.rawKey).catch((error: unknown) => error);
    expect(revoked).toBeInstanceOf(ApiKeyRevokedError);

    // The lapsed expiry refuses typed at the same face.
    const expiring = await keys.issue(ACTOR, TENANT_A, ISSUER, {
      name: "Expiry probe",
      nameAr: null,
      scopes: ["sales.invoices.view"],
      rateLimitTier: "BUSINESS",
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
      description: null,
      descriptionAr: null,
    });
    await expect(keys.resolveActive(expiring.rawKey)).rejects.toBeInstanceOf(ApiKeyExpiredError);

    // The throttled last_used write lands on the active key.
    const active = await keys.issue(ACTOR, TENANT_A, ISSUER, {
      name: "Touch probe",
      nameAr: null,
      scopes: ["sales.invoices.view"],
      rateLimitTier: "BUSINESS",
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });
    await withTenant(TENANT_A, async (tx) => {
      await store.touchLastUsed(tx, active.row.id);
    });
    const touched = await withTenant(TENANT_A, () => store.findKeyById(active.row.id));
    expect(touched?.lastUsedAt).not.toBeNull();
  });

  it("the matrix membership source: the seeded permissions table IS the catalog (the resolution's own floor)", async () => {
    const matrix = await withTenant(TENANT_A, (tx) => store.listMatrixKeys(tx));
    // The 431-key catalog (the drift CLI's own count, both sides
    // equal — the 0158 seven landed 394 → 401 at W-82; the bi.read
    // scope class landed 401 → 402 at W-90; PHASE-056's 0169 grants
    // block landed the EIGHT billing.*/integrations.* keys 402 → 410
    // at W-97; PHASE-057's 0179 grants block landed the SIX
    // analytics.* keys 410 → 416 at W-117; PHASE-058's 0187 grants
    // block landed the FIFTEEN identity.*/governance.* keys 416 → 431
    // at W-133 — flipped in the same increment, the W-113/W-129
    // catch's own class, this time pre-empted AT the foundation wave
    // (the pin sites travel with the seed, the 0152 lesson).
    // PHASE-062 (W-226 — dated 2026-12-15, the full-sweep reconciliation):
    // the 0228 ux_grants seed (W-209) landed the EIGHT UX Excellence keys
    // 459 → 467 (ux.print-templates.manage · ux.labels.manage ·
    // ux.comments.create · ux.comments.moderate · ux.bulk-operations.execute
    // · ux.attachments.manage + the TENANT white-label pair
    // platform.branding.manage / platform.locales.manage — matrix §3.38;
    // the OWNER template carries all eight, pinned at the ux-foundation
    // acceptance). No DB window ran inside W-209…W-224 (every wave
    // disclosed as riding W-226), so THIS reader's pin rides the W-226
    // reconciliation — the sibling identity-flows site took the a6 fix,
    // while THIS one sat masked behind the W-216 DI worker crash (the
    // pre-fix chunk-a2 log shows ERR_IPC_CHANNEL_CLOSED, no summary — the
    // pin never even ran until the post-fix re-sweep surfaced it), caught
    // by the W-226 post-fix full re-sweep (chunk-a2), fixed at the claim
    // site with the dated note — the W-157/W-170/W-205 pin-site-lag class,
    // this site's own prior precedent, its sixth instance. Never a silent
    // edit.
    expect(matrix.length).toBe(512); // [dated 2026-12-21 — PHASE-068 W-331: the 0270_accrual_recurring_grants seed (the W-319 foundation) landed the NINE 068 keys (accounting.schedules.manage/post · accounting.accruals.manage · sales.recurring.manage · sales.standing-orders.manage · sales.subscriptions.manage · sales.usage.manage · sales.contract-balances.read · accounting.allocation.read — the accrual engine, revenue recognition & recurring-commerce family, matrix §3.44) 503 → 512 — this reader's copy lagged the 068 waves (their per-wave gates ran the writer suites + the CLIs, never chunk-a2), caught by the W-331 full sweep, fixed at the claim site with the dated note — the W-157/W-170/W-205/W-226/W-288/W-315 pin-site-lag class, this site's own prior precedent, its ninth instance. Never a silent edit.] // [dated 2026-12-20 — PHASE-067 W-315: the 0265_ifrs_ownership_grants seed (the W-302 foundation) landed the NINE ifrs-ownership keys (ifrs.combinations.manage/approve · ifrs.sbp.manage · ifrs.db-plans.manage · ifrs.actuarial.manage · ifrs.hyperinflation.manage · ifrs.nci.manage · ifrs.xbrl.manage · ifrs.xbrl.export) 494 → 503 — this reader's copy lagged the 067 waves (their per-wave gates ran the writer suites + the CLIs, never chunk-a2), caught by the W-315 full sweep, fixed at the claim site with the dated note — the W-157/W-170/W-205/W-226/W-288 pin-site-lag class, this site's own prior precedent, its eighth instance. Never a silent edit.] // [dated 2026-12-19 — PHASE-066 W-288: the 0253_ifrs_grants seed (the W-286 foundation) landed the ELEVEN ifrs.* keys (ifrs.related-parties/grants/held-for-sale/investment-property/goodwill/provisions/impairment.manage · ifrs.impairment.approve · ifrs.going-concern.manage · ifrs.disclosures.read · ifrs.ecl.manage) 483 → 494 — this reader's copy lagged the 066 foundation wave (its gates ran the CLIs + typecheck + lint only, no DB window), caught at THIS wave's grants-DB-spec authoring window (the first DB run past the foundation surfaced it), fixed at the claim site with the dated note — the W-157/W-170/W-205/W-226 pin-site-lag class, this site's own prior precedent, its seventh instance. Never a silent edit.] // [dated 2026-12-18 — PHASE-065 W-282: the 0239_growth_grants seed (W-274) landed the six growth keys (the five growth.* family + platform.trust.manage) 477 → 483 — this reader's copy lagged the 065 growth waves, the W-189 all-pin-sites law honored at the gates wave] // [dated 2026-12-16 — PHASE-064 W-248: the 0234_ai_grants seed (this wave) landed the FIVE ai.* keys (ai.copilot.use · ai.ocr.use · ai.suggestions.review · ai.settings.manage · ai.audit.view) 472 → 477 — THIS reader copy extends in the SAME increment (the W-134 mirror class honored from the FIRST increment, never a re-learned lag)]  // [dated 2026-12-14 — PHASE-063 W-230: the 0231_localization_grants seed (this wave) landed the FIVE localization.* keys (localization.seasons/calendar/islamic-finance.manage · localization.islamic-finance.post · localization.country-packs.manage) 467 → 472 — THIS reader's copy extends in the SAME increment (the W-134 mirror class honored from the FIRST increment, the W-226 sixth-instance lesson's own letter).] // [dated 2026-12-15 — PHASE-062 W-226: the 0228 ux_grants seed (W-209) landed the EIGHT UX Excellence keys 459 → 467 — no DB window ran inside W-209…W-224, so THIS reader's pin rode the W-226 reconciliation, caught by the post-fix full re-sweep (chunk-a2), fixed at the claim site with the dated note — the W-157/W-170/W-205 pin-site-lag class, this site's own prior precedent.] // [dated 2026-12-13 — PHASE-061 W-205: the 0215_pos_grants seed (W-193) landed the FIVE pos.* keys (pos.loyalty/gift_cards/hardware/api_tokens/e_receipts) 454 → 459 — THIS reader's copy lagged (the spec sat outside every DB run since the 060 sweep: the W-194…W-204 waves ran the targeted families only, never chunk-a2), caught by the W-205 full-sweep (chunk-a2), fixed at the claim site with the dated note — the W-157/W-170 pin-site-lag class, this site's own prior precedent.] // [dated 2026-12-12 — PHASE-060 W-184: the 0210 drop_ship_plane seed landed the ONE sales.drop_ship key 453 → 454 (the chain console's own key — the FIVE routes bind it at the same wave's controller) — THIS reader's copy extends in the SAME increment (the W-134 mirror class honored, the W-170 lesson's own letter).] // [dated 2026-12-12 — PHASE-060 W-174: the 0206 crm_grants seed landed the ELEVEN sales & CRM depth keys 442 → 453 — THIS reader's copy extends in the SAME increment (the W-134 mirror class honored from the FIRST increment, the W-170 lesson's own letter).] // [dated 2026-12-11 — PHASE-059 W-170: the 0200 tenant_ip_allowlists seed (W-168) landed the ONE tenancy.ip_allowlist.manage key 441 → 442 — THIS reader's copy lagged one wave (the W-134 mirror class, the W-157 catch's own site re-caught), caught by the W-170 full-sweep (chunk-a2), fixed at the claim site with the dated note.] // [dated 2026-12-10 — PHASE-059 W-157: the 0195 grants block landed the TEN platform.* keys 431 → 441 at W-153 — THIS reader's copy lagged three waves behind (the W-134 mirror class), caught by this wave's folder run, fixed at the claim site with the dated note.]
    expect(matrix).toContain("api.keys.manage");
    expect(matrix).not.toContain("not.a.real.scope");
    expect(matrix).not.toContain("platform.api.keys.manage"); // the 0060 law — renamed away
  });
});
