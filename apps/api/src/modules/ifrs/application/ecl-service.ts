/**
 * PHASE-066 (W-294 — T-13, CR-42/R-01, IFRS 9 — the plan-own wave, D-00's
 * own disclosure) — THE ECL ENGINE: the IFRS 9 simplified-approach
 * provision matrix's own application service + **THE BR-113 WORKSHEET
 * LAW** + **THE D-13 AGING-FEED LAW** + **THE G-84 ONE-JOURNAL-PER-RUN
 * DIRECTION LAW** + the provisions-family movement disclosure (the
 * master plan's W-294 row; the phase doc §2.10's own letter). THE
 * POSTING-ENGINE MONOPOLY (D-04): every ECL posting — the charge, the
 * release — rides the STANDING PostingService (ADR-0006/0007 — never a
 * second posting path, never a direct journal INSERT); the source key
 * is INV-013-idempotent (`ecl_run:{id}:execute` — every run row's own
 * single-use key, the docId the caller-generated uuidv7 so the row and
 * the journal are one UoW; the operation `execute` rides the 0011
 * ck_journal_entries_operation_shape band ^[a-z_][a-z0-9_]{1,29}$
 * comfortably — never a uuid-shaped key, the W-292 catch-[c] class
 * avoided by construction), minted in the SAME ambient transaction.
 *
 * - `createRate` / `updateRate` — THE EVIDENCED-RATE REGISTER (the
 *   provision matrix's own rows): the closed ar.aging bucket
 *   vocabulary VERBATIM (**the D-13 DATA-SLOT law — never a second
 *   aging derivation**) × the tenant-configured loss rate (the
 *   0..100 percent scale with at most six decimals) × the effective
 *   window (the uq tenant+bucket+effective_from — a revised rate is a
 *   NEW effective date, never an overwrite) + **THE D-05/BR-113
 *   WORKSHEET LAW AT THE RATE PLANE: no rate without its cited source
 *   evidence — the typed refusal, zero writes** (the historical loss
 *   study, the register, the document that evidences the rate; 0252
 *   §1's NOT NULL the final belt, the service floor the seam).
 * - `previewMatrix` — **THE WORKSHEET READ** (the BR-113 worksheet
 *   mode): the SQL-side aging fold × the effective evidenced rates →
 *   the per-bucket allowances + the standing allowance + the
 *   projected delta + the missing-evidence list — a READ, zero
 *   journals, zero rows; the console's own honest worksheet (the
 *   tenant sees EXACTLY what the run would compute before it runs).
 * - `runEcl` — **THE RUN ACT (the engine)**: the ar.aging feed (the
 *   D-13 SQL-side fold over the EXISTING machinery's own read —
 *   never a second derivation) × the evidenced rates → the AR ECL
 *   allowance, then **ONE journal per run** through the standing
 *   engine (the G-84 shape): the computed total vs the standing
 *   allowance (Σ the completed runs' charges − releases — the
 *   append-only fold, never a mutated column) → the CHARGE (DR
 *   ECL_EXPENSE · CR ECL_ALLOWANCE — IFRS 9.5.5.15's own letter) or
 *   the RELEASE (DR ECL_ALLOWANCE · CR ECL_EXPENSE) at the delta —
 *   **NEVER BOTH** (0252 §2's ck_ecl_runs_direction band the service
 *   floor mirrors BEFORE the insert; a zero-delta run refuses typed —
 *   the honest no-op, never a zero journal, the HfsRemeasureNoOp
 *   precedent class). **THE BR-113 RUN REFUSAL: the run REFUSES to
 *   post without its evidenced rates — a bucket carrying aging
 *   exposure with no effective evidenced rate at the as-of date
 *   refuses typed with ZERO journals and ZERO rows** (the D-05 law at
 *   its strongest: no fabricated rate ever posts — the refusal is
 *   pre-insert, the register stays clean; the 0252 §2 REFUSED status
 *   rides the table's own CHECK vocabulary for a persisted-refusal
 *   design should one ever be wanted — THIS engine's refusal is
 *   zero-write by construction, disclosed at the wave). The run row
 *   lands COMPLETED with the matrix snapshot (the evidenced rate
 *   matrix as consumed at run time — every rate's citation riding the
 *   snapshot, the BR-113 trail) — ONE ambient transaction, zero
 *   partial states (a failed posting rolls the row back with it).
 * - `listRuns` / `getRun` — the run board + the row (the status
 *   filter's own vocabulary; the append-only ledger's own walk).
 * - `movementSchedule` — **THE PROVISIONS-FAMILY MOVEMENT SCHEDULE
 *   FEED** (the §2.10 letter: the ECL movement is DISCLOSED in the
 *   provisions family's movement schedule — one line per completed
 *   run, the charge/release direction + the engine's own journal
 *   entry nos; never a second provisions ledger, never a re-post; the
 *   W-295 ifrs.provision-movements contract renders THIS feed beside
 *   the provision_movements walk).
 *
 * THE BASE-CURRENCY LAW (disclosed): the aging fold is BASE currency
 * by construction (the ar.aging machinery's own baseTotal arithmetic —
 * outstanding × the entry's exchange rate), so the allowance is a
 * base-currency number and the journal posts at the tenant's base —
 * never a guessed rate (the provisions/grants wave's own disclosure).
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal, generateUuidV7 } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import {
  EclRateBucketInvalidError,
  EclRateConflictError,
  EclRateEffectiveInvalidError,
  EclRateEvidenceRequiredError,
  EclRateLossRateInvalidError,
  EclRateNotFoundError,
  EclRunAsOfInvalidError,
  EclRunCodeConflictError,
  EclRunCodeInvalidError,
  EclRunEvidenceMissingError,
  EclRunNoOpError,
  EclRunNotFoundError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/ecl.store";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The run code's shape floor (0252 §2's varchar(40) + the
 * uq_ecl_runs_tenant_code pair's own tenant-unique reading — the
 * provisions/grants code class). */
export const ECL_RUN_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The evidence citation's documentation ceiling (the house's own
 * 2,000-character documentation band). */
export const ECL_EVIDENCE_MAX = 2_000;

/** The posting source's own docType (the INV-013 key component). */
export const ECL_RUN_SOURCE_TYPE = "ecl_run";

/** The posting source's own operation (the standing vocabulary — a
 * run's single-use key; the 0011 ck_journal_entries_operation_shape
 * band ^[a-z_][a-z0-9_]{1,29}$ honors it, never a uuid shape). */
export const ECL_RUN_OPERATION = "execute";

/** THE D-13 CLOSED BUCKET VOCABULARY — the ar.aging machinery's OWN
 * FIVE, VERBATIM (ar-queries.ts AgingBucket: never a second aging
 * derivation; 0252 §1's ck_ecl_rates_bucket_values CHECK the final
 * belt). */
export const ECL_BUCKETS = [
  "not_due",
  "1_30",
  "31_60",
  "61_90",
  "90_plus",
] as const;

export type EclBucketWire = (typeof ECL_BUCKETS)[number];

const BUCKET_DB: Record<EclBucketWire, store.EclBucket> = {
  not_due: "not_due",
  "1_30": "1_30",
  "31_60": "31_60",
  "61_90": "61_90",
  "90_plus": "90_plus",
};

/** The bucket floor — the closed ar.aging vocabulary's own guard (the
 * D-13 law at the seam; the typed refusal, never a silent
 * best-effort). */
export function eclBucketFloor(value: string): EclBucketWire {
  const trimmed = value.trim();
  if (!(ECL_BUCKETS as readonly string[]).includes(trimmed)) {
    throw new EclRateBucketInvalidError(trimmed);
  }
  return trimmed as EclBucketWire;
}

/** The loss-rate floor — the 0..100 percent band with at most six
 * decimals (0252 §1's ck_ecl_rates_loss_rate_band mirrored at the
 * seam; never a guessed default). */
export function eclLossRateFloor(value: string): string {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,6})?$/.test(trimmed)) {
    throw new EclRateLossRateInvalidError(
      `the rate '${value}' must be a decimal 0..100 with at most six decimals`,
    );
  }
  const rate = new Decimal(trimmed);
  if (rate.lessThan(0) || rate.greaterThan(100)) {
    throw new EclRateLossRateInvalidError(`the rate '${value}' is outside the 0..100 band`);
  }
  return rate.toFixed(6);
}

/** **THE D-05/BR-113 EVIDENCE FLOOR at the rate plane** — no rate
 * without its cited source (absent/blank/over-long refuses typed;
 * 0252 §1's NOT NULL the final belt). */
export function eclEvidenceFloor(evidence: string | null | undefined, bucket: string): string {
  if (evidence === undefined || evidence === null) {
    throw new EclRateEvidenceRequiredError(bucket);
  }
  const trimmed = evidence.trim();
  if (trimmed.length === 0) {
    throw new EclRateEvidenceRequiredError(bucket);
  }
  if (trimmed.length > ECL_EVIDENCE_MAX) {
    throw new EclRateEvidenceRequiredError(bucket);
  }
  return trimmed;
}

/** An ISO calendar date (YYYY-MM-DD — the shape + the real-calendar
 * round-trip, never a guessed parse; the provisions wave's own
 * floor). */
function eclIsoDateFloor(value: string, field: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new EclRateEffectiveInvalidError(
      `the ${field} '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new EclRateEffectiveInvalidError(
      `the ${field} '${value}' must be a real calendar date (YYYY-MM-DD)`,
    );
  }
  return value;
}

/** The effective-from date's own floor. */
export function eclEffectiveFromFloor(value: string): string {
  return eclIsoDateFloor(value, "effectiveFrom");
}

/** The run as-of date's own floor. */
export function eclAsOfFloor(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new EclRunAsOfInvalidError(
      `the as-of '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new EclRunAsOfInvalidError(
      `the as-of '${value}' must be a real calendar date (YYYY-MM-DD)`,
    );
  }
  return value;
}

/** The run code's own floor. */
export function eclRunCodeFloor(code: string): string {
  const trimmed = code.trim();
  if (!ECL_RUN_CODE_SHAPE.test(trimmed)) {
    throw new EclRunCodeInvalidError(trimmed);
  }
  return trimmed;
}

/** The matrix computation's own pure fold (exported for the unit
 * battery — the BR-113 worksheet's own arithmetic): the exposures ×
 * the evidenced rates → the per-bucket allowances + the total, every
 * multiplication Decimal-exact at 4dp HALF_UP (ADR-0009 — never a
 * binary float, never a guessed rounding). */
export function computeEclMatrix(
  folds: readonly { bucket: EclBucketWire; exposure: string }[],
  rates: ReadonlyMap<EclBucketWire, { lossRate: string; sourceEvidence: string }>,
): { rows: store.EclMatrixBucketRow[]; totalAllowance: string } {
  const rows: store.EclMatrixBucketRow[] = [];
  let total = new Decimal("0");
  for (const bucket of ECL_BUCKETS) {
    const fold = folds.find((row) => row.bucket === bucket);
    const exposure = fold === undefined ? "0" : fold.exposure;
    const rate = rates.get(bucket);
    if (rate === undefined) {
      continue;
    }
    const allowance = new Decimal(exposure)
      .times(new Decimal(rate.lossRate).dividedBy(100))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    rows.push({
      bucket,
      exposure: new Decimal(exposure).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      lossRate: new Decimal(rate.lossRate).toFixed(6),
      rateEvidence: rate.sourceEvidence,
      allowance: allowance.toFixed(4),
    });
    total = total.plus(allowance);
  }
  return { rows, totalAllowance: total.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4) };
}

/** The rate-register authoring input. */
export interface CreateEclRateInput {
  bucket: string;
  lossRate: string;
  sourceEvidence: string;
  effectiveFrom: string;
}

export interface UpdateEclRateInput {
  lossRate?: string;
  sourceEvidence?: string;
}

/** The run act's input. */
export interface RunEclInput {
  code: string;
  asOf: string;
  /** The journal's own posting date (defaults to the as-of date —
   * the allowance is measured at asOf, the journal posts in its own
   * OPEN period). */
  postingDate?: string;
}

@Injectable()
export class EclService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // THE POSTING-ENGINE SEAM (D-04 — the monopoly law): every ECL
    // journal rides the STANDING PostingService (the G-79 suite's own
    // pattern — imported + injected, never re-implemented, never a
    // direct journal INSERT).
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  // -- THE EVIDENCED-RATE REGISTER ----------------------------------------------

  /** **THE AUTHORING ACT**: the evidenced rate lands on the register
   * (the closed bucket vocabulary × the loss-rate band × the D-05
   * evidence law × the effective window's own uq floor — a revised
   * rate is a NEW effective date, never an overwrite). */
  async createRate(actorId: string | null, input: CreateEclRateInput): Promise<store.EclRateRow> {
    const bucket = eclBucketFloor(input.bucket);
    const lossRate = eclLossRateFloor(input.lossRate);
    const sourceEvidence = eclEvidenceFloor(input.sourceEvidence, bucket);
    const effectiveFrom = eclEffectiveFromFloor(input.effectiveFrom);
    const clash = await store.findEclRateByBucketEffective(BUCKET_DB[bucket], effectiveFrom);
    if (clash !== undefined) {
      throw new EclRateConflictError(bucket, effectiveFrom);
    }
    const row = await store.insertEclRate({
      id: generateUuidV7(),
      bucket: BUCKET_DB[bucket],
      lossRate,
      sourceEvidence,
      effectiveFrom,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.ecl_rate_created",
      entityType: "ecl_rate",
      entityId: row.id,
      actorId: actorId ?? undefined,
      after: { bucket: row.bucket, lossRate: row.lossRate, effectiveFrom: row.effectiveFrom },
    });
    return row;
  }

  /** The register board (the bucket filter's own vocabulary floor). */
  async listRates(bucket?: string): Promise<store.EclRateRow[]> {
    return store.listEclRates(
      bucket === undefined ? undefined : { bucket: BUCKET_DB[eclBucketFloor(bucket)] },
    );
  }

  async getRate(id: string): Promise<store.EclRateRow> {
    const row = await store.findEclRateById(id);
    if (row === undefined) {
      throw new EclRateNotFoundError(id);
    }
    return row;
  }

  /** The register's own edit act (the D-05 evidence law re-fires at
   * the edit's own moment — an evidenced rate never loses its
   * citation; the rate + the evidence both editable, the effective
   * window NOT — a revised window is a NEW row, the uq floor's own
   * law). */
  async updateRate(
    actorId: string | null,
    id: string,
    input: UpdateEclRateInput,
  ): Promise<store.EclRateRow> {
    const row = await store.findEclRateById(id);
    if (row === undefined) {
      throw new EclRateNotFoundError(id);
    }
    const lossRate = input.lossRate === undefined ? row.lossRate : eclLossRateFloor(input.lossRate);
    const sourceEvidence =
      input.sourceEvidence === undefined
        ? row.sourceEvidence
        : eclEvidenceFloor(input.sourceEvidence, row.bucket);
    const updated = await store.updateEclRate({ id, lossRate, sourceEvidence });
    if (updated === undefined) {
      throw new EclRateNotFoundError(id);
    }
    await this.audit.record({
      action: "ifrs.ecl_rate_updated",
      entityType: "ecl_rate",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { lossRate: row.lossRate, version: row.version },
      after: { lossRate: updated.lossRate, version: updated.version },
    });
    return updated;
  }

  // -- THE WORKSHEET (THE BR-113 READ) ------------------------------------------

  /** One worksheet row (the preview plane's own shape — the tenant's
   * own honest worksheet: the fold + the effective rate + the
   * computed allowance + the missing-evidence disclosure). */
  async previewMatrix(asOf: string): Promise<{
    rows: store.EclMatrixBucketRow[];
    missingEvidence: EclBucketWire[];
    totalAllowance: string;
    standingAllowance: string;
    projectedDelta: string;
  }> {
    const anchor = eclAsOfFloor(asOf);
    const folds = await store.agingFoldAsOf(anchor);
    const effective = await store.effectiveRatesAsOf(anchor);
    const rates = new Map<EclBucketWire, { lossRate: string; sourceEvidence: string }>();
    for (const row of effective) {
      // THE D-05 BELT: the schema's NOT NULL is the final floor; the
      // service floor re-proves the citation non-blank at the read
      // (a blank evidence surfaces as the missing-evidence list's own
      // member — never a fabricated rate consumed).
      if (row.sourceEvidence.trim().length === 0) {
        continue;
      }
      rates.set(row.bucket, { lossRate: row.lossRate, sourceEvidence: row.sourceEvidence });
    }
    const exposed = ECL_BUCKETS.filter((bucket) => {
      const fold = folds.find((row) => row.bucket === bucket);
      return fold !== undefined && new Decimal(fold.exposure).greaterThan(0);
    });
    const missingEvidence = exposed.filter((bucket) => !rates.has(bucket));
    const { rows, totalAllowance } = computeEclMatrix(folds, rates);
    const standing = new Decimal(await store.sumStandingAllowance());
    const delta = new Decimal(totalAllowance).minus(standing);
    return {
      rows,
      missingEvidence,
      totalAllowance,
      standingAllowance: standing.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      projectedDelta: delta.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    };
  }

  // -- THE RUN ACT (THE ENGINE) --------------------------------------------------

  /** **THE RUN**: the ar.aging feed (the D-13 SQL-side fold) × the
   * evidenced rates → the AR ECL allowance → **ONE journal per run**
   * through the standing engine (the G-84 shape — the charge OR the
   * release vs the standing allowance, never both) + the COMPLETED
   * run row with the matrix snapshot — ONE ambient transaction, zero
   * partial states. **THE BR-113 LAW**: a bucket carrying aging
   * exposure without its evidenced rate REFUSES the run typed (zero
   * journals, zero rows — no fabricated rate ever posts). */
  async runEcl(
    actorId: string | null,
    input: RunEclInput,
  ): Promise<{
    run: store.EclRunRow;
    journalEntryId: string;
    entryNo: string | null;
    direction: "ECL_CHARGE" | "ECL_RELEASE";
    movement: store.EclMovementLine;
  }> {
    const code = eclRunCodeFloor(input.code);
    const asOf = eclAsOfFloor(input.asOf);
    const entryDate = input.postingDate === undefined ? asOf : eclAsOfFloor(input.postingDate);
    const clash = await store.findEclRunByCode(code);
    if (clash !== undefined) {
      throw new EclRunCodeConflictError(code);
    }
    // THE D-13 FOLD + THE EFFECTIVE EVIDENCED MATRIX.
    const folds = await store.agingFoldAsOf(asOf);
    const effective = await store.effectiveRatesAsOf(asOf);
    const rates = new Map<EclBucketWire, { lossRate: string; sourceEvidence: string }>();
    for (const row of effective) {
      if (row.sourceEvidence.trim().length === 0) {
        continue;
      }
      rates.set(row.bucket, { lossRate: row.lossRate, sourceEvidence: row.sourceEvidence });
    }
    // **THE BR-113 GATE**: every bucket carrying aging exposure must
    // have its evidenced rate — the typed refusal with ZERO journals
    // and ZERO rows (the D-05 law at its strongest; the register
    // stays clean, the preview's missing-evidence list the tenant's
    // own worksheet surface).
    const missing = ECL_BUCKETS.filter((bucket) => {
      const fold = folds.find((row) => row.bucket === bucket);
      return fold !== undefined && new Decimal(fold.exposure).greaterThan(0) && !rates.has(bucket);
    });
    if (missing.length > 0) {
      throw new EclRunEvidenceMissingError(
        `the aging buckets ${missing.join(" · ")} carry exposure with no evidenced rate at ${asOf} (author the evidenced rate for every exposed bucket — no fabricated rate ever posts)`,
      );
    }
    const { rows, totalAllowance } = computeEclMatrix(folds, rates);
    // THE STANDING ALLOWANCE (the append-only fold over the
    // completed runs — never a mutated column).
    const standing = new Decimal(await store.sumStandingAllowance());
    const total = new Decimal(totalAllowance);
    const delta = total.minus(standing);
    if (delta.isZero()) {
      // THE HONEST NO-OP: the computed allowance equals the standing
      // allowance exactly — nothing to charge, nothing to release; a
      // zero journal never posts (the HfsRemeasureNoOp class).
      throw new EclRunNoOpError(totalAllowance, standing.toFixed(4));
    }
    // THE DIRECTION LAW: ONE journal per run — the charge OR the
    // release, never both (0252 §2's ck_ecl_runs_direction band the
    // service floor mirrors BEFORE the insert).
    const charge = delta.greaterThan(0);
    const direction: "ECL_CHARGE" | "ECL_RELEASE" = charge ? "ECL_CHARGE" : "ECL_RELEASE";
    const deltaAmount = (charge ? delta : delta.negated())
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const baseCurrency = await ownTenantBaseCurrency();
    const runId = generateUuidV7();
    const spec: JournalSpec = {
      source: { docType: ECL_RUN_SOURCE_TYPE, docId: runId, operation: ECL_RUN_OPERATION },
      entryDate,
      reference: code,
      description: {
        en: `ECL run ${code} — the IFRS 9 provision matrix at ${asOf} (${direction === "ECL_CHARGE" ? "charge" : "release"} ${deltaAmount})`,
        ar: `تشغيل الخسائر الائتمانية المتوقعة ${code} — مصفوفة المخصص بتاريخ ${asOf}`,
      },
      currency: baseCurrency,
      lines:
        direction === "ECL_CHARGE"
          ? [
              {
                purpose: "ECL_EXPENSE",
                direction: "DEBIT",
                amount: deltaAmount,
                memo: {
                  en: `Expected credit loss charge — ${code}`,
                  ar: `تكلفة الخسائر الائتمانية المتوقعة — ${code}`,
                },
              },
              {
                purpose: "ECL_ALLOWANCE",
                direction: "CREDIT",
                amount: deltaAmount,
                memo: {
                  en: `ECL allowance — ${code}`,
                  ar: `مخصص الخسائر الائتمانية — ${code}`,
                },
              },
            ]
          : [
              {
                purpose: "ECL_ALLOWANCE",
                direction: "DEBIT",
                amount: deltaAmount,
                memo: {
                  en: `ECL allowance released — ${code}`,
                  ar: `تحرير مخصص الخسائر الائتمانية — ${code}`,
                },
              },
              {
                purpose: "ECL_EXPENSE",
                direction: "CREDIT",
                amount: deltaAmount,
                memo: {
                  en: `Expected credit loss release — ${code}`,
                  ar: `تخفيض الخسائر الائتمانية المتوقعة — ${code}`,
                },
              },
            ],
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    // THE APPEND-ONLY FACT (the COMPLETED run row with the matrix
    // snapshot — the evidenced rate matrix as consumed at run time,
    // every rate's citation riding the snapshot: the BR-113 trail).
    const run = await store.insertEclRun({
      id: runId,
      code,
      asOf,
      status: "COMPLETED",
      totalAllowance,
      chargeAmount: charge ? deltaAmount : "0.0000",
      releaseAmount: charge ? "0.0000" : deltaAmount,
      journalId: posted.journalEntryId,
      matrixSnapshot: {
        buckets: rows,
        standingAllowance: standing.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      },
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.ecl_run_executed",
      entityType: "ecl_run",
      entityId: runId,
      actorId: actorId ?? undefined,
      after: {
        code,
        asOf,
        direction,
        deltaAmount,
        totalAllowance,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
      },
    });
    return {
      run,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
      direction,
      movement: {
        runId,
        runCode: code,
        asOf,
        kind: direction,
        amount: deltaAmount,
        totalAllowance,
        journalId: posted.journalEntryId,
        journalEntryNo: posted.entryNo,
        journalEntryDate: entryDate,
      },
    };
  }

  // -- THE RUN REGISTER READS ----------------------------------------------------

  /** The run board (the status filter's own vocabulary — the D-13
   * law's own ladder: DRAFT · COMPLETED · REFUSED). */
  async listRuns(status?: store.EclRunStatus): Promise<store.EclRunRow[]> {
    return store.listEclRuns(status === undefined ? undefined : { status });
  }

  async getRun(id: string): Promise<store.EclRunRow> {
    const row = await store.findEclRunById(id);
    if (row === undefined) {
      throw new EclRunNotFoundError(id);
    }
    return row;
  }

  // -- THE PROVISIONS-FAMILY MOVEMENT SCHEDULE FEED -------------------------------

  /** **THE PROVISIONS-FAMILY MOVEMENT SCHEDULE FEED** (the §2.10
   * letter): the ECL charge/release lines — one per COMPLETED run,
   * time-ordered, with the engine's own journal entry nos; the W-295
   * ifrs.provision-movements contract renders THIS feed beside the
   * provision_movements walk (a READ, never a write, never a second
   * provisions ledger). */
  async movementSchedule(): Promise<store.EclMovementLine[]> {
    return store.listEclMovements();
  }
}
