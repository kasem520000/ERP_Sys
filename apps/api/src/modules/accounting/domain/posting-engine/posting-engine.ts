import { Decimal } from "@erp/domain-core";

import {
  JournalSpec,
  PostingPlan,
  type Direction,
  type JournalLineSpec,
} from "./journal-spec";
import {
  checkDimensionCompleteness,
  resolveRequiredDimensions,
  type DimensionDefinition,
  type DimensionHotSlot,
  type LineDimensionStamps,
} from "../dimension-completeness";
import {
  accountArchived,
  accountNotPostable,
  alreadyPosted,
  currencyMismatch,
  dimensionConfigInvalid,
  dimensionRequired,
  dimensionSlotMismatch,
  dimensionStampInvalid,
  dimensionValueUnknown,
  employeeInactive,
  employeeNotFound,
  entryNotBalanced,
  invalidAmount,
  missingFxRate,
  missingPartnerOnControl,
  payrollAccountEngineOnly,
  periodLocked,
  periodNotFound,
  projectClosed,
  projectNotFound,
  purposeNotMapped,
  bookTagInvalid,
} from "./posting-errors";

/**
 * The posting engine (PHASE-007 T6; POSTING_ENGINE.md; ADR-0007) — a PURE
 * domain service with ZERO infrastructure dependencies (no HTTP, no queue,
 * no SQL): every read flows through the `PostingReadModel` port, which the
 * infrastructure wires to the caller's open transaction. The validation
 * pipeline 1–8 runs IN ORDER; the first failure aborts with the typed error
 * from §3 and ZERO residue (nothing has been written — the write phase is
 * the application layer's single transaction around the returned plan).
 *
 * Decimal policy (ADR-0009): all math is exact decimal.js on canonical
 * strings; base amounts are rounded half-up to 4dp (NUMERIC(19,4)) at
 * conversion, and the caller must pre-balance — line-level FX rounding may
 * not create drift (INV-002).
 */

/** Read port — the engine's ONLY window to data. */
export interface PostingReadModel {
  /** INV-013 idempotency probe by (tenant, source_type, source_id, operation). */
  findEntryBySourceKey(
    sourceType: string,
    sourceId: string | null,
    operation: string,
  ): Promise<{ id: string; entryNo: string | null; status: "POSTED" | "REVERSED" } | undefined>;
  /** Period for a date: REGULAR wins over special windows. */
  findPeriodForDate(
    entryDate: string,
  ): Promise<
    | { id: string; status: "OPEN" | "SOFT_CLOSED" | "LOCKED"; startDate: string; endDate: string }
    | undefined
  >;
  findPeriodById(periodId: string): Promise<
    | { id: string; status: "OPEN" | "SOFT_CLOSED" | "LOCKED"; startDate: string; endDate: string }
    | undefined
  >;
  findAccount(accountId: string): Promise<
    | {
        id: string;
        code: string;
        status: "ACTIVE" | "ARCHIVED";
        isPostable: boolean;
        currencyCode: string | null;
        /** PHASE-053 (W-53 — T-03): the account's required_dimensions
         * jsonb (the RAW value — the fold's fail-closed parse). */
        requiredDimensions: unknown;
      }
    | undefined
  >;
  /** Active purpose mapping (V1: exactly one active per purpose per tenant). */
  findActivePurposeAccount(purposeKey: string): Promise<{ accountId: string } | undefined>;
  /** PHASE-019 (§8): the projects dimension stamp target (mirrors
   * findActivePurposeAccount's shape). */
  findProject(
    projectId: string,
  ): Promise<{ id: string; status: "OPEN" | "CLOSED" } | undefined>;
  /** The active AR/AP control account ids (INV-009 subledger consistency). */
  findArApControlAccounts(): Promise<{ arControlAccountId: string; apControlAccountId: string }>;
  /** Tenant base currency (ISO-4217) for FX validation. */
  baseCurrency(): Promise<string>;
  /** PHASE-029 (BR-053): the account ids actively mapped to the six
   * payroll purposes — the manual-journal source guard's set. Lazy: the
   * model implementation fetches once per post when asked. */
  findPayrollPurposeAccounts(): Promise<ReadonlySet<string>>;
  /** PHASE-053 (W-53 — T-03): the analytic dimension definitions register
   * — the fold's own input (fetched lazily, ONLY when the check is armed;
   * zero overhead on the flag-OFF path). */
  findDimensionDefinitions(): Promise<readonly DimensionDefinition[]>;
  /** PHASE-053 (W-53 — T-03): the accounting.dimensions entitlement probe
   * (the plan flag — at the declared neutral zero unless the tenant's plan
   * carries it; the flag OFF = the INV-038 check SILENT, the plan's own
   * law — fetched once per post). */
  isDimensionsCheckEnabled(): Promise<boolean>;
  /** PHASE-053 (W-53 — T-03): the EMPLOYEE hot slot's registry (the
   * employees table — the FK-class verification the fold delegates to
   * the service layer; lazy + cached per post like projects). */
  findEmployee(employeeId: string): Promise<
    | { id: string; status: "ACTIVE" | "SUSPENDED" | "TERMINATED" }
    | undefined
  >;
}

const MONEY_4DP = { precision: 19, scale: 4 } as const;
const RATE_8DP = { precision: 19, scale: 8 } as const;

function dec(value: string): Decimal {
  return new Decimal(value);
}

/** Round half-up to the journal money scale (4dp — ADR-0009 NUMERIC(19,4)). */
function money(value: Decimal): string {
  return value.toDecimalPlaces(MONEY_4DP.scale, Decimal.ROUND_HALF_UP).toFixed(4);
}

/** Round half-up to the stored rate scale (8dp). */
function rate(value: Decimal): string {
  return value.toDecimalPlaces(RATE_8DP.scale, Decimal.ROUND_HALF_UP).toFixed(8);
}

/** The uuid shape (the hot-slot stamps' fail-closed face ahead of the
 * journal_lines column floors — a malformed stamp is a typed refusal,
 * never a raw 22P02 at INSERT). */
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The stamps of a spec line (the fold's input shape). */
function stampsOf(line: JournalLineSpec): LineDimensionStamps {
  return {
    departmentId: line.departmentId,
    regionId: line.regionId,
    channelId: line.channelId,
    employeeId: line.employeeId,
    dimensions: line.dimensions,
  };
}

/** The shape laws that hold WHENEVER stamps are present (flag-independent:
 * the fail-closed face of the additive columns themselves — a malformed
 * stamp never reaches the INSERT). */
function assertStampShapes(spec: JournalSpec): void {
  for (let index = 0; index < spec.lines.length; index += 1) {
    const line = spec.lines[index]!;
    const lineNo = index + 1;
    const hotSlots: readonly [DimensionHotSlot, string | undefined][] = [
      ["DEPARTMENT", line.departmentId],
      ["REGION", line.regionId],
      ["CHANNEL", line.channelId],
      ["EMPLOYEE", line.employeeId],
    ];
    for (const [slot, value] of hotSlots) {
      if (value === undefined || value === null || value === "") continue;
      if (!UUID_SHAPE.test(value)) {
        throw dimensionStampInvalid({
          lineNo,
          path: `line[${lineNo}].${slot.toLowerCase()}_id`,
          reason: `the ${slot.toLowerCase()} stamp must be a uuid (got ${JSON.stringify(value)})`,
        });
      }
    }
    const bag = line.dimensions;
    if (bag === undefined || bag === null) continue;
    if (typeof bag !== "object" || Array.isArray(bag)) {
      throw dimensionStampInvalid({
        lineNo,
        path: `line[${lineNo}].dimensions`,
        reason: "the BAG stamps must be a {definitionCode: valueId} string record",
      });
    }
    for (const [code, value] of Object.entries(bag)) {
      if (typeof value !== "string" || value.length === 0) {
        throw dimensionStampInvalid({
          lineNo,
          path: `line[${lineNo}].dimensions.${code}`,
          reason: "the BAG stamp values must be non-empty value ids",
        });
      }
    }
  }
}

export class PostingEngine {
  /**
   * Validation pipeline 1–8 (POSTING_ENGINE.md §2). Steps 1–7 produce the
   * resolved `PostingPlan`; step 8 (the write) belongs to the application
   * layer's transaction around this plan. First failure aborts — pipeline
   * ORDER is part of the contract (tested).
   */
  async post(spec: JournalSpec, model: PostingReadModel): Promise<PostingPlan> {
    // (1) Idempotency (INV-013): an existing entry for the same source key
    // is the application layer's replay path — it surfaces ALREADY_POSTED
    // semantics through PostService, which returns the stored result.
    const existing = spec.source.docId !== null
      ? await model.findEntryBySourceKey(spec.source.docType, spec.source.docId, spec.source.operation)
      : undefined;
    if (existing !== undefined) {
      throw alreadyPosted({
        sourceType: spec.source.docType,
        sourceId: spec.source.docId ?? "",
        operation: spec.source.operation,
      });
    }

    // (1b) THE DUAL-BOOK FLOOR (PHASE-053 W-58 — item 17/R-02/D-14, the
    // ruling (د)): a book-tagged entry is a tenant-authored RECONCILING
    // adjusting journal — the manual `journal_entry` source ONLY; every
    // operational posting source refused BY NAME (never auto-created;
    // the 0141 CHECK is the DB backstop).
    if (spec.book !== undefined) {
      if (spec.source.docType !== "journal_entry") {
        throw bookTagInvalid({ book: spec.book, sourceType: spec.source.docType });
      }
      if (spec.book !== "ZAKAT") {
        throw bookTagInvalid({ book: spec.book, sourceType: spec.source.docType });
      }
    }

    // (2) Schema-level: ≥ 2 lines, ≥ 1 debit, ≥ 1 credit, amounts > 0.
    if (!Array.isArray(spec.lines) || spec.lines.length < 2) {
      throw entryNotBalanced({ debit: "0", credit: "0" });
    }
    let hasDebit = false;
    let hasCredit = false;
    for (const line of spec.lines) {
      const amount = dec(line.amount);
      if (!amount.isFinite() || amount.lte(0)) {
        throw invalidAmount({ amount: line.amount });
      }
      if (line.direction === "DEBIT") hasDebit = true;
      else if (line.direction === "CREDIT") hasCredit = true;
      else throw invalidAmount({ amount: `direction:${String(line.direction)}` });
      if (line.purpose === undefined && line.accountId === undefined) {
        throw purposeNotMapped({ purposeKey: "<missing purpose or accountId>" });
      }
    }
    if (!hasDebit || !hasCredit) {
      throw entryNotBalanced({ debit: hasDebit ? "1+" : "0", credit: hasCredit ? "1+" : "0" });
    }

    // (2b) PHASE-053 (W-53 — T-03): the dimension stamps' shape laws —
    //     whenever stamps are present, flag-independent (a malformed
    //     stamp is a typed refusal, never a raw column-floor crash).
    assertStampShapes(spec);

    // (3) Currency/FX: currency known; rate required and > 0 when ≠ base;
    //     base amounts computed; balance must hold in base currency.
    const base = await model.baseCurrency();
    const isForeign = spec.currency !== base;
    let effectiveRate: Decimal;
    if (isForeign) {
      if (spec.exchangeRate === undefined || spec.exchangeRate === "") {
        throw missingFxRate({ currency: spec.currency, base });
      }
      effectiveRate = dec(spec.exchangeRate);
      if (!effectiveRate.isFinite() || effectiveRate.lte(0)) {
        throw invalidAmount({ amount: `rate:${spec.exchangeRate}` });
      }
    } else {
      // Base currency: the stored rate is always exactly 1 (INV-008).
      effectiveRate = new Decimal(1);
    }
    const storedRate = isForeign ? rate(effectiveRate) : "1";
    effectiveRate = dec(storedRate);

    // (4) Period: OPEN only (INV-011). Explicit override serves the special
    //     OPENING/CLOSING windows; date resolution prefers REGULAR periods.
    const period =
      spec.fiscalPeriodId !== undefined
        ? await model.findPeriodById(spec.fiscalPeriodId)
        : await model.findPeriodForDate(spec.entryDate);
    if (period === undefined) {
      throw periodNotFound({ entryDate: spec.entryDate });
    }
    if (spec.fiscalPeriodId !== undefined) {
      if (spec.entryDate < period.startDate || spec.entryDate > period.endDate) {
        throw periodNotFound({
          entryDate: `${spec.entryDate} outside explicit period ${period.startDate}..${period.endDate}`,
        });
      }
    }
    if (period.status === "LOCKED") {
      throw periodLocked({ entryDate: spec.entryDate, status: period.status });
    }
    if (period.status === "SOFT_CLOSED" && spec.softCloseReason === undefined) {
      // PC-02: soft-closed posting needs permission + reason; the permission
      // check is the HTTP layer's duty — the engine demands the reason here.
      throw periodLocked({ entryDate: spec.entryDate, status: period.status });
    }

    // (5) Account resolution: purposes → active mappings; postable active
    //     leaves (INV-004); currency-compatible (INV-005).
    const { arControlAccountId, apControlAccountId } = await model.findArApControlAccounts();
    // PHASE-029 (BR-053): manual journals (source `journal_entry`) may
    // never touch the payroll-purpose accounts — payroll posts ONLY via
    // runs (G-29/G-30/G-31 module sources). The set is fetched lazily,
    // ONLY for the manual source (zero overhead for every other docType —
    // opening_balances/year_end_close keep their special-window rights).
    let payrollGuardAccounts: ReadonlySet<string> | undefined;
    if (spec.source.docType === "journal_entry") {
      payrollGuardAccounts = await model.findPayrollPurposeAccounts();
    }
    const resolved: PostingPlan["lines"] = [];
    const accountCache = new Map<string, Awaited<ReturnType<PostingReadModel["findAccount"]>>>();
    const projectCache = new Map<string, { id: string; status: "OPEN" | "CLOSED" }>();
    for (const line of spec.lines) {
      let accountId: string;
      let purposeKey: string | undefined;
      if (line.purpose !== undefined) {
        const mapping = await model.findActivePurposeAccount(line.purpose);
        if (mapping === undefined) {
          // Fail closed — never post to a fallback (CHART_OF_ACCOUNTS §2).
          throw purposeNotMapped({ purposeKey: line.purpose });
        }
        accountId = mapping.accountId;
        purposeKey = line.purpose;
      } else {
        accountId = line.accountId!;
      }
      let account = accountCache.get(accountId);
      if (account === undefined) {
        account = await model.findAccount(accountId);
        accountCache.set(accountId, account);
      }
      if (account === undefined) {
        // Unknown/foreign ids surface as the postable violation (A7 keeps
        // the HTTP face a 404; the engine treats it as unpostable).
        throw accountNotPostable({ accountId });
      }
      if (account.status === "ARCHIVED") {
        throw accountArchived({ accountId, code: account.code });
      }
      if (!account.isPostable) {
        throw accountNotPostable({ accountId, code: account.code });
      }
      if (account.currencyCode !== null && account.currencyCode !== spec.currency) {
        throw currencyMismatch({
          accountId,
          accountCurrency: account.currencyCode,
          entryCurrency: spec.currency,
        });
      }
      const isArApControl =
        accountId === arControlAccountId || accountId === apControlAccountId;
      // PHASE-029 (BR-053) — the manual-journal source guard: a
      // journal_entry-sourced line whose resolved account is mapped to a
      // payroll purpose dies typed (PAYROLL_ACCOUNT_ENGINE_ONLY). Covers
      // both the purpose-keyed line AND the explicit-accountId smuggle.
      if (
        payrollGuardAccounts !== undefined &&
        payrollGuardAccounts.has(accountId)
      ) {
        throw payrollAccountEngineOnly({
          accountId,
          purposeKey: purposeKey,
          sourceType: spec.source.docType,
        });
      }
      // (6) Subledger consistency: AR/AP control lines carry partnerId
      //     (INV-009). Tax lines carry taxCodeId — enforced at PHASE-009
      //     when tax codes exist; the column travels now.
      if (isArApControl && line.partnerId === undefined) {
        throw missingPartnerOnControl({
          accountId,
          purposeKey: purposeKey ?? "AR/AP_CONTROL",
        });
      }
      // (6b) PHASE-019 (§8): the projects dimension stamp — the unknown id
      // fails closed (no fallback dimension) and a CLOSED project rejects
      // NEW stamps (posted history stays). Cached per post like accounts.
      if (line.projectId !== undefined && !projectCache.has(line.projectId)) {
        const found = await model.findProject(line.projectId);
        if (found === undefined) {
          throw projectNotFound({ projectId: line.projectId });
        }
        if (found.status !== "OPEN") {
          throw projectClosed({ projectId: line.projectId });
        }
        projectCache.set(line.projectId, found);
      }
      const baseAmount = isForeign
        ? money(dec(line.amount).times(effectiveRate))
        : money(dec(line.amount));
      resolved.push({
        lineNo: resolved.length + 1,
        accountId,
        purposeKey,
        direction: line.direction,
        amount: money(dec(line.amount)),
        baseAmount,
        partnerId: line.partnerId,
        itemId: line.itemId,
        costCenterId: line.costCenterId,
        taxCodeId: line.taxCodeId,
        projectId: line.projectId,
        // PHASE-053 (W-53 — T-03): the dimension stamps ride the engine's
        // OWN line assembly (never a post-hoc rewrite) into the write plan.
        departmentId: line.departmentId,
        regionId: line.regionId,
        channelId: line.channelId,
        employeeId: line.employeeId,
        dimensions: line.dimensions,
        memo: line.memo,
        isArApControl,
      });
    }

    // (6c) PHASE-053 (W-53 — T-03, INV-038): THE ANALYTIC-DIMENSION
    //     COMPLETENESS CHECK — wired INSIDE the posting engine's
    //     verification loop, gated by the accounting.dimensions plan
    //     flag (the flag OFF = the check SILENT — the plan's own law).
    //     Fail-closed on the account's required_dimensions config; the
    //     typed refusals name the missing dimension BY PATH; zero residue
    //     (the write phase is step 8 — nothing is written yet).
    if (await model.isDimensionsCheckEnabled()) {
      const definitions = await model.findDimensionDefinitions();
      const byHotSlot = new Map<DimensionHotSlot, DimensionDefinition[]>();
      for (const definition of definitions) {
        if (definition.kind !== "HOT" || definition.hotSlot === null) continue;
        const bucket = byHotSlot.get(definition.hotSlot) ?? [];
        bucket.push(definition);
        byHotSlot.set(definition.hotSlot, bucket);
      }
      const employeeCache = new Map<
        string,
        { id: string; status: "ACTIVE" | "SUSPENDED" | "TERMINATED" } | undefined
      >();
      for (let index = 0; index < spec.lines.length; index += 1) {
        const line = spec.lines[index]!;
        const resolvedLine = resolved[index]!;
        const account = accountCache.get(resolvedLine.accountId);
        const requiredDimensions = account === undefined ? [] : account.requiredDimensions;
        const stamps = stampsOf(line);
        // (6c.1) The config surface fails closed (an unknown code, an
        //        INACTIVE definition, or a non-array shape is a typed
        //        refusal — never a silent default).
        const resolution = resolveRequiredDimensions(requiredDimensions, definitions);
        for (const failure of resolution.failures) {
          if (failure.kind === "DIMENSION_CONFIG_SHAPE") {
            throw dimensionConfigInvalid({
              accountId: resolvedLine.accountId,
              reason: failure.reason,
            });
          }
          throw dimensionConfigInvalid({
            accountId: resolvedLine.accountId,
            reason:
              failure.kind === "DIMENSION_UNKNOWN"
                ? "the code is not in the definitions register"
                : "the definition is INACTIVE",
            code: failure.code,
          });
        }
        // (6c.2) INV-038's own check: every required dimension stamped on
        //        its legal seat, every stamp a REGISTERED value.
        for (const failure of checkDimensionCompleteness(
          { lineNo: resolvedLine.lineNo, stamps },
          resolution.required,
        )) {
          if (failure.kind === "DIMENSION_REQUIRED") {
            throw dimensionRequired({
              dimensionCode: failure.dimensionCode,
              path: failure.path,
              lineNo: resolvedLine.lineNo,
            });
          }
          if (failure.kind === "DIMENSION_VALUE_UNKNOWN") {
            throw dimensionValueUnknown({
              dimensionCode: failure.dimensionCode,
              valueId: failure.valueId,
              path: failure.path,
              lineNo: resolvedLine.lineNo,
            });
          }
          throw dimensionSlotMismatch({
            dimensionCode: failure.dimensionCode,
            path: failure.path,
            lineNo: resolvedLine.lineNo,
          });
        }
        // (6c.3) The PRESENT-stamp registry laws (beyond the required set —
        //        a stamp that IS present must be a registered value of its
        //        slot's ACTIVE definitions; the EMPLOYEE slot's registry is
        //        the employees table: existence + ACTIVE, the projects
        //        precedent's own class).
        const hotPresents: readonly [DimensionHotSlot, string | null | undefined][] = [
          ["DEPARTMENT", stamps.departmentId],
          ["REGION", stamps.regionId],
          ["CHANNEL", stamps.channelId],
        ];
        for (const [slot, value] of hotPresents) {
          if (value === undefined || value === null || value === "") continue;
          const slotDefinitions = (byHotSlot.get(slot) ?? []).filter(
            (definition) => definition.status === "ACTIVE",
          );
          const registered = slotDefinitions.some((definition) =>
            definition.values.some((candidate) => candidate.code === value),
          );
          if (!registered) {
            throw dimensionValueUnknown({
              dimensionCode: slotDefinitions.length > 0 ? slotDefinitions[0]!.code : slot.toLowerCase(),
              valueId: value,
              path: `line[${resolvedLine.lineNo}].${slot.toLowerCase()}_id`,
              lineNo: resolvedLine.lineNo,
            });
          }
        }
        const employeeStamp = stamps.employeeId;
        if (employeeStamp !== undefined && employeeStamp !== null && employeeStamp !== "") {
          if (!employeeCache.has(employeeStamp)) {
            employeeCache.set(employeeStamp, await model.findEmployee(employeeStamp));
          }
          const employee = employeeCache.get(employeeStamp);
          if (employee === undefined) {
            throw employeeNotFound({ employeeId: employeeStamp, lineNo: resolvedLine.lineNo });
          }
          if (employee.status !== "ACTIVE") {
            throw employeeInactive({
              employeeId: employeeStamp,
              status: employee.status,
              lineNo: resolvedLine.lineNo,
            });
          }
        }
      }
    }

    // (7) Balanced: Σdebit = Σcredit in document AND base currency, 0
    //     tolerance (INV-001/002) — residuals must be explicit lines.
    const sums = balanceOf(resolved);
    if (sums.debit.comparedTo(sums.credit) !== 0) {
      throw entryNotBalanced({
        debit: sums.debit.toFixed(4),
        credit: sums.credit.toFixed(4),
      });
    }
    if (sums.baseDebit.comparedTo(sums.baseCredit) !== 0) {
      throw entryNotBalanced({
        debit: sums.debit.toFixed(4),
        credit: sums.credit.toFixed(4),
        baseDebit: sums.baseDebit.toFixed(4),
        baseCredit: sums.baseCredit.toFixed(4),
      });
    }

    // (8) Write phase: the returned plan is executed by the application
    //     layer inside ONE transaction (entry + lines + subledger + audit
    //     + source-status update); partial failure ⇒ full rollback.
    return {
      spec,
      fiscalPeriodId: period.id,
      exchangeRate: storedRate,
      effectiveRate: storedRate,
      lines: resolved,
    };
  }

  /** Postability probe without posting (POSTING_ENGINE.md §1). */
  async isDatePostable(entryDate: string, model: PostingReadModel): Promise<boolean> {
    const period = await model.findPeriodForDate(entryDate);
    return period !== undefined && period.status === "OPEN";
  }
}

/** Σdebit / Σcredit in document and base currency (exact decimals). */
export function balanceOf(lines: readonly { direction: Direction; amount: string; baseAmount: string }[]): {
  debit: Decimal;
  credit: Decimal;
  baseDebit: Decimal;
  baseCredit: Decimal;
} {
  let debit = new Decimal(0);
  let credit = new Decimal(0);
  let baseDebit = new Decimal(0);
  let baseCredit = new Decimal(0);
  for (const line of lines) {
    if (line.direction === "DEBIT") {
      debit = debit.plus(dec(line.amount));
      baseDebit = baseDebit.plus(dec(line.baseAmount));
    } else {
      credit = credit.plus(dec(line.amount));
      baseCredit = baseCredit.plus(dec(line.baseAmount));
    }
  }
  return { debit, credit, baseDebit, baseCredit };
}

/** Helper for callers composing specs from draft rows. */
export function lineOf(partial: Partial<JournalLineSpec> & { direction: Direction; amount: string }): JournalLineSpec {
  return {
    purpose: partial.purpose,
    accountId: partial.accountId,
    direction: partial.direction,
    amount: partial.amount,
    partnerId: partial.partnerId,
    itemId: partial.itemId,
    costCenterId: partial.costCenterId,
    taxCodeId: partial.taxCodeId,
    projectId: partial.projectId,
    departmentId: partial.departmentId,
    regionId: partial.regionId,
    channelId: partial.channelId,
    employeeId: partial.employeeId,
    dimensions: partial.dimensions,
    memo: partial.memo,
  };
}
