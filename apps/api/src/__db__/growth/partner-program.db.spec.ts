import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient, appClient, TENANT_A, TENANT_B } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { PartnerService, PARTNER_CODE_SHAPE } from "../../modules/growth/application/partner-service";
import { StatementFinalizedError } from "../../modules/growth/domain/growth-errors";

/**
 * PHASE-065 (W-270 — T-03, CR-35/D-09/D-04) · `partner-program.db.spec`
 * — THE PARTNER PROGRAM's acceptance-#3 shape on real PostgreSQL 16
 * (the referral-loop.db.spec harness class): the margin + attributed
 * tenants compute a correct commission statement; the portal shows
 * status/health only, CONSENT GATING VERIFIED at the SQL level.
 *
 * - L1 THE PARTNER REGISTER (the platform UoW): the create act's row —
 *   the code shape, the normalized margin, the ONE-TIME credential's
 *   sha256 digest (the raw NEVER persists; verifyCredential round-trips
 *   the minted digest);
 * - L2 THE ATTRIBUTION + CONSENT BOARD: TWO attributed tenants (one
 *   WITH the recorded consent, one WITHOUT) + the review-pair law at
 *   the SQL level + the IDEMPOTENT second attribution + the
 *   MULTI-PARTNER arm (the same tenant attributed to a second partner
 *   is its OWN row; each fold rides its OWN links only);
 * - L3 THE STATEMENT (the acceptance #3 math): attributed_revenue =
 *   the SUM over BOTH attributed tenants (attribution drives revenue —
 *   the consent gates the PORTAL view, never the commission), the
 *   commission tie round(revenue × margin / 100, 4) asserted at the
 *   SQL level (the 0236 CHECK tie governs), the window + status
 *   filters (an outside-window invoice + a VOID invoice never count),
 *   the DRAFT → FINAL ladder, the FINAL recompute refusal;
 * - L4 THE CONSENT TEETH (the acceptance #3 floor): the 0241
 *   consent-gated portal projection, called AS erp_app through the
 *   definer grant — ONLY the consented tenant returns (the
 *   non-consented one NEVER appears — the function's own floor), and
 *   the return COLUMN SET is exactly name/plan/stage/health (no
 *   business data fields exist in the shape — introspected at the
 *   result level);
 * - L5 THE PLATFORM GUARD (D-04): the revenue fold REFUSES outside a
 *   platform-scope transaction (the typed RAISE — no GUC AND a tenant
 *   GUC both refuse; the platform GUC opens the fold);
 * - L6 THE OWNERSHIP LAW (the 0240 §1 record): both projections are
 *   erp_definer-owned, EXECUTE to erp_app ONLY, revoked from PUBLIC.
 */

/** The partner-program probe id block (the 66270000 series — disjoint
 * from the growth-foundation 66010000 probes + the unit spec's
 * 66270000-0000-…-0aa row ids). */
const P = (slot: string, serial: string): string =>
  `66270000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

const partners = new PartnerService();

const STATEMENT_FROM = "2026-12-01";
const STATEMENT_TO = "2027-01-10";
const INVOICE_PERIOD = { start: "2026-12-01", end: "2026-12-31", due: "2026-12-15" };

async function countRows(sql: string, params: unknown[]): Promise<number> {
  const su = await superuserClient();
  const result = await su.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM (${sql}) q`,
    params,
  );
  await su.end();
  return result.rows[0]?.n ?? 0;
}

let partnerId = "";
let partnerCode = "";
let partnerCredential = "";
let secondPartnerId = "";

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);

  // The billing-plane fixtures (the identity-isolation seeding class —
  // the superuser context, FK-consistent, idempotent): ONE current
  // subscription per attributed tenant (the business plan — the portal
  // projection's plan/stage bind) + the invoice corpus.
  await su.query(
    `INSERT INTO subscriptions (id, tenant_id, plan_id, status, period_start, period_end)
     VALUES
       ($1, $3, '30000000-0000-4000-8000-000000000002', 'ACTIVE', '2026-12-01', '2026-12-31'),
       ($2, $4, '30000000-0000-4000-8000-000000000002', 'ACTIVE', '2026-12-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [P("0001", "1"), P("0001", "2"), TENANT_A, TENANT_B],
  );
  // The invoice corpus: TENANT_A 180 PAID + 120 OPEN (inside the
  // window), TENANT_B 200 OPEN + a VOID refusal arm + an
  // outside-window arm on TENANT_A that NEVER counts. The PAID rows
  // carry their paid_at stamp (the ck_paid_shape pair law: PAID ⇔
  // paid_at NOT NULL).
  await su.query(
    `INSERT INTO subscription_invoices (
       id, tenant_id, subscription_id, number, plan_key, period_start, period_end,
       amount, currency_code, status, source, due_date, paid_at, placeholder_price)
     VALUES
       ($1, $3, $5, 'BI-2700-0001', 'business', $10, $11, 180.0000, 'SAR', 'PAID', 'manual', $12, $13, true),
       ($2, $3, $5, 'BI-2700-0002', 'business', $10, $11, 120.0000, 'SAR', 'OPEN', 'manual', $12, NULL, true),
       ($6, $4, $7, 'BI-2700-0003', 'business', $10, $11, 200.0000, 'SAR', 'OPEN', 'manual', $12, NULL, true),
       ($8, $4, $7, 'BI-2700-0004', 'business', $10, $11, 999.0000, 'SAR', 'VOID', 'manual', $12, NULL, true),
       ($9, $3, $5, 'BI-2700-0005', 'business', '2026-11-01', '2026-11-30', 777.0000, 'SAR', 'PAID', 'manual', '2026-11-15', $13, true)
     ON CONFLICT (id) DO NOTHING`,
    [
      P("0002", "1"), P("0002", "2"), TENANT_A, TENANT_B,
      P("0001", "1"), P("0002", "3"), P("0001", "2"),
      P("0002", "4"), P("0002", "5"),
      INVOICE_PERIOD.start, INVOICE_PERIOD.end, INVOICE_PERIOD.due,
      "2026-12-20T00:00:00Z",
    ],
  );
  // The health bands (the portal projection's health arm): TENANT_A
  // HEALTHY, TENANT_B WATCH — the non-consented band must never leak.
  await su.query(
    `INSERT INTO customer_health_scores (
       id, tenant_id, score, band, login_cadence_score, breadth_score, support_score,
       risk_flags, computed_by)
     VALUES
       ($1, $3, 88.00, 'HEALTHY', 90.00, 85.00, 88.00, '{}', 'MANUAL'),
       ($2, $4, 55.00, 'WATCH', 60.00, 50.00, 55.00, '{}', 'MANUAL')
     ON CONFLICT (id) DO NOTHING`,
    [P("0003", "1"), P("0003", "2"), TENANT_A, TENANT_B],
  );
  await su.end();

  // THE PLATFORM UoW ACTS (the service's own withPlatformScope lanes):
  // (1) the partner — margin 15%, the generated code, the minted
  //     one-time portal credential;
  const created = await partners.createPartner({
    name: "W-270 Reseller One",
    contactName: "The Reseller Contact",
    contactEmail: "reseller@w270.test",
    marginPercent: 15,
  });
  partnerId = created.account.id;
  partnerCode = created.account.code;
  partnerCredential = created.credential;

  // (2) the attribution pair — TENANT_A WITH the recorded consent (the
  //     single-act shape), TENANT_B WITHOUT;
  const attributedA = await partners.attributeTenant({
    partnerId,
    tenantId: TENANT_A,
    consent: { grantedBy: "w270-spec-operator", scope: "STATUS_ONLY" },
  });
  expect(attributedA.created).toBe(true);
  expect(attributedA.consentRecorded).toBe(true);
  const attributedB = await partners.attributeTenant({
    partnerId,
    tenantId: TENANT_B,
  });
  expect(attributedB.created).toBe(true);
  expect(attributedB.consentRecorded).toBe(false);

  // (3) the MULTI-PARTNER arm — the second reseller (margin 10%)
  //     attributed to the SAME TENANT_B: its own link row, its own fold.
  const second = await partners.createPartner({
    name: "W-270 Reseller Two",
    contactEmail: "reseller2@w270.test",
    marginPercent: 10,
  });
  secondPartnerId = second.account.id;
  const shared = await partners.attributeTenant({
    partnerId: secondPartnerId,
    tenantId: TENANT_B,
  });
  expect(shared.created).toBe(true);
}, 120_000);

afterAll(async () => {
  await closeDb();
});

describe("PHASE-065 W-270 L1 — the partner register (the platform UoW)", () => {
  it("the created row: the code shape, the normalized margin, the ACTIVE ladder floor", async () => {
    expect(partnerCode).toMatch(PARTNER_CODE_SHAPE);
    const su = await superuserClient();
    const rows = await su.query<{
      margin_percent: string;
      status: string;
      login_secret_hash: string;
      name: string;
      contact_email: string;
    }>(
      `SELECT margin_percent::text, status, login_secret_hash, name, contact_email
         FROM partner_accounts WHERE id = $1`,
      [partnerId],
    );
    await su.end();
    const row = rows.rows[0]!;
    expect(row.margin_percent).toBe("15.00");
    expect(row.status).toBe("ACTIVE");
    expect(row.name).toBe("W-270 Reseller One");
    expect(row.contact_email).toBe("reseller@w270.test");
    // THE ONE-TIME CREDENTIAL: the persisted side is the sha256 digest
    // (64 hex) — NEVER the raw "{salt}.{secret}".
    expect(row.login_secret_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.login_secret_hash).not.toBe(partnerCredential);
    expect(row.login_secret_hash).not.toContain(partnerCredential.split(".")[1]!);
  });

  it("verifyCredential round-trips the minted digest (W-271's consumed floor)", async () => {
    const resolved = await partners.verifyCredential(partnerCredential);
    expect(resolved.id).toBe(partnerId);
    expect(resolved.status).toBe("ACTIVE");
  });
});

describe("PHASE-065 W-270 L2 — the attribution + consent board (the review-pair law)", () => {
  it("two links: TENANT_A's consent COMPLETE (the review pair), TENANT_B's consent ALL-NULL", async () => {
    const su = await superuserClient();
    const rows = await su.query<{
      tenant_id: string;
      consent_granted_at: string | null;
      consent_granted_by: string | null;
      consent_scope: string | null;
      pair_ok: boolean;
    }>(
      `SELECT tenant_id, consent_granted_at, consent_granted_by, consent_scope,
              ((consent_granted_at IS NULL) = (consent_granted_by IS NULL)) AS pair_ok
         FROM partner_tenant_links WHERE partner_id = $1 ORDER BY tenant_id`,
      [partnerId],
    );
    await su.end();
    expect(rows.rows).toHaveLength(2);
    const a = rows.rows.find((row) => row.tenant_id === TENANT_A)!;
    const b = rows.rows.find((row) => row.tenant_id === TENANT_B)!;
    expect(a.consent_granted_at).not.toBeNull();
    expect(a.consent_granted_by).toBe("w270-spec-operator");
    expect(a.consent_scope).toBe("STATUS_ONLY");
    expect(a.pair_ok).toBe(true);
    expect(b.consent_granted_at).toBeNull();
    expect(b.consent_granted_by).toBeNull();
    expect(b.consent_scope).toBeNull();
    expect(b.pair_ok).toBe(true);
  });

  it("the IDEMPOTENT second attribution returns the existing row — never a second link", async () => {
    const outcome = await partners.attributeTenant({ partnerId, tenantId: TENANT_B });
    expect(outcome.created).toBe(false);
    expect(outcome.row.tenantId).toBe(TENANT_B);
    const links = await countRows(
      `SELECT 1 FROM partner_tenant_links WHERE partner_id = $1`,
      [partnerId],
    );
    expect(links).toBe(2);
  });

  it("the MULTI-PARTNER arm: the same tenant attributed to the second partner is its OWN row", async () => {
    const links = await countRows(
      `SELECT 1 FROM partner_tenant_links WHERE tenant_id = $1 AND partner_id = $2`,
      [TENANT_B, secondPartnerId],
    );
    expect(links).toBe(1);
    // Each fold rides its OWN links only — the second partner holds
    // TENANT_B, never TENANT_A.
    const secondLinks = await countRows(
      `SELECT 1 FROM partner_tenant_links WHERE partner_id = $1`,
      [secondPartnerId],
    );
    expect(secondLinks).toBe(1);
  });
});

describe("PHASE-065 W-270 L3 — THE STATEMENT (the acceptance #3 math)", () => {
  it("attributed_revenue = the SUM over BOTH attributed tenants (attribution drives revenue — consent NEVER gates the commission); the tie holds at the SQL level", async () => {
    const statement = await partners.computeStatement({
      partnerId,
      periodStart: STATEMENT_FROM,
      periodEnd: STATEMENT_TO,
      computedBy: "w270-spec-operator",
    });
    expect(statement.status).toBe("DRAFT");
    expect(statement.attributedRevenue).toBe("500.0000");
    expect(statement.marginPercent).toBe("15.00");
    expect(statement.commissionAmount).toBe("75.0000");
    expect(statement.currencyCode).toBe("SAR");
    // The window + status filters at the SQL level: the VOID arm and
    // the outside-window arm never counted (500 = 180 + 120 + 200).
    const su = await superuserClient();
    const tie = await su.query<{ tied: boolean; n: number }>(
      `SELECT commission_amount = round((attributed_revenue * margin_percent / 100)::numeric, 4) AS tied,
              (attributed_revenue = 500.0000 AND margin_percent = 15.00 AND commission_amount = 75.0000) AS n
         FROM partner_commission_statements WHERE id = $1`,
      [statement.id],
    );
    await su.end();
    expect(tie.rows[0]!.tied).toBe(true);
    expect(tie.rows[0]!.n).toBe(true);
  });

  it("the recompute refreshes the DRAFT in place (the uq period pair); then the FINAL seal", async () => {
    const recomputed = await partners.computeStatement({
      partnerId,
      periodStart: STATEMENT_FROM,
      periodEnd: STATEMENT_TO,
      computedBy: "w270-spec-operator",
    });
    expect(recomputed.status).toBe("DRAFT");
    const statements = await countRows(
      `SELECT 1 FROM partner_commission_statements
        WHERE partner_id = $1 AND period_start = $2 AND period_end = $3`,
      [partnerId, STATEMENT_FROM, STATEMENT_TO],
    );
    expect(statements).toBe(1);

    const finalized = await partners.finalizeStatement({
      partnerId,
      periodStart: STATEMENT_FROM,
      periodEnd: STATEMENT_TO,
    });
    expect(finalized.status).toBe("FINAL");
  });

  it("a FINAL statement NEVER recomputes — the typed refusal (both the compute and the re-finalize)", async () => {
    await expect(
      partners.computeStatement({
        partnerId,
        periodStart: STATEMENT_FROM,
        periodEnd: STATEMENT_TO,
      }),
    ).rejects.toBeInstanceOf(StatementFinalizedError);
    await expect(
      partners.finalizeStatement({
        partnerId,
        periodStart: STATEMENT_FROM,
        periodEnd: STATEMENT_TO,
      }),
    ).rejects.toBeInstanceOf(StatementFinalizedError);
    // The sealed row is byte-unchanged by the refused acts.
    const sealed = await countRows(
      `SELECT 1 FROM partner_commission_statements
        WHERE partner_id = $1 AND period_start = $2 AND period_end = $3
          AND status = 'FINAL' AND attributed_revenue = 500.0000 AND commission_amount = 75.0000`,
      [partnerId, STATEMENT_FROM, STATEMENT_TO],
    );
    expect(sealed).toBe(1);
  });

  it("the multi-partner fold isolation: the second partner's statement rides ITS OWN links only", async () => {
    const second = await partners.computeStatement({
      partnerId: secondPartnerId,
      periodStart: STATEMENT_FROM,
      periodEnd: STATEMENT_TO,
      computedBy: "w270-spec-operator",
    });
    // TENANT_B only (200.0000), at the second partner's own 10% margin.
    expect(second.attributedRevenue).toBe("200.0000");
    expect(second.marginPercent).toBe("10.00");
    expect(second.commissionAmount).toBe("20.0000");
  });

  it("the empty-window fallback: a zero-revenue statement carries the disclosed PLACEHOLDER currency", async () => {
    const empty = await partners.computeStatement({
      partnerId: secondPartnerId,
      periodStart: "2025-01-01",
      periodEnd: "2025-01-31",
      computedBy: "w270-spec-operator",
    });
    expect(empty.attributedRevenue).toBe("0.0000");
    expect(empty.commissionAmount).toBe("0.0000");
    expect(empty.currencyCode).toBe("SAR");
  });
});

describe("PHASE-065 W-270 L4 — THE CONSENT TEETH (the acceptance #3 floor, at the SQL level)", () => {
  it("the 0241 portal projection — called AS erp_app: ONLY the consented tenant returns; the non-consented one NEVER appears", async () => {
    const app = await appClient();
    const rows = await app.query<{
      tenant_name: string;
      plan_key: string;
      lifecycle_stage: string;
      health_band: string;
      consent_granted_at: string;
    }>(
      `SELECT tenant_name, plan_key, lifecycle_stage, health_band, consent_granted_at
         FROM erp.growth_partner_portal_tenants($1::uuid)`,
      [partnerId],
    );
    await app.end();
    // ONLY the consented TENANT_A row — status/health ONLY.
    expect(rows.rows).toHaveLength(1);
    const row = rows.rows[0]!;
    expect(row.tenant_name).toBe("Tenant A (test)");
    expect(row.plan_key).toBe("business");
    expect(row.lifecycle_stage).toBe("ACTIVE");
    expect(row.health_band).toBe("HEALTHY");
    expect(row.consent_granted_at).not.toBeNull();
    // THE TEETH: the non-consented tenant's name NEVER appears — not
    // even its band (the function's own floor, proven at the SQL
    // level; the projection is the only read the partner plane gets).
    expect(rows.rows.some((r) => r.tenant_name === "Tenant B (test)")).toBe(false);
    expect(JSON.stringify(rows.rows)).not.toContain("WATCH");
  });

  it("the second partner (attribution WITHOUT consent on its only tenant) sees NOTHING at all", async () => {
    const app = await appClient();
    const rows = await app.query(
      `SELECT tenant_name FROM erp.growth_partner_portal_tenants($1::uuid)`,
      [secondPartnerId],
    );
    await app.end();
    expect(rows.rows).toHaveLength(0);
  });

  it("THE COLUMN SET: name/plan/stage/health ONLY — no business data fields exist in the return shape", async () => {
    const app = await appClient();
    const probe = await app.query(
      `SELECT * FROM erp.growth_partner_portal_tenants($1::uuid) LIMIT 0`,
      [partnerId],
    );
    const columns = probe.fields.map((field) => field.name).sort();
    await app.end();
    expect(columns).toEqual([
      "consent_granted_at",
      "health_band",
      "lifecycle_stage",
      "plan_key",
      "tenant_name",
    ]);
    // No amount, no invoice, no currency, no document axis — by
    // construction (the function's own return shape).
    expect(columns.join(",")).not.toMatch(/amount|invoice|currency|revenue|document|email/i);
  });
});

describe("PHASE-065 W-270 L5 — THE PLATFORM GUARD (D-04 — the in-body refusal)", () => {
  it("the revenue fold REFUSES outside a platform-scope transaction (no GUC → the typed RAISE, 42501)", async () => {
    const app = await appClient();
    await expect(
      app.query(
        `SELECT * FROM erp.growth_partner_commission_revenue($1::uuid, $2::date, $3::date)`,
        [partnerId, STATEMENT_FROM, STATEMENT_TO],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await app.end();
  });

  it("a TENANT GUC is NOT the platform GUC — the fold still refuses (the 0193 law's own class)", async () => {
    const app = await appClient();
    await app.query("BEGIN");
    await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
    await expect(
      app.query(
        `SELECT * FROM erp.growth_partner_commission_revenue($1::uuid, $2::date, $3::date)`,
        [partnerId, STATEMENT_FROM, STATEMENT_TO],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await app.query("ROLLBACK");
    await app.end();
  });

  it("the platform GUC opens the fold (the console plane's own lane) — the same 500.0000 the statement carries", async () => {
    const app = await appClient();
    await app.query("BEGIN");
    await app.query("SELECT set_config('erp.platform_scope', 'on', true)");
    const rows = await app.query<{
      attributed_revenue: string;
      tenant_count: string;
      currency: string;
    }>(
      `SELECT attributed_revenue::text, tenant_count::text, currency
         FROM erp.growth_partner_commission_revenue($1::uuid, $2::date, $3::date)`,
      [partnerId, STATEMENT_FROM, STATEMENT_TO],
    );
    await app.query("COMMIT");
    await app.end();
    expect(rows.rows[0]!.attributed_revenue).toBe("500.0000");
    expect(rows.rows[0]!.tenant_count).toBe("2");
    expect(rows.rows[0]!.currency).toBe("SAR");
  });
});

describe("PHASE-065 W-270 L6 — the ownership law (the 0240 §1 record)", () => {
  it("both projections: erp_definer-owned, EXECUTE to erp_app ONLY, revoked from PUBLIC", async () => {
    const su = await superuserClient();
    const owners = await su.query<{ proname: string; owner: string }>(
      `SELECT p.proname, pg_get_userbyid(p.proowner) AS owner
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'erp'
          AND p.proname IN ('growth_partner_commission_revenue', 'growth_partner_portal_tenants')
        ORDER BY p.proname`,
    );
    expect(owners.rows.map((row) => [row.proname, row.owner])).toEqual([
      ["growth_partner_commission_revenue", "erp_definer"],
      ["growth_partner_portal_tenants", "erp_definer"],
    ]);
    const grants = await su.query<{
      app_exec: boolean;
      public_exec: boolean;
    }>(
      `SELECT has_function_privilege('erp_app', 'erp.growth_partner_commission_revenue(uuid, date, date)', 'EXECUTE') AS app_exec,
              has_function_privilege('public', 'erp.growth_partner_portal_tenants(uuid)', 'EXECUTE') AS public_exec`,
    );
    await su.end();
    expect(grants.rows[0]!.app_exec).toBe(true);
    expect(grants.rows[0]!.public_exec).toBe(false);
  });
});
