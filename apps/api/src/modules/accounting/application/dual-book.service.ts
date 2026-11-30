import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { listBooks, listZakatDifferences } from "../infrastructure/books.store";

/**
 * PHASE-053 (W-58 — item 17/R-02/D-14, the ruling (د)): THE DUAL-BOOK
 * SERVICE — the register surface + THE BOOK-RECONCILIATION REPORT:
 *
 * - THE BOOKS READ (the statement surfaces' book picker): the
 *   tenant's two rows (IFRS the default + ZAKAT the alternate — the
 *   0141 register; the provisioning hook materializes the future
 *   tenants' rows);
 * - THE BOOK-RECONCILIATION REPORT: every difference line between the
 *   two bases — the ZAKAT-tagged reconciling entries' lines with the
 *   per-account signed deltas (the aggregate difference lines). The
 *   Zakat-base RULES themselves are 054's own surface (the declaration
 *   worksheet definitions — the handoff recorded, never re-derived
 *   here): this report shows WHAT differs, 054 computes WHY.
 *
 * LEDGER-FREE BY DESIGN (the red line §6.3): the register records and
 * the report reads; the engine posts (the ZAKAT tag rides the manual
 * journal POST input — never auto-created).
 */
@Injectable()
export class DualBookService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The tenant's books (the picker's data source). */
  async listBooks() {
    return listBooks();
  }

  /**
   * THE BOOK-RECONCILIATION REPORT: the difference lines between the
   * two bases — the ZAKAT-tagged reconciling entries (the tenant's own
   * authored adjustments), windowed by entry date + the asOf cutoff,
   * with the per-account signed deltas aggregated.
   */
  async reconciliationReport(input: {
    fromDate: string;
    toDate: string;
    asOf?: string | null;
  }) {
    const differences = await listZakatDifferences({
      fromDate: input.fromDate,
      toDate: input.toDate,
      asOf: input.asOf ?? null,
    });
    // The per-account aggregate (the difference lines' own face — the
    // account-level deltas the report's summary carries).
    const byAccount = new Map<
      string,
      {
        accountId: string;
        accountCode: string;
        accountName: string;
        accountNameAr: string;
        delta: number;
      }
    >();
    for (const row of differences) {
      const entry = byAccount.get(row.accountId) ?? {
        accountId: row.accountId,
        accountCode: row.accountCode,
        accountName: row.accountName,
        accountNameAr: row.accountNameAr,
        delta: 0,
      };
      if (row.direction === "DEBIT") {
        entry.delta += Number(row.baseAmount);
      } else {
        entry.delta -= Number(row.baseAmount);
      }
      byAccount.set(row.accountId, entry);
    }
    const accountDeltas = [...byAccount.values()].map((entry) => ({
      accountId: entry.accountId,
      accountCode: entry.accountCode,
      accountName: entry.accountName,
      accountNameAr: entry.accountNameAr,
      delta: entry.delta.toFixed(4),
    }));
    // The audit's entity anchor: the ZAKAT book register row's own id
    // (a real uuid; the zero-uuid fallback only if the register is
    // somehow empty — the report still reads, the audit still lands).
    const zakatBook = (await listBooks()).find((book) => book.code === "ZAKAT");
    await this.audit.record({
      action: "accounting.book_reconciliation_read",
      entityType: "accounting_books",
      entityId: zakatBook?.id ?? "00000000-0000-4000-8000-000000000000",
      after: {
        window: `${input.fromDate}..${input.toDate}`,
        asOf: input.asOf ?? null,
        differenceLines: differences.length,
      },
    });
    return { window: input, differences, accountDeltas };
  }
}

// The books store's exports re-exported for the module boundary's
// single-face law (the canonical materialization lives at the
// provisioning site's import — books-canonical.ts).
export { materializeCanonicalBooks } from "../infrastructure/books-canonical";
export type { AccountingBookRow, BookDifferenceRow } from "../infrastructure/books.store";
