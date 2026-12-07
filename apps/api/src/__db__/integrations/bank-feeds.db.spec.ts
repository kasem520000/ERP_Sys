import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { ensureTestDb } from "../test-db";
import {
  TENANT_T,
  T_ACTOR,
  setupTreasuryFixture,
  type TreasuryFixture,
} from "../treasury/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { StatementImportService } from "../../modules/treasury/application/statement-import-service";
import { BankRecService } from "../../modules/treasury/application/bank-rec-service";
import { ReceiptService } from "../../modules/treasury/application/receipt-service";
import { BankFeedService } from "../../modules/integrations/application/bank-feeds";

/**
 * PHASE-056 (W-109 — T-14, D-13) · the bank feeds DB suite — the aggregator
 * statement import into the EXISTING bank reconciliation (acceptance #9's
 * feed arms):
 *
 * - THE FEED REGISTER: the BF- number, the aggregator source, the account +
 *   the period, the file hash, and the created statement's own link;
 * - THE DEDUP LAW (the 0168 (tenant, file_hash) UNIQUE): the SAME file
 *   re-fetched is INERT — the stored feed returns as the idempotent replay,
 *   never a second statement;
 * - THE EXISTING-ENGINE FENCE: the lines land in the EXISTING
 *   bank_statements/bank_statement_lines through the EXISTING
 *   StatementImportService (the 053 parser surfaces — no new engine);
 * - THE HONEST FAILURE: a malformed file marks the feed FAILED with the
 *   honest error detail (never a fabricated success);
 * - THE MATCHING (acceptance #9's own arm): the feed's statement joins the
 *   EXISTING reconciliation — the §2.8 auto-match matches the seeded
 *   transaction (the receipt's movement).
 */

const audit = new AuditService(new DrizzleAuditStore());
const statements = new StatementImportService(audit);

let feeds: BankFeedService;
let fixture: TreasuryFixture;
let bankAccountId = "";

beforeAll(async () => {
  ensureTestDb();
  fixture = await setupTreasuryFixture();
  const numbering = new NumberingService(audit);
  feeds = new BankFeedService(statements, numbering, audit);
  bankAccountId = fixture.accountIds.bank;
});

function aggregatorCsv(amount: string, reference: string): string {
  return (
    "date,amount,reference,description\n" +
    `2026-06-15,${amount},${reference},aggregator settlement\n`
  );
}

describe("PHASE-056 W-109: the aggregator import (the EXISTING engine's own arms)", () => {
  it("imports the aggregator statement through the EXISTING parser surfaces → the lines land in the EXISTING registers", async () => {
    const csv = aggregatorCsv("150.00", "AGG-REF-1");
    const result = await withTenant(TENANT_T, () =>
      feeds.importFeed({
        source: "aggregator.csv",
        cashAccountId: bankAccountId,
        fileName: "aggregator-2026-06.csv",
        contentBase64: Buffer.from(csv, "utf8").toString("base64"),
        periodStart: "2026-06-01",
        periodEnd: "2026-06-30",
        actorId: T_ACTOR,
      }),
    );
    // The official BF- number (the 0168 CHECK shape).
    expect(result.feed.importNo).toMatch(/^BF-[0-9]{4}-[0-9]{6}$/);
    expect(result.idempotentReplay).toBe(false);
    expect(result.feed.status).toBe("IMPORTED");
    expect(result.feed.source).toBe("aggregator.csv");
    // The created statement's own link (the EXISTING register).
    expect(result.feed.statementId).not.toBeNull();
    expect(result.feed.lineCount).toBe(1);
    // The lines land in the EXISTING bank_statement_lines (never a new engine).
    const lines = await withTenant(TENANT_T, () =>
      statements.lines(result.feed.statementId!),
    );
    expect(lines).toHaveLength(1);
    expect(Number(lines[0]!.amount)).toBe(150);
    expect(lines[0]!.reference).toBe("AGG-REF-1");
  });

  it("the SAME file re-fetched is INERT (the 0168 (tenant, file_hash) UNIQUE — never a second statement)", async () => {
    const csv = aggregatorCsv("150.00", "AGG-REF-1");
    const second = await withTenant(TENANT_T, () =>
      feeds.importFeed({
        source: "aggregator.csv",
        cashAccountId: bankAccountId,
        fileName: "aggregator-2026-06.csv",
        contentBase64: Buffer.from(csv, "utf8").toString("base64"),
        periodStart: "2026-06-01",
        periodEnd: "2026-06-30",
        actorId: T_ACTOR,
      }),
    );
    expect(second.idempotentReplay).toBe(true);
    // The stored feed row returns (never a second statement).
    expect(second.feed.importNo).toMatch(/^BF-[0-9]{4}-[0-9]{6}$/);
    const feedRows = await withTenant(TENANT_T, () => feeds.list({ limit: 100 }));
    const aggregatorRows = feedRows.filter((row) => row.source === "aggregator.csv");
    expect(aggregatorRows.length).toBe(1);
  });

  it("a malformed file marks the feed FAILED with the honest error detail (never a fabricated success)", async () => {
    const bad = "date,amount\nNOT-A-DATE,5";
    await expect(
      withTenant(TENANT_T, () =>
        feeds.importFeed({
          source: "aggregator.csv",
          cashAccountId: bankAccountId,
          fileName: "broken.csv",
          contentBase64: Buffer.from(bad, "utf8").toString("base64"),
          actorId: T_ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "STATEMENT_FORMAT_INVALID" });
    const failed = await withTenant(TENANT_T, () =>
      feeds.list({ status: "FAILED", limit: 10 }),
    );
    expect(failed.length).toBe(1);
    expect(failed[0]!.status).toBe("FAILED");
    // The honest error detail (the 0168 CHECK's own floor — the parse
    // error's own message, never a fabricated success).
    expect(failed[0]!.errorDetail).toContain("is not a recognized format");
  });

  it("an unknown aggregator source refuses typed (the placeholder-port law — no fabricated endpoints)", async () => {
    await expect(
      withTenant(TENANT_T, () =>
        feeds.importFeed({
          source: "fabricated.endpoint",
          cashAccountId: bankAccountId,
          fileName: "x.csv",
          contentBase64: Buffer.from(aggregatorCsv("1.00", "X"), "utf8").toString("base64"),
          actorId: T_ACTOR,
        }),
      ),
    ).rejects.toThrow(/not one of the known sources/);
  });
});

describe("PHASE-056 W-109: the matching arm (acceptance #9 — the EXISTING reconciliation)", () => {
  it("the feed's statement auto-matches the seeded transaction (the §2.8 amount + date window + reference boost)", async () => {
    // The seeded transaction: a posted receipt's movement on the bank account
    // (the bank-rec spec's own shape).
    const receipt = await withTenant(TENANT_T, async () => {
      const { SettlementCore } = await import("../../modules/treasury/application/fx-settlement");
      const posting = new (await import("../../modules/accounting/application/posting-service")).PostingService(
        audit,
        new (await import("../../modules/partners/application/subledger-service")).PartnerSubledgerService(),
      );
      const numbering = new NumberingService(audit);
      const settlement = new SettlementCore(audit, posting, numbering);
      const receipts = new ReceiptService(audit, settlement);
      return receipts.create({
        cashAccountId: bankAccountId,
        partnerId: fixture.partners.customerA.id,
        method: "BANK",
        payerName: null,
        currencyCode: "SAR",
        amount: "75.0000",
        exchangeRate: null,
        valueDate: "2026-06-15",
        reference: "AGG-REF-2",
        description: "aggregator settlement receipt",
        descriptionAr: null,
        actorId: T_ACTOR,
      });
    });
    // The receipt must be POSTED (the movement exists at post — the §2.8
    // matching's own system side).
    await withTenant(TENANT_T, () =>
      (async () => {
        const { SettlementCore } = await import("../../modules/treasury/application/fx-settlement");
        const posting = new (await import("../../modules/accounting/application/posting-service")).PostingService(
          audit,
          new (await import("../../modules/partners/application/subledger-service")).PartnerSubledgerService(),
        );
        const numbering = new NumberingService(audit);
        const settlement = new SettlementCore(audit, posting, numbering);
        const receipts = new ReceiptService(audit, settlement);
        await receipts.post(receipt.id, T_ACTOR);
      })(),
    );
    // The aggregator statement carrying the same movement.
    const csv = aggregatorCsv("75.00", "AGG-REF-2");
    const result = await withTenant(TENANT_T, () =>
      feeds.importFeed({
        source: "aggregator.csv",
        cashAccountId: bankAccountId,
        fileName: "aggregator-2026-06b.csv",
        contentBase64: Buffer.from(csv, "utf8").toString("base64"),
        periodStart: "2026-06-01",
        periodEnd: "2026-06-30",
        actorId: T_ACTOR,
      }),
    );
    expect(result.feed.status).toBe("IMPORTED");
    // The EXISTING reconciliation's auto-match (the §2.8 surfaces — never a
    // new engine): the statement line matches the seeded movement.
    const rec = new BankRecService(audit);
    const matched = await withTenant(TENANT_T, () =>
      rec.autoMatch({ statementId: result.feed.statementId!, actorId: T_ACTOR }),
    );
    expect(matched.matched).toBe(1);
  });
});
