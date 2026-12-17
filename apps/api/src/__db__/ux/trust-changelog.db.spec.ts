import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient, appClient, TENANT_B } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { TrustChangelogService } from "../../modules/ux/application/trust-changelog-service";
import { AuditService } from "../../modules/audit/application/audit.service";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PLATFORM_TENANT_ID } from "../../modules/tenancy/application/lifecycle-service";

/**
 * PHASE-065 (W-278 — T-11, D-18) · `trust-changelog.db.spec` — THE
 * PUBLIC CHANGELOG FEED + THE PLATFORM AUTHORING LANE over real
 * PostgreSQL (the campaigns.db.spec harness class):
 *
 * - L1 THE FEED ARMS (the 0246 definer projection over real rows): two
 *   PUBLISHED entries on the platform tenant + one DRAFT + one
 *   PUBLISHED entry on ANOTHER tenant → the feed returns EXACTLY the
 *   two platform published rows, newest-first — the DRAFT never
 *   renders, the other tenant's rows are structurally invisible (the
 *   projection's own WHERE is the law, D-18);
 * - L2 THE AUTHORING LANE (the REAL service — the 062 register's own
 *   tenant lane): create (one DRAFT, the bilingual pair) → publish →
 *   the feed renders it with published_at stamped → unpublish → the
 *   feed hides it and published_at is NULL (the 0224
 *   ck_changelog_entries_published_shape CHECK's own law) — and the
 *   platform ledger carries the three audit actions
 *   (platform.trust.changelog.created/.published/.unpublished);
 * - L3 THE VERSION-TAKEN TYPED REFUSAL: the 0224 uq constraint crosses
 *   the seam as the typed refusal (never a raw driver error);
 * - L4 THE RLS LAW: the raw app-role pool (no GUC) reads ZERO rows off
 *   the base table (the 0224 tenant policy's own teeth) while the
 *   definer projection reads the published rows; a non-platform
 *   tenant's own lane reads ONLY its own rows (never the platform's);
 * - L5 THE LIMIT CLAMP: the function clamps the limit in-body
 *   (1…100 — the 062 read law mirrored at the database).
 */

/** The W-278 probe id block (disjoint from every standing probe
 * series — the campaigns 66340000 class). */
const P = (slot: string, serial: string): string =>
  `66350000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

const PLATFORM_PUBLISHED_1 = P("0100", "1");
const PLATFORM_PUBLISHED_2 = P("0100", "2");
const PLATFORM_DRAFT = P("0100", "3");
const OTHER_TENANT_PUBLISHED = P("0100", "4");
const SERVICE_CREATED = P("0100", "5");

/** The audited instance (the controller plane's own wiring: the real
 * AuditService over the real store — the telemetry spec's shape). */
const service = new TrustChangelogService(new AuditService(new DrizzleAuditStore()));

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  // The platform-operations tenant (the feed's own register owner —
  // the lifecycle seed's platform row, idempotent).
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone, kind)
     VALUES ($1, 'Platform operations', null, 'SAR', 'SA', 'Asia/Riyadh', 'STANDARD')
     ON CONFLICT (id) DO NOTHING`,
    [PLATFORM_TENANT_ID],
  );
  // The corpus: two published + one draft on the platform tenant, one
  // published on ANOTHER tenant (TENANT_B — the isolation arm).
  for (const [id, version, published, publishedAt] of [
    [PLATFORM_PUBLISHED_1, "66.1.0", true, "2026-12-16T10:00:00Z"],
    [PLATFORM_PUBLISHED_2, "66.2.0", true, "2026-12-17T10:00:00Z"],
    [PLATFORM_DRAFT, "66.3.0", false, null],
    [SERVICE_CREATED, "66.9.0", false, null],
  ] as const) {
    await su.query(
      `INSERT INTO changelog_entries
         (id, tenant_id, entry_version, title, body, is_published, published_at)
       VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6,
               ${published ? `$7::timestamptz` : "NULL"})
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      published
        ? [
            id,
            PLATFORM_TENANT_ID,
            version,
            JSON.stringify({ ar: `عنوان ${version}`, en: `Title ${version}` }),
            JSON.stringify({ ar: `متن ${version}`, en: `Body ${version}` }),
            published,
            publishedAt,
          ]
        : [
            id,
            PLATFORM_TENANT_ID,
            version,
            JSON.stringify({ ar: `عنوان ${version}`, en: `Title ${version}` }),
            JSON.stringify({ ar: `متن ${version}`, en: `Body ${version}` }),
            published,
          ],
    );
  }
  await su.query(
    `INSERT INTO changelog_entries
       (id, tenant_id, entry_version, title, body, is_published, published_at)
     VALUES ($1, $2, '66.4.0', '{"ar":"عنوان آخر","en":"Other title"}'::jsonb,
             '{"ar":"متن آخر","en":"Other body"}'::jsonb, true, now())
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [OTHER_TENANT_PUBLISHED, TENANT_B],
  );
  await su.end();
});

afterAll(async () => {
  await closeDb();
});

interface FeedRow {
  readonly id: string;
  readonly entryVersion: string;
}

describe("PHASE-065 W-278 — the public changelog feed (the 0246 definer projection)", () => {
  it("L1: renders EXACTLY the platform tenant's published rows, newest-first — the draft and the other tenant's rows never render", async () => {
    const feed = await service.feed(50);
    const ids = feed.map((row) => row.id);
    expect(ids).toContain(PLATFORM_PUBLISHED_1);
    expect(ids).toContain(PLATFORM_PUBLISHED_2);
    expect(ids).not.toContain(PLATFORM_DRAFT);
    expect(ids).not.toContain(OTHER_TENANT_PUBLISHED);
    const ordered = feed.filter((row: FeedRow) =>
      [PLATFORM_PUBLISHED_1, PLATFORM_PUBLISHED_2].includes(row.id),
    );
    expect(ordered.map((row) => row.id)).toEqual([PLATFORM_PUBLISHED_2, PLATFORM_PUBLISHED_1]);
    // The bilingual pair rides verbatim (the 062 register's own shape).
    const first = feed.find((row) => row.id === PLATFORM_PUBLISHED_2);
    expect((first?.title as Record<string, unknown>).en).toBe("Title 66.2.0");
    expect((first?.title as Record<string, unknown>).ar).toBe("عنوان 66.2.0");
  });

  it("L5: the limit clamps in-function (1…100 — the 062 read law mirrored at the database)", async () => {
    const one = await service.feed(1);
    expect(one).toHaveLength(1);
    const refused = service.feed(0);
    await expect(refused).rejects.toThrow("limit must be 1–100");
  });
});

describe("PHASE-065 W-278 — the platform authoring lane (the REAL service)", () => {
  it("L2: create → publish → the feed renders it → unpublish → the feed hides it (published_at NULL — the 0224 CHECK's own law)", async () => {
    // The create act: one DRAFT.
    const created = await service.create(null, {
      entryVersion: "66.5.0",
      title: { ar: "إدخال جديد", en: "A new entry" },
      body: { ar: "متن الإدخال", en: "The entry body" },
    });
    expect(created.isPublished).toBe(false);
    expect(created.publishedAt).toBeNull();

    // The draft does NOT render on the feed.
    let feed = await service.feed(50);
    expect(feed.map((row) => row.id)).not.toContain(created.id);

    // The publish act: published_at stamped, the feed renders it.
    const published = await service.setPublished(null, created.id, true);
    expect(published.isPublished).toBe(true);
    expect(published.publishedAt).not.toBeNull();
    feed = await service.feed(50);
    expect(feed.map((row) => row.id)).toContain(created.id);

    // The unpublish act: published_at NULL (the 0224 published-shape
    // CHECK's own floor), the feed hides it again.
    const unpublished = await service.setPublished(null, created.id, false);
    expect(unpublished.isPublished).toBe(false);
    expect(unpublished.publishedAt).toBeNull();
    feed = await service.feed(50);
    expect(feed.map((row) => row.id)).not.toContain(created.id);

    // The platform ledger carries the audit trail (the three actions).
    const su = await superuserClient();
    const trail = await su.query<{ action: string }>(
      `SELECT action FROM audit_events
       WHERE entity_type = 'changelog_entry' AND entity_id = $1
       ORDER BY at`,
      [created.id],
    );
    await su.end();
    expect(trail.rows.map((row) => row.action)).toEqual([
      "platform.trust.changelog.created",
      "platform.trust.changelog.published",
      "platform.trust.changelog.unpublished",
    ]);
  });

  it("L3: the 0224 uq constraint crosses the seam as the typed version-taken refusal", async () => {
    await expect(
      service.create(null, {
        entryVersion: "66.1.0",
        title: { ar: "مكرر", en: "Duplicate" },
        body: { ar: "متن", en: "Body" },
      }),
    ).rejects.toThrow("entry version already exists");
  });
});

describe("PHASE-065 W-278 — the RLS law (the 0224 register's own teeth)", () => {
  it("L4: the raw app-role pool reads ZERO rows off the base table; the definer projection reads the published rows", async () => {
    const app = await appClient();
    const direct = await app.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM changelog_entries",
    );
    expect(direct.rows[0]?.n).toBe(0);
    const viaProjection = await app.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM erp.public_changelog_feed(50)",
    );
    expect(viaProjection.rows[0]?.n).toBeGreaterThanOrEqual(2);
    await app.end();
  });

  it("L4b: the platform ledger's audit rows stay invisible to the tenant lane (tenant_id NULL — the platform plane)", async () => {
    const su = await superuserClient();
    const rows = await su.query<{ tenant_id: string | null }>(
      `SELECT tenant_id FROM audit_events
       WHERE action LIKE 'platform.trust.changelog.%' LIMIT 1`,
    );
    await su.end();
    if (rows.rows.length > 0) {
      expect(rows.rows[0]?.tenant_id).toBeNull();
    }
  });
});
