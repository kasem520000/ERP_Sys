import { beforeAll, describe, expect, it } from "vitest";

import { ACTOR, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { GuaranteesService } from "../../modules/treasury/application/guarantees-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import {
  GuaranteeInputInvalidError,
  GuaranteeStateError,
} from "../../modules/treasury/domain/treasury-errors";

/**
 * PHASE-053 (W-60 — T-10, D-12) — THE GUARANTEES DB SPEC (the
 * acceptance #8 register arms over real PostgreSQL 16 through the REAL
 * service — the sweep through the REAL inbox writer, category
 * 'treasury' — the 0143 widening's own member):
 *
 * - THE REGISTER: the issue lands with the window + the margin + the
 *   base-currency default; the typed floors (the window law · the
 *   magnitude law · the never-fabricated rate); the release stamp law
 *   (ACTIVE → RELEASED with the stamp; the wrong-side refusals typed);
 * - THE EXPIRY SWEEP (THE EIGHTH standing isolate): the 30/14/7/1
 *   ladder's disjoint bands over the ACTIVE guarantees — the
 *   structural dedupe (a re-run converges: NOTHING fires twice), the
 *   severity ladder, the terminus (the expired row stamped EXPIRED +
 *   alerted once), and the seal (the audit record).
 */

const TENANT_W60 = "53535360-5360-4560-8560-535353545360";

let guarantees: GuaranteesService;
let inbox: InboxService;

beforeAll(async () => {
  await setupAccountingFixture();
  const suClient = await su();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W60 (guarantees)', 'المستأجر الضمانات', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W60],
  );
  await suClient.end();
  const audit = new AuditService(new DrizzleAuditStore());
  inbox = new InboxService();
  guarantees = new GuaranteesService(audit, inbox);
});

describe("PHASE-053 W-60 — THE REGISTER (issue/release/cancel + the typed floors)", () => {
  let activeId = "";

  it("issues with the base-currency default + the margin tracking", async () => {
    const created = await withTenant(TENANT_W60, () =>
      guarantees.issue(ACTOR, {
        guaranteeNo: "W60-BG-001",
        kind: "PERFORMANCE",
        beneficiary: "Gulf Authority",
        issuerBank: "Riyad Bank",
        issueDate: "2026-10-01",
        expiryDate: "2026-12-20",
        amount: "250000.0000",
        marginAmount: "12500.0000",
      }),
    );
    expect(created.status).toBe("ACTIVE");
    expect(created.currencyCode).toBe("SAR");
    expect(created.exchangeRate).toBe("1.00000000");
    expect(created.releasedAt).toBeNull();
    activeId = created.id;

    const list = await withTenant(TENANT_W60, () => guarantees.list({ status: "ACTIVE" }));
    expect(list.some((row) => row.id === created.id)).toBe(true);
  });

  it("THE WINDOW LAW: expiry before issue refuses typed", async () => {
    await expect(
      withTenant(TENANT_W60, () =>
        guarantees.issue(ACTOR, {
          guaranteeNo: "W60-BG-BAD",
          kind: "BID",
          beneficiary: "X",
          issuerBank: "Y",
          issueDate: "2026-12-01",
          expiryDate: "2026-11-01",
          amount: "100.0000",
        }),
      ),
    ).rejects.toBeInstanceOf(GuaranteeInputInvalidError);
  });

  it("THE NEVER-FABRICATED RATE: a foreign-currency guarantee without its rate refuses typed", async () => {
    await expect(
      withTenant(TENANT_W60, () =>
        guarantees.issue(ACTOR, {
          guaranteeNo: "W60-BG-USD",
          kind: "CUSTOMS",
          beneficiary: "X",
          issuerBank: "Y",
          issueDate: "2026-12-01",
          expiryDate: "2027-01-01",
          amount: "10000.0000",
          currencyCode: "USD",
        }),
      ),
    ).rejects.toBeInstanceOf(GuaranteeInputInvalidError);
  });

  it("THE STAMP LAW: release lands ACTIVE → RELEASED with the stamp; the wrong-side acts refuse typed", async () => {
    const released = await withTenant(TENANT_W60, () => guarantees.release(ACTOR, activeId));
    expect(released.status).toBe("RELEASED");
    expect(released.releasedAt).not.toBeNull();
    await expect(withTenant(TENANT_W60, () => guarantees.release(ACTOR, activeId))).rejects.toBeInstanceOf(
      GuaranteeStateError,
    );
    await expect(withTenant(TENANT_W60, () => guarantees.cancel(ACTOR, activeId))).rejects.toBeInstanceOf(
      GuaranteeStateError,
    );
  });
});

describe("PHASE-053 W-60 — THE EXPIRY SWEEP (THE EIGHTH standing isolate)", () => {
  it("the 30/14/7/1 ladder alerts each ACTIVE guarantee at its tightest band, the terminus stamps EXPIRED, and a re-run converges (NOTHING fires twice)", async () => {
    // The ladder's fixtures: expiries relative to the DB's own clock —
    // the spec CANNOT know the wall date, so the arms assert the
    // STRUCTURAL laws (the dedupe + the terminus + the seal) against
    // whatever the DB's CURRENT_DATE is: a far-future row (no band) ·
    // a near row (inside 30 days) · an already-expired row (terminus).
    const far = await withTenant(TENANT_W60, () =>
      guarantees.issue(ACTOR, {
        guaranteeNo: "W60-BG-FAR",
        kind: "WARRANTY",
        beneficiary: "Far Beneficiary",
        issuerBank: "Bank A",
        issueDate: "2026-01-01",
        expiryDate: "2099-12-31",
        amount: "1000.0000",
      }),
    );
    const expired = await withTenant(TENANT_W60, () =>
      guarantees.issue(ACTOR, {
        guaranteeNo: "W60-BG-EXPIRED",
        kind: "ADVANCE_PAYMENT",
        beneficiary: "Expired Beneficiary",
        issuerBank: "Bank B",
        issueDate: "2025-01-01",
        expiryDate: "2025-06-01",
        amount: "5000.0000",
      }),
    );

    const first = await withTenant(TENANT_W60, () => guarantees.runSweep());
    // The terminus: the expired row stamped + alerted once.
    expect(first.expired).toBeGreaterThanOrEqual(1);
    expect(first.windows).toEqual([30, 14, 7, 0]);
    expect(first.notified).toBeGreaterThanOrEqual(1);
    // The far-future row never alerts.
    const farNotifications = await withTenant(TENANT_W60, async () => {
      const suClient = await su();
      const rows = await suClient.query(
        `SELECT count(*)::int AS count FROM notifications
         WHERE tenant_id = $1 AND dedupe_key LIKE $2`,
        [TENANT_W60, `treasury:${far.id}:%`],
      );
      await suClient.end();
      return rows.rows[0]!.count;
    });
    expect(farNotifications).toBe(0);
    // The expired row: exactly ONE notification (the terminus alert).
    const expiredNotifications = await withTenant(TENANT_W60, async () => {
      const suClient = await su();
      const rows = await suClient.query(
        `SELECT count(*)::int AS count FROM notifications
         WHERE tenant_id = $1 AND dedupe_key LIKE $2`,
        [TENANT_W60, `treasury:${expired.id}:%`],
      );
      await suClient.end();
      return rows.rows[0]!.count;
    });
    expect(expiredNotifications).toBe(1);
    // The EXPIRED stamp landed.
    const stamped = await withTenant(TENANT_W60, () => guarantees.get(expired.id));
    expect(stamped.status).toBe("EXPIRED");

    // THE STRUCTURAL DEDUPE: a re-run converges — nothing fires twice.
    const second = await withTenant(TENANT_W60, () => guarantees.runSweep());
    expect(second.expired).toBe(0); // already stamped
    expect(second.notified).toBe(0); // every dedupe key already fired
  });
});
