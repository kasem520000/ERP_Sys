import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import {
  A_ACTOR as ACTOR,
  A_RECIPIENT,
  buildViewService,
  seedAnalyticsTenant,
  TENANT_A as TENANT,
} from "./fixtures";

/**
 * PHASE-057 (W-127 — T-12, CR-27) · the saved views' DB suite — THE
 * ACCEPTANCE #6 DEMO-OF-RECORD (the phase doc §6: "Saved views
 * (report_views) work on at least three list surfaces and on any builder
 * report; views are per-user isolated (RLS test) and explicitly
 * shareable"):
 *
 * - THE PER-USER ISOLATION (D-10): the list read carries the caller's OWN
 *   rows plus the surface's explicitly shared rows ONLY — another user's
 *   private row never joins (the seam's own WHERE; the register's tenant
 *   isolation is the RLS policy — the W-117 identity-isolation OWN_ROW +
 *   MISMATCHED_INSERT proofs carry the tenant axis);
 * - THE BUILDER SURFACE (acceptance #6's "any builder report"): a
 *   builder:<definition id> surface key resolves on the definitions
 *   register (the closed-catalog law — a view never pins a dead report)
 *   and the run-parameter set round-trips VERBATIM;
 * - THE SHAPE LAW: the 0176 CHECK re-expressed at the seam (additive-only
 *   — a dotted list key or builder:<uuid>; a malformed key refuses at the
 *   zod floor, never at the DB's own CHECK);
 * - THE OWNERSHIP GATE (the honest no-oracle reading): an unknown view and
 *   another user's PRIVATE view render the IDENTICAL typed 404; another
 *   user's SHARED view is visible but never modifiable or deletable (the
 *   typed 403);
 * - THE DUPLICATE-NAME LAW: the register's own 4-column unique — the
 *   honest refusal (never a silent overwrite); the same name on another
 *   surface or for another user saves fine.
 */

beforeAll(async () => {
  ensureTestDb();
  await seedAnalyticsTenant();
});

describe("PHASE-057 W-127 — the saved views (acceptance #6)", () => {
  it("(a) THE PER-USER ISOLATION LAW: the list carries own rows + explicitly shared rows ONLY — another user's private row never joins (D-10)", async () => {
    const { views } = buildViewService();
    const aPrivate = await withTenant(TENANT, () =>
      views.createView({
        surfaceKey: "audit.review",
        name: "A private audit view",
        filters: { action: "user.login", limit: "200" },
        shared: false,
        actorId: ACTOR,
      }),
    );
    const aShared = await withTenant(TENANT, () =>
      views.createView({
        surfaceKey: "sales.invoices",
        name: "A shared invoices view",
        filters: { status: "DRAFT", limit: "100" },
        shared: true,
        actorId: ACTOR,
      }),
    );

    // The OWNER's own read: both rows join, own-first, the filters
    // round-trip VERBATIM (the view never interprets the params).
    const ownAudit = await withTenant(TENANT, () =>
      views.listViews({ surfaceKey: "audit.review", actorId: ACTOR, limit: 50 }),
    );
    expect(ownAudit.map((row) => row.id)).toContain(aPrivate.id);
    expect(ownAudit.find((row) => row.id === aPrivate.id)?.filters).toEqual({
      action: "user.login",
      limit: "200",
    });

    // ANOTHER USER's read on the private surface: the private row NEVER
    // joins (the seam's own WHERE — the per-user isolation law).
    const otherAudit = await withTenant(TENANT, () =>
      views.listViews({ surfaceKey: "audit.review", actorId: A_RECIPIENT, limit: 50 }),
    );
    expect(otherAudit.map((row) => row.id)).not.toContain(aPrivate.id);

    // ANOTHER USER's read on the shared surface: the explicitly shared row
    // joins — carrying the OWNER's user id (the register's own shape).
    const otherSales = await withTenant(TENANT, () =>
      views.listViews({ surfaceKey: "sales.invoices", actorId: A_RECIPIENT, limit: 50 }),
    );
    const sharedRow = otherSales.find((row) => row.id === aShared.id);
    expect(sharedRow).toBeDefined();
    expect(sharedRow?.userId).toBe(ACTOR);
    expect(sharedRow?.shared).toBe(true);

    // The register's own rows verify against the DB (RLS-confined read).
    const su = await superuserClient();
    const stored = await su.query<{
      user_id: string;
      shared: boolean;
      filters: Record<string, unknown>;
    }>(
      `SELECT user_id, shared, filters FROM report_views WHERE id = $1`,
      [aPrivate.id],
    );
    await su.end();
    expect(stored.rows[0]?.user_id).toBe(ACTOR);
    expect(stored.rows[0]?.shared).toBe(false);
    expect(stored.rows[0]?.filters).toEqual({ action: "user.login", limit: "200" });
  });

  it("(b) THE BUILDER SURFACE: a builder:<definition id> view saves + round-trips the run-parameter set VERBATIM; the closed catalog refuses a dead report (the W-124 law)", async () => {
    const { views, builder } = buildViewService();
    const definition = await withTenant(TENANT, () =>
      builder.createDefinition({
        name: "Views net by month",
        nameAr: null,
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

    const saved = await withTenant(TENANT, () =>
      views.createView({
        surfaceKey: `builder:${definition.id}`,
        name: "January window",
        filters: {
          filters: [{ filterId: "month", operator: "eq", values: ["2026-01"] }],
          limit: 50,
        },
        shared: false,
        actorId: ACTOR,
      }),
    );
    expect(saved.surfaceKey).toBe(`builder:${definition.id}`);
    expect(saved.filters).toEqual({
      filters: [{ filterId: "month", operator: "eq", values: ["2026-01"] }],
      limit: 50,
    });

    // The list read on the builder surface joins the row (the acceptance
    // #6 arm — "on any builder report").
    const listed = await withTenant(TENANT, () =>
      views.listViews({ surfaceKey: `builder:${definition.id}`, actorId: ACTOR, limit: 50 }),
    );
    expect(listed.map((row) => row.id)).toContain(saved.id);

    // THE CLOSED CATALOG: a builder surface over an UNKNOWN definition
    // refuses at the builder's own typed not-found (a view never pins a
    // dead report — the W-124 dashboard law at this seam).
    await expect(
      withTenant(TENANT, () =>
        views.createView({
          surfaceKey: "builder:00000000-0000-4000-8000-000000000000",
          name: "Dead report view",
          filters: {},
          shared: false,
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/definition-not-found" });
  });

  it("(c) THE SHAPE LAW: the 0176 CHECK at the seam — a dotted list key saves; a malformed key refuses at the zod floor (never the DB's own CHECK)", async () => {
    const { views } = buildViewService();
    // A dotted list-surface key (the platform surfaces' own vocabulary).
    const dotted = await withTenant(TENANT, () =>
      views.createView({
        surfaceKey: "platform.audit",
        name: "Platform audit view",
        filters: { platformOnly: "true", action: "permission.denied" },
        shared: false,
        actorId: ACTOR,
      }),
    );
    expect(dotted.surfaceKey).toBe("platform.audit");

    // Malformed shapes refuse at the SEAM (the service's own regex — the
    // additive re-expression of the 0176 CHECK; the DB's CHECK stays the
    // backstop, never the first refusal).
    for (const surfaceKey of [
      "Audit Review", // uppercase + spaces — not the dotted grammar
      "sales/invoices", // a slash — the URL path, never the key
      "builder:not-a-uuid", // the builder prefix over a non-uuid
      "-leading-dash", // the leading dash — the grammar's own floor
    ]) {
      await expect(
        withTenant(TENANT, () =>
          views.createView({
            surfaceKey,
            name: "Malformed",
            filters: {},
            shared: false,
            actorId: ACTOR,
          }),
        ),
      ).rejects.toThrow();
    }
  });

  it("(d) THE OWNERSHIP GATE: unknown == private-of-another (the IDENTICAL 404); a shared view of another user is the typed 403; the owner's own acts pass (the version bumps)", async () => {
    const { views } = buildViewService();
    const aPrivate = await withTenant(TENANT, () =>
      views.createView({
        surfaceKey: "platform.devices",
        name: "A private devices view",
        filters: { status: "ACTIVE" },
        shared: false,
        actorId: ACTOR,
      }),
    );
    const aShared = await withTenant(TENANT, () =>
      views.createView({
        surfaceKey: "platform.devices",
        name: "A shared devices view",
        filters: { status: "REVOKED" },
        shared: true,
        actorId: ACTOR,
      }),
    );

    // Another user's SHARED view: visible in the register, NEVER
    // modifiable or deletable — the typed ownership refusal (403 class).
    await expect(
      withTenant(TENANT, () =>
        views.updateView(aShared.id, { name: "Hijacked" }, A_RECIPIENT),
      ),
    ).rejects.toMatchObject({ code: "analytics/view-not-owned" });
    await expect(
      withTenant(TENANT, () => views.deleteView(aShared.id, A_RECIPIENT)),
    ).rejects.toMatchObject({ code: "analytics/view-not-owned" });

    // Another user's PRIVATE view: the IDENTICAL not-found as an unknown
    // id (an invisible row is a nonexistent row — no existence oracle).
    await expect(
      withTenant(TENANT, () =>
        views.updateView(aPrivate.id, { name: "Hijacked" }, A_RECIPIENT),
      ),
    ).rejects.toMatchObject({ code: "analytics/view-not-found" });
    await expect(
      withTenant(TENANT, () =>
        views.updateView("00000000-0000-4000-8000-00000000000f", { name: "X" }, A_RECIPIENT),
      ),
    ).rejects.toMatchObject({ code: "analytics/view-not-found" });

    // The OWNER's own acts: the explicit share flip + the rename — the
    // version bumps (never last-write-wins).
    const shared = await withTenant(TENANT, () =>
      views.updateView(aPrivate.id, { shared: true, name: "A shared devices view (renamed)" }, ACTOR),
    );
    expect(shared.shared).toBe(true);
    expect(shared.version).toBe(aPrivate.version + 1);
    expect(shared.name).toBe("A shared devices view (renamed)");

    // The OWNER's delete passes.
    await withTenant(TENANT, () => views.deleteView(aPrivate.id, ACTOR));
    const after = await withTenant(TENANT, () =>
      views.listViews({ surfaceKey: "platform.devices", actorId: ACTOR, limit: 50 }),
    );
    expect(after.map((row) => row.id)).not.toContain(aPrivate.id);
    expect(after.map((row) => row.id)).toContain(aShared.id);
  });

  it("(e) THE DUPLICATE-NAME LAW: the 4-column unique's honest refusal — the same name on another surface or for another user saves fine", async () => {
    const { views } = buildViewService();
    await withTenant(TENANT, () =>
      views.createView({
        surfaceKey: "consolidation.runs",
        name: "My runs view",
        filters: { status: "COMPLETED" },
        shared: false,
        actorId: ACTOR,
      }),
    );
    // The SAME (tenant, user, surface, name) — the typed duplicate
    // refusal, never a silent overwrite.
    await expect(
      withTenant(TENANT, () =>
        views.createView({
          surfaceKey: "consolidation.runs",
          name: "My runs view",
          filters: {},
          shared: false,
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/view-name-exists" });

    // The same name for ANOTHER USER on the same surface: saves fine (the
    // user axis is part of the unique — per-user namespaces).
    const otherUserView = await withTenant(TENANT, () =>
      views.createView({
        surfaceKey: "consolidation.runs",
        name: "My runs view",
        filters: { status: "FAILED" },
        shared: false,
        actorId: A_RECIPIENT,
      }),
    );
    expect(otherUserView.userId).toBe(A_RECIPIENT);

    // The same name on ANOTHER SURFACE for the same user: saves fine.
    const otherSurface = await withTenant(TENANT, () =>
      views.createView({
        surfaceKey: "notes.maturity",
        name: "My runs view",
        filters: { maturityFrom: "2026-01-01" },
        shared: false,
        actorId: ACTOR,
      }),
    );
    expect(otherSurface.surfaceKey).toBe("notes.maturity");
  });
});
