import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { StatementQueries } from "../../accounting/application/statement-queries";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import {
  EpsWeightedSharesInvalidError,
  EpsWindowInvalidError,
  ShareMovementInvalidError,
  ShareMovementNotFoundError,
} from "../domain/tax-errors";
import * as store from "../infrastructure/equity.store";

/**
 * PHASE-054 (W-74 — R-05/IAS 33, the v3.2/CR-50 addition): THE EPS
 * SERVICE — the basic earnings-per-share computation over the 0151
 * `equity_share_movements` register (the equity/share-register data —
 * tenant-entered with source evidence, the REQUIRES_VERIFICATION law:
 * the share data is tenant data, never a seed).
 *
 * - THE WEIGHTED AVERAGE (IAS 33 §20): the time-weighted outstanding
 *   count over the window — the opening balance (every movement dated
 *   before the window) stands until the first in-window movement; each
 *   in-window movement's resulting balance stands from its own date
 *   (inclusive — the consideration-received convention) to the next
 *   boundary; Σ(balance × days stood) / the window's own day count.
 *
 * - THE NET INCOME rides the statements' existing reads (D-13's own
 *   letter): the window's net income is the reporting engine's OWN
 *   income-statement figure — the standalone read goes through
 *   StatementQueries.incomeStatement (never a parallel computation);
 *   the income-statement contract passes its own netIncome figure into
 *   epsForStatement (the statement's own figure verbatim).
 *
 * - THE DILUTED LAYER is CLEANLY OMITTED on the delivered tree (the
 *   PHASE-067 instruments interface — the convertible/equity-instrument
 *   registers — consumed when present, omitted when not; `diluted:
 *   null` + the omission reason, never a guessed layer).
 *
 * - LEDGER-FREE BY DESIGN (the 0151 red-line note carried verbatim): the
 *   EPS is a statement computation, NEVER a posting; the register is
 *   evidence data.
 *
 * - R-06 (IAS 34 INTERIM REPORTING) is SHIPPED-BY-DESIGN and binds here
 *   for the record (the phase doc §2 item 14's own evidence, cited not
 *   re-derived): every statement renders over arbitrary `dateFrom`/
 *   `dateTo` ranges (apps/api/src/modules/reporting/application/contract.ts
 *   — the reporting params' own calendar fields) beside the
 *   `fiscal_periods` calendar — the interim EPS needs no new machinery.
 */

/** REAL ISO calendar dates (the round-trip calendar law — the W-72/W-73 precedent). */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function toUtc(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}

/** Whole days between two UTC-midnight epochs — EXACT integer arithmetic
 * (both operands are exact multiples of the day, so the quotient is an
 * integer and the IEEE-754 division is exact; the restricted floating
 * rounding never touches this fold — ADR-0009's money helpers own the
 * money side, the day side is exact by construction). */
function daysOf(fromEpoch: number, toEpoch: number): number {
  return (toEpoch - fromEpoch) / 86_400_000;
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return parsed.toISOString().slice(0, 10) === value;
}

export interface EpsWindow {
  dateFrom: string;
  dateTo: string;
}

export interface EpsResult {
  /** True when the register carries movements on/before the window's end — the EPS renders; false = cleanly omitted (never a zero-share guess). */
  computed: boolean;
  reason?: "SHARE_REGISTER_EMPTY" | "WEIGHTED_SHARES_NON_POSITIVE";
  dateFrom: string;
  dateTo: string;
  days: number;
  openingShares: string;
  weightedAverageShares: string;
  netIncome: string;
  basicEps: string;
  /** CLEANLY OMITTED on the delivered tree (the PHASE-067 instruments interface). */
  diluted: null;
  dilutedOmissionReason: string;
}

@Injectable()
export class EpsService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly statements: StatementQueries,
  ) {}

  // -- the share-movement register's write path (tenant-entered, source-evidenced) ----

  async recordMovement(
    actorId: string | null,
    input: {
      movementNo: string;
      movementDate: string;
      movementKind: "ISSUE" | "BUYBACK" | "CONVERSION" | "OTHER";
      quantity: string;
      consideration?: string | null;
      sourceRef: string;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<store.EquityShareMovementRow> {
    if (!isValidIsoDate(input.movementDate)) {
      throw new ShareMovementInvalidError(
        `movementDate ${input.movementDate} is not a real ISO calendar date (the round-trip calendar law)`,
        { field: "movementDate", value: input.movementDate },
      );
    }
    if (!/^[A-Za-z0-9_.:/-]{1,60}$/.test(input.movementNo)) {
      throw new ShareMovementInvalidError(
        "movementNo must match ^[A-Za-z0-9_.:/-]{1,60}$ (the 0151 ck_equity_share_movements_no_shape floor)",
        { field: "movementNo", value: input.movementNo },
      );
    }
    if (input.sourceRef.trim() === "" || input.sourceRef.length > 200) {
      throw new ShareMovementInvalidError(
        "sourceRef is required (1..200 — the register's legal evidence, the REQUIRES_VERIFICATION law: the share data is tenant data, never a seed)",
        { field: "sourceRef" },
      );
    }
    const quantity = new Decimal(input.quantity);
    // THE DIRECTION LAW (the 0151 ck_equity_share_movements_direction
    // floor's typed twin): the signed quantity rides the kind.
    const directionOk =
      (input.movementKind === "ISSUE" && quantity.gt(0)) ||
      (input.movementKind === "BUYBACK" && quantity.lt(0)) ||
      (["CONVERSION", "OTHER"].includes(input.movementKind) && !quantity.isZero());
    if (!directionOk) {
      throw new ShareMovementInvalidError(
        `the signed quantity ${input.quantity} contradicts the movement kind ${input.movementKind} (the direction law: +ISSUE −BUYBACK, CONVERSION/OTHER nonzero)`,
        { movementKind: input.movementKind, quantity: input.quantity },
      );
    }
    if (input.consideration !== undefined && input.consideration !== null) {
      const consideration = new Decimal(input.consideration);
      if (consideration.isNegative()) {
        throw new ShareMovementInvalidError(
          "the consideration is the movement's own monetary face — non-negative (the 0151 ck_equity_share_movements_consideration floor)",
          { consideration: input.consideration },
        );
      }
    }
    const base = await ownTenantBaseCurrency();
    const row = await store.insertMovement({
      movementNo: input.movementNo,
      movementDate: input.movementDate,
      movementKind: input.movementKind,
      quantity: quantity.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      consideration: input.consideration ?? null,
      currencyCode: base,
      sourceRef: input.sourceRef.trim(),
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "tax.share_movement_recorded",
      entityType: "equity_share_movement",
      entityId: row.id,
      actorId: actorId ?? undefined,
      after: {
        movementNo: row.movementNo,
        movementDate: row.movementDate,
        movementKind: row.movementKind,
        quantity: row.quantity,
        sourceRef: row.sourceRef,
      },
    });
    return row;
  }

  async getMovement(id: string): Promise<store.EquityShareMovementRow> {
    const row = await store.findMovementById(id);
    if (row === undefined) {
      throw new ShareMovementNotFoundError(id);
    }
    return row;
  }

  async listMovements(filter?: {
    fromDate?: string;
    toDate?: string;
  }): Promise<store.EquityShareMovementRow[]> {
    return store.listMovements(filter);
  }

  // -- the EPS computation (the statement fold — ledger-free by design) -----------------

  /** The window's own shape floor (REAL ISO calendar dates, from ≤ to). */
  private requireValidWindow(window: EpsWindow): void {
    if (!isValidIsoDate(window.dateFrom) || !isValidIsoDate(window.dateTo)) {
      throw new EpsWindowInvalidError(
        `the EPS window ${window.dateFrom}..${window.dateTo} carries a non-calendar date (the round-trip calendar law)`,
        { dateFrom: window.dateFrom, dateTo: window.dateTo },
      );
    }
    if (toUtc(window.dateFrom) > toUtc(window.dateTo)) {
      throw new EpsWindowInvalidError(
        `the EPS window is inverted (${window.dateFrom} > ${window.dateTo})`,
        { dateFrom: window.dateFrom, dateTo: window.dateTo },
      );
    }
  }

  /**
   * THE WEIGHTED-AVERAGE FOLD (IAS 33 §20 — the pure staircase): the
   * register's own read (every movement ≤ dateTo, ordered) → the opening
   * balance (the running balance just before the window — the last
   * pre-window movement's) + the in-window staircase. Each boundary
   * date's balance is the net running balance after ALL of that date's
   * movements; a boundary's balance stands from its own date (inclusive)
   * to the next boundary (exclusive); the opening stands from dateFrom
   * until the first in-window boundary.
   */
  private weightedAverageShares(
    movements: readonly store.EquityShareMovementRow[],
    window: EpsWindow,
  ): { opening: string; weighted: string; days: number } {
    const from = toUtc(window.dateFrom);
    const to = toUtc(window.dateTo);
    const days = daysOf(from, to) + 1; // inclusive day count
    let running = new Decimal(0);
    let openingBalance = new Decimal(0);
    const boundaries: Array<{ at: number; balance: Decimal }> = [];
    for (const movement of movements) {
      const at = toUtc(movement.movementDate);
      running = running.plus(new Decimal(movement.quantity));
      if (at >= from && at <= to) {
        const last = boundaries[boundaries.length - 1];
        if (last !== undefined && last.at === at) {
          last.balance = running;
        } else {
          boundaries.push({ at, balance: running });
        }
      } else if (at < from) {
        openingBalance = running; // the running balance just before the window
      }
    }
    // THE PURE STAIRCASE FOLD: Σ(balance × days stood) over the window.
    let weightedSum = new Decimal(0);
    let cursor = from;
    let balance = openingBalance;
    for (const boundary of boundaries) {
      if (boundary.at > cursor) {
        weightedSum = weightedSum.plus(balance.times(daysOf(cursor, boundary.at)));
      }
      balance = boundary.balance;
      cursor = boundary.at;
    }
    weightedSum = weightedSum.plus(balance.times(daysOf(cursor, to) + 1));
    const weighted = weightedSum.div(days).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    return {
      opening: openingBalance.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      weighted: weighted.toFixed(4),
      days,
    };
  }

  /**
   * THE EPS READ (the standalone surface): the weighted-average shares
   * from the register + the window's net income from the statements' own
   * read (StatementQueries.incomeStatement — the reporting engine's own
   * figure, never a parallel computation). An empty register (no
   * movements on/before dateTo) is CLEANLY OMITTED (computed: false —
   * never a zero-share guess); a non-positive weighted average refuses
   * typed.
   */
  async eps(window: EpsWindow): Promise<EpsResult> {
    this.requireValidWindow(window);
    const movements = await store.listMovementsUpTo(window.dateTo);
    if (movements.length === 0) {
      return {
        computed: false,
        reason: "SHARE_REGISTER_EMPTY",
        dateFrom: window.dateFrom,
        dateTo: window.dateTo,
        days: 0,
        openingShares: "0.0000",
        weightedAverageShares: "0.0000",
        netIncome: "0.0000",
        basicEps: "0.0000",
        diluted: null,
        dilutedOmissionReason:
          "CLEANLY OMITTED — the PHASE-067 instruments interface (the convertible/equity-instrument registers) is not shipped; the diluted layer computes when present, never a guess",
      };
    }
    const { weighted } = this.weightedAverageShares(movements, window);
    const weightedAverageShares = new Decimal(weighted);
    if (weightedAverageShares.lte(0)) {
      throw new EpsWeightedSharesInvalidError({
        dateFrom: window.dateFrom,
        dateTo: window.dateTo,
        weightedAverageShares: weighted,
      });
    }
    // THE NET INCOME — the statements' own read (the reporting engine's
    // own window figure; fiscalYearStart rides the window start — the
    // window's own net never reads the YTD column).
    const is = await this.statements.incomeStatement({
      fromDate: window.dateFrom,
      toDate: window.dateTo,
      asOf: null,
      fiscalYearStart: window.dateFrom,
    });
    return this.epsForStatement(window, is.totals.netIncome, movements);
  }

  /**
   * THE STATEMENT'S OWN FOLD (the income-statement contract's call): the
   * EPS over the statement's OWN net-income figure (verbatim, zero
   * recomputation) + the register's weighted average — the render the
   * statement's EPS lines carry (IAS 33's presentation: the basic figure
   * + the diluted figure when the layer exists, the note when omitted).
   */
  async epsForStatement(
    window: EpsWindow,
    netIncome: string,
    movements?: readonly store.EquityShareMovementRow[],
  ): Promise<EpsResult> {
    this.requireValidWindow(window);
    const rows = movements ?? (await store.listMovementsUpTo(window.dateTo));
    if (rows.length === 0) {
      return {
        computed: false,
        reason: "SHARE_REGISTER_EMPTY",
        dateFrom: window.dateFrom,
        dateTo: window.dateTo,
        days: 0,
        openingShares: "0.0000",
        weightedAverageShares: "0.0000",
        netIncome,
        basicEps: "0.0000",
        diluted: null,
        dilutedOmissionReason:
          "CLEANLY OMITTED — the PHASE-067 instruments interface (the convertible/equity-instrument registers) is not shipped; the diluted layer computes when present, never a guess",
      };
    }
    const { opening, weighted, days } = this.weightedAverageShares(rows, window);
    const weightedAverageShares = new Decimal(weighted);
    if (weightedAverageShares.lte(0)) {
      // THE STATEMENT'S OWN OMISSION (IAS 33's own treatment — a
      // non-positive weighted average is not a per-share figure): the
      // statement renders the omission NOTE with the register's own
      // figures (an honest disclosure, never a failed statement — the
      // standalone `eps` read keeps the typed refusal floor).
      return {
        computed: false,
        reason: "WEIGHTED_SHARES_NON_POSITIVE",
        dateFrom: window.dateFrom,
        dateTo: window.dateTo,
        days,
        openingShares: opening,
        weightedAverageShares: weighted,
        netIncome,
        basicEps: "0.0000",
        diluted: null,
        dilutedOmissionReason:
          "CLEANLY OMITTED — the PHASE-067 instruments interface (the convertible/equity-instrument registers) is not shipped; the diluted layer computes when present, never a guess",
      };
    }
    const income = new Decimal(netIncome);
    const basicEps = income
      .div(weightedAverageShares)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    return {
      computed: true,
      dateFrom: window.dateFrom,
      dateTo: window.dateTo,
      days,
      openingShares: opening,
      weightedAverageShares: weighted,
      netIncome,
      basicEps,
      diluted: null,
      dilutedOmissionReason:
        "CLEANLY OMITTED — the PHASE-067 instruments interface (the convertible/equity-instrument registers) is not shipped; the diluted layer computes when present, never a guess",
    };
  }
}
