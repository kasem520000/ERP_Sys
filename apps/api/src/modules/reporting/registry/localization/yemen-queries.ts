import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import {
  requireTenantContext,
  type TenantContext,
} from "../../../../infra/db/tenant-context";

/**
 * PHASE-063 (W-241 — T-11, D-09 + DF-05, dated 2026-12-15) · the Yemen
 * worksheet query surface for the TWO 063 report contracts
 * (registry/localization/): `localization.yemen-sales-tax` +
 * `localization.yemen-zakat-al-mal` — the registry query-service
 * convention (the 059 platform-ops / W-237 season-comparison pattern
 * verbatim): read-only over the ambient tenant transaction, composing
 * the tenant's OWN posted book VERBATIM (the DATA-SLOT law — zero
 * parallel computation), stateless, zero injected dependencies.
 *
 * THE D-09 LAW (binding, the master plan's own letter): ZERO rates and
 * ZERO thresholds live in this file — the query surface folds the
 * tenant's own posted bases (the sales-tax worksheet) and the tenant's
 * own as-of balances (the zakat al-mal worksheet) plus the tenant's own
 * registered jurisdiction row; every rate and every threshold is a
 * CALLER-SUPPLIED contract input, echoed in the output with the
 * REQUIRES_VERIFICATION label — never a default, never a fabricated
 * authority figure (the labels that make unverified rates impossible
 * to mistake for confirmed ones).
 *
 * THE DECIMAL LAW: every money figure renders from the SQL's own
 * numeric text (round(...,4) on each fold — the W-157 quota-band class:
 * never a JavaScript float on any axis).
 */

/**
 * One sales-tax base row: the tenant's own posted book folded by the
 * ACCOUNT's own type — REVENUE accounts fold to the net sales base
 * (credits − debits), EXPENSE accounts to the net purchases base
 * (debits − credits), all inside the SQL over POSTED entries within
 * the window. The caller supplies the rates; this row carries the
 * base only.
 */
export interface YemenSalesTaxBaseRow {
  /** "SALES" (a REVENUE account's net credit) or "PURCHASES" (an EXPENSE account's net debit). */
  readonly side: "SALES" | "PURCHASES";
  readonly accountId: string;
  readonly accountCode: string;
  readonly accountName: string;
  readonly accountNameAr: string | null;
  /** The posted net fold at the DB's own 4dp round (the account's own direction — sales: credit−debit, purchases: debit−credit). */
  readonly postedBase: string;
  /** The count of distinct POSTED entries touching the account within the window. */
  readonly entryCount: number;
}

/**
 * One zakat balance row: the tenant's own balance fold through the
 * as-of date — ASSET accounts fold to the debit-normal balance,
 * LIABILITY accounts to the credit-normal balance, all inside the SQL
 * over POSTED entries. The caller supplies the rate and the nisab;
 * this row carries the balance only.
 */
export interface YemenZakatBalanceRow {
  /** "ASSET" or "LIABILITY" (the account's own type — the two sides the base fold rides). */
  readonly side: "ASSET" | "LIABILITY";
  readonly accountId: string;
  readonly accountCode: string;
  readonly accountName: string;
  readonly accountNameAr: string | null;
  /** The as-of balance at the DB's own 4dp round (assets: debit−credit · liabilities: credit−debit). */
  readonly balance: string;
}

/**
 * The tenant's own jurisdiction row — the honest provenance the
 * worksheets render: the registered country + the base currency the
 * figures denominate in. The platform NEVER derives a rate or a rule
 * from this row; it is a label, never an authority.
 */
export interface YemenJurisdictionProvenance {
  readonly tenantName: string;
  readonly tenantNameAr: string | null;
  readonly countryCode: string | null;
  readonly baseCurrency: string;
}

@Injectable()
export class YemenWorksheetQueriesService {
  private requireTx(): NonNullable<TenantContext["tx"]> {
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("localization yemen-worksheet queries require an ambient tenant scope");
    }
    return context.tx;
  }

  /**
   * `localization.yemen-sales-tax` — the tenant's own posted book
   * within the window, folded per account by the account's own type
   * (the REVENUE net sales base · the EXPENSE net purchases base),
   * every figure computed inside the SQL — never a second pass in
   * JavaScript, never a stored parallel figure.
   */
  async salesTaxWorksheet(from: string, to: string): Promise<readonly YemenSalesTaxBaseRow[]> {
    const tx = this.requireTx();
    const rows = await tx.execute<Record<string, unknown>>(sql`
      SELECT
        CASE WHEN a.type = 'REVENUE' THEN 'SALES' ELSE 'PURCHASES' END AS "side",
        a.id AS "accountId",
        a.code AS "accountCode",
        a.name AS "accountName",
        a.name_ar AS "accountNameAr",
        round(
          CASE WHEN a.type = 'REVENUE'
            THEN sum(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END)
            ELSE sum(CASE WHEN l.direction = 'DEBIT' THEN l.base_amount ELSE -l.base_amount END)
          END, 4
        )::text AS "postedBase",
        count(DISTINCT e.id)::int AS "entryCount"
      FROM journal_lines l
      JOIN journal_entries e ON e.id = l.journal_entry_id AND e.tenant_id = l.tenant_id
      JOIN accounts a ON a.id = l.account_id AND a.tenant_id = l.tenant_id
      WHERE l.tenant_id = erp.current_tenant_id()
        AND a.type IN ('REVENUE', 'EXPENSE')
        AND e.status = 'POSTED'
        AND e.entry_date >= ${from}::date
        AND e.entry_date <= ${to}::date
      GROUP BY a.type, a.id, a.code, a.name, a.name_ar
      ORDER BY a.type, a.code
      LIMIT 500
    `);
    return rows.rows as unknown as readonly YemenSalesTaxBaseRow[];
  }

  /**
   * `localization.yemen-zakat-al-mal` — the tenant's own balance fold
   * through the as-of date: one row per ASSET/LIABILITY account with
   * the DB's own 4dp balance in the account's own normal direction
   * (assets debit-normal · liabilities credit-normal), computed
   * entirely inside the SQL over POSTED entries. The zakat base (the
   * assets Σ − the liabilities Σ) and every rate/threshold figure are
   * the CONTRACT's caller-supplied inputs — never here.
   */
  async zakatAlMalWorksheet(asOf: string): Promise<readonly YemenZakatBalanceRow[]> {
    const tx = this.requireTx();
    const rows = await tx.execute<Record<string, unknown>>(sql`
      SELECT
        CASE WHEN a.type = 'ASSET' THEN 'ASSET' ELSE 'LIABILITY' END AS "side",
        a.id AS "accountId",
        a.code AS "accountCode",
        a.name AS "accountName",
        a.name_ar AS "accountNameAr",
        round(
          sum(
            CASE
              WHEN (a.type = 'ASSET' AND l.direction = 'DEBIT')
                OR (a.type = 'LIABILITY' AND l.direction = 'CREDIT')
              THEN l.base_amount
              ELSE -l.base_amount
            END
          ), 4
        )::text AS "balance"
      FROM journal_lines l
      JOIN journal_entries e ON e.id = l.journal_entry_id AND e.tenant_id = l.tenant_id
      JOIN accounts a ON a.id = l.account_id AND a.tenant_id = l.tenant_id
      WHERE l.tenant_id = erp.current_tenant_id()
        AND a.type IN ('ASSET', 'LIABILITY')
        AND e.status = 'POSTED'
        AND e.entry_date <= ${asOf}::date
      GROUP BY a.type, a.id, a.code, a.name, a.name_ar
      ORDER BY a.type, a.code
      LIMIT 500
    `);
    return rows.rows as unknown as readonly YemenZakatBalanceRow[];
  }

  /**
   * The tenant's own jurisdiction row — the honest provenance both
   * worksheets render beside their figures: the registered country and
   * the base currency. A label, never an authority: no rate, no
   * threshold, and no rule is ever derived from it (D-09).
   */
  async jurisdictionProvenance(): Promise<YemenJurisdictionProvenance> {
    const tx = this.requireTx();
    const rows = await tx.execute<Record<string, unknown>>(sql`
      SELECT
        name AS "tenantName",
        name_ar AS "tenantNameAr",
        country_code AS "countryCode",
        base_currency AS "baseCurrency"
      FROM tenants
      WHERE id = erp.current_tenant_id()
      LIMIT 1
    `);
    const row = (rows.rows as unknown as YemenJurisdictionProvenance[])[0];
    if (row === undefined) {
      throw new Error("localization yemen-worksheet queries require the tenant's own jurisdiction row");
    }
    return row;
  }
}
