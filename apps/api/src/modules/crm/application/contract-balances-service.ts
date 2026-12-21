import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";
import { generateUuidV7 } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
// PHASE-068 (W-328 — T-10, CR-44): the W-322 recognition surfaces —
// consumed read-only, never re-implemented. `reconcileProgressCertificate`
// is THE D-15 048 INTERFACE CONTRACT's own hook (the output-method
// consistency, L2-15 — the derivation HONORS it when a certificate
// exists; it never waits for it).
import {
  reconcileProgressCertificate,
  type RecognitionProgressCertificate,
} from "../../accounting/application/revenue-recognition-service";
import { sumExact } from "../../accounting/domain/allocation/allocation-grid";
import {
  asOfPeriodKey,
  classifyContractBalance,
  contractBalanceIsoDateFloor,
  foldRpoDisclosure,
  type RpoContractDisclosure,
  type RpoScheduleSlice,
} from "../domain/contract-balances/contract-balance-derivation";
import {
  ContractBalanceInputInvalidError,
  ContractBalanceNotFoundError,
} from "../domain/contract-balances/contract-balance-errors";
import * as store from "../infrastructure/contract-balances.store";

/**
 * PHASE-068 (W-328 — T-10, CR-44) · **THE IFRS-15 CONTRACT-BALANCE
 * DERIVATION ENGINE** (the master plan's W-328 row: «the
 * recognized-vs-billed derivation [the contract asset recognized >
 * billed · the contract liability billed > recognized over the
 * schedules, with the computation stamps] + the RPO disclosure
 * [transaction price allocated to unsatisfied obligations with
 * expected timing] + the 048 interface contract documented [D-15]»; the
 * phase doc §2.8's L2-14/L2-17 family — §6.8's own acceptance: «the
 * derivation produces the asset/liability register and the RPO
 * disclosure; the 048 interface contract documented and honored when
 * progress fixtures exist»).
 *
 * THE DERIVATION (per tenant + as-of, per contract — a BOUNDED
 * computation, the bounded-runs law):
 * - **recognized** = Σ the contract's obligation schedules' POSTED
 *   slices through the as-of period — the W-322 REVENUE_RECOGNITION
 *   grids (the obligation model) + the W-321 DEFERRED_REVENUE release
 *   grids on the contract's POSTED invoice lines (the L2-17 liability
 *   class's DIRECT SUBSTRATE: a deferred invoice's released slices are
 *   its recognitions, its pending tail its outstanding liability);
 * - **billed** = Σ the contract's POSTED invoices' net through the
 *   as-of date (the crm cluster's own billed reality — the invoicing
 *   chain CONSUMED read-only, never re-derived here);
 * - **the classification** (the pure domain): CONTRACT_ASSET when
 *   recognized > billed (L2-14 — satisfied-but-unbilled, the right to
 *   consideration) · CONTRACT_LIABILITY when billed > recognized
 *   (L2-17 — billed-but-unsatisfied, the obligation to perform) · the
 *   zero case (recognized = billed) stamps NOTHING (the nil position is
 *   disclosed by its absence, never a fabricated classification — the
 *   run's summary carries the zero contracts honestly).
 *
 * THE COMPUTATION STAMPS ARE APPEND-ONLY (D-03 — the 0269 §2 grants
 * law): a NEW stamped row per run; a re-computation for the same
 * (contract, as-of) appends a FRESH stamp (never an edit — the
 * register IS the history, the audit walks it as_of-ordered); the
 * reads are idempotent per (contract, as-of): the LATEST stamp
 * deterministically wins (computed_at DESC, id DESC), the history stays
 * auditable behind it. THE BOUND: the run processes at most 500
 * contracts (the deterministic scan order) with the full universe count
 * disclosed — the board never under-reports the ledger it summarizes.
 *
 * THE 048 INTERFACE CONTRACT (D-15, parallel-safe, never a blocker):
 * when progress-certificate fixtures exist the caller feeds them to the
 * run (one per contract/obligation schedule); the recognized side HONORS
 * the certificate's measured progress through the W-322 exported hook —
 * `reconcileProgressCertificate` reconciles the certificate's implied
 * recognition (price × measuredProgress, 4dp HALF_UP) against the
 * schedule's own recognized-to-date (Σ its posted slices through the
 * certificate's period): a TIE renders the honored certificate into the
 * stamp's computation jsonb (the output-method consistency — L2-15's
 * alignment rule from the 048 side); a DISAGREEMENT is the typed
 * PROGRESS_CERTIFICATE_MISMATCH refusal naming BOTH figures and the run
 * refuses fail-closed (zero stamps — the derivation never fabricates a
 * tie, never auto-adjusts the schedule).
 */

/** One honored 048 certificate's reconciled view (the stamp's
 * computation jsonb carries it — the output-method consistency). */
export interface HonoredCertificate {
  contractId: string;
  obligationScheduleId: string;
  periodKey: string;
  measuredProgress: string;
  impliedRecognized: string;
  recognizedToDate: string;
}

/** One stamped position (the run's own result shape). */
export interface StampedBalance {
  stamp: store.ContractBalanceRow;
  contractNo: string | null;
  contractTitle: string;
}

/** The derivation run's summary (the bounded + honest disclosure). */
export interface ContractBalanceRunSummary {
  runId: string;
  asOf: string;
  periodKey: string;
  /** The full in-universe contract count (the board never under-reports
   * the ledger it summarizes — the bounded register law). */
  universeCount: number;
  processedCount: number;
  stampedCount: number;
  /** The zero-position contracts (recognized = billed — the nil position
   * stamps NOTHING; disclosed honestly, never a fabricated row). */
  zeroPositionContractIds: readonly string[];
  /** The mixed-currency contracts skipped typed (a foreign-currency
   * invoice never silently rides the fold — no guessed conversions, the
   * no-fabricated-rates law). */
  skippedCurrencyMix: readonly { contractId: string; detail: string }[];
  stamped: readonly StampedBalance[];
  certificatesHonored: readonly HonoredCertificate[];
  /** The bounded-run disclosure: the ceiling was hit (the universe
   * exceeds the processed set — narrow with contractId or re-run). */
  bounded: boolean;
}

/** The run's disclosed contract ceiling (the bounded-runs law). */
export const RUN_CONTRACT_CEILING = 500;

/** One contract's assembled derivation fold (the run's intermediate). */
interface ContractFold {
  contractId: string;
  contractNo: string | null;
  contractTitle: string;
  contractCurrency: string;
  /** The obligation schedules' own currencies (the fold currency — all
   * must agree, else the typed skip). */
  scheduleCurrencies: Set<string>;
  /** scheduleId → its slices (the run's own grouping). */
  schedules: Map<string, store.ContractObligationSliceRow[]>;
  recognitionScheduleIds: string[];
  deferredScheduleIds: string[];
}

/** One certificate input on the run wire (the W-322 interface's own
 * shape — consumed, never re-defined). */
export type CertificateInput = RecognitionProgressCertificate;

/** The monthly period key shape (the certificate's own floor). */
const PERIOD_KEY_SHAPE = /^\d{4}-(0[1-9]|1[0-2])$/;

@Injectable()
export class ContractBalancesService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /**
   * **THE DERIVATION RUN** — the bounded per-tenant computation: scan
   * the obligation schedules + the billed invoices, fold per contract,
   * honor the 048 certificates (the typed refusal on a mismatch —
   * fail-closed, zero stamps), stamp the register APPEND-ONLY, audit
   * the run. The codes mint `CB-{asOf compact}-{ordinal}` from the
   * register's own stamp count (a concurrent run's collision is the
   * typed code conflict — never a silently dropped stamp).
   */
  async run(
    actorId: string | null,
    input: { asOf: string; certificates?: readonly CertificateInput[] },
  ): Promise<ContractBalanceRunSummary> {
    const asOf = contractBalanceIsoDateFloor(input.asOf, "asOf");
    const periodKey = asOfPeriodKey(asOf);
    const certificates = input.certificates ?? [];
    for (const certificate of certificates) {
      if (typeof certificate.periodKey !== "string" || !PERIOD_KEY_SHAPE.test(certificate.periodKey)) {
        throw new ContractBalanceInputInvalidError(
          `the certificate's period must be a monthly period key (YYYY-MM) — received ${String(certificate.periodKey)}`,
          { periodKey: String(certificate.periodKey) },
        );
      }
    }

    // -- the scans (read-only: the W-322 surfaces + the crm billed fold) --
    const recognition = await store.listRecognitionSlices();
    const deferred = await store.listDeferredSlices();
    const billed = await store.listBilledByContract(asOf);
    const billedBy = new Map(billed.map((row) => [row.contractId, row]));

    // -- the per-contract assembly (the universe) --
    const universe = new Map<string, ContractFold>();
    for (const slice of recognition.concat(deferred)) {
      let fold = universe.get(slice.contractId);
      if (fold === undefined) {
        fold = {
          contractId: slice.contractId,
          contractNo: slice.contractNo,
          contractTitle: slice.contractTitle,
          contractCurrency: slice.contractCurrency,
          scheduleCurrencies: new Set(),
          schedules: new Map(),
          recognitionScheduleIds: [],
          deferredScheduleIds: [],
        };
        universe.set(slice.contractId, fold);
      }
      if (!fold.schedules.has(slice.scheduleId)) {
        fold.schedules.set(slice.scheduleId, []);
        if (slice.scheduleKind === "DEFERRED_REVENUE") {
          fold.deferredScheduleIds.push(slice.scheduleId);
        } else {
          fold.recognitionScheduleIds.push(slice.scheduleId);
        }
      }
      fold.scheduleCurrencies.add(slice.currencyCode);
      fold.schedules.get(slice.scheduleId)!.push(slice);
    }

    // -- the 048 certificates FIRST (fail-closed: a mismatch refuses the
    //    whole run before ANY stamp — the derivation never fabricates a
    //    tie, zero residue) --
    const honored: HonoredCertificate[] = [];
    for (const certificate of certificates) {
      const fold = universe.get(certificate.contractId);
      const scheduleSlices = fold?.schedules.get(certificate.obligationScheduleId);
      if (fold === undefined || scheduleSlices === undefined || scheduleSlices.length === 0) {
        throw new ContractBalanceInputInvalidError(
          `the certificate's contract ${certificate.contractId} / obligation schedule ${certificate.obligationScheduleId} is not in this tenant's derivation universe (the contract carries no such obligation schedule)`,
          {
            contractId: certificate.contractId,
            obligationScheduleId: certificate.obligationScheduleId,
          },
        );
      }
      const head = scheduleSlices[0]!;
      // THE HONORED PATH — the W-322 exported hook computes the tie (a
      // disagreement throws the typed PROGRESS_CERTIFICATE_MISMATCH).
      const tie = reconcileProgressCertificate({
        certificate,
        schedule: {
          id: head.scheduleId,
          sourceDocId: head.contractId,
          amount: sumExact(scheduleSlices.map((slice) => slice.sliceAmount ?? "0")),
        },
        lines: scheduleSlices.map((slice) => ({
          periodKey: slice.periodKey ?? "",
          amount: slice.sliceAmount,
          status: slice.sliceStatus ?? "PENDING",
        })),
      });
      honored.push({
        contractId: certificate.contractId,
        obligationScheduleId: certificate.obligationScheduleId,
        periodKey: tie.periodKey,
        measuredProgress: tie.measuredProgress,
        impliedRecognized: tie.impliedRecognized,
        recognizedToDate: tie.recognizedToDate,
      });
    }

    // -- the fold + the stamps (bounded, the honest skip board) --
    const zeroPositionContractIds: string[] = [];
    const skippedCurrencyMix: { contractId: string; detail: string }[] = [];
    const stamped: StampedBalance[] = [];
    // THE CODE ORDINAL BASE — the register's own stamp count under the
    // ambient transaction (computed once; the run's own stamps increment
    // locally — a concurrent run's collision is the typed code conflict).
    const ordinalBase = await store.countBalanceStamps();
    for (const contractId of [...universe.keys()].sort()) {
      if (stamped.length >= RUN_CONTRACT_CEILING) break;
      const fold = universe.get(contractId)!;

      // The recognized side — Σ the posted slices through the as-of
      // period, over BOTH obligation-schedule kinds (the W-322
      // recognition grids + the W-321 deferred release grids).
      let recognitionPosted = "0.0000";
      let deferredReleased = "0.0000";
      const postedBySchedule: Record<string, string> = {};
      for (const [scheduleId, scheduleSlices] of fold.schedules) {
        const posted = sumExact(
          scheduleSlices
            .filter(
              (slice) =>
                slice.sliceStatus !== null &&
                slice.sliceStatus !== "PENDING" &&
                slice.periodKey !== null &&
                slice.periodKey <= periodKey,
            )
            .map((slice) => slice.sliceAmount ?? "0"),
        );
        postedBySchedule[scheduleId] = posted;
        if (scheduleSlices[0]?.scheduleKind === "DEFERRED_REVENUE") {
          deferredReleased = sumExact([deferredReleased, posted]);
        } else {
          recognitionPosted = sumExact([recognitionPosted, posted]);
        }
      }
      const recognized = sumExact([recognitionPosted, deferredReleased]);

      // The billed side — the crm cluster's own fold, consumed read-only.
      const billedRow = billedBy.get(contractId);
      const billedTotal = billedRow?.billedTotal ?? "0.0000";

      // The currency honesty — a mixed fold is the typed skip, never a
      // guessed conversion (the no-fabricated-rates law).
      const foldCurrency =
        fold.scheduleCurrencies.size === 1 ? [...fold.scheduleCurrencies][0]! : null;
      if (
        foldCurrency === null ||
        (billedRow !== undefined &&
          (billedRow.currencyCount > 1 || billedRow.currencyCode !== foldCurrency))
      ) {
        skippedCurrencyMix.push({
          contractId,
          detail:
            foldCurrency === null
              ? `the contract's obligation schedules carry ${String(fold.scheduleCurrencies.size)} currencies — a mixed fold never lands`
              : `the contract's billed invoices carry ${billedRow!.currencyCode ?? "?"} (×${String(billedRow!.currencyCount)}) — the fold is ${foldCurrency}, and a conversion is never guessed`,
        });
        continue;
      }

      // THE CLASSIFICATION — the pure domain (asset / liability / the
      // honest zero that stamps NOTHING).
      const classified = classifyContractBalance({ recognized, billed: billedTotal });
      if (classified === null) {
        zeroPositionContractIds.push(contractId);
        continue;
      }

      // The obligation link — the contract's single obligation schedule
      // when exactly one governs (the common case); the aggregate NULL
      // when several (the per-schedule breakdown rides the computation
      // jsonb — the register's own audit trail).
      const obligationScheduleId =
        fold.schedules.size === 1 ? [...fold.schedules.keys()][0]! : null;

      const code = `CB-${asOf.replaceAll("-", "")}-${String(ordinalBase + stamped.length + 1).padStart(4, "0")}`;
      const stamp = await store.insertBalanceStamp({
        code,
        contractId,
        obligationScheduleId,
        balanceKind: classified.balanceKind,
        asOf,
        periodKey,
        recognizedAmount: recognized,
        billedAmount: billedTotal,
        balanceAmount: classified.balanceAmount,
        currencyCode: foldCurrency,
        computation: {
          recognitionPosted,
          deferredReleased,
          recognitionScheduleIds: fold.recognitionScheduleIds,
          deferredScheduleIds: fold.deferredScheduleIds,
          billedInvoices: billedRow?.invoiceCount ?? 0,
          postedBySchedule,
          certificates: honored.filter((row) => row.contractId === contractId),
        },
        actorId,
      });
      stamped.push({
        stamp,
        contractNo: fold.contractNo,
        contractTitle: fold.contractTitle,
      });
    }

    const summary: ContractBalanceRunSummary = {
      runId: generateUuidV7(),
      asOf,
      periodKey,
      universeCount: universe.size,
      processedCount: stamped.length + zeroPositionContractIds.length + skippedCurrencyMix.length,
      stampedCount: stamped.length,
      zeroPositionContractIds,
      skippedCurrencyMix,
      stamped,
      certificatesHonored: honored,
      bounded: stamped.length >= RUN_CONTRACT_CEILING,
    };
    await this.audit.record({
      action: "accounting.contract_balances_derived",
      entityType: "contract_balances_run",
      entityId: summary.runId,
      actorId: actorId ?? undefined,
      after: {
        asOf,
        periodKey,
        universeCount: summary.universeCount,
        stampedCount: summary.stampedCount,
        zeroPositionCount: zeroPositionContractIds.length,
        skippedCurrencyMixCount: skippedCurrencyMix.length,
        certificatesHonoredCount: honored.length,
        stamped: stamped.map((row) => ({
          stampId: row.stamp.id,
          code: row.stamp.code,
          contractId: row.stamp.contractId,
          balanceKind: row.stamp.balanceKind,
          balanceAmount: row.stamp.balanceAmount,
        })),
      },
    });
    return summary;
  }

  /**
   * **THE BALANCE REGISTER BOARD** — the latest stamp per contract (at
   * the requested as-of, else the latest computed), the filters riding
   * the register's own vocabulary. The read is idempotent per
   * (contract, as-of): the latest stamp deterministically wins.
   */
  async board(filter: {
    asOf?: string;
    contractId?: string;
    balanceKind?: string;
    limit?: number;
  }): Promise<readonly store.ContractBalanceBoardRow[]> {
    const asOf =
      filter.asOf === undefined || filter.asOf === ""
        ? undefined
        : contractBalanceIsoDateFloor(filter.asOf, "asOf");
    const limit = Math.min(Math.max(filter.limit ?? 200, 1), 500);
    return store.listBalanceBoard({
      ...(asOf === undefined ? {} : { asOf }),
      ...(filter.contractId === undefined || filter.contractId === ""
        ? {}
        : { contractId: filter.contractId }),
      ...(filter.balanceKind === undefined || filter.balanceKind === ""
        ? {}
        : { balanceKind: filter.balanceKind }),
      limit,
    });
  }

  /**
   * **THE DERIVATION HISTORY WALK** — one contract's stamps, as_of and
   * computed_at ordered (the register IS the audit; a contract with no
   * stamps is the honest A7-shaped not-found — unknown and foreign ids
   * render identically).
   */
  async history(contractId: string): Promise<readonly store.ContractBalanceRow[]> {
    const rows = await store.listContractBalanceHistory(contractId);
    if (rows.length === 0) {
      throw new ContractBalanceNotFoundError(contractId);
    }
    return rows;
  }

  /**
   * **THE RPO DISCLOSURE READ** — the transaction price allocated to
   * UNSATISFIED obligations with the expected timing (the live
   * remaining grid — the sales.rpo-disclosure report contract's + the
   * W-330 web board's own data plane): per contract, over its obligation
   * schedules' PENDING slices (the weighted rules' named obligations,
   * the ratably window's remaining ladder, the deferred release grids'
   * own outstanding tails — the L2-17 substrate's own timing face).
   */
  async rpo(filter: {
    contractId?: string;
    limit?: number;
  }): Promise<{
    contracts: readonly (RpoContractDisclosure & {
      contractNo: string | null;
      contractTitle: string;
    })[];
    totals: { rpoTotal: string; contractsCount: number };
  }> {
    const limit = Math.min(Math.max(filter.limit ?? 200, 1), 500);
    const recognition = await store.listRecognitionSlices();
    const deferred = await store.listDeferredSlices();
    const all = recognition.concat(deferred);
    const briefs = new Map(
      all.map((slice) => [
        slice.contractId,
        { contractNo: slice.contractNo, contractTitle: slice.contractTitle },
      ]),
    );
    const slices: RpoScheduleSlice[] = all
      .filter(
        (slice) =>
          filter.contractId === undefined ||
          filter.contractId === "" ||
          slice.contractId === filter.contractId,
      )
      .map((slice) => ({
        contractId: slice.contractId,
        scheduleId: slice.scheduleId,
        scheduleCode: slice.scheduleCode,
        scheduleKind: slice.scheduleKind,
        rule: slice.rule,
        currencyCode: slice.currencyCode,
        label: slice.label,
        labelAr: slice.labelAr,
        periodKey: slice.periodKey,
        periodEnd: slice.periodEnd,
        amount: slice.sliceAmount,
        status: slice.sliceStatus ?? "PENDING",
      }));
    const folded = foldRpoDisclosure(slices);
    const rows = [...folded.values()]
      .filter((row) => row.obligations.length > 0)
      .sort((a, b) => a.contractId.localeCompare(b.contractId))
      .slice(0, limit)
      .map((row) => ({
        ...row,
        contractNo: briefs.get(row.contractId)?.contractNo ?? null,
        contractTitle: briefs.get(row.contractId)?.contractTitle ?? "",
      }));
    const total = rows.reduce((acc, row) => acc.plus(new Decimal(row.rpoTotal)), new Decimal(0));
    return {
      contracts: rows,
      totals: {
        rpoTotal: total.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
        contractsCount: rows.length,
      },
    };
  }
}
