/**
 * PHASE-056 (W-109 — T-14, D-13, dated 2026-12-06): THE BANK FEEDS — the
 * aggregator statement import into the EXISTING bank reconciliation:
 *
 * - THE FEED REGISTER (`bank_feed_imports` — the 0168 register): the BF-
 * number, the aggregator source, the account + period, the file hash, and
 * the created statement's own link (the EXISTING reconciliation register —
 * no new engine, the canon's own fence);
 * - THE DEDUP LAW (the existing file-hash law's own class): the SAME file
 * re-fetched is INERT — the stored feed row returns as the idempotent
 * replay (the (tenant, file_hash) UNIQUE — the re-fetch never creates a
 * second statement);
 * - THE IMPORT through the EXISTING StatementImportService (never a new
 * engine): the lines land in the EXISTING bank_statements/
 * bank_statement_lines (the 053 parser surfaces — the format adapters
 * resolve per the file's own shape); a failure marks the feed FAILED with
 * the honest error detail;
 * - THE MATCHING (acceptance #9's own arm): the feed's statement joins the
 * EXISTING reconciliation surfaces (the auto-match against the seeded
 * transactions — the §2.8 amount + date window + reference boost).
 */
import { createHash } from "node:crypto";

import { requireTenantContext, withTenant } from "../../../infra/db/tenant-context";

import { NumberingService } from "../../accounting/application/numbering-service";
import { AuditService } from "../../audit/api/audit";
import { StatementImportService } from "../../treasury/application/statement-import-service";
import * as store from "../infrastructure/bank-feed-imports.store";
import type { BankFeedImportRow } from "../infrastructure/bank-feed-imports.store";

/** The feed number's own format (the BF- shape's 0168 CHECK). */
export const BANK_FEED_NUMBER_FORMAT = "BF-{YYYY}-{SEQ:6}";

/** The known aggregator sources (the 0168 register's own floor — no
 * fabricated aggregator endpoints: the placeholder-port law until verified
 * credentials exist). */
export const BANK_FEED_SOURCES: readonly string[] = Object.freeze([
  "aggregator.csv",
  "aggregator.xlsx",
]);

export class BankFeedService {
  constructor(
    private readonly statements: StatementImportService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
  ) {}

  /**
   * THE AGGREGATOR IMPORT — the file lands through the EXISTING
   * statement-import service into the EXISTING reconciliation registers;
   * the feed row records the fetch (the BF- number, the source, the
   * account + period, the file hash, the created statement's link).
   */
  async importFeed(input: {
    readonly source: string;
    readonly cashAccountId: string;
    readonly fileName: string;
    /** Base64-encoded statement content (the aggregator's export). */
    readonly contentBase64: string;
    readonly periodStart?: string;
    readonly periodEnd?: string;
    readonly adapterId?: string;
    readonly mapping?: Parameters<StatementImportService["import"]>[0]["mapping"];
    readonly description?: string | null;
    readonly descriptionAr?: string | null;
    readonly actorId: string | null;
  }): Promise<{ feed: BankFeedImportRow; idempotentReplay: boolean }> {
    // The dedup law: the SAME file re-fetched is INERT (the 0168's own
    // (tenant, file_hash) UNIQUE — the stored feed returns, never a second
    // statement).
    const content = Buffer.from(input.contentBase64, "base64");
    const fileHash = createHash("sha256").update(content).digest("hex");
    const existing = await store.findFeedByHash(fileHash);
    if (existing !== undefined) {
      return { feed: existing, idempotentReplay: true };
    }
    // THE REGISTER'S OWN-TRANSACTION DISCIPLINE: the FEED row (FETCHING)
    // commits in its OWN transaction BEFORE the import starts — the honest
    // failure record survives the import's rollback (the 0168 register's
    // own law); the IMPORTED mark rides the caller's ambient commit (the
    // FK to the created statement resolves there).
    const tenantId = requireTenantContext().tenantId;
    const year = new Date().getUTCFullYear().toString();
    // The placeholder-port floor: an unknown aggregator source refuses
    // typed (no fabricated aggregator endpoints).
    if (!BANK_FEED_SOURCES.includes(input.source)) {
      throw new Error(
        `the aggregator source "${input.source}" is not one of the known sources (${BANK_FEED_SOURCES.join(", ")}) — the placeholder-port law (no fabricated endpoints)`,
      );
    }
    const periodStart = input.periodStart ?? new Date().toISOString().slice(0, 10);
    const periodEnd = input.periodEnd ?? periodStart;
    // The BF- number and the FEED row reserve + insert in the SAME own
    // transaction (the number's atomic upsert-increment never crosses
    // transaction boundaries — the rolled-back import never strands a
    // number gap).
    const feed = await withTenant(tenantId, async () => {
      const acquired = await this.numbering.reserve({
        docType: "bank_feed_import",
        branchId: null,
        periodKey: null,
        format: BANK_FEED_NUMBER_FORMAT,
        prefix: "BF",
        year,
      });
      return store.insertFeed({
        importNo: acquired.number,
        source: input.source,
        cashAccountId: input.cashAccountId,
        periodStart,
        periodEnd,
        fileName: input.fileName,
        fileHash,
        format: input.adapterId ?? "aggregator.csv",
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        createdBy: input.actorId,
      });
    });
    // The import through the EXISTING service (never a new engine). A
    // failure marks the feed FAILED with the honest detail — the caller
    // sees the typed error AND the register keeps the honest record.
    try {
      const { statement } = await this.statements.import({
        cashAccountId: input.cashAccountId,
        fileName: input.fileName,
        contentBase64: input.contentBase64,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        adapterId: input.adapterId,
        mapping: input.mapping,
        actorId: input.actorId,
      });
      await store.markFeedImported({
        feedId: feed.id,
        statementId: statement.id,
        lineCount: statement.lineCount,
      });
      await this.audit.record({
        action: "integrations.bank_feed_imported",
        entityType: "bank_feed_imports",
        entityId: feed.id,
        actorId: input.actorId ?? undefined,
        after: {
          importNo: feed.importNo,
          source: feed.source,
          statementId: statement.id,
          lineCount: statement.lineCount,
          period: `${periodStart}..${periodEnd}`,
        },
      });
      return { feed: (await store.findFeedById(feed.id))!, idempotentReplay: false };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      // THE HONEST FAILURE RECORD: the outer UoW rolls back with the
      // failed import — the failure record rides its OWN transaction (the
      // nested withTenant commits independently, the 0168 register keeps
      // the honest FAILED row + its error detail).
      await withTenant(tenantId, async () => {
        await store.markFeedFailed(feed.id, detail);
        await this.audit.record({
          action: "integrations.bank_feed_failed",
          entityType: "bank_feed_imports",
          entityId: feed.id,
          actorId: input.actorId ?? undefined,
          after: { importNo: feed.importNo, source: feed.source, errorDetail: detail },
        });
      });
      throw error;
    }
  }

  async list(filter: {
    readonly cashAccountId?: string;
    readonly status?: string;
    readonly limit?: number;
  }): Promise<readonly BankFeedImportRow[]> {
    return store.listFeeds({
      cashAccountId: filter.cashAccountId,
      status: filter.status,
      limit: filter.limit ?? 200,
    });
  }

  async getFeed(id: string): Promise<BankFeedImportRow> {
    const feed = await store.findFeedById(id);
    if (feed === undefined) {
      throw new Error(`bank feed import ${id} not found (A7 parity)`);
    }
    return feed;
  }
}
