import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { withTenant } from "../../infra/db/tenant-context";
import { readEffectiveSetting } from "../../infra/settings/setting-reader";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { GiftCardService } from "../../modules/pos/application/gift-card-service";
import { LoyaltyService } from "../../modules/pos/application/loyalty-service";
import { LoyaltyRedeemInsufficientError } from "../../modules/pos/domain/loyalty-errors";
import {
  InvalidSettingValueError,
  parseSettingValue,
} from "../../modules/configuration/domain/settings-schema";
import { PosSaleService } from "../../modules/sales/application/pos-channel/pos-sale-service";
import { PushService } from "../../modules/sync/application/push-service";
import {
  S_ACTOR,
  S_CASHIER,
  S_JAN,
  TENANT_S,
  clearSalesSetting,
  setSalesSetting,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "../sales/fixtures";

/**
 * PHASE-061 (W-204 — T-14, dated 2026-12-14) ·
 * `offline-policy.db.spec` — **THE OA-02 OFFLINE ASSESSMENT SUITE** (the
 * master plan's D-13/D-17 letters; the phase doc's acceptance #2's own
 * "re-proven at W-204" clause): the re-validation + reversal policy
 * proven END-TO-END through the TRUE offline device path (the legacy
 * `pos_sale` command → PushService.push → the normalize plane → the
 * inbox → the handler → submitOffline → the checkout hooks) — never the
 * service seam alone:
 *
 * - O1 THE WIRE SURVIVES — the in-bounds gift-card tender through the
 *   sync plane (the W-204 honest catch's own proof: the pushed extended
 *   tender carries its ids verbatim to the checkout shape floor).
 * - O2 THE GIFT-CARD OVER-SPEND END-TO-END — the forced over-spend
 *   fixture (acceptance #2 re-proven at W-204 through the device path):
 *   the receipt stands, the bounded REDEEM, the REVERSAL row + the
 *   companion journal (DR AR_CONTROL · CR GIFT_CARD_LIABILITY), the
 *   POS_SALE_GIFT_OVERSPEND audit event, the tender stamp, the G-78 tie.
 * - O3 THE LOYALTY OVER-REDEEM END-TO-END — the D-13 floor: the account
 *   NEVER goes negative; the bounded REDEEM burns only the points it
 *   held; the companion journal flips the GL excess back OUT; the
 *   POS_SALE_LOYALTY_OVERREDEEM audit event; the G-77 fold + the GL
 *   shadow delta; the tenant-wide GL-vs-register tie.
 * - O4 THE ZERO-BURN EDGE (the drained account — NO REDEEM row, the full
 *   leg flips back): the never-seeded account (0 points) — the receipt
 *   STANDS (D-13's letter at the zero-burn edge); the account posts NO
 *   REDEEM row and NO EARN row either (the 50.00 net earns
 *   floor(50/100) × 10 = 0 — the allowZeroDerivation no-op), so its
 *   ledger stays empty and NEVER goes negative; the companion journal
 *   (DR AR_CONTROL · CR LOYALTY_POINTS_LIABILITY — its posting source
 *   keyed on the invoice with the leg-suffixed operation, uuid-storable
 *   by construction) + the POS_SALE_LOYALTY_OVERREDEEM event + the
 *   tender stamp flip the FULL tender value back to the tenant's
 *   receivable.
 * - O5 THE ONLINE BOUND STANDS — the re-validation policy's refusal
 *   side: the typed LoyaltyRedeemInsufficientError at the ROLLBACK
 *   BOUNDARY, zero residue (the invoice count + the account ledger
 *   unchanged).
 * - O6 THE REPLAY — INV-013 through the sync plane: the exact same
 *   command redelivered replays the STORED inbox result (ACCEPTED) with
 *   zero second effects on every register.
 * - O7 THE CEILING ROW — the settings plane: the
 *   `pos.offline_redemption_ceiling` registry key (nullable 4-dp money
 *   string, default null — pin-neutral) reads null, round-trips a
 *   tenant row, and refuses a malformed value typed.
 *
 * The dedicated fixtures (codes GC-W204-*, the programs LYL-W204-O /
 * LYL-W204-Z, the partners S-CUST-OP / S-CUST-OP2, terminal OP1) never
 * enter the other pos suites' corpora; the shared-tenant reads derive
 * their expectations from the SOURCE SQL (green in isolation AND in the
 * full corpus).
 */

let fixture: SalesFixture;
let posSales: PosSaleService;
let giftCards: GiftCardService;
let loyalty: LoyaltyService;
let push: PushService;
let suClient: Client;
let terminalId = "";
let giftCardLiabilityAccountId = "";
let loyaltyLiabilityAccountId = "";
let arControlAccountId = "";
let cashGlAccountId = "";
let opPartnerId = ""; // S-CUST-OP — the LYL-W204-O account holder (seeded 100)
let op2PartnerId = ""; // S-CUST-OP2 — the LYL-W204-Z zero-point account holder
let lylAccountId = ""; // the seeded 100-point account (O3's over-redeem site)
let zeroLylAccountId = ""; // the never-seeded account (O4's zero-burn site)
// The device row (generated UUIDv7 — the push.spec law: never a fixed id).
let deviceId = "";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());

/** The GIFT_CARD_LIABILITY GL balance (Σ credits − Σ debits) — the G-78 side. */
async function giftCardLiabilityBalance(): Promise<string> {
  const result = await suClient.query<{ balance: string }>(
    `SELECT COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END), 0)::text AS balance
     FROM journal_lines l
     WHERE l.tenant_id = $1 AND l.account_id = $2`,
    [TENANT_S, giftCardLiabilityAccountId],
  );
  return result.rows[0]!.balance;
}

/** Σ the ACTIVE cards' outstanding balances (the register's ONE derivation). */
async function outstandingCards(): Promise<string> {
  const result = await suClient.query<{ balance: string }>(
    `SELECT COALESCE(SUM(balance), 0)::text AS balance FROM gift_cards
     WHERE tenant_id = $1 AND status = 'ACTIVE'`,
    [TENANT_S],
  );
  return result.rows[0]!.balance;
}

/** The LOYALTY_POINTS_LIABILITY GL balance (Σ credits − Σ debits). */
async function loyaltyLiabilityBalance(): Promise<string> {
  const result = await suClient.query<{ balance: string }>(
    `SELECT COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END), 0)::text AS balance
     FROM journal_lines l
     WHERE l.tenant_id = $1 AND l.account_id = $2`,
    [TENANT_S, loyaltyLiabilityAccountId],
  );
  return result.rows[0]!.balance;
}

/** Σ per-program outstanding points × the program's valuation rate (the
 * register's own derivation — G-77's register side; the EARN/ADJUST sign
 * law follows the 0212 fold: an UP-adjust posts kind EARN, a DOWN-adjust
 * kind ADJUST). */
async function loyaltyRegisterValue(): Promise<string> {
  const result = await suClient.query<{ total: string }>(
    `SELECT COALESCE(SUM(f.outstanding * p.valuation_rate), 0)::text AS total
     FROM loyalty_programs p
     JOIN LATERAL (
       SELECT COALESCE(SUM(t.points) FILTER (WHERE t.kind = 'EARN'), 0)
            - COALESCE(SUM(t.points) FILTER (WHERE t.kind IN ('REDEEM', 'EXPIRE', 'ADJUST')), 0) AS outstanding
       FROM loyalty_transactions t
       WHERE t.program_id = p.id AND t.tenant_id = $1
     ) f ON true
     WHERE p.tenant_id = $1`,
    [TENANT_S],
  );
  return result.rows[0]!.total;
}

/** The G-77 fold over ONE account (live SQL — the ledger's own equation). */
async function accountFold(accountId: string): Promise<{
  earned: number;
  redeemed: number;
  expired: number;
  adjusted: number;
  outstanding: number;
}> {
  const result = await suClient.query<{
    earned: number;
    redeemed: number;
    expired: number;
    adjusted: number;
  }>(
    `SELECT COALESCE(SUM(points) FILTER (WHERE kind = 'EARN'), 0)::int AS earned,
            COALESCE(SUM(points) FILTER (WHERE kind = 'REDEEM'), 0)::int AS redeemed,
            COALESCE(SUM(points) FILTER (WHERE kind = 'EXPIRE'), 0)::int AS expired,
            COALESCE(SUM(points) FILTER (WHERE kind = 'ADJUST'), 0)::int AS adjusted
     FROM loyalty_transactions WHERE tenant_id = $1 AND account_id = $2`,
    [TENANT_S, accountId],
  );
  const row = result.rows[0]!;
  return {
    earned: row.earned,
    redeemed: row.redeemed,
    expired: row.expired,
    adjusted: row.adjusted,
    outstanding: row.earned - row.redeemed - row.expired - row.adjusted,
  };
}

/** The pushed command's ACCEPTED item, narrowed (typed access to result). */
function asAccepted(item: { status: string }): {
  id: string;
  status: "ACCEPTED";
  idempotencyKey: string;
  result: {
    invoiceId: string;
    officialNo: string;
    offlineReceiptNo: string;
    journalEntryId: string;
    replay: boolean;
  };
} {
  if (item.status !== "ACCEPTED") {
    throw new Error(`expected an ACCEPTED item, got ${item.status}`);
  }
  return item as never;
}

type W204Tender =
  | { method: "CASH"; amount: string }
  | { method: "GIFT_CARD"; amount: string; giftCardId: string }
  | { method: "LOYALTY"; amount: string; loyaltyAccountId: string; points: number };

/** The legacy `pos_sale` command object (posSaleCommandSchema's own shape —
 * the tenders carry the extended D-05/D-13 vocabulary verbatim). */
function w204Sale(input: {
  key: string;
  offline: string;
  item: string;
  unitPrice: string;
  tenders: W204Tender[];
  customerId: string | null;
}) {
  return {
    type: "pos_sale" as const,
    id: generateUuidV7(),
    idempotencyKey: input.key,
    createdAt: "2026-02-01T08:00:00Z",
    sale: {
      clientId: generateUuidV7(),
      terminalId,
      offlineReceiptNo: input.offline,
      invoiceDate: S_JAN,
      customerId: input.customerId,
      orderType: "COUNTER" as const,
      checkId: null,
      lines: [
        { itemId: input.item, qty: "1", unitPrice: input.unitPrice, taxCodeId: null },
      ],
      tenders: input.tenders,
    },
  };
}

/** Push through the TRUE device plane (the legacy batch — no contractVersion). */
function pushCommands(deviceId: string, commands: unknown[]) {
  return withTenant(TENANT_S, () =>
    push.push({ deviceId, batchId: generateUuidV7(), commands }),
  );
}

beforeAll(async () => {
  fixture = await setupSalesFixture();
  giftCards = new GiftCardService(audit, posting);
  loyalty = new LoyaltyService(audit, posting, new InboxService());
  const { SalesInvoiceService } = await import("../../modules/sales/application/invoices");
  const { CreditNoteService } = await import("../../modules/sales/application/credit-notes");
  const { NumberingService } = await import("../../modules/accounting/application/numbering-service");
  const { TaxResolverService } = await import("../../modules/tax/application/tax-resolver-service");
  const numbering = new NumberingService(audit);
  const resolver = new TaxResolverService();
  posSales = new PosSaleService(
    audit,
    new SalesInvoiceService(audit, posting, numbering, resolver),
    new CreditNoteService(audit, posting, numbering, resolver),
  );
  // THE LIGHT PushService (the wms-tasks.spec pattern): the legacy pos_sale
  // path needs ONLY posSales + audit in the handler registry (the device /
  // tenant / inbox / rate gates are all store-level or in-memory — read at
  // push() before the registry is consulted); every other slot is wired
  // undefined and never touched on this suite's legacy batches.
  push = new PushService(
    posSales,
    undefined as never,
    audit,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
  );
  suClient = await su();

  await withTenant(TENANT_S, async () => {
    const accountingStore = await import("../../modules/accounting/infrastructure/accounting.store");
    const { insertAccountPurpose, findActivePurpose } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    const mapOnce = async (purposeKey: string, code: string): Promise<string> => {
      const existing = await findActivePurpose(purposeKey);
      if (existing !== undefined) return existing.accountId;
      const account = await accountingStore.findAccountByCode(code);
      if (account === undefined) throw new Error(`W204 fixture account ${code} missing (migrations?)`);
      await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2025-12-01" });
      return account.id;
    };
    giftCardLiabilityAccountId = await mapOnce("GIFT_CARD_LIABILITY", "2198");
    loyaltyLiabilityAccountId = await mapOnce("LOYALTY_POINTS_LIABILITY", "2197");
    // The AR_CONTROL account resolves through the PURPOSE mapping (the
    // companion journals' AR legs post via the purpose — the raw-code
    // lookup can differ from the mapped account).
    arControlAccountId = await mapOnce("AR_CONTROL", "1120");
    cashGlAccountId = fixture.gl.cashGl;

    // The dedicated partners + programs (never in the other suites' corpora).
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const ensurePartner = async (code: string, name: string): Promise<string> => {
      const existing = await partnersStore.findPartnerByCode(code);
      if (existing !== undefined) return existing.id;
      return (
        await partnersStore.insertPartner({
          kind: "CUSTOMER", code, name, nameAr: null,
          taxNumber: null, creditLimit: null, creditTermsId: null, priceListId: null,
        })
      ).id;
    };
    opPartnerId = await ensurePartner("S-CUST-OP", "Offline Policy Customer");
    op2PartnerId = await ensurePartner("S-CUST-OP2", "Offline Policy Customer 2");

    // LYL-W204-O — the seeded program (10 points per 100 net, rate 0.01):
    // 100 seeded points → 1.0000 coverage at O3's over-redeem.
    const program = await loyalty.createProgram({
      name: "W204 Offline Policy Program", nameAr: null, code: "LYL-W204-O",
      earnKind: "PER_AMOUNT", earnPointsPerUnit: "10", earnUnitAmount: "100",
      expiryDays: null, valuationRate: "0.01", tiers: [], note: null, noteAr: null,
      actorId: S_ACTOR,
    });
    const account = await loyalty.enroll({
      programId: program.id, partnerId: opPartnerId, actorId: S_ACTOR, note: null,
    });
    lylAccountId = account.id;
    await loyalty.adjust({
      accountId: lylAccountId, points: 100, reason: "W204 fixture seed", actorId: S_ACTOR,
    });

    // LYL-W204-Z on the SECOND partner — enrolled, NEVER seeded (O4's
    // zero-burn site; a second enrollment on a DIFFERENT program+partner
    // keeps the exactly-one-ACTIVE-account law).
    const zeroProgram = await loyalty.createProgram({
      name: "W204 Offline Policy Program Z", nameAr: null, code: "LYL-W204-Z",
      earnKind: "PER_AMOUNT", earnPointsPerUnit: "10", earnUnitAmount: "100",
      expiryDays: null, valuationRate: "0.01", tiers: [], note: null, noteAr: null,
      actorId: S_ACTOR,
    });
    const zeroAccount = await loyalty.enroll({
      programId: zeroProgram.id, partnerId: op2PartnerId, actorId: S_ACTOR, note: null,
    });
    zeroLylAccountId = zeroAccount.id;

    // The dedicated terminal (independent of the pos golden's T1).
    const { sql } = await import("drizzle-orm");
    const { requireTenantContext } = await import("../../infra/db/tenant-context");
    const tx = requireTenantContext().tx!;
    const id = "dddddddd-0000-4000-8000-0000000000d4";
    await tx.execute(sql`
      INSERT INTO pos_terminals (id, tenant_id, code, name, branch_id, cash_account_id,
                                 warehouse_id, receipt_size, status)
      VALUES (${id}, erp.current_tenant_id(), 'OP1', 'Offline Policy Terminal', ${fixture.branchId},
              ${fixture.cashAccountId}, ${fixture.warehouseId}, '80mm', 'ACTIVE')
      ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE'
    `);
    terminalId = id;

    // The device row (the push.spec enrollment shape exactly: the identity
    // `devices` register carries no tenant/status columns — the platform is
    // 'pos-terminal', the user is the fixture cashier).
    deviceId = generateUuidV7();
    await tx.execute(sql`
      INSERT INTO devices (id, user_id, platform, name, device_key_hash)
      VALUES (${deviceId}::uuid, ${S_CASHIER}::uuid, 'pos-terminal',
              ${`device-${deviceId}`}, ${`key-${deviceId}`})
      ON CONFLICT (id) DO NOTHING
    `);
  });
}, 180_000);

describe("PHASE-061 W-204 the offline policy (T-14 — OA-02)", () => {
  // O2's own command object + its ACCEPTED item — kept verbatim for O6's
  // replay (the same id, the same idempotencyKey, the same OFF- number).
  let o2Command: ReturnType<typeof w204Sale> | undefined;
  let o2Item: ReturnType<typeof asAccepted> | undefined;

  it("O1: THE WIRE SURVIVES — the in-bounds gift-card tender through the sync plane (the W-204 honest catch's own proof)", async () => {
    // The card: issued 100.00 (the deferred-revenue pair rides the issue).
    const issued = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-W204-A", name: null, nameAr: null, initialAmount: "100",
        currencyCode: "SAR", expiresOn: null, partnerId: opPartnerId,
        cashAccountId: cashGlAccountId, note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    expect(issued.card.balance).toBe("100.0000");

    // The pushed offline sale: CASH 40 + GIFT_CARD 60 over 100.00 — the
    // extended tender carries its giftCardId through the whole device path.
    const command = w204Sale({
      key: "w204-o1-inbounds", offline: "OFF-W204-O1", item: fixture.items.a,
      unitPrice: "100.000000", customerId: null,
      tenders: [
        { method: "CASH", amount: "40.0000" },
        { method: "GIFT_CARD", amount: "60.0000", giftCardId: issued.card.id },
      ],
    });
    const { results } = await pushCommands(deviceId, [command]);
    expect(results).toHaveLength(1);
    const item = asAccepted(results[0]!);
    expect(item.id).toBe(command.id);
    expect(item.idempotencyKey).toBe("w204-o1-inbounds");
    expect(item.result).toMatchObject({
      officialNo: expect.stringMatching(/^POS-/),
      offlineReceiptNo: "OFF-W204-O1",
      replay: false,
    });
    const invoiceId = item.result.invoiceId;

    // The card: the REDEEM row (the 0213 shape law: POS_SALE + the invoice).
    const card = await withTenant(TENANT_S, () => giftCards.findCard(issued.card.id));
    expect(card.balance).toBe("40.0000");
    const ledger = await withTenant(TENANT_S, () => giftCards.cardLedger(issued.card.id, 100));
    const redeem = ledger.find((row) => row.kind === "REDEEM" && row.sourceId === invoiceId);
    expect(redeem).toMatchObject({ amount: "60.0000", balanceAfter: "40.0000" });

    // The settlement journal: DR till 40 · DR GIFT_CARD_LIABILITY 60 · CR
    // revenue 100 (the 4-way G-02 split's gift-card leg).
    const settlement = await suClient.query<{ account_id: string; direction: string; amount: string }>(
      `SELECT l.account_id, l.direction, l.amount::text
       FROM journal_lines l
       WHERE l.tenant_id = $1 AND l.journal_entry_id = $2
       ORDER BY l.line_no`,
      [TENANT_S, item.result.journalEntryId],
    );
    expect(settlement.rows).toEqual([
      { account_id: cashGlAccountId, direction: "DEBIT", amount: "40.0000" },
      { account_id: giftCardLiabilityAccountId, direction: "DEBIT", amount: "60.0000" },
      { account_id: fixture.gl.salesRevenue, direction: "CREDIT", amount: "100.0000" },
    ]);

    // THE G-78 TIE: the liability equals Σ outstanding cards EXACTLY.
    expect(await giftCardLiabilityBalance()).toBe(await outstandingCards());
  });

  it("O2: THE GIFT-CARD OVER-SPEND END-TO-END (the forced over-spend fixture — acceptance #2 re-proven at W-204 through the device path)", async () => {
    // A dedicated card issued 90.00; the pushed sale tenders 120.00 on it +
    // 30.00 cash over a 150.00 total.
    const card = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-W204-O", name: null, nameAr: null, initialAmount: "90",
        currencyCode: "SAR", expiresOn: null, partnerId: opPartnerId,
        cashAccountId: cashGlAccountId, note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );

    const command = w204Sale({
      key: "w204-o2-overspend", offline: "OFF-W204-O2", item: fixture.items.b,
      unitPrice: "150.000000", customerId: null,
      tenders: [
        { method: "GIFT_CARD", amount: "120.0000", giftCardId: card.card.id },
        { method: "CASH", amount: "30.0000" },
      ],
    });
    const { results } = await pushCommands(deviceId, [command]);
    const item = asAccepted(results[0]!);
    const invoiceId = item.result.invoiceId;
    expect(item.result.replay).toBe(false);

    // The card: burned ONLY what it held; NEVER negative.
    const after = await withTenant(TENANT_S, () => giftCards.findCard(card.card.id));
    expect(after.balance).toBe("0.0000");
    const ledger = await withTenant(TENANT_S, () => giftCards.cardLedger(card.card.id, 100));
    const redeem = ledger.find((row) => row.kind === "REDEEM");
    expect(redeem).toMatchObject({ amount: "90.0000", balanceAfter: "0.0000", sourceId: invoiceId });
    const reversal = ledger.find((row) => row.kind === "REVERSAL");
    expect(reversal).toMatchObject({
      amount: "30.0000",
      balanceAfter: "0.0000",
      reversedTransactionId: redeem!.id,
    });
    expect(reversal!.reversalReason).toContain("POS_SALE_GIFT_OVERSPEND");

    // THE COMPANION JOURNAL: DR AR_CONTROL 30 · CR GIFT_CARD_LIABILITY 30
    // — the excess is the tenant's honest receivable; the liability stays
    // tied to the cards that exist.
    const companion = await suClient.query<{ account_id: string; direction: string; amount: string }>(
      `SELECT l.account_id, l.direction, l.amount::text
       FROM journal_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id
       JOIN gift_card_transactions g ON g.id = e.source_id
       WHERE l.tenant_id = $1 AND g.id = $2
       ORDER BY l.line_no`,
      [TENANT_S, reversal!.id],
    );
    expect(companion.rows).toEqual([
      { account_id: arControlAccountId, direction: "DEBIT", amount: "30.0000" },
      { account_id: giftCardLiabilityAccountId, direction: "CREDIT", amount: "30.0000" },
    ]);

    // THE AUDIT EVENT + THE TENDER STAMP.
    const event = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'POS_SALE_GIFT_OVERSPEND' AND entity_id = $2`,
      [TENANT_S, card.card.id],
    );
    expect(event.rows[0]!.n).toBe(1);
    const stamped = await suClient.query<{
      tenders: { method: string; reversed?: boolean; reversedAmount?: string }[];
    }>(
      `SELECT tenders FROM sales_invoices WHERE id = $1`,
      [invoiceId],
    );
    const leg = (stamped.rows[0]!.tenders ?? []).find((tender) => tender.method === "GIFT_CARD");
    expect(leg?.reversed).toBe(true);
    expect(leg?.reversedAmount).toBe("30.0000");

    // THE GL-vs-REGISTER TIE after the reversal: the settlement debited
    // 120 (the tender) but the companion credited 30 back — the net 90 =
    // what the card burned; the liability = Σ outstanding cards EXACTLY.
    expect(await giftCardLiabilityBalance()).toBe(await outstandingCards());

    // The command object is kept verbatim for O6's replay.
    o2Command = command;
    o2Item = item;
  });

  it("O3: THE LOYALTY OVER-REDEEM END-TO-END (the D-13 floor — the account never negative)", async () => {
    // The account holds the seeded 100 points (rate 0.01 → coverage
    // 1.0000); the pushed sale tenders 500 points / 5.0000 SAR on it +
    // 145.00 cash over a 150.00 total.
    const before = await accountFold(lylAccountId);
    expect(before.outstanding).toBe(100);

    const command = w204Sale({
      key: "w204-o3-overredeem", offline: "OFF-W204-O3", item: fixture.items.b,
      unitPrice: "150.000000", customerId: opPartnerId,
      tenders: [
        { method: "LOYALTY", amount: "5.0000", loyaltyAccountId: lylAccountId, points: 500 },
        { method: "CASH", amount: "145.0000" },
      ],
    });
    const { results } = await pushCommands(deviceId, [command]);
    const item = asAccepted(results[0]!);
    const invoiceId = item.result.invoiceId;
    expect(item.result.replay).toBe(false);

    // The account: the bounded REDEEM (points 100, balanceAfter 0,
    // valuation 1.0000, POS_SALE + the invoice) — NEVER a negative row.
    const ledger = await withTenant(TENANT_S, () => loyalty.accountLedger(lylAccountId, 100));
    const redeem = ledger.find((row) => row.kind === "REDEEM" && row.sourceId === invoiceId);
    expect(redeem).toMatchObject({
      points: 100, balanceAfter: 0, valuation: "1.0000", sourceType: "POS_SALE",
    });
    const negative = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 AND balance_after < 0`,
      [TENANT_S, lylAccountId],
    );
    expect(negative.rows[0]!.n).toBe(0);

    // THE EARN HOOK: the sale's 150.00 net over the 10-per-100 rule earns
    // 10 points — the PER_AMOUNT FLOOR law (floor(150/100) × 10, the
    // earnForSale engine's own letter; NOT the prorated 15 a naive
    // 150 × 10/100 read would predict — the gift-cards T5 comment's own
    // "T3: +10, T4: +10" precedent) — with its OWN journal pair.
    const earn = ledger.find((row) => row.kind === "EARN" && row.sourceId === invoiceId);
    expect(earn).toMatchObject({ points: 10, sourceType: "POS_SALE" });

    // THE COMPANION JOURNAL (JOIN loyalty_transactions ON the REDEEM row):
    // DR AR_CONTROL 4.0000 (with the partner) · CR LOYALTY_POINTS_LIABILITY
    // 4.0000 — the excess flips back out so the liability stays tied to Σ
    // outstanding points × the program rate.
    const companion = await suClient.query<{ account_id: string; direction: string; amount: string }>(
      `SELECT l.account_id, l.direction, l.amount::text
       FROM journal_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id
       JOIN loyalty_transactions t ON t.id = e.source_id
       WHERE l.tenant_id = $1 AND t.id = $2
       ORDER BY l.line_no`,
      [TENANT_S, redeem!.id],
    );
    expect(companion.rows).toEqual([
      { account_id: arControlAccountId, direction: "DEBIT", amount: "4.0000" },
      { account_id: loyaltyLiabilityAccountId, direction: "CREDIT", amount: "4.0000" },
    ]);
    // The AR leg carries the partner (the tenant's honest receivable).
    const subledger = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM partner_subledger_entries
       WHERE tenant_id = $1 AND partner_id = $2 AND direction = 'DEBIT'
         AND amount = '4.0000' AND journal_entry_id IN (
           SELECT e.id FROM journal_entries e
           JOIN loyalty_transactions t ON t.id = e.source_id
           WHERE e.tenant_id = $1 AND t.id = $3
         )`,
      [TENANT_S, opPartnerId, redeem!.id],
    );
    expect(subledger.rows[0]!.n).toBe(1);

    // THE AUDIT EVENT + THE TENDER STAMP.
    const event = await suClient.query<{ n: number; pointsBurned: number | null; reversedAmount: string | null }>(
      `SELECT count(*)::int AS n,
              max(after->>'pointsBurned')::int AS "pointsBurned",
              max(after->>'reversedAmount') AS "reversedAmount"
       FROM audit_events
       WHERE tenant_id = $1 AND action = 'POS_SALE_LOYALTY_OVERREDEEM' AND entity_id = $2`,
      [TENANT_S, lylAccountId],
    );
    expect(event.rows[0]!.n).toBe(1);
    expect(event.rows[0]!.pointsBurned).toBe(100);
    expect(event.rows[0]!.reversedAmount).toBe("4.0000");
    const stamped = await suClient.query<{
      tenders: { method: string; reversed?: boolean; reversedAmount?: string }[];
    }>(
      `SELECT tenders FROM sales_invoices WHERE id = $1`,
      [invoiceId],
    );
    const leg = (stamped.rows[0]!.tenders ?? []).find((tender) => tender.method === "LOYALTY");
    expect(leg?.reversed).toBe(true);
    expect(leg?.reversedAmount).toBe("4.0000");

    // THE SHADOW TIE — (a) the account's G-77 fold equation (live SQL):
    // earned (the seed's 100 + this sale's 10) = redeemed (100) + expired
    // (0) + outstanding (10).
    const afterFold = await accountFold(lylAccountId);
    expect(afterFold).toEqual({ earned: 110, redeemed: 100, expired: 0, adjusted: 0, outstanding: 10 });
    expect(afterFold.earned).toBe(afterFold.redeemed + afterFold.expired + afterFold.adjusted + afterFold.outstanding);

    // (b) The GL delta arithmetic (journal_lines on this invoice's own
    // entries): the settlement journal's loyalty debit (the tender 5.0000)
    // − the companion's credit (4.0000) − the earn pair's credit (10
    // points × 0.01 = 0.1000) = 0.9000 — EXACTLY the outstanding drop
    // (100 → 10 = 90 points × 0.01).
    const settlementLeg = await suClient.query<{ direction: string; amount: string }>(
      `SELECT l.direction, l.amount::text FROM journal_lines l
       WHERE l.tenant_id = $1 AND l.journal_entry_id = $2 AND l.account_id = $3`,
      [TENANT_S, item.result.journalEntryId, loyaltyLiabilityAccountId],
    );
    expect(settlementLeg.rows).toEqual([{ direction: "DEBIT", amount: "5.0000" }]);
    const companionLeg = await suClient.query<{ direction: string; amount: string }>(
      `SELECT l.direction, l.amount::text FROM journal_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id
       JOIN loyalty_transactions t ON t.id = e.source_id
       WHERE l.tenant_id = $1 AND t.id = $2 AND l.account_id = $3`,
      [TENANT_S, redeem!.id, loyaltyLiabilityAccountId],
    );
    expect(companionLeg.rows).toEqual([{ direction: "CREDIT", amount: "4.0000" }]);
    const earnLeg = await suClient.query<{ direction: string; amount: string }>(
      `SELECT l.direction, l.amount::text FROM journal_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id
       JOIN loyalty_transactions t ON t.id = e.source_id
       WHERE l.tenant_id = $1 AND t.id = $2 AND l.account_id = $3`,
      [TENANT_S, earn!.id, loyaltyLiabilityAccountId],
    );
    expect(earnLeg.rows).toEqual([{ direction: "CREDIT", amount: "0.1000" }]);
    const net =
      Number(settlementLeg.rows[0]!.amount) -
      Number(companionLeg.rows[0]!.amount) -
      Number(earnLeg.rows[0]!.amount);
    const drop = (before.outstanding - afterFold.outstanding) * 0.01;
    expect(net.toFixed(4)).toBe("0.9000");
    expect(drop.toFixed(4)).toBe("0.9000");

    // (c) The tenant-wide loyalty GL-vs-register tie: every writer is tied
    // by construction (earn/adjust/expire journals match their ledger rows'
    // valuations; every checkout loyalty leg nets to its REDEEM's
    // valuation through the settlement + companion pair) — the liability
    // balance equals Σ per-program outstanding × rate EXACTLY.
    expect(await loyaltyLiabilityBalance()).toBe(await loyaltyRegisterValue());
  });

  it("O4: THE ZERO-BURN EDGE (the drained account — NO REDEEM row, the full leg flips back)", async () => {
    // S-CUST-OP2's account on LYL-W204-Z was NEVER seeded (0 points); the
    // pushed sale tenders 50 points / 0.5000 SAR on it + 49.50 cash over a
    // 50.00 total.
    const invoicesBefore = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sales_invoices WHERE tenant_id = $1`,
      [TENANT_S],
    );
    const command = w204Sale({
      key: "w204-o4-zeroburn", offline: "OFF-W204-O4", item: fixture.items.a,
      unitPrice: "50.000000", customerId: op2PartnerId,
      tenders: [
        { method: "LOYALTY", amount: "0.5000", loyaltyAccountId: zeroLylAccountId, points: 50 },
        { method: "CASH", amount: "49.5000" },
      ],
    });
    const { results } = await pushCommands(deviceId, [command]);

    // THE RECEIPT STANDS (D-13's letter at the zero-burn edge): the pushed
    // sale ACCEPTs. The account holds nothing, so NO REDEEM row exists to
    // name — the companion's posting source keys on the sale's invoice
    // (uuid-storable: journal_entries.source_id is a uuid column) with the
    // leg-suffixed operation, so the INV-013 probe finds a storable key
    // and the entry lands.
    const item = asAccepted(results[0]!);
    const invoiceId = item.result.invoiceId;
    expect(item.id).toBe(command.id);
    expect(item.idempotencyKey).toBe("w204-o4-zeroburn");
    expect(item.result).toMatchObject({
      offlineReceiptNo: "OFF-W204-O4",
      replay: false,
    });
    const invoicesAfter = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sales_invoices WHERE tenant_id = $1`,
      [TENANT_S],
    );
    expect(invoicesAfter.rows[0]!.n).toBe(invoicesBefore.rows[0]!.n + 1);

    // The account: NO REDEEM row (nothing held) and NO EARN row either —
    // the 50.00 net earns floor(50/100) × 10 = 0 points under the
    // PER_AMOUNT floor law (the allowZeroDerivation no-op) — the account's
    // ledger row count stays 0 and NEVER goes negative.
    const ledgerRows = await suClient.query<{ n: number; redeems: number; earns: number }>(
      `SELECT count(*)::int AS n,
              count(*) FILTER (WHERE kind = 'REDEEM')::int AS redeems,
              count(*) FILTER (WHERE kind = 'EARN')::int AS earns
       FROM loyalty_transactions WHERE tenant_id = $1 AND account_id = $2`,
      [TENANT_S, zeroLylAccountId],
    );
    expect(ledgerRows.rows[0]!.redeems).toBe(0);
    expect(ledgerRows.rows[0]!.earns).toBe(0);
    expect(ledgerRows.rows[0]!.n).toBe(0);
    const negative = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 AND balance_after < 0`,
      [TENANT_S, zeroLylAccountId],
    );
    expect(negative.rows[0]!.n).toBe(0);

    // THE COMPANION JOURNAL (the zero-burn posting source: the invoice +
    // the leg-suffixed operation — no ledger row exists to name at zero
    // burn): DR AR_CONTROL 0.5000 · CR LOYALTY_POINTS_LIABILITY 0.5000 —
    // the full tender value flips back out of the liability onto the
    // tenant's receivable.
    const companion = await suClient.query<{ account_id: string; direction: string; amount: string }>(
      `SELECT l.account_id, l.direction, l.amount::text
         FROM journal_lines l
         JOIN journal_entries e ON e.id = l.journal_entry_id
         WHERE l.tenant_id = $1 AND e.source_id = $2 AND e.operation = $3
         ORDER BY l.line_no`,
      [TENANT_S, invoiceId, "overredeem_reversal_leg0"],
    );
    expect(companion.rows).toEqual([
      { account_id: arControlAccountId, direction: "DEBIT", amount: "0.5000" },
      { account_id: loyaltyLiabilityAccountId, direction: "CREDIT", amount: "0.5000" },
    ]);

    // THE AUDIT EVENT on the zero account: the loss record — 0 points
    // burned, the full 0.5000 reversed.
    const event = await suClient.query<
      { n: number; pointsBurned: number | null; reversedAmount: string | null }
    >(
      `SELECT count(*)::int AS n,
              max(after->>'pointsBurned')::int AS "pointsBurned",
              max(after->>'reversedAmount') AS "reversedAmount"
       FROM audit_events
       WHERE tenant_id = $1 AND action = 'POS_SALE_LOYALTY_OVERREDEEM' AND entity_id = $2`,
      [TENANT_S, zeroLylAccountId],
    );
    expect(event.rows[0]!.n).toBe(1);
    expect(event.rows[0]!.pointsBurned).toBe(0);
    expect(event.rows[0]!.reversedAmount).toBe("0.5000");

    // The stored tender leg: the receipt's own evidence — the full leg
    // flipped back.
    const stamped = await suClient.query<{
      tenders: { method: string; reversed?: boolean; reversedAmount?: string }[];
    }>(
      `SELECT tenders FROM sales_invoices WHERE id = $1`,
      [invoiceId],
    );
    const leg = (stamped.rows[0]!.tenders ?? []).find((tender) => tender.method === "LOYALTY");
    expect(leg?.reversed).toBe(true);
    expect(leg?.reversedAmount).toBe("0.5000");

    // The tenant-wide loyalty tie still holds: the settlement journal's
    // loyalty debit (0.5000) net of the companion's credit is 0 — exactly
    // the empty account's outstanding 0 points × the program rate.
    expect(await loyaltyLiabilityBalance()).toBe(await loyaltyRegisterValue());
  });

  it("O5: THE ONLINE BOUND STANDS (the re-validation policy's refusal side — zero residue)", async () => {
    const invoicesBefore = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sales_invoices WHERE tenant_id = $1`,
      [TENANT_S],
    );
    const ledgerBefore = await suClient.query<
      { id: string; kind: string; points: number; balance_after: number }[]
    >(
      `SELECT id, kind, points, balance_after FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 ORDER BY created_at, id`,
      [TENANT_S, lylAccountId],
    );

    // THE ROLLBACK BOUNDARY (the W-196 T2 law's own shape): the rejection
    // asserts at the withTenant BOUNDARY, never swallowed inside the
    // callback — the error ESCAPES, drizzle's transaction rolls back, the
    // posted sale + its journals leave ZERO residue. The online submit()
    // carries NO offlineRedemptionPolicy: a tender beyond the outstanding
    // points (50 > 10 after O3's burn) refuses the WHOLE sale typed.
    await expect(
      withTenant(TENANT_S, () =>
        posSales
          .submit({
            terminalId,
            customerId: opPartnerId,
            lines: [{ itemId: fixture.items.a, qty: "1", unitPrice: "0.500000", taxCodeId: null }],
            tenders: [
              { method: "LOYALTY", amount: "0.5000", loyaltyAccountId: lylAccountId, points: 50 },
            ],
            orderType: "COUNTER",
            actorId: S_CASHIER,
          })
          .then(
            () => {
              throw new Error("the over-redeem posted — D-13's online bound failed");
            },
            (error: unknown) => {
              expect(error).toBeInstanceOf(LoyaltyRedeemInsufficientError);
              throw error;
            },
          ),
      ),
    ).rejects.toBeInstanceOf(LoyaltyRedeemInsufficientError);

    // ZERO RESIDUE: no invoice, no ledger row, the account untouched.
    const invoicesAfter = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sales_invoices WHERE tenant_id = $1`,
      [TENANT_S],
    );
    expect(invoicesAfter.rows[0]!.n).toBe(invoicesBefore.rows[0]!.n);
    const ledgerAfter = await suClient.query<
      { id: string; kind: string; points: number; balance_after: number }[]
    >(
      `SELECT id, kind, points, balance_after FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 ORDER BY created_at, id`,
      [TENANT_S, lylAccountId],
    );
    expect(ledgerAfter.rows).toEqual(ledgerBefore.rows);
  });

  it("O6: THE REPLAY (INV-013 through the sync plane — zero second effects)", async () => {
    // The counts before the redelivery.
    const invoicesBefore = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sales_invoices WHERE tenant_id = $1`,
      [TENANT_S],
    );
    const journalsBefore = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM journal_entries WHERE tenant_id = $1`,
      [TENANT_S],
    );
    const redeemBefore = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 AND kind = 'REDEEM'`,
      [TENANT_S, lylAccountId],
    );
    const cardLedgerBefore = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM gift_card_transactions WHERE tenant_id = $1`,
      [TENANT_S],
    );

    // THE EXACT SAME command object (the same id, the same idempotencyKey,
    // the same OFF- number — O2's own object) redelivered through a new
    // batch: the inbox dedupe replays the STORED result verbatim — never
    // re-executes (C-01) — byte-equal to O2's own first-delivery item.
    const replay = (await pushCommands(deviceId, [o2Command!])).results[0]!;
    expect(replay.status).toBe("ACCEPTED");
    expect(replay).toEqual(o2Item);

    // Zero second effects on every register.
    const invoicesAfter = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sales_invoices WHERE tenant_id = $1`,
      [TENANT_S],
    );
    expect(invoicesAfter.rows[0]!.n).toBe(invoicesBefore.rows[0]!.n);
    const journalsAfter = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM journal_entries WHERE tenant_id = $1`,
      [TENANT_S],
    );
    expect(journalsAfter.rows[0]!.n).toBe(journalsBefore.rows[0]!.n);
    const redeemAfter = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM loyalty_transactions
       WHERE tenant_id = $1 AND account_id = $2 AND kind = 'REDEEM'`,
      [TENANT_S, lylAccountId],
    );
    expect(redeemAfter.rows[0]!.n).toBe(redeemBefore.rows[0]!.n);
    const cardLedgerAfter = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM gift_card_transactions WHERE tenant_id = $1`,
      [TENANT_S],
    );
    expect(cardLedgerAfter.rows[0]!.n).toBe(cardLedgerBefore.rows[0]!.n);
    // The G-78 tie still stands after the replay.
    expect(await giftCardLiabilityBalance()).toBe(await outstandingCards());
  });

  it("O7: THE CEILING ROW (the settings plane — the documented client-floor cap, server-never-trusted)", async () => {
    // The default: null — no tenant-configured ceiling (the pin-neutral
    // posture: null defaults are omitted from the resolved policies map).
    await withTenant(TENANT_S, async () => {
      expect(await readEffectiveSetting<string | null>("pos.offline_redemption_ceiling")).toBeNull();
    });

    // A tenant row round-trips verbatim (the 4-dp canonical money string).
    await setSalesSetting("pos.offline_redemption_ceiling", "500.0000");
    await withTenant(TENANT_S, async () => {
      expect(await readEffectiveSetting<string | null>("pos.offline_redemption_ceiling")).toBe(
        "500.0000",
      );
    });

    // A malformed value refuses TYPED at the schema plane — the registry's
    // own floor (the OFFLINE CLIENT's ceiling is UX, never a control; the
    // server-side floors are the re-validation + the reversal).
    expect(() => parseSettingValue("pos.offline_redemption_ceiling", "abc")).toThrow(
      InvalidSettingValueError,
    );

    // Cleared: back to the null default.
    await clearSalesSetting("pos.offline_redemption_ceiling");
    await withTenant(TENANT_S, async () => {
      expect(await readEffectiveSetting<string | null>("pos.offline_redemption_ceiling")).toBeNull();
    });
  });
});
