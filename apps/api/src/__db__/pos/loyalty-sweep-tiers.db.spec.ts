import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { LoyaltyService } from "../../modules/pos/application/loyalty-service";
import {
  LoyaltyExpirySweepService,
  walkFifoExpiredLots,
} from "../../modules/pos/application/loyalty-expiry-sweep-service";
import { PosQueriesService } from "../../modules/pos/application/pos-queries";
import { fullContext, newRunService } from "../reporting/fixtures";
import {
  S_ACTOR,
  TENANT_S,
  setupSalesFixture,
  su,
} from "../sales/fixtures";

/**
 * PHASE-061 (W-195 — T-03, dated 2026-12-13) ·
 * `loyalty-sweep-tiers.db.spec` — THE LOYALTY SWEEP + TIERS (the master
 * plan's W-195 row; the acceptance #1's sweep clause), against the REAL
 * embedded PostgreSQL + the REAL PostingService (never a mocked seam):
 *
 * - T8 THE EXPIRY SWEEP (G-77 #3 — the plan's own mixed fixture
 *   earn → redeem → earn → expire): two EARN lots on a 30-day policy, a
 *   redemption that partially consumes the first lot, then the sweep past
 *   the first lot's expiry: EXACTLY ONE EXPIRE row for the REMAINING 15
 *   points (the lot trace via source_id), the fold equation
 *   50 = 5 + 15 + 0 + 30, the expiry journal DR 2197 · CR 5256 at the
 *   lot's own pro-rata valuation 0.1500, and THE GL SHADOW
 *   0.3000 = 30 × 0.01 EXACTLY.
 * - T9 THE IDEMPOTENT RE-RUN + THE SECOND LOT: the re-sweep one day later
 *   posts NOTHING (the walk re-derives settled lots at remaining 0 —
 *   zero rows, zero journals, the balance stamp unchanged); the sweep
 *   past the second lot's expiry burns it whole (the 30-point EXPIRE,
 *   the fold 50 = 5 + 15 + 30 + 0, the GL 0.0000 — every point earned,
 *   spent, or un-booked; NOTHING outstanding, NOTHING stranded).
 * - T10 THE FIFO ALGEBRA (the expiry-ordered consumption proof): a
 *   later-inserted lot that expires EARLIER than the first-inserted lot;
 *   a redemption after both expiries consumes the SOONEST-DYING lot first
 *   (the honest retail floor — the customer's points burn in the order
 *   they would die); the sweep then burns ONLY the surviving lot's
 *   remainder — EXACTLY ONE EXPIRE row, never two (the insertion-order
 *   walk would post two — the discriminating proof).
 * - T11 THE TIER EVALUATION (the thresholds re-read at every earn; the
 *   flip stamps the account): Silver at lifetime 50 (the audit pair from
 *   null → Silver + the deduped crm inbox row), the re-earn under the
 *   same tier NEVER re-fires, Gold at lifetime 150 (the second pair);
 *   the redeem never de-tiers (the lifetime is monotonic).
 * - T12 THE CUSTOMER TIER DISPLAY: the partner summary read — every
 *   enrollment with the DERIVED tier + the next rung (never a stored
 *   copy); the unknown partner derives the honest EMPTY list.
 * - T13 THE pos.loyalty-activity REPORT: the contract renders the
 *   per-day flows and carries THE G-77 PER-ACCOUNT LEDGER TIE as its
 *   block-on-fail assertion (the fold vs the tail balance stamp — the
 *   two INDEPENDENT derivations PASS on the honest corpus).
 *
 * The spec's own account rows ride DEDICATED programs (codes
 * LYL-W195-SW / LYL-W195-TI) and a DEDICATED partner (S-CUST-LYL) — the
 * shared-tenant corpus (the W-194 core spec's rows) never enters the
 * per-account assertions; the tenant-wide report assertions derive their
 * expected sums from the SOURCE SQL (never hard-coded — the spec is
 * green in isolation AND in the full corpus).
 */

let loyalty: LoyaltyService;
let sweep: LoyaltyExpirySweepService;
let posQueries: PosQueriesService;
let suClient: Client;
let loyaltyLiabilityAccountId = "";
let loyaltyExpenseAccountId = "";

let sweepPartnerId = ""; // the T8/T9 account's partner
let fifoPartnerId = ""; // the T10 account's partner
let tierPartnerId = ""; // the T11/T12 account's partner
let sweepProgramId = ""; // LYL-W195-SW (30-day expiry, no tiers)
let tierProgramId = ""; // LYL-W195-TI (no expiry, Silver 50 / Gold 150)
let sweepAccountId = "";
let fifoAccountId = "";
let tierAccountId = "";
let firstEarnRowId = ""; // the T8 first lot's own row id (the trace probe)

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());

/** The LOYALTY_POINTS_LIABILITY net journal effect over ONE account's own
 * loyalty rows (the G-77 shadow's PER-ACCOUNT side — isolated from the
 * shared tenant's other loyalty programs by the source_id chain; the
 * W-196 checkout's concurrent writers can never move this probe).
 * PHASE-061 (W-196, dated 2026-12-13): the tenant-wide absolute probe
 * re-bound per account — the shared-corpus isolation law. */
async function liabilityBalance(accountId: string): Promise<string> {
  const result = await suClient.query<{ balance: string }>(
    `SELECT COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END), 0)::text AS balance
     FROM journal_lines l
     JOIN journal_entries e ON e.id = l.journal_entry_id
     JOIN loyalty_transactions t ON t.id = e.source_id
     WHERE l.tenant_id = $1 AND l.account_id = $2 AND t.account_id = $3`,
    [TENANT_S, loyaltyLiabilityAccountId, accountId],
  );
  return result.rows[0]!.balance;
}

/** The journal lines of one loyalty ledger row (the posting's own lines). */
async function ledgerJournal(ledgerRowId: string): Promise<
  { accountId: string | null; direction: string; amount: string }[]
> {
  const result = await suClient.query<{
    accountId: string | null;
    direction: string;
    amount: string;
  }>(
    `SELECT l.account_id AS "accountId", l.direction, l.amount::text AS amount
     FROM journal_lines l
     JOIN journal_entries e ON e.id = l.journal_entry_id
     JOIN loyalty_transactions t ON t.id = e.source_id
     WHERE l.tenant_id = $1 AND t.id = $2
     ORDER BY l.line_no`,
    [TENANT_S, ledgerRowId],
  );
  return result.rows;
}

beforeAll(async () => {
  // The sales substrate (TENANT_S's tenants/users/fiscal year/partners) —
  // idempotent; the spec's own partners + programs ride it. The fixture
  // object itself is unread (the dedicated LYL partners are the probes).
  await setupSalesFixture();
  loyalty = new LoyaltyService(audit, posting, new InboxService());
  sweep = new LoyaltyExpirySweepService(audit, posting, new InboxService());
  posQueries = new PosQueriesService();
  suClient = await su();

  await withTenant(TENANT_S, async () => {
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const { insertAccountPurpose, findActivePurpose } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    const mapOnce = async (purposeKey: string, code: string): Promise<string> => {
      const existing = await findActivePurpose(purposeKey);
      if (existing !== undefined) return existing.accountId;
      const account = await accounting.findAccountByCode(code);
      if (account === undefined) throw new Error(`W195 fixture account ${code} missing (migration 0212?)`);
      await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2025-12-01" });
      return account.id;
    };
    loyaltyExpenseAccountId = await mapOnce("LOYALTY_EXPENSE", "5256");
    loyaltyLiabilityAccountId = await mapOnce("LOYALTY_POINTS_LIABILITY", "2197");

    // The DEDICATED partners (the W-194 corpus never enters these rows).
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const ensurePartner = async (code: string, name: string): Promise<string> => {
      const existing = await partnersStore.findPartnerByCode(code);
      if (existing !== undefined) return existing.id;
      const created = await partnersStore.insertPartner({
        kind: "CUSTOMER",
        code,
        name,
        nameAr: null,
        taxNumber: null,
        creditLimit: null,
        creditTermsId: null,
        priceListId: null,
      });
      return created.id;
    };
    sweepPartnerId = await ensurePartner("S-CUST-LYL-1", "Loyalty Sweep Customer");
    fifoPartnerId = await ensurePartner("S-CUST-LYL-2", "Loyalty FIFO Customer");
    tierPartnerId = await ensurePartner("S-CUST-LYL-3", "Loyalty Tier Customer");

    // LYL-W195-SW: PER_AMOUNT 10 per 100.00 at rate 0.01 with the 30-day
    // expiry policy — the sweep's own program.
    const sweepProgram = await loyalty.createProgram({
      name: "W195 Sweep Program", nameAr: "برنامج مسح W195", code: "LYL-W195-SW",
      earnKind: "PER_AMOUNT", earnPointsPerUnit: "10", earnUnitAmount: "100",
      expiryDays: 30, valuationRate: "0.01", tiers: [],
      note: null, noteAr: null, actorId: S_ACTOR,
    });
    sweepProgramId = sweepProgram.id;

    // LYL-W195-TI: PER_AMOUNT 10 per 100.00 at rate 0.01, NO expiry — the
    // tier ladder's own program (Silver at 50, Gold at 150).
    const tierProgram = await loyalty.createProgram({
      name: "W195 Tier Program", nameAr: "برنامج مستويات W195", code: "LYL-W195-TI",
      earnKind: "PER_AMOUNT", earnPointsPerUnit: "10", earnUnitAmount: "100",
      expiryDays: null, valuationRate: "0.01",
      tiers: [
        { name: "Silver", thresholdPoints: 50, discountPercent: 2 },
        { name: "Gold", thresholdPoints: 150, discountPercent: 5 },
      ],
      note: null, noteAr: null, actorId: S_ACTOR,
    });
    tierProgramId = tierProgram.id;

    const sweepAccount = await loyalty.enroll({
      programId: sweepProgramId, partnerId: sweepPartnerId, actorId: S_ACTOR, note: null,
    });
    sweepAccountId = sweepAccount.id;
    const fifoAccount = await loyalty.enroll({
      programId: sweepProgramId, partnerId: fifoPartnerId, actorId: S_ACTOR, note: null,
    });
    fifoAccountId = fifoAccount.id;
    const tierAccount = await loyalty.enroll({
      programId: tierProgramId, partnerId: tierPartnerId, actorId: S_ACTOR, note: null,
    });
    tierAccountId = tierAccount.id;
  });
}, 180_000);

describe("PHASE-061 W-195 the loyalty sweep + tiers (T-03)", () => {
  it("T8: THE EXPIRY SWEEP (G-77 #3) — earn → redeem → earn → the sweep burns the expired remainder, the journal un-books it, the GL shadow ties EXACTLY", async () => {
    // Lot #1: 20 points earned 2026-01-05 → expires 2026-02-04.
    const earnOne = await withTenant(TENANT_S, () =>
      loyalty.earnForSale({
        programId: sweepProgramId,
        partnerId: sweepPartnerId,
        sourceType: "POS_SALE",
        sourceId: "61000679-0000-4700-8670-0000000000b1",
        saleDate: "2026-01-05",
        totalNet: "250.0000",
        lineQtys: ["1"],
        actorId: S_ACTOR,
      }),
    );
    expect(earnOne!.ledger.points).toBe(20);
    expect(earnOne!.ledger.expiresOn).toBe("2026-02-04");
    firstEarnRowId = earnOne!.ledger.id;

    // A redemption that partially consumes lot #1 (FIFO — the dying lot first).
    await withTenant(TENANT_S, () =>
      loyalty.redeem({
        accountId: sweepAccountId,
        points: 5,
        sourceType: "POS_SALE",
        sourceId: "61000679-0000-4700-8670-0000000000b2",
        saleDate: "2026-01-20",
        actorId: S_ACTOR,
      }),
    );

    // Lot #2: 30 points earned 2026-01-25 → expires 2026-02-24 (alive at the sweep).
    const earnTwo = await withTenant(TENANT_S, () =>
      loyalty.earnForSale({
        programId: sweepProgramId,
        partnerId: sweepPartnerId,
        sourceType: "POS_SALE",
        sourceId: "61000679-0000-4700-8670-0000000000b3",
        saleDate: "2026-01-25",
        totalNet: "300.0000",
        lineQtys: ["1"],
        actorId: S_ACTOR,
      }),
    );
    expect(earnTwo!.ledger.points).toBe(30);
    expect(earnTwo!.ledger.expiresOn).toBe("2026-02-24");

    // THE SWEEP at 2026-02-20: lot #1 died (02-04), 15 of its 20 points
    // remain; lot #2 is alive (02-24).
    const outcome = await withTenant(TENANT_S, () => sweep.runSweep({ asOf: "2026-02-20" }));
    expect(outcome.asOf).toBe("2026-02-20");
    expect(outcome.accountsSwept).toBe(1);
    expect(outcome.pointsExpired).toBe(15);
    expect(outcome.valuationTotal).toBe("0.1500");

    const rows = await suClient.query(
      `SELECT id, points, balance_after, source_id AS "sourceId", sweep_batch_id AS "batchId",
              valuation::text AS valuation, expires_on::text AS "expiresOn"
       FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 AND kind = 'EXPIRE'
       ORDER BY created_at, id`,
      [TENANT_S, sweepAccountId],
    );
    expect(rows.rows).toHaveLength(1);
    const expire = rows.rows[0]!;
    expect(expire.points).toBe(15);
    expect(expire.balance_after).toBe(30); // 45 outstanding − 15 expired
    expect(expire.sourceId).toBe(firstEarnRowId); // THE LOT TRACE (the walk's own link)
    expect(expire.batchId).toBe(outcome.batchId); // the batch stamp
    expect(expire.valuation).toBe("0.1500"); // 15 × 0.01 — the pro-rata stamp
    expect(expire.expiresOn).toBe("2026-02-04"); // the policy date that fired

    // The expiry journal (D-03's third letter): DR liability · CR expense.
    const lines = await ledgerJournal(expire.id);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      accountId: loyaltyLiabilityAccountId,
      direction: "DEBIT",
      amount: "0.1500",
    });
    expect(lines[1]).toMatchObject({
      accountId: loyaltyExpenseAccountId,
      direction: "CREDIT",
      amount: "0.1500",
    });

    // THE G-77 EQUATION (the sweep's own step): 50 = 5 + 15 + 0 + 30.
    const read = await withTenant(TENANT_S, () => loyalty.findAccount(sweepAccountId));
    expect(read.fold).toEqual({ earned: 50, redeemed: 5, expired: 15, adjusted: 0, outstanding: 30 });

    // THE GL SHADOW TIE: 0.2000 − 0.0500 + 0.3000 − 0.1500 = 0.3000 = 30 × 0.01 EXACTLY.
    expect(await liabilityBalance(sweepAccountId)).toBe("0.3000");

    // THE SEAL: the batch's own audit row.
    const seal = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND entity_type = 'loyalty_sweep' AND entity_id = $2 AND action = 'pos.loyalty_expiry_swept'`,
      [TENANT_S, outcome.batchId],
    );
    expect(seal.rows[0]!.n).toBe(1);

    // THE NOTICE (the phase doc's "expiry sweeps with notice"): the deduped
    // crm inbox row for the account on the sweep date.
    const notice = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM notifications
       WHERE tenant_id = $1 AND category = 'crm' AND dedupe_key = $2`,
      [TENANT_S, `loyalty:expiry:${sweepAccountId}:2026-02-20`],
    );
    expect(notice.rows[0]!.n).toBe(1);
  });

  it("T9: THE IDEMPOTENT RE-RUN — the settled lot never re-fires; the second lot burns whole at its own expiry", async () => {
    const before = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 AND kind = 'EXPIRE'`,
      [TENANT_S, sweepAccountId],
    );
    const glBefore = await liabilityBalance(sweepAccountId);

    // The re-run ONE DAY LATER: the walk re-derives the settled lot at
    // remaining 0 — nothing posts, nothing moves.
    const rerun = await withTenant(TENANT_S, () => sweep.runSweep({ asOf: "2026-02-21" }));
    expect(rerun.accountsSwept).toBe(0);
    expect(rerun.pointsExpired).toBe(0);
    expect(rerun.valuationTotal).toBe("0.0000");
    const after = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 AND kind = 'EXPIRE'`,
      [TENANT_S, sweepAccountId],
    );
    expect(after.rows[0]!.n).toBe(before.rows[0]!.n);
    expect(await liabilityBalance(sweepAccountId)).toBe(glBefore); // the shadow untouched

    // The sweep past the SECOND lot's expiry (02-24): it burns whole (never
    // redeemed) — the 30-point EXPIRE at its own pro-rata 0.3000.
    const second = await withTenant(TENANT_S, () => sweep.runSweep({ asOf: "2026-03-01" }));
    expect(second.accountsSwept).toBe(1);
    expect(second.pointsExpired).toBe(30);
    expect(second.valuationTotal).toBe("0.3000");

    const rows = await suClient.query(
      `SELECT points, balance_after, valuation::text AS valuation
       FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 AND kind = 'EXPIRE'
       ORDER BY created_at, id`,
      [TENANT_S, sweepAccountId],
    );
    expect(rows.rows).toHaveLength(2);
    expect(rows.rows[1]).toMatchObject({ points: 30, balance_after: 0, valuation: "0.3000" });

    // THE FINAL EQUATION: 50 = 5 + 15 + 30 + 0 — every point accounted.
    const read = await withTenant(TENANT_S, () => loyalty.findAccount(sweepAccountId));
    expect(read.fold).toEqual({ earned: 50, redeemed: 5, expired: 45, adjusted: 0, outstanding: 0 });

    // THE GL SHADOW AT ZERO: 0.3000 − 0.3000 = 0.0000 — nothing stranded.
    expect(await liabilityBalance(sweepAccountId)).toBe("0.0000");
  });

  it("T10: THE FIFO ALGEBRA — the redemption consumes the soonest-dying lot first; the sweep burns ONLY the true remainder", async () => {
    // Lot A: inserted FIRST, expires LATER (sale 2026-03-01 + 30d = 03-31).
    const earnA = await withTenant(TENANT_S, () =>
      loyalty.earnForSale({
        programId: sweepProgramId,
        partnerId: fifoPartnerId,
        sourceType: "POS_SALE",
        sourceId: "61000679-0000-4700-8670-0000000000d9",
        saleDate: "2026-03-01",
        totalNet: "200.0000",
        lineQtys: ["1"],
        actorId: S_ACTOR,
      }),
    );
    expect(earnA!.ledger.points).toBe(20);
    expect(earnA!.ledger.expiresOn).toBe("2026-03-31");

    // Lot B: inserted SECOND, expires EARLIER (sale 2026-01-01 + 30d = 01-31).
    const earnB = await withTenant(TENANT_S, () =>
      loyalty.earnForSale({
        programId: sweepProgramId,
        partnerId: fifoPartnerId,
        sourceType: "POS_SALE",
        sourceId: "61000679-0000-4700-8670-0000000000da",
        saleDate: "2026-01-01",
        totalNet: "100.0000",
        lineQtys: ["1"],
        actorId: S_ACTOR,
      }),
    );
    expect(earnB!.ledger.points).toBe(10);
    expect(earnB!.ledger.expiresOn).toBe("2026-01-31");

    // The redemption AFTER both policy expiries but BEFORE any sweep: the
    // points stand until the sweep burns them (D-02's "the sweep's own
    // clock"), consumed soonest-dying first — B's 10 then A's 5.
    await withTenant(TENANT_S, () =>
      loyalty.redeem({
        accountId: fifoAccountId,
        points: 15,
        sourceType: "POS_SALE",
        sourceId: "61000679-0000-4700-8670-0000000000db",
        saleDate: "2026-04-01",
        actorId: S_ACTOR,
      }),
    );

    // The sweep: B (the dying lot) was FULLY consumed — NOTHING to burn;
    // A (the later lot) still holds 15 of its 20 — EXACTLY ONE EXPIRE row
    // (the insertion-order walk would post TWO — the discriminating proof).
    const outcome = await withTenant(TENANT_S, () => sweep.runSweep({ asOf: "2026-04-02" }));
    expect(outcome.pointsExpired).toBe(15);

    const rows = await suClient.query(
      `SELECT points, source_id AS "sourceId", balance_after
       FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 AND kind = 'EXPIRE'`,
      [TENANT_S, fifoAccountId],
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]).toMatchObject({ points: 15, sourceId: earnA!.ledger.id, balance_after: 0 });

    // THE EQUATION: 30 = 15 + 15 + 0 + 0.
    const read = await withTenant(TENANT_S, () => loyalty.findAccount(fifoAccountId));
    expect(read.fold).toEqual({ earned: 30, redeemed: 15, expired: 15, adjusted: 0, outstanding: 0 });

    // THE PURE WALK's own unit proof (the spec drives the algebra without
    // the database — the settled corpus re-derives NOTHING on a re-walk).
    const ledger = await withTenant(TENANT_S, () => loyalty.accountLedger(fifoAccountId, 100));
    expect(walkFifoExpiredLots(ledger, "2026-04-03")).toEqual([]);
  });

  it("T11: THE TIER EVALUATION — the thresholds re-read at every earn; the flip stamps the audit pair + the deduped inbox; the redeem never de-tiers", async () => {
    const flipsBefore = async (): Promise<number> =>
      (await suClient.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM audit_events
         WHERE tenant_id = $1 AND action = 'pos.loyalty_tier_flipped' AND entity_id = $2`,
        [TENANT_S, tierAccountId],
      )).rows[0]!.n;
    const inboxBefore = async (): Promise<number> =>
      (await suClient.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM notifications
         WHERE tenant_id = $1 AND dedupe_key LIKE $2`,
        [TENANT_S, `loyalty:tier:${tierAccountId}:%`],
      )).rows[0]!.n;

    expect(await flipsBefore()).toBe(0);

    // 50 points (floor(500/100) × 10) — EXACTLY the Silver threshold: THE
    // SILVER FLIP on the first earn (null → Silver) — the audit pair +
    // the deduped crm inbox row.
    await withTenant(TENANT_S, () =>
      loyalty.earnForSale({
        programId: tierProgramId, partnerId: tierPartnerId,
        sourceType: "POS_SALE", sourceId: "61000679-0000-4700-8670-0000000000d1",
        saleDate: "2026-05-01", totalNet: "500.0000", lineQtys: ["1"], actorId: S_ACTOR,
      }),
    );
    expect(await flipsBefore()).toBe(1);
    expect(await inboxBefore()).toBe(1);

    // +20 → lifetime 70: still Silver — the re-earn under the same tier
    // NEVER re-fires (the structural dedupe, the D-09 law).
    await withTenant(TENANT_S, () =>
      loyalty.earnForSale({
        programId: tierProgramId, partnerId: tierPartnerId,
        sourceType: "POS_SALE", sourceId: "61000679-0000-4700-8670-0000000000d2",
        saleDate: "2026-05-02", totalNet: "200.0000", lineQtys: ["1"], actorId: S_ACTOR,
      }),
    );
    expect(await flipsBefore()).toBe(1);
    expect(await inboxBefore()).toBe(1);

    // +80 → lifetime 150: THE GOLD FLIP.
    await withTenant(TENANT_S, () =>
      loyalty.earnForSale({
        programId: tierProgramId, partnerId: tierPartnerId,
        sourceType: "POS_SALE", sourceId: "61000679-0000-4700-8670-0000000000d3",
        saleDate: "2026-05-04", totalNet: "800.0000", lineQtys: ["1"], actorId: S_ACTOR,
      }),
    );
    expect(await flipsBefore()).toBe(2);
    expect(await inboxBefore()).toBe(2);

    // The flip payloads (the audit register's own stamp — from/to/lifetime).
    const flipRows = await suClient.query<{ after: { toTier: string | null; fromTier: string | null; lifetimeEarned: number } }>(
      `SELECT after FROM audit_events
       WHERE tenant_id = $1 AND action = 'pos.loyalty_tier_flipped' AND entity_id = $2
       ORDER BY at`,
      [TENANT_S, tierAccountId],
    );
    expect(flipRows.rows.map((row) => row.after.toTier)).toEqual(["Silver", "Gold"]);
    expect(flipRows.rows[1]!.after.fromTier).toBe("Silver");
    expect(flipRows.rows[1]!.after.lifetimeEarned).toBe(150);

    // The redeem NEVER de-tiers (the lifetime is monotonic; the outstanding
    // is not the ladder's metric).
    await withTenant(TENANT_S, () =>
      loyalty.redeem({
        accountId: tierAccountId, points: 20,
        sourceType: "POS_SALE", sourceId: "61000679-0000-4700-8670-0000000000d5",
        saleDate: "2026-05-05", actorId: S_ACTOR,
      }),
    );
    expect(await flipsBefore()).toBe(2); // no third flip
    expect(await inboxBefore()).toBe(2);

    // The derived tier reads Gold at lifetime 150 — never a stored copy.
    const read = await withTenant(TENANT_S, () => loyalty.findAccount(tierAccountId));
    expect(read.fold).toEqual({ earned: 150, redeemed: 20, expired: 0, adjusted: 0, outstanding: 130 });
  });

  it("T12: THE CUSTOMER TIER DISPLAY — the partner summary derives the tier + the next rung per enrollment; the unknown partner is the honest empty", async () => {
    const summary = await withTenant(TENANT_S, () => loyalty.partnerSummary(tierPartnerId));
    // The tier program's enrollment: Gold, no next rung, lifetime 150.
    const tierRow = summary.find((row) => row.programCode === "LYL-W195-TI");
    expect(tierRow).toBeDefined();
    expect(tierRow!.tier).toMatchObject({ name: "Gold", thresholdPoints: 150, discountPercent: 5 });
    expect(tierRow!.nextTier).toBeNull();
    expect(tierRow!.lifetimeEarned).toBe(150);
    expect(tierRow!.outstanding).toBe(130);

    // The FIFO partner's enrollment on the UNTIERED sweep program: no
    // derived tier (the empty ladder), the honest null — never a stored
    // copy that a ladder edit would have stranded.
    const fifoSummary = await withTenant(TENANT_S, () => loyalty.partnerSummary(fifoPartnerId));
    const fifoRow = fifoSummary.find((row) => row.programCode === "LYL-W195-SW");
    expect(fifoRow).toBeDefined();
    expect(fifoRow!.tier).toBeNull();
    expect(fifoRow!.nextTier).toBeNull();
    expect(fifoRow!.lifetimeEarned).toBe(30);
    expect(fifoRow!.outstanding).toBe(0); // everything spent or expired

    // The unknown partner: the honest EMPTY list (the pos module never
    // probes the partners register — the A7 law holds at the callers).
    const empty = await withTenant(TENANT_S, () =>
      loyalty.partnerSummary("61000679-0000-4700-8670-0000000000ff"),
    );
    expect(empty).toEqual([]);
  });

  it("T13: THE pos.loyalty-activity REPORT — the per-day flows render + the G-77 per-account ledger tie PASSES as the block-on-fail assertion", async () => {
    // The window spans the whole fixture year (the ledger rows' created_at
    // days — the DB clock's own stamps; the expected sums derive from the
    // SOURCE SQL, never hard-coded: green in isolation AND in the corpus).
    const from = "2026-01-01";
    const to = "2026-12-31";
    const outcome = await withTenant(TENANT_S, () =>
      newRunService().run({
        reportKey: "pos.loyalty-activity",
        params: { dateFrom: from, dateTo: to, locale: "en" },
        ctx: fullContext(TENANT_S),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result!;

    // THE G-77 TIE (the contract's block-on-fail): the fold's outstanding
    // vs the tail balance_after stamp — PASS on the honest corpus.
    const tie = result.assertions.find((a) => a.id === "pos-loyalty-g77");
    expect(tie?.status).toBe("PASS");

    // The per-day flows tie to the source SQL EXACTLY (points by kind).
    const expected = await suClient.query<{
      earned: number; redeemed: number; expired: number; adjusted: number; enrollments: number;
    }>(
      `SELECT
         COALESCE((SELECT SUM(points) FROM loyalty_transactions
                    WHERE tenant_id = $1 AND kind = 'EARN' AND created_at::date BETWEEN $2 AND $3), 0)::int AS earned,
         COALESCE((SELECT SUM(points) FROM loyalty_transactions
                    WHERE tenant_id = $1 AND kind = 'REDEEM' AND created_at::date BETWEEN $2 AND $3), 0)::int AS redeemed,
         COALESCE((SELECT SUM(points) FROM loyalty_transactions
                    WHERE tenant_id = $1 AND kind = 'EXPIRE' AND created_at::date BETWEEN $2 AND $3), 0)::int AS expired,
         COALESCE((SELECT SUM(points) FROM loyalty_transactions
                    WHERE tenant_id = $1 AND kind = 'ADJUST' AND created_at::date BETWEEN $2 AND $3), 0)::int AS adjusted,
         COALESCE((SELECT COUNT(*) FROM loyalty_accounts
                    WHERE tenant_id = $1 AND enrolled_at::date BETWEEN $2 AND $3), 0)::int AS enrollments`,
      [TENANT_S, from, to],
    );
    const source = expected.rows[0]!;
    const sums = result.rows.reduce(
      (acc, row) => ({
        earned: acc.earned + Number(row.values.earnedPoints),
        redeemed: acc.redeemed + Number(row.values.redeemedPoints),
        expired: acc.expired + Number(row.values.expiredPoints),
        adjusted: acc.adjusted + Number(row.values.adjustedPoints),
        enrollments: acc.enrollments + Number(row.values.enrollments),
      }),
      { earned: 0, redeemed: 0, expired: 0, adjusted: 0, enrollments: 0 },
    );
    expect(sums).toEqual({
      earned: source.earned,
      redeemed: source.redeemed,
      expired: source.expired,
      adjusted: source.adjusted,
      enrollments: source.enrollments,
    });

    // The totals block carries the earned-points sum.
    const earnedTotal = result.totals.find((t) => t.id === "earned-points-total");
    expect(earnedTotal).toBeDefined();
    expect(Number(earnedTotal!.amount)).toBe(source.earned);

    // The live probe agrees: zero violations on the honest corpus (the
    // report's own assertion input, re-read outside the contract).
    const probe = await withTenant(TENANT_S, () => posQueries.loyaltyG77Tie());
    expect(probe.violations).toBe(0);
    expect(probe.foldSide).toBe(probe.stampSide);
    expect(probe.foldSide).toBeGreaterThan(0); // the corpus is non-empty
  });
});
