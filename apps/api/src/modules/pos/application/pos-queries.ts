import { sql, type SQL } from "drizzle-orm";

import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-016 T12 · the POS query surface consumed by the report contracts
 * (`pos.sales_by_terminal`, `pos.sales_by_hour`,
 * `treasury.shift_cash_reconciliation`): read-only derivations over
 * POSTED POS invoices + the shift record — the Z report's report-contract
 * twins. Every figure ties to journal lines through the invoice chain
 * (the same GL tie-out the sales reports assert).
 */

export interface PosByTerminalRow {
  terminalId: string;
  terminalCode: string;
  invoiceCount: number;
  totalNet: string;
  totalTax: string;
  totalGross: string;
}

export interface PosByHourRow {
  hour: string;
  invoiceCount: number;
  totalGross: string;
}

export interface ShiftCashRow {
  shiftId: string;
  shiftNo: string | null;
  terminalCode: string | null;
  status: string;
  openingAmount: string;
  capturedIn: string;
  capturedOut: string;
  expectedAmount: string | null;
  countedAmount: string | null;
  difference: string | null;
  posGross: string;
  posInvoiceCount: number;
}

/** PHASE-061 (W-195 — T-03): the per-day loyalty flows row (the
 * pos.loyalty-activity contract's own shape — points by kind + the
 * valuations the journals posted at). */
export interface LoyaltyActivityRow {
  date: string;
  enrollments: number;
  earnedPoints: number;
  redeemedPoints: number;
  expiredPoints: number;
  adjustedPoints: number;
  earnedValue: string;
  redeemedValue: string;
  expiredValue: string;
  adjustedValue: string;
}

/** PHASE-061 (W-197 — T-05): the outstanding card roll row (the
 * pos.gift-card-liability contract's own shape — the G-78 register side:
 * the ACTIVE cards' balances + the window's per-card flows). All money
 * figures render at the register's numeric(19,4) scale. */
export interface GiftCardLiabilityRow {
  id: string;
  code: string;
  name: string | null;
  nameAr: string | null;
  partnerId: string | null;
  partnerName: string | null;
  expiresOn: string | null;
  initialAmount: string;
  balance: string;
  loaded: string;
  redeemed: string;
  expired: string;
  topups: string;
}

function branchScopeFilter(ids: readonly string[] | null, column: SQL): SQL {
  if (ids === null || ids === undefined) {
    return sql`TRUE`;
  }
  if (ids.length === 0) {
    return sql`FALSE`;
  }
  return sql`${column} IN (${sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )})`;
}

export class PosQueriesService {
  /** Sales by terminal for a window (channel='POS', POSTED only). */
  async salesByTerminal(input: {
    fromDate: string;
    toDate: string;
    branchIds?: readonly string[] | null;
  }): Promise<PosByTerminalRow[]> {
    const tx = requireTenantContext().tx!;
    const rows = await tx.execute(sql`
      SELECT i.pos_terminal_id AS "terminalId", COALESCE(t.code, '—') AS "terminalCode",
             count(*)::int AS "invoiceCount",
             COALESCE(SUM(i.total_net), 0)::text AS "totalNet",
             COALESCE(SUM(i.total_tax), 0)::text AS "totalTax",
             COALESCE(SUM(i.total_gross), 0)::text AS "totalGross"
      FROM sales_invoices i
      LEFT JOIN pos_terminals t ON t.id = i.pos_terminal_id AND t.tenant_id = i.tenant_id
      WHERE i.channel = 'POS' AND i.status = 'POSTED'
        AND i.invoice_date BETWEEN ${input.fromDate} AND ${input.toDate}
        AND ${branchScopeFilter(input.branchIds ?? null, sql`i.branch_id`)}
      GROUP BY i.pos_terminal_id, t.code
      ORDER BY t.code NULLS LAST
    `);
    return rows.rows as unknown as PosByTerminalRow[];
  }

  /**
   * The GL tie-out (the report assertion input): the POS document side is
   * Σ total_gross of posted POS invoices; the GL side is Σ debits on the
   * settlement legs (till cash + CARD_RECEIVABLE) of the same postings.
   */
  async terminalTotalsGlTie(input: {
    fromDate: string;
    toDate: string;
  }): Promise<{ documentSide: string; glSide: string }> {
    const tx = requireTenantContext().tx!;
    const documentRows = await tx.execute(sql`
      SELECT COALESCE(SUM(i.total_gross), 0)::text AS total
      FROM sales_invoices i
      WHERE i.channel = 'POS' AND i.status = 'POSTED'
        AND i.invoice_date BETWEEN ${input.fromDate} AND ${input.toDate}
    `);
    const glRows = await tx.execute(sql`
      SELECT COALESCE(SUM(jl.amount), 0)::text AS total
      FROM journal_lines jl
      JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.tenant_id = jl.tenant_id
      WHERE je.source_type = 'sales_invoice' AND je.operation = 'post'
        AND je.status = 'POSTED'
        AND je.entry_date BETWEEN ${input.fromDate} AND ${input.toDate}
        AND jl.direction = 'DEBIT'
        AND EXISTS (
          SELECT 1 FROM sales_invoices i
          WHERE i.posted_journal_id = je.id AND i.channel = 'POS'
        )
    `);
    return {
      documentSide: String((documentRows.rows as unknown as { total: string }[])[0]?.total ?? "0"),
      glSide: String((glRows.rows as unknown as { total: string }[])[0]?.total ?? "0"),
    };
  }

  /** Sales by hour-of-day (created_at hour, server clock). */
  async salesByHour(input: {
    fromDate: string;
    toDate: string;
    branchIds?: readonly string[] | null;
  }): Promise<PosByHourRow[]> {
    const tx = requireTenantContext().tx!;
    const rows = await tx.execute(sql`
      SELECT to_char(i.created_at, 'HH24') AS hour,
             count(*)::int AS "invoiceCount",
             COALESCE(SUM(i.total_gross), 0)::text AS "totalGross"
      FROM sales_invoices i
      WHERE i.channel = 'POS' AND i.status = 'POSTED'
        AND i.invoice_date BETWEEN ${input.fromDate} AND ${input.toDate}
        AND ${branchScopeFilter(input.branchIds ?? null, sql`i.branch_id`)}
      GROUP BY hour ORDER BY hour
    `);
    return rows.rows as unknown as PosByHourRow[];
  }

  /** Shift cash reconciliation: every shift in the window joined with the
   * POS gross that flowed through its till (the Z report's tie-out twin —
   * the difference column is the BR-021 variance, never netted). */
  async shiftCashReconciliation(input: {
    fromDate: string;
    toDate: string;
  }): Promise<ShiftCashRow[]> {
    const tx = requireTenantContext().tx!;
    const rows = await tx.execute(sql`
      SELECT s.id AS "shiftId", s.shift_no AS "shiftNo", t.code AS "terminalCode",
             s.status,
             s.opening_amount::text AS "openingAmount",
             s.captured_in::text AS "capturedIn",
             s.captured_out::text AS "capturedOut",
             s.expected_amount::text AS "expectedAmount",
             s.counted_amount::text AS "countedAmount",
             s.difference::text AS difference,
             COALESCE(p.gross, 0)::text AS "posGross",
             COALESCE(p.cnt, 0)::int AS "posInvoiceCount"
      FROM cashier_shifts s
      LEFT JOIN pos_terminals t ON t.id = s.pos_terminal_id AND t.tenant_id = s.tenant_id
      LEFT JOIN (
        SELECT i.cash_account_id AS acct,
               SUM(i.total_gross) AS gross,
               count(*) AS cnt
        FROM sales_invoices i
        WHERE i.channel = 'POS' AND i.status = 'POSTED'
          AND i.invoice_date BETWEEN ${input.fromDate} AND ${input.toDate}
        GROUP BY i.cash_account_id
      ) p ON p.acct = s.cash_account_id
      WHERE s.opened_at::date BETWEEN ${input.fromDate} AND ${input.toDate}
      ORDER BY s.opened_at DESC
      LIMIT 200
    `);
    return rows.rows as unknown as ShiftCashRow[];
  }

  // -- PHASE-061 (W-195 — T-03): the loyalty-activity report reads
  // (the pos.loyalty-activity contract's own twin — the enrollment +
  // earn/redeem/expiry flows per day, and the G-77 per-account ledger tie
  // as the contract's block-on-fail assertion; the 0206 report-contract
  // law: the registers' own reads, zero parallel computation).

  /** The per-day loyalty flows over the window: enrollments (the
   * accounts' own enrollment days) FULL-JOINed with the ledger's per-kind
   * per-day folds (points + the valuations the journals posted at). */
  async loyaltyActivity(input: {
    fromDate: string;
    toDate: string;
  }): Promise<LoyaltyActivityRow[]> {
    const tx = requireTenantContext().tx!;
    const rows = await tx.execute(sql`
      WITH tx AS (
        SELECT l.created_at::date AS d, l.kind, l.points,
               COALESCE(l.valuation, 0) AS v
        FROM loyalty_transactions l
        WHERE l.created_at::date BETWEEN ${input.fromDate} AND ${input.toDate}
      ), enr AS (
        SELECT a.enrolled_at::date AS d, count(*)::int AS n
        FROM loyalty_accounts a
        WHERE a.enrolled_at::date BETWEEN ${input.fromDate} AND ${input.toDate}
        GROUP BY 1
      )
      SELECT COALESCE(tx.d, enr.d)::text AS "date",
             COALESCE(MAX(enr.n), 0) AS "enrollments",
             COALESCE(SUM(tx.points) FILTER (WHERE tx.kind = 'EARN'), 0)::int AS "earnedPoints",
             COALESCE(SUM(tx.points) FILTER (WHERE tx.kind = 'REDEEM'), 0)::int AS "redeemedPoints",
             COALESCE(SUM(tx.points) FILTER (WHERE tx.kind = 'EXPIRE'), 0)::int AS "expiredPoints",
             COALESCE(SUM(tx.points) FILTER (WHERE tx.kind = 'ADJUST'), 0)::int AS "adjustedPoints",
             COALESCE(SUM(tx.v) FILTER (WHERE tx.kind = 'EARN'), 0)::text AS "earnedValue",
             COALESCE(SUM(tx.v) FILTER (WHERE tx.kind = 'REDEEM'), 0)::text AS "redeemedValue",
             COALESCE(SUM(tx.v) FILTER (WHERE tx.kind = 'EXPIRE'), 0)::text AS "expiredValue",
             COALESCE(SUM(tx.v) FILTER (WHERE tx.kind = 'ADJUST'), 0)::text AS "adjustedValue"
      FROM tx FULL JOIN enr ON enr.d = tx.d
      GROUP BY COALESCE(tx.d, enr.d)
      ORDER BY COALESCE(tx.d, enr.d)
    `);
    return rows.rows as unknown as LoyaltyActivityRow[];
  }

  /**
   * THE G-77 PER-ACCOUNT LEDGER TIE (the report's block-on-fail
   * assertion input): the per-account fold (the ONE derivation — Σ EARN −
   * Σ REDEEM − Σ EXPIRE − Σ ADJUST) versus the LEDGER TAIL's own
   * balance_after stamp (the running evidence the writers append at every
   * row). The tie is ONLY meaningful because the two sides derive
   * independently — the fold from the per-kind sums, the stamp side from
   * the last row's running balance; any writer that ever stamped a row
   * wrong breaks the equality EXACTLY where it erred. `violations` is
   * per-account (the block-on-fail surfaces the count, never a silent
   * pass); accounts with zero rows fold 0 and tie trivially (excluded).
   */
  async loyaltyG77Tie(): Promise<{
    foldSide: number;
    stampSide: number;
    violations: number;
  }> {
    const tx = requireTenantContext().tx!;
    const rows = await tx.execute(sql`
      WITH folds AS (
        SELECT l.account_id AS "accountId",
               COALESCE(SUM(l.points) FILTER (WHERE l.kind = 'EARN'), 0)::int
                 - COALESCE(SUM(l.points) FILTER (WHERE l.kind = 'REDEEM'), 0)::int
                 - COALESCE(SUM(l.points) FILTER (WHERE l.kind = 'EXPIRE'), 0)::int
                 - COALESCE(SUM(l.points) FILTER (WHERE l.kind = 'ADJUST'), 0)::int AS outstanding
        FROM loyalty_transactions l
        GROUP BY l.account_id
      ), tails AS (
        SELECT DISTINCT ON (l.account_id) l.account_id AS "accountId", l.balance_after AS "balanceAfter"
        FROM loyalty_transactions l
        ORDER BY l.account_id, l.created_at DESC, l.id DESC
      )
      SELECT COALESCE(SUM(f.outstanding), 0)::int AS "foldSide",
             COALESCE(SUM(t."balanceAfter"), 0)::int AS "stampSide",
             COALESCE(count(*) FILTER (WHERE f.outstanding <> t."balanceAfter"), 0)::int AS violations
      FROM folds f
      JOIN tails t ON t."accountId" = f."accountId"
    `);
    const row = (rows.rows as unknown as { foldSide: number; stampSide: number; violations: number }[])[0];
    return { foldSide: row?.foldSide ?? 0, stampSide: row?.stampSide ?? 0, violations: row?.violations ?? 0 };
  }

  // -- PHASE-061 (W-197 — T-05): the gift-card-liability report reads
  // (the pos.gift-card-liability contract's own twin — the outstanding
  // balances roll + the G-78 GL-vs-register tie as the contract's
  // block-on-fail assertion; the 0206 report-contract law: the
  // registers' own reads, zero parallel computation).

  /** The outstanding card roll: every ACTIVE card with its balance (the
   * G-78 register side) + the window's per-card flows (the loaded /
   * redeemed / expired sums over the append-only ledger). */
  async giftCardLiabilityRoll(input: {
    fromDate: string;
    toDate: string;
  }): Promise<GiftCardLiabilityRow[]> {
    const tx = requireTenantContext().tx!;
    const rows = await tx.execute(sql`
      SELECT c.id, c.code, c.name, c.name_ar AS "nameAr",
             c.partner_id AS "partnerId", p.name AS "partnerName",
             c.expires_on::text AS "expiresOn",
             c.initial_amount::text AS "initialAmount",
             c.balance::text AS balance,
             COALESCE(f.loaded, 0)::numeric(19,4)::text AS loaded,
             COALESCE(f.redeemed, 0)::numeric(19,4)::text AS redeemed,
             COALESCE(f.expired, 0)::numeric(19,4)::text AS expired,
             COALESCE(f.topups, 0)::numeric(19,4)::text AS topups
      FROM gift_cards c
      LEFT JOIN partners p ON p.id = c.partner_id AND p.tenant_id = c.tenant_id
      LEFT JOIN (
        SELECT g.card_id AS card_id,
               COALESCE(SUM(g.amount) FILTER (WHERE g.kind = 'ISSUE'), 0) AS loaded,
               COALESCE(SUM(g.amount) FILTER (WHERE g.kind = 'TOP_UP'), 0) AS topups,
               COALESCE(SUM(g.amount) FILTER (WHERE g.kind = 'REDEEM'), 0) AS redeemed,
               COALESCE(SUM(g.amount) FILTER (WHERE g.kind = 'EXPIRE'), 0) AS expired
        FROM gift_card_transactions g
        WHERE g.created_at::date BETWEEN ${input.fromDate} AND ${input.toDate}
        GROUP BY g.card_id
      ) f ON f.card_id = c.id
      WHERE c.status = 'ACTIVE'
      ORDER BY c.expires_on ASC NULLS LAST, c.code ASC
      LIMIT 500
    `);
    return rows.rows as unknown as GiftCardLiabilityRow[];
  }

  /**
   * THE G-78 GL-VS-REGISTER TIE (the report's block-on-fail assertion
   * input): the GIFT_CARD_LIABILITY GL balance (Σ credits − Σ debits on
   * the purpose-mapped account — the fail-closed mapping the journals
   * post through) versus Σ the ACTIVE cards' outstanding balances (the
   * register's ONE derivation). The two sides derive INDEPENDENTLY —
   * the GL from every journal the plane ever posted, the register from
   * the card rows' balances — any writer that ever broke the tie
   * surfaces here EXACTLY where it erred.
   */
  async giftCardG78Tie(): Promise<{ glSide: string; registerSide: string; tied: boolean }> {
    const tx = requireTenantContext().tx!;
    const rows = await tx.execute(sql`
      SELECT
        (SELECT COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END), 0)::text
         FROM journal_lines l
         WHERE l.account_id = (SELECT ap.account_id FROM account_purposes ap
                                WHERE ap.purpose_key = 'GIFT_CARD_LIABILITY'
                                  AND ap.active_to IS NULL
                                LIMIT 1)) AS "glSide",
        (SELECT COALESCE(SUM(c.balance), 0)::text
         FROM gift_cards c
         WHERE c.status = 'ACTIVE') AS "registerSide"
    `);
    const row = (rows.rows as unknown as { glSide: string; registerSide: string }[])[0];
    return {
      glSide: row?.glSide ?? "0",
      registerSide: row?.registerSide ?? "0",
      tied: (row?.glSide ?? "0") === (row?.registerSide ?? "0"),
    };
  }
}
