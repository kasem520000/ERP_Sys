import { Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { arOpenItemsAsOf } from "../../sales/infrastructure/sales.store";
import { apOpenItemsAsOf } from "../../purchasing/infrastructure/purchasing.store";
import {
  listCashAccountFaces,
  pendingMoneyByCurrency,
  postedBalancesByCurrency,
  type PendingCurrencyRow,
  type PostedCurrencyRow,
} from "../infrastructure/forecast.store";

/**
 * PHASE-053 (W-59 — T-02/D-11): THE DAILY CASH-POSITION SERVICE — the
 * per-account · per-currency drill-down over the posted + pending planes
 * plus the open items' face (the dashboard's own reads — the reports
 * contract `treasury.cash-position` is W-64's ALL-PIN-SITES increment):
 *
 * - THE POSTED PLANE: the append-only movements (INV-019) through the
 *   as-of date, per (cash account, currency) — the definite balances;
 * - THE PENDING PLANE: the in-flight money documents (DRAFT / SUBMITTED /
 *   APPROVED — never POSTED, never CANCELLED) per (account, currency,
 *   plane) with the value-date split (due by as-of vs upcoming);
 * - THE OPEN ITEMS' FACE: the AR/AP aging feeds' own reads at the as-of
 *   date (the same substrate the forecast assembly consumes — never a
 *   parallel computation path), per currency, base totals.
 *
 * Every money figure travels as a canonical decimal string (ADR-0009);
 * the base equivalents are the platform's own conversion — never a
 * fabricated rate.
 */

const AGING_LIMIT = 10_000;

export interface CurrencyPositionRow {
  readonly currencyCode: string;
  readonly balance: string;
  readonly baseBalance: string;
}

export interface PendingPlaneRow {
  readonly plane: "IN" | "OUT";
  readonly dueByAsOf: string;
  readonly baseDueByAsOf: string;
  readonly upcoming: string;
  readonly baseUpcoming: string;
  readonly countDueByAsOf: number;
  readonly countUpcoming: number;
}

export interface AccountPositionRow {
  readonly id: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly type: string;
  readonly currencyCode: string;
  readonly status: string;
  readonly postedByCurrency: readonly CurrencyPositionRow[];
  readonly postedBalance: string;
  readonly postedBase: string;
  readonly pendingIn: PendingPlaneRow | null;
  readonly pendingOut: PendingPlaneRow | null;
  readonly expectedBase: string;
}

export interface OpenItemsFaceRow {
  readonly currencyCode: string;
  readonly baseTotal: string;
  readonly itemCount: number;
}

export interface CashPositionSnapshot {
  readonly asOf: string;
  readonly baseCurrency: string;
  readonly accounts: readonly AccountPositionRow[];
  readonly openItems: {
    readonly arOpen: readonly OpenItemsFaceRow[];
    readonly apOpen: readonly OpenItemsFaceRow[];
  };
  readonly totals: {
    readonly postedBase: string;
    readonly pendingInBase: string;
    readonly pendingOutBase: string;
    readonly expectedBase: string;
    readonly upcomingInBase: string;
    readonly upcomingOutBase: string;
    readonly arOpenBase: string;
    readonly apOpenBase: string;
  };
}

@Injectable()
export class CashPositionService {
  /** The as-of drill-down: per account per currency the posted balance,
   * the pending planes, the expected position, and the open items' face. */
  async cashPosition(input: { asOf: string }): Promise<CashPositionSnapshot> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.asOf)) {
      // The controller's zod floor is the first gate; this stays the
      // service's own typed floor (never silently reinterprets a date).
      throw new Error(`asOf must be an ISO date (YYYY-MM-DD): ${input.asOf}`);
    }
    const base = await ownTenantBaseCurrency();
    const [faces, posted, pending, arItems, apItems] = await Promise.all([
      listCashAccountFaces(),
      postedBalancesByCurrency(input.asOf),
      pendingMoneyByCurrency(input.asOf),
      arOpenItemsAsOf({ asOf: input.asOf, openOnly: true, limit: AGING_LIMIT }),
      apOpenItemsAsOf({ asOf: input.asOf, openOnly: true, limit: AGING_LIMIT }),
    ]);

    const postedByAccount = new Map<string, PostedCurrencyRow[]>();
    for (const row of posted) {
      const list = postedByAccount.get(row.cashAccountId) ?? [];
      list.push(row);
      postedByAccount.set(row.cashAccountId, list);
    }
    const pendingByAccount = new Map<string, PendingCurrencyRow[]>();
    for (const row of pending) {
      const list = pendingByAccount.get(row.cashAccountId) ?? [];
      list.push(row);
      pendingByAccount.set(row.cashAccountId, list);
    }

    let totalsPosted = new Decimal("0.0000");
    let totalsPendingIn = new Decimal("0.0000");
    let totalsPendingOut = new Decimal("0.0000");
    let totalsUpcomingIn = new Decimal("0.0000");
    let totalsUpcomingOut = new Decimal("0.0000");

    const accounts: AccountPositionRow[] = faces.map((face) => {
      const postedRows = postedByAccount.get(face.id) ?? [];
      const pendingRows = pendingByAccount.get(face.id) ?? [];
      const accountPostedBase = postedRows.reduce(
        (sum, row) => sum.plus(new Decimal(row.baseBalance)),
        new Decimal("0.0000"),
      );
      totalsPosted = totalsPosted.plus(accountPostedBase);
      const pendingInRow = pendingRows.find((row) => row.plane === "IN") ?? null;
      const pendingOutRow = pendingRows.find((row) => row.plane === "OUT") ?? null;
      const pendingInBase = new Decimal(pendingInRow?.baseDueByAsOf ?? "0.0000");
      const pendingOutBase = new Decimal(pendingOutRow?.baseDueByAsOf ?? "0.0000");
      const upcomingInBase = new Decimal(pendingInRow?.baseUpcoming ?? "0.0000");
      const upcomingOutBase = new Decimal(pendingOutRow?.baseUpcoming ?? "0.0000");
      totalsPendingIn = totalsPendingIn.plus(pendingInBase);
      totalsPendingOut = totalsPendingOut.plus(pendingOutBase);
      totalsUpcomingIn = totalsUpcomingIn.plus(upcomingInBase);
      totalsUpcomingOut = totalsUpcomingOut.plus(upcomingOutBase);
      return {
        ...face,
        postedByCurrency: postedRows.map((row) => ({
          currencyCode: row.currencyCode,
          balance: row.balance,
          baseBalance: row.baseBalance,
        })),
        postedBalance: pickOwnCurrency(postedRows, face.currencyCode),
        postedBase: accountPostedBase.toFixed(4),
        pendingIn:
          pendingInRow === null
            ? null
            : {
                plane: "IN" as const,
                dueByAsOf: pendingInRow.dueByAsOf,
                baseDueByAsOf: pendingInRow.baseDueByAsOf,
                upcoming: pendingInRow.upcoming,
                baseUpcoming: pendingInRow.baseUpcoming,
                countDueByAsOf: pendingInRow.countDueByAsOf,
                countUpcoming: pendingInRow.countUpcoming,
              },
        pendingOut:
          pendingOutRow === null
            ? null
            : {
                plane: "OUT" as const,
                dueByAsOf: pendingOutRow.dueByAsOf,
                baseDueByAsOf: pendingOutRow.baseDueByAsOf,
                upcoming: pendingOutRow.upcoming,
                baseUpcoming: pendingOutRow.baseUpcoming,
                countDueByAsOf: pendingOutRow.countDueByAsOf,
                countUpcoming: pendingOutRow.countUpcoming,
              },
        expectedBase: accountPostedBase.plus(pendingInBase).minus(pendingOutBase).toFixed(4),
      };
    });

    const openItems = this.openItemsFace(arItems, apItems);
    const arOpenBase = openItems.arOpen.reduce(
      (sum, row) => sum.plus(new Decimal(row.baseTotal)),
      new Decimal("0.0000"),
    );
    const apOpenBase = openItems.apOpen.reduce(
      (sum, row) => sum.plus(new Decimal(row.baseTotal)),
      new Decimal("0.0000"),
    );
    return {
      asOf: input.asOf,
      baseCurrency: base,
      accounts,
      openItems,
      totals: {
        postedBase: totalsPosted.toFixed(4),
        pendingInBase: totalsPendingIn.toFixed(4),
        pendingOutBase: totalsPendingOut.toFixed(4),
        expectedBase: totalsPosted.plus(totalsPendingIn).minus(totalsPendingOut).toFixed(4),
        upcomingInBase: totalsUpcomingIn.toFixed(4),
        upcomingOutBase: totalsUpcomingOut.toFixed(4),
        arOpenBase: arOpenBase.toFixed(4),
        apOpenBase: apOpenBase.toFixed(4),
      },
    };
  }

  /** The per-currency face of the open items (the aging feeds' own rows
   * folded per currency; the base equivalents at the items' own rates). */
  private openItemsFace(
    arItems: readonly { currencyCode: string; outstanding: string; exchangeRate: string }[],
    apItems: readonly { currencyCode: string; outstanding: string; exchangeRate: string }[],
  ): { arOpen: OpenItemsFaceRow[]; apOpen: OpenItemsFaceRow[] } {
    return {
      arOpen: foldByCurrency(arItems),
      apOpen: foldByCurrency(apItems),
    };
  }
}

function foldByCurrency(
  items: readonly { currencyCode: string; outstanding: string; exchangeRate: string }[],
): OpenItemsFaceRow[] {
  const byCurrency = new Map<string, { base: Decimal; count: number }>();
  for (const item of items) {
    const entry = byCurrency.get(item.currencyCode) ?? { base: new Decimal("0.0000"), count: 0 };
    entry.base = entry.base.plus(new Decimal(item.outstanding).times(new Decimal(item.exchangeRate)));
    entry.count += 1;
    byCurrency.set(item.currencyCode, entry);
  }
  return [...byCurrency.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([currencyCode, entry]) => ({
      currencyCode,
      baseTotal: entry.base.toFixed(4),
      itemCount: entry.count,
    }));
}

function pickOwnCurrency(rows: readonly PostedCurrencyRow[], currencyCode: string): string {
  const own = rows.find((row) => row.currencyCode === currencyCode);
  return own?.balance ?? "0.0000";
}
