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
  LoyaltyAccountExistsError,
  LoyaltyAccountNotFoundError,
  LoyaltyAccountSuspendedError,
  LoyaltyProgramInvalidError,
  LoyaltyProgramNotFoundError,
  LoyaltyRedeemInsufficientError,
} from "../../modules/pos/domain/loyalty-errors";
import {
  S_ACTOR,
  S_JAN,
  S_FEB,
  TENANT_S,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "../sales/fixtures";

/**
 * PHASE-061 (W-194 — T-02, dated 2026-12-12) ·
 * `loyalty-core.db.spec` — THE LOYALTY ENGINE + **THE G-77 GOLDEN** (the
 * acceptance #1's own core: the per-account ledger equation earned =
 * redeemed + expired + adjusted + outstanding holds at every step, with
 * the GL shadow tied by construction), against the REAL embedded
 * PostgreSQL + the REAL PostingService (never a mocked seam):
 *
 * - T1 THE REGISTER FLOORS: the program shape refusals (the 0-point rule,
 *   the negative rate, the negative expiry), the A7 pair (the unknown
 *   program + the unknown account), the duplicate enrollment (the
 *   exactly-one-ACTIVE law), the inactive-program enrollment refusal.
 * - T2 THE EARN (G-77 #1 — the PER_AMOUNT rule): 10 points per 100.00 at
 *   rate 0.01 over a 250.00 net sale → floor(250/100) × 10 = 20 points;
 *   the ledger row with the balance_after stamp + the expiry stamp
 *   (365-day policy); the journal DR LOYALTY_EXPENSE 0.2000 · CR
 *   LOYALTY_POINTS_LIABILITY 0.2000 through the purposes; the fold
 *   equation 20 = 0 + 0 + 0 + 20.
 * - T3 THE REDEEM (G-77 #2): 5 points → the balance 15; the journal DR
 *   LOYALTY_POINTS_LIABILITY 0.0500; the equation 20 = 5 + 0 + 0 + 15.
 * - T4 THE REDEMPTION BOUND (G-77's floor): the over-redeem of 16 points
 *   at balance 15 refuses typed LoyaltyRedeemInsufficientError; the
 *   balance NEVER negative on any path (the fold re-read proves 15).
 * - T5 THE GL SHADOW TIE (the G-77 by-construction proof): the
 *   LOYALTY_POINTS_LIABILITY GL balance = Σ the outstanding points'
 *   valuations EXACTLY (0.2000 − 0.0500 = 0.1500 = 15 points × 0.01).
 * - T6 THE ADJUST (the equation's adjusted axis): the down-adjust 3 →
 *   15 = 12; the up-adjust 2 → 14; the over-adjust refusal at 14.
 * - T7 THE PER_ITEM RULE + THE ACCOUNT LAWS: Σ floor(line qty) × the
 *   per-unit points over a multi-line sale; the SUSPENDED refusal (the
 *   earn + the redeem both typed); the re-activation cycle.
 * - S1 THE FAIL-CLOSED PURPOSE LAW: the unmapped purpose refuses the
 *   earn INSIDE the UoW (the whole earn rolls back — zero ledger rows,
 *   zero journals; the withTenant transaction's own proof); the
 *   re-mapped earn posts (the tenant-maps-once recovery).
 *
 * The sale document anchors ride the W-179 direct-seed pattern's lighter
 * shape — the earn engine reads the amount + the line counts from its
 * caller (the sale-path hook), so the tests seed the inputs directly
 * (the checkout integration itself wires at the gift-card wave).
 */

let fixture: SalesFixture;
let loyalty: LoyaltyService;
let suClient: Client;
let loyaltyLiabilityAccountId = "";
let loyaltyExpenseAccountId = "";

let programId = ""; // the PER_AMOUNT program (LYL-W194-A)
let itemProgramId = ""; // the PER_ITEM program (LYL-W194-I)
let accountId = ""; // the partner's account on the PER_AMOUNT program
let itemAccountId = ""; // the partner's account on the PER_ITEM program (the S1 per-account probe)
let earnLedgerId = "";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());

/** The LOYALTY_POINTS_LIABILITY net journal effect over ONE account's own
 * loyalty rows (the G-77 shadow's PER-ACCOUNT side — isolated from the
 * shared tenant's other loyalty programs by the source_id chain).
 * PHASE-061 (W-196, dated 2026-12-13): the tenant-wide absolute probe
 * re-bound per account — the shared-corpus isolation law (the W-196
 * checkout's concurrent writers on the same account can never move this
 * probe). */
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
  fixture = await setupSalesFixture();
  // PHASE-061 (W-195 — T-03, dated 2026-12-13): the tier-flip inbox leg joins
  // the constructor (the third param — the crm-family inbox; the W-194
  // golden re-proven unchanged against the widened signature; the empty
  // tier ladders on these programs fire no flip, so the suite's 8/8 stand).
  loyalty = new LoyaltyService(audit, posting, new InboxService());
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
      if (account === undefined) throw new Error(`W194 fixture account ${code} missing (migration 0212?)`);
      await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2025-12-01" });
      return account.id;
    };
    // PHASE-061 (migration 0212 template markers): the G-77 journal pair —
    // DR 5256 LOYALTY_EXPENSE · CR 2197 LOYALTY_POINTS_LIABILITY
    // (provisionCoaTemplate normally seeds both from the template markers;
    // the explicit map is the idempotent belt-and-braces — the W-179
    // commission-fixture precedent).
    loyaltyExpenseAccountId = await mapOnce("LOYALTY_EXPENSE", "5256");
    loyaltyLiabilityAccountId = await mapOnce("LOYALTY_POINTS_LIABILITY", "2197");
  });
}, 180_000);

describe("PHASE-061 W-194 the loyalty core (T-02 — G-77)", () => {
  it("T1: the register floors — the program shape refusals, the A7 pair, the duplicate enrollment, the inactive refusal", async () => {
    // The shape floors (typed, never the raw DB):
    await withTenant(TENANT_S, async () => {
      await expect(
        loyalty.createProgram({
          name: "Zero points program", nameAr: null, code: "LYL-BAD-1",
          earnKind: "PER_AMOUNT", earnPointsPerUnit: "0", earnUnitAmount: "100",
          expiryDays: null, valuationRate: "0.01", tiers: [], note: null, noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(LoyaltyProgramInvalidError);
      await expect(
        loyalty.createProgram({
          name: "Negative rate program", nameAr: null, code: "LYL-BAD-2",
          earnKind: "PER_AMOUNT", earnPointsPerUnit: "1", earnUnitAmount: "100",
          expiryDays: null, valuationRate: "-1", tiers: [], note: null, noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(LoyaltyProgramInvalidError);
      await expect(
        loyalty.createProgram({
          name: "Bad expiry program", nameAr: null, code: "LYL-BAD-3",
          earnKind: "PER_ITEM", earnPointsPerUnit: "5", earnUnitAmount: "1",
          expiryDays: 0, valuationRate: "0.01", tiers: [], note: null, noteAr: null,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(LoyaltyProgramInvalidError);
      // The A7 pair:
      await expect(loyalty.findProgram("61000679-0000-4700-8670-0000000000f1")).rejects.toBeInstanceOf(
        LoyaltyProgramNotFoundError,
      );
      await expect(
        loyalty.findAccount("61000679-0000-4700-8670-0000000000f2"),
      ).rejects.toBeInstanceOf(LoyaltyAccountNotFoundError);
    });

    // The PER_AMOUNT program (10 points per 100.00, rate 0.01, 365-day expiry):
    const program = await withTenant(TENANT_S, () =>
      loyalty.createProgram({
        name: "W194 Loyalty A", nameAr: "برنامج ولاء أ", code: "LYL-W194-A",
        earnKind: "PER_AMOUNT", earnPointsPerUnit: "10", earnUnitAmount: "100",
        expiryDays: 365, valuationRate: "0.01", tiers: [],
        note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    expect(program.code).toBe("LYL-W194-A");
    programId = program.id;

    // The PER_ITEM program (5 points per unit, no expiry):
    const itemProgram = await withTenant(TENANT_S, () =>
      loyalty.createProgram({
        name: "W194 Loyalty I", nameAr: null, code: "LYL-W194-I",
        earnKind: "PER_ITEM", earnPointsPerUnit: "5", earnUnitAmount: "1",
        expiryDays: null, valuationRate: "0.02", tiers: [],
        note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    itemProgramId = itemProgram.id;

    // The enrollment + the exactly-one-ACTIVE law:
    const account = await withTenant(TENANT_S, () =>
      loyalty.enroll({ programId, partnerId: fixture.customerId, actorId: S_ACTOR, note: null }),
    );
    accountId = account.id;
    const itemAccount = await withTenant(TENANT_S, () =>
      loyalty.enroll({ programId: itemProgramId, partnerId: fixture.customerId, actorId: S_ACTOR, note: null }),
    );
    itemAccountId = itemAccount.id; // the S1 per-account GL probe (the W-196 isolation)
    await withTenant(TENANT_S, async () => {
      await expect(
        loyalty.enroll({ programId, partnerId: fixture.customerId, actorId: S_ACTOR, note: null }),
      ).rejects.toBeInstanceOf(LoyaltyAccountExistsError);
    });

    // The inactive-program enrollment refusal:
    const inactive = await withTenant(TENANT_S, () =>
      loyalty.createProgram({
        name: "W194 Inactive", nameAr: null, code: "LYL-W194-X",
        earnKind: "PER_ITEM", earnPointsPerUnit: "1", earnUnitAmount: "1",
        expiryDays: null, valuationRate: "0.01", tiers: [],
        note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    await withTenant(TENANT_S, () =>
      suClient.query(
        `UPDATE loyalty_programs SET is_active = false WHERE id = $1 AND tenant_id = $2`,
        [inactive.id, TENANT_S],
      ),
    );
    await withTenant(TENANT_S, async () => {
      await expect(
        loyalty.enroll({ programId: inactive.id, partnerId: fixture.customerId, actorId: S_ACTOR, note: null }),
      ).rejects.toBeInstanceOf(LoyaltyProgramInvalidError);
    });
  });

  it("T2: THE EARN (G-77 #1) — the PER_AMOUNT rule derives floor(net/unit) × points, posts the pair, stamps the balance + the expiry", async () => {
    const result = await withTenant(TENANT_S, () =>
      loyalty.earnForSale({
        programId,
        partnerId: fixture.customerId,
        sourceType: "POS_SALE",
        sourceId: "61000679-0000-4700-8670-0000000000a1",
        saleDate: S_JAN,
        totalNet: "250.0000",
        lineQtys: ["1"],
        actorId: S_ACTOR,
      }),
    );
    expect(result).not.toBeNull();
    earnLedgerId = result!.ledger.id;
    expect(result!.ledger.points).toBe(20);
    expect(result!.ledger.balanceAfter).toBe(20);
    expect(result!.ledger.valuation).toBe("0.2000");
    expect(result!.ledger.earnedOn).toBe(S_JAN);
    expect(result!.ledger.expiresOn).toBe("2027-01-15");

    // The journal pair through the purposes (G-77's GL shadow by construction):
    const lines = await ledgerJournal(earnLedgerId);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      accountId: loyaltyExpenseAccountId,
      direction: "DEBIT",
      amount: "0.2000",
    });
    expect(lines[1]).toMatchObject({
      accountId: loyaltyLiabilityAccountId,
      direction: "CREDIT",
      amount: "0.2000",
    });

    // THE G-77 EQUATION (step 1): 20 = 0 + 0 + 0 + 20.
    const read = await withTenant(TENANT_S, () => loyalty.findAccount(accountId));
    expect(read.fold).toEqual({ earned: 20, redeemed: 0, expired: 0, adjusted: 0, outstanding: 20 });
  });

  it("T3: THE REDEEM (G-77 #2) — the liability release posts, the balance stamps, the equation holds", async () => {
    const result = await withTenant(TENANT_S, () =>
      loyalty.redeem({
        accountId,
        points: 5,
        sourceType: "POS_SALE",
        sourceId: "61000679-0000-4700-8670-0000000000a2",
        saleDate: S_FEB,
        actorId: S_ACTOR,
      }),
    );
    expect(result.ledger.points).toBe(5);
    expect(result.ledger.balanceAfter).toBe(15);
    expect(result.ledger.valuation).toBe("0.0500");
    const lines = await ledgerJournal(result.ledger.id);
    // THE BALANCED PAIR (the honest catch at this wave's first run: the
    // first draft's lone debit leg refused at the engine's own balance
    // check — the redemption posts DR the liability · CR SALES_DISCOUNTS):
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      accountId: loyaltyLiabilityAccountId,
      direction: "DEBIT",
      amount: "0.0500",
    });
    expect(lines[1]).toMatchObject({
      direction: "CREDIT",
      amount: "0.0500",
    });

    // THE G-77 EQUATION (step 2): 20 = 5 + 0 + 0 + 15.
    const read = await withTenant(TENANT_S, () => loyalty.findAccount(accountId));
    expect(read.fold).toEqual({ earned: 20, redeemed: 5, expired: 0, adjusted: 0, outstanding: 15 });
  });

  it("T4: THE REDEMPTION BOUND (G-77's floor) — the over-redeem refuses typed, the balance NEVER negative", async () => {
    await withTenant(TENANT_S, async () => {
      await expect(
        loyalty.redeem({
          accountId,
          points: 16,
          sourceType: "POS_SALE",
          sourceId: "61000679-0000-4700-8670-0000000000a3",
          saleDate: S_FEB,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(LoyaltyRedeemInsufficientError);
    });
    // The balance never moved (the refused UoW left zero residue):
    const read = await withTenant(TENANT_S, () => loyalty.findAccount(accountId));
    expect(read.fold.outstanding).toBe(15);
  });

  it("T5: THE GL SHADOW TIE (G-77 by construction) — the liability balance = Σ the outstanding valuations EXACTLY", async () => {
    const balance = await liabilityBalance(accountId);
    // 0.2000 (the earn CR) − 0.0500 (the redeem DR) = 0.1500 = 15 points × 0.01.
    expect(balance).toBe("0.1500");
  });

  it("T6: THE ADJUST (the equation's adjusted axis) — down, up, and the over-adjust refusal", async () => {
    await withTenant(TENANT_S, async () => {
      const down = await loyalty.adjust({ accountId, points: -3, reason: "W194 correction", actorId: S_ACTOR });
      expect(down.balanceAfter).toBe(12);
      const up = await loyalty.adjust({ accountId, points: 2, reason: "W194 goodwill", actorId: S_ACTOR });
      expect(up.balanceAfter).toBe(14);
      await expect(
        loyalty.adjust({ accountId, points: -15, reason: "W194 over-burn", actorId: S_ACTOR }),
      ).rejects.toBeInstanceOf(LoyaltyRedeemInsufficientError);
    });
    // THE G-77 EQUATION (step 3): the UP-adjust rides EARN(ADMIN) — the
    // earned axis counts it (the honest ledger law: an upward correction IS
    // a hand-earn); the DOWN-adjust burns via the ADJUST axis:
    // 20 + 2 = 5 + 0 + 3 + 14.
    const read = await withTenant(TENANT_S, () => loyalty.findAccount(accountId));
    expect(read.fold).toEqual({ earned: 22, redeemed: 5, expired: 0, adjusted: 3, outstanding: 14 });
  });

  it("T7: THE PER_ITEM RULE + THE ACCOUNT LAWS — the multi-line earn, the SUSPENDED refusals, the re-activation cycle", async () => {
    // The PER_ITEM earn: Σ floor(line qty) × 5 points — lines [3, 2.5] → (3 + 2) × 5 = 25.
    const result = await withTenant(TENANT_S, () =>
      loyalty.earnForSale({
        programId: itemProgramId,
        partnerId: fixture.customerId,
        sourceType: "INVOICE",
        sourceId: "61000679-0000-4700-8670-0000000000b1",
        saleDate: S_FEB,
        totalNet: "600.0000",
        lineQtys: ["3", "2.5"],
        actorId: S_ACTOR,
      }),
    );
    expect(result!.ledger.points).toBe(25);
    expect(result!.ledger.expiresOn).toBeNull(); // no-expiry policy

    // The suspended account: both the earn and the redeem refuse typed.
    await withTenant(TENANT_S, () => loyalty.setAccountStatus(accountId, "SUSPENDED", S_ACTOR));
    await withTenant(TENANT_S, async () => {
      await expect(
        loyalty.earnForSale({
          programId,
          partnerId: fixture.customerId,
          sourceType: "POS_SALE",
          sourceId: "61000679-0000-4700-8670-0000000000b2",
          saleDate: S_FEB,
          totalNet: "250.0000",
          lineQtys: ["1"],
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(LoyaltyAccountSuspendedError);
      await expect(
        loyalty.redeem({
          accountId,
          points: 1,
          sourceType: "POS_SALE",
          sourceId: "61000679-0000-4700-8670-0000000000b3",
          saleDate: S_FEB,
          actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(LoyaltyAccountSuspendedError);
    });
    // The re-activation cycle restores the acts.
    await withTenant(TENANT_S, () => loyalty.setAccountStatus(accountId, "ACTIVE", S_ACTOR));
    const afterReact = await withTenant(TENANT_S, () => loyalty.redeem({
      accountId,
      points: 1,
      sourceType: "POS_SALE",
      sourceId: "61000679-0000-4700-8670-0000000000b4",
      saleDate: S_FEB,
      actorId: S_ACTOR,
    }));
    expect(afterReact.ledger.balanceAfter).toBe(13);
  });

  it("S1: THE FAIL-CLOSED PURPOSE LAW — the unmapped purpose refuses the earn INSIDE the UoW (zero residue); the re-mapped earn posts", async () => {
    // Unmap the liability purpose (the fail-closed floor's own setup; the
    // window CHECK requires active_to ≥ the fixture provisioning's own
    // active_from — the W-179 2026-02-01 shape rides ITS OWN mapOnce insert
    // at 2025-12-01; this fixture's purpose auto-mapped at provisioning
    // today, hence the year-end unmap date):
    await suClient.query(
      `UPDATE account_purposes SET active_to = '2026-12-31'
       WHERE tenant_id = $1 AND purpose_key = 'LOYALTY_POINTS_LIABILITY' AND active_to IS NULL`,
      [TENANT_S],
    );
    // The earn refuses (PURPOSE_NOT_MAPPED through the posting engine) and
    // the WHOLE earn rolls back (zero ledger rows, zero journals). THE
    // ROLLBACK LAW (the honest catch at this wave's first run): the
    // rejection is asserted at the withTenant BOUNDARY — swallowing it
    // inside the callback would let the transaction COMMIT (vitest's
    // rejects adapter catches the throw, the callback resolves, the tx
    // commits, the row survives); the boundary form rejects the whole
    // withTenant, the db.transaction rolls back, the residue is zero.
    await expect(
      withTenant(TENANT_S, () =>
        loyalty.earnForSale({
          programId,
          partnerId: fixture.customerId,
          sourceType: "POS_SALE",
          sourceId: "61000679-0000-4700-8670-0000000000c1",
          saleDate: S_FEB,
          totalNet: "250.0000",
          lineQtys: ["1"],
          actorId: S_ACTOR,
        }),
      ),
    ).rejects.toThrow(/PURPOSE_NOT_MAPPED|LOYALTY_POINTS_LIABILITY/);
    const rows = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM loyalty_transactions
       WHERE tenant_id = $1 AND source_id = '61000679-0000-4700-8670-0000000000c1'`,
      [TENANT_S],
    );
    expect(rows.rows[0]!.n).toBe(0);

    // The tenant-maps-once recovery (the payroll failure-pack pattern):
    await suClient.query(
      `UPDATE account_purposes SET active_to = NULL
       WHERE tenant_id = $1 AND purpose_key = 'LOYALTY_POINTS_LIABILITY'`,
      [TENANT_S],
    );
    const recovered = await withTenant(TENANT_S, () =>
      loyalty.earnForSale({
        programId,
        partnerId: fixture.customerId,
        sourceType: "POS_SALE",
        sourceId: "61000679-0000-4700-8670-0000000000c2",
        saleDate: S_FEB,
        totalNet: "250.0000",
        lineQtys: ["1"],
        actorId: S_ACTOR,
      }),
    );
    expect(recovered!.ledger.points).toBe(20);

    // THE FINAL EQUATION (G-77 at the suite's end state):
    // earned 42 (20 + 2-the-up-adjust + 20) = redeemed 6 + expired 0 +
    // adjusted 3 + outstanding 33.
    const read = await withTenant(TENANT_S, () => loyalty.findAccount(accountId));
    expect(read.fold).toEqual({ earned: 42, redeemed: 6, expired: 0, adjusted: 3, outstanding: 33 });
    // THE GL SHADOW at the end state (the adjust journals keep it tied):
    // program A's shadow 0.2000 + 0.0200 (up) − 0.0300 (down) − 0.0500 −
    // 0.0100 + 0.2000 = 0.3300 = 33 points × 0.01 EXACTLY, PLUS program I's
    // own shadow on the SAME purpose account (the T7 PER_ITEM earn: 25
    // points × 0.02 = 0.5000, unredeemed — the purpose account is the
    // tenant's single liability register across programs): 0.8300 total,
    // the per-program decomposition EXACTLY tied.
    // PHASE-061 (W-196, dated 2026-12-13): the per-account probes (the
    // shared-corpus isolation law — the tenant-wide absolute re-bound):
    // program A's own shadow 0.3300 = 33 points × 0.01 EXACTLY, and
    // program I's own shadow 0.5000 = 25 points × 0.02 EXACTLY — the
    // per-program decomposition, each through its OWN account's chain.
    expect(await liabilityBalance(accountId)).toBe("0.3300");
    expect(await liabilityBalance(itemAccountId)).toBe("0.5000");
  });
});
