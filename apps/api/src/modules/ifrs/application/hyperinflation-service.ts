/**
 * PHASE-067 (W-309 — T-08, CR-43, L2-10/IAS 29) — THE HYPERINFLATION
 * SERVICE: the IAS 29 mode's own application service — **THE INDEX SERIES
 * REGISTER (D-05/D-08)** + **THE VERIFIED-DESIGNATION GATE (D-08/BR-115)**
 * + **THE BOUNDED RESTATEMENT RUN MODE** + **THE NET-MONETARY-POSITION
 * GAIN/LOSS POSTING (the G-88 shape)** (the master plan's W-309 row; the
 * W-307/W-308 register + run precedents verbatim — NO new tables, NO new
 * migrations: the wave over the 0263 inflation_indices +
 * hyperinflation_runs pair).
 *
 * - `createIndexSeries` — **THE AUTHORING ACT**: the per-economy
 *   price-index series (the currency + the basis + the observations map —
 *   the period → index-value the restatement consumes), EVERY observation
 *   SOURCED (the D-05 official-statistics citation on the whole row) and
 *   the series carrying its cited **OFFICIAL DESIGNATION of the
 *   hyperinflationary economy** (the D-08 law — IAS 29's own
 *   precondition: no series without its designation evidence, no tenant
 *   flagged by guesswork); lands DRAFT (a series is born un-designated —
 *   the designation itself is the activation act).
 * - `activateIndexSeries` — **THE DESIGNATION ACT** (the one-active
 *   supersede ladder per currency: the currency's currently-ACTIVE series
 *   RETIRES as an UPDATE, never a delete, and this DRAFT activates on the
 *   same ambient transaction — the ACTIVE series IS the economy's
 *   verified designation; 0263 §1 ships no partial unique index, so this
 *   service floor is the one-active law's own belt, disclosed).
 * - `retireIndexSeries` — the RETIRED terminal (an UPDATE, never a
 *   delete; an economy left honestly un-designated refuses its runs
 *   typed — never a guesswork flag).
 * - `runRestatement` — **THE BOUNDED RESTATEMENT RUN MODE**: the
 *   historical-cost statements' monetary items (the engine's OWN
 *   journals, folded READ-ONLY at the G-88 monetary purposes — a
 *   restatement never feeds itself: the hyperinflation source's own
 *   journals are excluded) restated by the index from each line's
 *   transaction date to the reporting date (IAS 29's own math,
 *   Decimal-exact at 4dp HALF_UP) → the run's own restated figures +
 *   **THE NET-MONETARY-POSITION GAIN/LOSS** posted through the STANDING
 *   PostingService (ONE journal per run on the single-use `release_{seq}`
 *   ladder — the G-88 shape: the LOSS arm DR the net-monetary loss /
 *   CR the net monetary position; the GAIN arm DR the position / CR the
 *   gain) + **THE APPEND-ONLY RUN ROW** (the consumed index series +
 *   period frozen into the restatement_snapshot; the restated figures in
 *   results — every run reproducible from its own persisted inputs +
 *   outputs). **THE DESIGNATION GATE (D-08/BR-115)**: a run on an entity
 *   whose functional-currency economy carries NO verified designation
 *   (no ACTIVE index series) is the TYPED REFUSAL with ZERO residue (the
 *   DbPlanAssumptionsMissing class — no journal, no run row). **THE
 *   BOUNDED-RUN LAW**: every monetary line's transaction date AND the
 *   reporting date must sit within the consumed series' observed band —
 *   never an extrapolated index value.
 * - `indexBoard`/`indexSeries`/`runBoard`/`run` — the register + the
 *   append-only run-history boards (D-03 — a run row is a fact, re-runs
 *   are NEW rows; the boards NEVER write).
 *
 * **THE POSTING-ENGINE MONOPOLY (D-04)**: the G-88 journal rides the
 * EXISTING posting engine through the journal_id link — NEVER a direct
 * journal INSERT.
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import {
  HyperinflationEntityNotFoundError,
  HyperinflationIndexCodeConflictError,
  HyperinflationIndexCodeInvalidError,
  HyperinflationIndexCurrencyUnsupportedError,
  HyperinflationIndexDesignationEvidenceRequiredError,
  HyperinflationIndexInputInvalidError,
  HyperinflationIndexNotFoundError,
  HyperinflationIndexSourceEvidenceRequiredError,
  HyperinflationIndexStatusInvalidError,
  HyperinflationNotDesignatedError,
  HyperinflationRunCodeConflictError,
  HyperinflationRunCodeInvalidError,
  HyperinflationRunEvidenceRequiredError,
  HyperinflationRunInputInvalidError,
  HyperinflationRunNoOpError,
  HyperinflationRunNotBoundedError,
  HyperinflationRunNotFoundError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/hyperinflation.store";
import { findGroupEntityById } from "../infrastructure/combination.store";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The registers' code shape floor (0263 §1/§2's varchar(40) + the uq
 * pairs' own tenant-unique reading — the RelatedPartyCodeShape class). */
export const HYPERINFLATION_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The canonical index-value shape (positive, at most six decimals — a
 * price-index level, never a JS float). */
const INDEX_VALUE_SHAPE = /^\d{1,10}(?:\.\d{1,6})?$/;

/** The canonical money shape (nonnegative, at most four decimals — the
 * standing numeric(19,4)). */
const AMOUNT_SHAPE = /^\d{1,15}(?:\.\d{1,4})?$/;

/** The presentation currency's shape floor (0263 §1's varchar(3) — a
 * 3-letter ISO code). */
const CURRENCY_SHAPE = /^[A-Z]{3}$/;

/** An ISO calendar date (YYYY-MM-DD — the shape + the real-calendar
 * round-trip proof, never a guessed parse). */
const ISO_DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

/** The posting source's own docType (the INV-013 key component — the
 * 0011 ck_journal_entries_source_shape band ^[a-z_]{2,40}$ honors it). */
export const HYPERINFLATION_SOURCE_TYPE = "hyperinflation";

/** **THE G-88 RELEASE LADDER** — one single-use `release_{seq}` operation
 * per restatement run (the grants/db_plan release_{seq} house pattern). */
export const HYPERINFLATION_RELEASE_OPERATION_PREFIX = "release_";

export function hyperinflationReleaseOperation(seq: number): string {
  return `${HYPERINFLATION_RELEASE_OPERATION_PREFIX}${String(seq)}`;
}

/** **THE G-88 PURPOSE SET** — the hyperinflation journals' own accounting
 * classes (the tenant's own mapping surface; fail-closed
 * PURPOSE_NOT_MAPPED until the tenant maps it — the CHART_OF_ACCOUNTS §2
 * law, the G-85/G-86/G-87 purpose-set precedent): **THE P&L LOSS LEG**
 * (the net monetary loss) · **THE P&L GAIN LEG** (the net monetary gain)
 * · **THE BALANCE-SHEET MONETARY-POSITION LEG** (the restated net
 * monetary position). The FOLD's own monetary classes
 * (HYPERINFLATION_MONETARY_ASSET / HYPERINFLATION_MONETARY_LIABILITY)
 * are the register's own axis — the tenant maps its monetary accounts to
 * them and the run folds the engine's own journals read-only. */
export const G88_PURPOSES = {
  netMonetaryLoss: "HYPERINFLATION_NET_MONETARY_LOSS",
  netMonetaryGain: "HYPERINFLATION_NET_MONETARY_GAIN",
  monetaryPosition: "HYPERINFLATION_MONETARY_POSITION",
} as const;

/** The fold's own monetary classification vocabulary (the
 * account_purposes keys the monetary-position fold probes — exported for
 * the spec fixtures' own mapping acts). */
export const G88_MONETARY_PURPOSES = {
  monetaryAsset: "HYPERINFLATION_MONETARY_ASSET",
  monetaryLiability: "HYPERINFLATION_MONETARY_LIABILITY",
} as const;

/** The shared ISO-date floor (the shape + the real-calendar round-trip
 * proof — the error class injected per plane: the register's own input
 * floor at the authoring plane, the run's own at the run plane). */
function hyperinflationIsoDateFloor(
  value: string,
  field: string,
  invalid: (detail: string) => Error,
): string {
  const trimmed = value.trim();
  if (!ISO_DATE_SHAPE.test(trimmed)) {
    throw invalid(
      `the ${field} '${value}' must be an ISO calendar date (YYYY-MM-DD)`,
    );
  }
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw invalid(
      `the ${field} '${value}' must be a real calendar date (YYYY-MM-DD)`,
    );
  }
  return trimmed;
}

const indexInputInvalid = (detail: string) =>
  new HyperinflationIndexInputInvalidError(detail);
const runInputInvalid = (detail: string) =>
  new HyperinflationRunInputInvalidError(detail);

/** The registers' code shape floor (the index series + the runs — the
 * kind picks the plane's own typed refusal). */
export function hyperinflationCodeFloor(
  code: string,
  kind: "index" | "run" = "index",
): string {
  const trimmed = code.trim();
  if (!HYPERINFLATION_CODE_SHAPE.test(trimmed)) {
    throw kind === "index"
      ? new HyperinflationIndexCodeInvalidError(trimmed)
      : new HyperinflationRunCodeInvalidError(trimmed);
  }
  return trimmed;
}

// -- the index-series observations (the period → index-value map) ---------------

/** One parsed index observation (the period date + the index level —
 * sorted strictly by date at the parse). */
export interface IndexObservation {
  date: string;
  value: string;
}

/** **THE OBSERVATIONS PARSER + FLOOR** — the raw jsonb map (the period →
 * index value) parsed into the strictly time-ordered observation walk the
 * restatement consumes: ≥2 observations, each key a real ISO calendar
 * date, each value a positive canonical index level (at most six
 * decimals); strictly time-ordered (the walk never guesses an
 * interpolation). */
export function parseIndexObservations(
  observations: Record<string, string>,
): IndexObservation[] {
  const entries = Object.entries(observations);
  if (entries.length < 2) {
    throw new HyperinflationIndexInputInvalidError(
      "the observations map carries at least TWO period → index-value entries (a series' own observed band)",
    );
  }
  const parsed: IndexObservation[] = [];
  for (const [rawDate, rawValue] of entries) {
    const date = hyperinflationIsoDateFloor(
      rawDate,
      "observation period",
      indexInputInvalid,
    );
    const value = String(rawValue).trim();
    if (!INDEX_VALUE_SHAPE.test(value) || new Decimal(value).lessThanOrEqualTo(0)) {
      throw new HyperinflationIndexInputInvalidError(
        `the observation '${rawDate}' carries the value '${String(rawValue)}' — not a positive index level (at most six decimals, never a fabricated number)`,
      );
    }
    parsed.push({ date, value });
  }
  parsed.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (let i = 1; i < parsed.length; i += 1) {
    if (parsed[i]!.date === parsed[i - 1]!.date) {
      throw new HyperinflationIndexInputInvalidError(
        `the observation period '${parsed[i]!.date}' appears more than once (one index value per period)`,
      );
    }
  }
  return parsed;
}

/** The observation walk's own lookup: the LATEST observation at or before
 * the date (the index level standing at the transaction) — undefined
 * when the date sits before the series' observed band. */
export function indexAtObservation(
  observations: IndexObservation[],
  date: string,
): IndexObservation | undefined {
  let standing: IndexObservation | undefined;
  for (const observation of observations) {
    if (observation.date <= date) {
      standing = observation;
    } else {
      break;
    }
  }
  return standing;
}

// -- the pure restatement fold (the IAS 29 math) --------------------------------

/** One historical-cost monetary line as the pure fold sees it (the
 * store's own MonetaryLineRow shape, re-declared for the unit plane). */
export interface MonetaryLineInput {
  entryDate: string;
  kind: "MONETARY_ASSET" | "MONETARY_LIABILITY";
  direction: "DEBIT" | "CREDIT";
  amount: string;
}

/** One restated monetary line (the run's own reproducible output — every
 * figure Decimal-exact at 4dp HALF_UP). */
export interface RestatedMonetaryLine {
  entryDate: string;
  kind: "MONETARY_ASSET" | "MONETARY_LIABILITY";
  direction: "DEBIT" | "CREDIT";
  amount: string;
  /** The index level standing at the line's own transaction date (the
   * consumed series' own observed value). */
  indexAtTransaction: string;
  /** The line's SIGNED contribution to the net monetary position
   * (assets + on DEBIT / − on CREDIT · liabilities + on CREDIT / − on
   * DEBIT — the historical-cost figure). */
  historicalSigned: string;
  /** The same signed contribution restated by the index (the transaction
   * date → the reporting date — IAS 29's own restatement). */
  restatedSigned: string;
}

/** The bounded restatement run's own computation (self-contained +
 * reproducible: every figure re-derivable from the persisted inputs +
 * outputs). */
export interface HyperinflationRestatementComputation {
  /** The index level standing at the reporting date. */
  indexAtReportingDate: string;
  /** The SIGNED historical net monetary position (assets − liabilities —
   * the run's own measure of the entity's net monetary exposure). */
  historicalNetMonetaryPosition: string;
  /** The SIGNED restated net monetary position (each monetary line
   * restated by the index from its transaction date to the reporting
   * date). */
  restatedNetMonetaryPosition: string;
  /** **THE NET-MONETARY GAIN/LOSS (the G-88 figure)** — SIGNED: positive
   * = GAIN (the net monetary liabilities' purchasing-power erosion, or a
   * net monetary asset position fully covered), negative = LOSS (the
   * net monetary assets' purchasing power lost). */
  netMonetaryGainLoss: string;
  direction: "GAIN" | "LOSS" | "NONE";
  lineCount: number;
  lines: RestatedMonetaryLine[];
}

/** The historical-cost line's own contribution to the NET monetary
 * position (assets − liabilities) under the trial balance's own sign
 * convention (signed = Σ debit − Σ credit: an asset's DEBIT and a
 * liability's DEBIT-wind-down both add to the net position, a
 * liability's CREDIT subtracts — the kind is the disclosure's own
 * classification, the sign the direction's own law). */
function applyMonetarySign(
  direction: "DEBIT" | "CREDIT",
  value: Decimal,
): Decimal {
  return direction === "DEBIT" ? value : value.negated();
}

/**
 * **THE PURE RESTATEMENT FOLD — the exact IAS 29 math applied to the
 * historical-cost monetary lines**: every line restated by the index from
 * its own transaction date to the reporting date (restated = the signed
 * contribution × index(reporting) / index(transaction), Decimal-exact at
 * 4dp HALF_UP — never a JS float); the restated net monetary position is
 * Σ the restated contributions; **THE NET-MONETARY GAIN/LOSS = the
 * historical net − the restated net** (holding net monetary ASSETS
 * through inflation loses purchasing power — a LOSS; net monetary
 * LIABILITIES erode — a GAIN).
 *
 * **THE BOUNDED-RUN LAW** (the migration's own letter): every line's
 * transaction date AND the reporting date must sit within the consumed
 * series' observed band — a date before the earliest observation is the
 * typed refusal (never an extrapolated index value); a reporting date
 * past the latest observation is the stale-series refusal (the run
 * re-frozen on a newer series first).
 */
export function computeHyperinflationRestatement(input: {
  code: string;
  asOf: string;
  observations: IndexObservation[];
  lines: MonetaryLineInput[];
}): HyperinflationRestatementComputation {
  const { code, asOf, observations, lines } = input;
  if (observations.length < 2) {
    throw new HyperinflationRunInputInvalidError(
      "the consumed index series carries fewer than two observations (a bounded series' own observed band)",
    );
  }
  const earliest = observations[0]!.date;
  const latest = observations[observations.length - 1]!.date;
  if (asOf < earliest || asOf > latest) {
    throw new HyperinflationRunNotBoundedError({ code, asOf, earliest, latest });
  }
  const atReporting = indexAtObservation(observations, asOf);
  if (atReporting === undefined) {
    throw new HyperinflationRunNotBoundedError({ code, asOf, earliest, latest });
  }
  const restatedLines: RestatedMonetaryLine[] = [];
  let historicalNet = new Decimal(0);
  let restatedNet = new Decimal(0);
  for (const line of lines) {
    if (!AMOUNT_SHAPE.test(line.amount.trim())) {
      throw new HyperinflationRunInputInvalidError(
        `the monetary line at '${line.entryDate}' carries '${line.amount}' — not a canonical amount (at most four decimals)`,
      );
    }
    // **THE BOUNDED-RUN LAW at the line plane** — the transaction date
    // sits within the series' observed band (the latest observation at
    // or before it; a pre-band line is the typed refusal, never an
    // extrapolation).
    const atTransaction = indexAtObservation(observations, line.entryDate);
    if (atTransaction === undefined) {
      throw new HyperinflationRunNotBoundedError({ code, asOf, earliest, latest });
    }
    const amount = new Decimal(line.amount);
    const signed = applyMonetarySign(line.direction, amount);
    // IAS 29's own math: the line restated by the index from its
    // transaction date to the reporting date — Decimal-exact at 4dp
    // HALF_UP (a division through the Decimal class, never a JS float).
    const restated = amount
      .times(new Decimal(atReporting.value))
      .dividedBy(new Decimal(atTransaction.value))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const restatedSigned = applyMonetarySign(line.direction, restated);
    historicalNet = historicalNet.plus(signed);
    restatedNet = restatedNet.plus(restatedSigned);
    restatedLines.push({
      entryDate: line.entryDate,
      kind: line.kind,
      direction: line.direction,
      amount: new Decimal(line.amount).toFixed(4),
      indexAtTransaction: atTransaction.value,
      historicalSigned: signed.toFixed(4),
      restatedSigned: restatedSigned.toFixed(4),
    });
  }
  // **THE NET-MONETARY GAIN/LOSS** — the historical net − the restated
  // net: positive = GAIN, negative = LOSS (the purchasing-power law).
  const gainLoss = historicalNet.minus(restatedNet).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
  const direction: "GAIN" | "LOSS" | "NONE" = gainLoss.greaterThan(0)
    ? "GAIN"
    : gainLoss.lessThan(0)
      ? "LOSS"
      : "NONE";
  return {
    indexAtReportingDate: atReporting.value,
    historicalNetMonetaryPosition: historicalNet.toFixed(4),
    restatedNetMonetaryPosition: restatedNet.toFixed(4),
    netMonetaryGainLoss: gainLoss.toFixed(4),
    direction,
    lineCount: restatedLines.length,
    lines: restatedLines,
  };
}

/**
 * **THE G-88 JOURNAL LINE SHAPE** — the net-monetary gain/loss posting's
 * own two legs, Σ DR == Σ CR EXACTLY by construction (both legs the
 * SAME |gain/loss|): the LOSS arm (the net monetary assets' purchasing
 * power lost) **DR the purpose-mapped net-monetary LOSS / CR the net
 * monetary position**; the GAIN arm (the net monetary liabilities'
 * erosion) **DR the net monetary position / CR the GAIN**.
 */
export function buildG88Lines(
  entity: { id: string },
  computation: HyperinflationRestatementComputation,
): JournalLineSpec[] {
  const amount = new Decimal(computation.netMonetaryGainLoss).abs().toFixed(4);
  if (computation.direction === "LOSS") {
    return [
      {
        purpose: G88_PURPOSES.netMonetaryLoss,
        direction: "DEBIT",
        amount,
        memo: {
          en: `Net monetary position loss (IAS 29 restatement — ${entity.id})`,
          ar: `خسارة المركز النقدي عند إعادة العرض وفق المعيار الدولي ٢٩`,
        },
      },
      {
        purpose: G88_PURPOSES.monetaryPosition,
        direction: "CREDIT",
        amount,
        memo: {
          en: `Net monetary position restated (IAS 29) — ${entity.id}`,
          ar: `المركز النقدي المعاد عرضه — المعيار الدولي ٢٩`,
        },
      },
    ];
  }
  return [
    {
      purpose: G88_PURPOSES.monetaryPosition,
      direction: "DEBIT",
      amount,
      memo: {
        en: `Net monetary position restated (IAS 29) — ${entity.id}`,
        ar: `المركز النقدي المعاد عرضه — المعيار الدولي ٢٩`,
      },
    },
    {
      purpose: G88_PURPOSES.netMonetaryGain,
      direction: "CREDIT",
      amount,
      memo: {
        en: `Net monetary position gain (IAS 29 restatement — ${entity.id})`,
        ar: `ربح المركز النقدي عند إعادة العرض وفق المعيار الدولي ٢٩`,
      },
    },
  ];
}

// -- the input shapes ----------------------------------------------------------

/** The index-series authoring act's input (the wire carries the loose
 * zod shape; the floors here hold the real validation). */
export interface CreateIndexSeriesInput {
  code: string;
  name: string;
  nameAr?: string | null;
  currencyCode: string;
  basis: string;
  /** The period → index-value map (the series' own observed band). */
  observations: Record<string, string>;
  /** **THE D-08 DESIGNATION LAW** — the cited OFFICIAL designation of the
   * hyperinflationary economy (IAS 29's own precondition). */
  designationEvidence: string;
  /** **THE D-05 SOURCE LAW** — the cited official-statistics source for
   * every observation. */
  sourceEvidence: string;
}

/** The restatement run act's input. */
export interface RunRestatementInput {
  code: string;
  asOf: string;
  /** **THE D-05 EVIDENCE LAW** — the cited restatement analysis (the
   * monetary-position classification is the run's own sourced figure). */
  evidence: string;
  /** The consumed index series — optional: absent, the run resolves the
   * tenant's base currency's OWN ACTIVE series (the designation gate's
   * own lookup); given, it must BE that designated series (the honest
   * refusal otherwise). */
  indexId?: string;
}

@Injectable()
export class HyperinflationService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // THE POSTING-ENGINE SEAM (D-04 — the monopoly law): every G-88
    // journal rides the STANDING PostingService (imported + injected,
    // never re-implemented, never a direct journal INSERT).
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  // -- the index-series register (D-05/D-08 — the designation surface) ----------

  /**
   * **THE AUTHORING ACT** — the per-economy price-index series: the
   * observations map (its own observed band, parsed + floored) + the
   * cited official designation (the D-08 law — no series without it, no
   * tenant flagged by guesswork) + the cited official-statistics source
   * (the D-05 law — no fabricated index values); lands DRAFT — the
   * designation itself is the activation act.
   */
  async createIndexSeries(
    input: CreateIndexSeriesInput,
    actorId: string | null,
  ): Promise<store.IndexSeriesRow> {
    const code = hyperinflationCodeFloor(input.code);
    const name = input.name.trim();
    if (name.length === 0 || name.length > 160) {
      throw new HyperinflationIndexInputInvalidError(
        "the series name is 1…160 characters",
      );
    }
    const nameAr = input.nameAr === undefined || input.nameAr === null
      ? null
      : input.nameAr.trim();
    if (nameAr !== null && (nameAr.length === 0 || nameAr.length > 160)) {
      throw new HyperinflationIndexInputInvalidError(
        "the series' Arabic name is 1…160 characters",
      );
    }
    const currencyCode = input.currencyCode.trim();
    if (!CURRENCY_SHAPE.test(currencyCode)) {
      throw new HyperinflationIndexInputInvalidError(
        `the currency '${input.currencyCode}' is not a 3-letter ISO code`,
      );
    }
    const basis = input.basis.trim();
    if (basis.length === 0 || basis.length > 160) {
      throw new HyperinflationIndexInputInvalidError(
        "the index basis is 1…160 characters (e.g. 'CPI, general index, 2018=100')",
      );
    }
    // THE OBSERVATIONS' OWN FLOOR (the series' observed band).
    const observations = parseIndexObservations(input.observations);
    // **THE D-08 DESIGNATION LAW** — no series without its cited official
    // designation of the hyperinflationary economy (IAS 29's own
    // precondition — the typed refusal, never a guesswork flag).
    const designationEvidence = input.designationEvidence.trim();
    if (designationEvidence.length === 0 || designationEvidence.length > 2_000) {
      throw new HyperinflationIndexDesignationEvidenceRequiredError();
    }
    // **THE D-05 SOURCE LAW** — no observations without their cited
    // official-statistics source.
    const sourceEvidence = input.sourceEvidence.trim();
    if (sourceEvidence.length === 0 || sourceEvidence.length > 2_000) {
      throw new HyperinflationIndexSourceEvidenceRequiredError();
    }
    if ((await store.findIndexSeriesByCode(code)) !== undefined) {
      throw new HyperinflationIndexCodeConflictError(code);
    }
    const series = await store.insertIndexSeriesDraft({
      code,
      name,
      nameAr,
      currencyCode,
      basis,
      observations: Object.fromEntries(observations.map((o) => [o.date, o.value])),
      designationEvidence,
      sourceEvidence,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.inflation_index_created",
      entityType: "inflation_index",
      entityId: series.id,
      actorId: actorId ?? undefined,
      after: {
        code,
        currencyCode,
        basis,
        observationCount: observations.length,
        designationEvidence,
        sourceEvidence,
      },
    });
    return series;
  }

  /**
   * **THE DESIGNATION ACT** — the one-active-per-currency supersede
   * ladder: the currency's currently-ACTIVE series RETIRES (an UPDATE,
   * never a delete) and this DRAFT activates on the same ambient tenant
   * transaction. The ACTIVE series IS the economy's verified
   * designation — the restatement run's own precondition (D-08).
   */
  async activateIndexSeries(
    indexId: string,
    actorId: string | null,
  ): Promise<store.IndexSeriesRow> {
    const series = await store.findIndexSeriesById(indexId);
    if (series === undefined) {
      throw new HyperinflationIndexNotFoundError(indexId);
    }
    if (series.status !== "DRAFT") {
      throw new HyperinflationIndexStatusInvalidError(
        series.status,
        "DRAFT (the designation act — a RETIRED series never re-enters, the honest ladder)",
      );
    }
    const prior = await store.findActiveIndexSeriesForCurrency(series.currencyCode);
    const activated = await store.supersedeIndexSeries(indexId, series.currencyCode);
    if (activated === undefined) {
      // a concurrent act moved the row — the honest refusal, never a
      // silent overwrite (the service floor is the one-active law's own
      // belt — 0263 §1 ships no partial unique index, disclosed).
      throw new HyperinflationIndexStatusInvalidError(
        "DRAFT",
        "DRAFT (the designation act — the row moved concurrently; the one-active law is this service's own floor)",
      );
    }
    await this.audit.record({
      action: "ifrs.inflation_index_designated",
      entityType: "inflation_index",
      entityId: indexId,
      actorId: actorId ?? undefined,
      before: { status: series.status, version: series.version },
      after: {
        status: activated.status,
        version: activated.version,
        currencyCode: series.currencyCode,
        designationEvidence: series.designationEvidence,
        superseded: prior === undefined ? null : { code: prior.code, id: prior.id },
      },
    });
    return activated;
  }

  /** The guarded RETIRED terminal (an UPDATE, never a delete — the economy
   * left honestly un-designated refuses its restatement runs typed). */
  async retireIndexSeries(
    indexId: string,
    actorId: string | null,
  ): Promise<store.IndexSeriesRow> {
    const series = await store.findIndexSeriesById(indexId);
    if (series === undefined) {
      throw new HyperinflationIndexNotFoundError(indexId);
    }
    if (series.status !== "DRAFT" && series.status !== "ACTIVE") {
      throw new HyperinflationIndexStatusInvalidError(
        series.status,
        "DRAFT or ACTIVE (the retire act — a RETIRED series never re-enters)",
      );
    }
    const retired = await store.retireIndexSeries(indexId);
    if (retired === undefined) {
      throw new HyperinflationIndexStatusInvalidError(
        series.status,
        "DRAFT or ACTIVE (the retire act)",
      );
    }
    await this.audit.record({
      action: "ifrs.inflation_index_retired",
      entityType: "inflation_index",
      entityId: indexId,
      actorId: actorId ?? undefined,
      before: { status: series.status, version: series.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  /** The index board (the register's own listing — every status, the
   * superseded series stay visible with their RETIRED terminals). */
  async indexBoard(): Promise<store.IndexSeriesRow[]> {
    return store.listIndexSeries();
  }

  /** The single series read (A7: unknown and foreign render identically
   * under RLS). */
  async indexSeries(indexId: string): Promise<store.IndexSeriesRow> {
    const series = await store.findIndexSeriesById(indexId);
    if (series === undefined) {
      throw new HyperinflationIndexNotFoundError(indexId);
    }
    return series;
  }

  // -- the bounded restatement run mode (D-03/D-08 — the G-88 engine) -----------

  /**
   * **THE BOUNDED RESTATEMENT RUN** (IAS 29 — THE G-88 SHAPE): one
   * append-only run per call — the entity's functional-currency economy's
   * DESIGNATED series (the ACTIVE index — **the D-08 gate: a run without
   * the verified designation is the typed refusal with ZERO residue**)
   * consumed + frozen at run time, the historical-cost statements'
   * monetary items (the engine's OWN journals folded READ-ONLY at the G-88
   * monetary purposes — the hyperinflation source's own journals
   * excluded, a restatement never feeds itself) restated by the index
   * from each line's transaction date to the reporting date → the
   * run's own restated figures + **THE NET-MONETARY GAIN/LOSS posted
   * through the standing engine** (ONE journal per run on the
   * single-use `release_{seq}` ladder) + **THE APPEND-ONLY RUN ROW**
   * (the consumed series + period frozen into the snapshot; the restated
   * figures in results — every run reproducible). A zero-gain/loss run
   * is the typed no-op refusal (a zero journal never posts).
   */
  async runRestatement(
    entityId: string,
    input: RunRestatementInput,
    actorId: string | null,
  ): Promise<{
    run: store.HyperinflationRunRow;
    computation: HyperinflationRestatementComputation;
    journalEntryId: string;
    entryNo: string | null;
  }> {
    // THE ENTITY PLANE — the 034 machinery's OWN register (the sanctioned
    // read-only probe, never a second group register).
    const entity = await findGroupEntityById(entityId);
    if (entity === undefined) {
      throw new HyperinflationEntityNotFoundError(entityId);
    }
    // THE INPUT FLOORS (the run code + the ISO as-of + the D-05
    // evidence citation).
    const code = hyperinflationCodeFloor(input.code, "run");
    const asOf = hyperinflationIsoDateFloor(
      input.asOf,
      "as-of (reporting) date",
      runInputInvalid,
    );
    const evidence = input.evidence.trim();
    if (evidence.length === 0 || evidence.length > 2_000) {
      throw new HyperinflationRunEvidenceRequiredError(entityId);
    }
    if ((await store.findHyperinflationRunByCode(code)) !== undefined) {
      throw new HyperinflationRunCodeConflictError(code);
    }
    // **THE SINGLE-CURRENCY LAW** — the G-88 journal posts through the
    // engine at the tenant's base; the designated series is the base
    // currency's own (never a guessed rate).
    const baseCurrency = await ownTenantBaseCurrency();
    // **THE VERIFIED-DESIGNATION GATE (D-08/BR-115)** — the restatement
    // mode REFUSES unless the entity's functional-currency economy
    // carries a verified designation: the ACTIVE index series for the
    // base currency, its designation evidence the cited official act.
    // The typed refusal with ZERO residue (no journal, no run row) —
    // no tenant flagged by guesswork, ever.
    let series: store.IndexSeriesRow;
    if (input.indexId !== undefined) {
      const named = await store.findIndexSeriesById(input.indexId);
      if (named === undefined) {
        throw new HyperinflationIndexNotFoundError(input.indexId);
      }
      if (named.currencyCode !== baseCurrency) {
        throw new HyperinflationIndexCurrencyUnsupportedError(
          named.currencyCode,
          baseCurrency,
        );
      }
      if (named.status !== "ACTIVE") {
        throw new HyperinflationNotDesignatedError({ entityId, currencyCode: baseCurrency });
      }
      series = named;
    } else {
      const active = await store.findActiveIndexSeriesForCurrency(baseCurrency);
      if (active === undefined) {
        throw new HyperinflationNotDesignatedError({ entityId, currencyCode: baseCurrency });
      }
      series = active;
    }
    // THE CONSUMED SERIES' OWN OBSERVED BAND (the frozen walk the run
    // restates by — parsed + floored, never a re-derived interpolation).
    const observations = parseIndexObservations(series.observations);
    // THE MONETARY-POSITION FOLD — the engine's OWN historical-cost
    // journals (read-only; the hyperinflation source excluded).
    const lines = await store.foldMonetaryPosition(asOf);
    // THE PURE RESTATEMENT FOLD (the exact IAS 29 math + the bounded-run
    // law — every refusal BEFORE any posting: zero residue).
    const computation = computeHyperinflationRestatement({
      code,
      asOf,
      observations,
      lines,
    });
    // THE NO-OP REFUSAL (the DbRunNoOpError class): a run whose restated
    // net monetary position equals the historical posts nothing — a zero
    // journal never posts.
    if (computation.direction === "NONE") {
      throw new HyperinflationRunNoOpError({ entityRef: entity.id, asOf });
    }
    // **THE G-88 JOURNAL — the net-monetary gain/loss posting** (ONE
    // journal per run, the single-use release_{seq} ladder — the next
    // seq = the entity's standing releases + 1, a concurrent double-run
    // falling to the INV-013 unique index as the final belt).
    const seq = (await store.hyperinflationReleaseCount(entityId)) + 1;
    const spec: JournalSpec = {
      source: {
        docType: HYPERINFLATION_SOURCE_TYPE,
        docId: entityId,
        operation: hyperinflationReleaseOperation(seq),
      },
      entryDate: asOf,
      reference: code,
      description: {
        en: `IAS 29 restatement run ${code} — the net monetary position ${computation.direction === "LOSS" ? "loss" : "gain"} ${new Decimal(computation.netMonetaryGainLoss).abs().toFixed(4)} (the historical net ${computation.historicalNetMonetaryPosition} restated to ${computation.restatedNetMonetaryPosition} by the index ${series.code} at ${computation.indexAtReportingDate}; the cited restatement analysis: ${evidence})`.slice(
          0,
          2_000,
        ),
        ar: `تشغيل إعادة العرض وفق المعيار الدولي ٢٩ ${code} — ${computation.direction === "LOSS" ? "خسارة" : "ربح"} المركز النقدي عبر المحرك`,
      },
      currency: baseCurrency,
      lines: buildG88Lines({ id: entity.id }, computation),
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    // **THE APPEND-ONLY RUN ROW** (D-03 — the consumed series + period
    // frozen into the snapshot, the restated figures in results; the
    // COMPLETED ⇔ journal shape holds by construction).
    const run = await store.insertHyperinflationRun({
      code,
      entityId,
      indexId: series.id,
      asOf,
      currencyCode: baseCurrency,
      netMonetaryExposure: computation.historicalNetMonetaryPosition,
      netMonetaryGainLoss: computation.netMonetaryGainLoss,
      journalId: posted.journalEntryId,
      restatementSnapshot: {
        indexId: series.id,
        indexCode: series.code,
        indexVersion: series.version,
        currencyCode: series.currencyCode,
        basis: series.basis,
        designationEvidence: series.designationEvidence,
        sourceEvidence: series.sourceEvidence,
        observations: Object.fromEntries(observations.map((o) => [o.date, o.value])),
        asOf,
        evidence,
      },
      results: {
        asOf,
        indexAtReportingDate: computation.indexAtReportingDate,
        historicalNetMonetaryPosition: computation.historicalNetMonetaryPosition,
        restatedNetMonetaryPosition: computation.restatedNetMonetaryPosition,
        netMonetaryGainLoss: computation.netMonetaryGainLoss,
        direction: computation.direction,
        lineCount: computation.lineCount,
        lines: computation.lines,
      },
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.hyperinflation_run_completed",
      entityType: "hyperinflation_run",
      entityId: run.id,
      actorId: actorId ?? undefined,
      before: {
        historicalNetMonetaryPosition: computation.historicalNetMonetaryPosition,
      },
      after: {
        runCode: code,
        entityId,
        asOf,
        indexCode: series.code,
        netMonetaryGainLoss: computation.netMonetaryGainLoss,
        direction: computation.direction,
        restatedNetMonetaryPosition: computation.restatedNetMonetaryPosition,
        journalEntryId: posted.journalEntryId,
        monetaryLineCount: computation.lineCount,
      },
    });
    return {
      run,
      computation,
      journalEntryId: posted.journalEntryId,
      entryNo: posted.entryNo,
    };
  }

  // -- the run-history board (D-03 — the append-only read plane) ----------------

  /** **THE RUN-HISTORY BOARD** — the append-only ledger read
   * chronologically (the entity's own runs when the axis is given; every
   * row with its frozen index snapshot + its persisted restated figures;
   * this service NEVER mutates history — a run row is a fact, re-runs
   * are NEW rows). */
  async runBoard(entityId?: string): Promise<store.HyperinflationRunRow[]> {
    return store.listHyperinflationRuns(entityId);
  }

  /** The single run read (A7: unknown and foreign render identically
   * under RLS). */
  async run(runId: string): Promise<store.HyperinflationRunRow> {
    const row = await store.findHyperinflationRunById(runId);
    if (row === undefined) {
      throw new HyperinflationRunNotFoundError(runId);
    }
    return row;
  }
}
