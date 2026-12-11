import { Inject, Injectable } from "@nestjs/common";
import { Decimal, Money, isCurrencyCode } from "@erp/domain-core";

import {
  withPlatformScope,
  withTenant,
  withTenantOnTx,
  type TenantDb,
} from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { childLogger } from "../../../infra/observability/logger";
import { platformTenantExists } from "../infrastructure/snapshot.store";
import { findRow as findQuotaRow } from "../infrastructure/quota.store";
import * as store from "../infrastructure/finops.store";
import {
  FinopsCsvShapeError,
  FinopsLineInvalidError,
  FinopsPeriodInvalidError,
  FinopsSourceInvalidError,
} from "../domain/finops-errors";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-12, dated 2026-12-11): THE FINOPS
 * SERVICE — the cloud-billing ingestion over the DOCUMENTED CSV SHAPE
 * (docs/operations/FINOPS.md §2) + the per-tenant/module allocation
 * views (D-17's letter: «finops_cost_records ingests cloud billing
 * exports joined to the quota usage counters; the allocation views
 * (per tenant/module) read through the analytics dataset law — the
 * governed `ops_finops` dataset rides the 057 registry — with the
 * console view under platform.finops»).
 *
 * THE INGESTION LAW (validation-first, never a half-import): the ENTIRE
 * CSV parses and validates BEFORE any row lands — a typed refusal names
 * the line number and the reason, and NO row of a refused import ever
 * reaches the register. The insert is IDEMPOTENT on 0194's natural key
 * (UNIQUE NULLS NOT DISTINCT over (source, billing_period, service,
 * tenant_id, module)): the re-ingest of the same export line SKIPS,
 * counted honestly as `skipped` — never a re-doubled sum, never an
 * edited line (append-only evidence: corrections arrive as new lines).
 *
 * THE TENANT-AXIS SCOPING (0194 §4's RLS policy, honored — never
 * bypassed): a tenant-labeled line inserts under the TENANT GUC (the
 * per-operation withTenantOnTx on the ONE platform UoW); a shared
 * (empty-tenant) line inserts under the platform GUC. The tenant axis
 * is validated against the live tenants register (a shared line never
 * claims a dead tenant's id).
 *
 * THE ALLOCATION FORMULA (documented at docs/operations/FINOPS.md §3 —
 * THE FOUR-AXIS MEAN SHARE): each ACTIVE tenant with a quota row weighs
 * by the MEAN of its four normalized canon-axis shares (storage bytes ·
 * documents · API calls · report runs — each axis share = the tenant's
 * used / the fleet's total for that axis, from the W-157 counters); an
 * all-zero fleet splits EVENLY (never a zero-division); an EMPTY fleet
 * leaves the pool UNSPLIT (the honest verdict on the board — never a
 * fabricated share). The per-currency split is EXACT minor-unit
 * integer math (Decimal half-up per share, the rounding residue lands
 * on the highest-weight tenant so Σ allocated = pool EXACTLY — the
 * money discipline: storage numeric, math through domain-core, never a
 * JS float on a money axis).
 *
 * THE MODULE FOLD: the per-module axis is the billing export's own
 * attribution (the tenant-labeled lines grouped by module — the
 * operator's own labeling of the provider rows); the allocated shared
 * axis renders as its own fold, never smeared across modules (the
 * honest read: what the export attributed vs what the platform split).
 */

const log = childLogger({ module: "platform-finops" });

/** The ingestion's documented line cap (the operator's own export
 * batch — a bigger export arrives as multiple acts; the cap keeps one
 * UoW honest, documented at FINOPS.md §2). */
export const FINOPS_INGEST_MAX_LINES = 5000;

/** The documented CSV header — the exact contract (FINOPS.md §2). */
export const FINOPS_CSV_HEADER = [
  "billing_period",
  "service",
  "module",
  "tenant_id",
  "cost_amount",
  "currency",
] as const;

/** One parsed + validated export line (the pure parse's output). */
export interface ParsedFinopsLine {
  readonly billingPeriod: string;
  readonly service: string;
  readonly module: string | null;
  readonly tenantId: string | null;
  readonly costAmount: string;
  readonly currency: string;
}

/** THE RFC4180-LITE FIELD PARSER (the csvQuote twin — quoted fields
 * with "" escapes, commas inside quotes; a malformed quote refuses
 * typed naming the line). Pure, unit-spec'd (the colocated law). */
export function parseCsvFields(line: string, lineNo: number): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  let i = 0;
  while (i < line.length) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      current += char;
      i += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (char === ",") {
      fields.push(current);
      current = "";
      i += 1;
      continue;
    }
    current += char;
    i += 1;
  }
  if (inQuotes) {
    throw new FinopsLineInvalidError(lineNo, "unterminated quoted field");
  }
  fields.push(current);
  return fields;
}

/** The money wire shape (the Money.fromString rule, re-expressed for
 * the CSV seam: non-negative — the register's own CHECK floor). */
const COST_SHAPE = /^\d{1,15}(\.\d{1,4})?$/;
const PERIOD_SHAPE = /^[0-9]{4}-[0-9]{2}$/;
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The period's calendar floor (the DB CHECK pins the regex only; the
 * service seam adds the honest month 01..12). */
function periodValid(period: string): boolean {
  if (!PERIOD_SHAPE.test(period)) return false;
  const month = Number(period.slice(5, 7));
  return month >= 1 && month <= 12;
}

/**
 * THE PURE PARSE (validation-first — the unit spec's own surface):
 * the exact header, the six fields per line, the shape floors (period
 * calendar-honest, service 1..80, module empty|1..60, tenant empty|uuid,
 * cost the money wire shape, currency the supported set), the line
 * cap. Every refusal typed with the line number; NO DB touch here.
 */
export function parseFinopsCsv(csvText: string): readonly ParsedFinopsLine[] {
  const normalized = csvText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rawLines = normalized.split("\n");
  // The exact header (FINOPS.md §2 — quoted header fields refused: the
  // contract is the literal six names, machine-compared).
  if (rawLines.length === 0 || rawLines[0] !== FINOPS_CSV_HEADER.join(",")) {
    throw new FinopsCsvShapeError(
      `the first line must be the exact header '${FINOPS_CSV_HEADER.join(",")}'`,
    );
  }
  const dataLines = rawLines.slice(1).filter((line) => line.trim() !== "");
  if (dataLines.length === 0) {
    throw new FinopsCsvShapeError("no data lines after the header");
  }
  if (dataLines.length > FINOPS_INGEST_MAX_LINES) {
    throw new FinopsCsvShapeError(
      `${dataLines.length} lines exceed the documented cap of ${FINOPS_INGEST_MAX_LINES} — split the export into batches`,
    );
  }
  const parsed: ParsedFinopsLine[] = [];
  for (const [index, line] of dataLines.entries()) {
    const lineNo = index + 2; // 1-based, header included — the operator's own line count.
    const fields = parseCsvFields(line, lineNo);
    if (fields.length !== FINOPS_CSV_HEADER.length) {
      throw new FinopsLineInvalidError(
        lineNo,
        `expected ${FINOPS_CSV_HEADER.length} fields, got ${fields.length}`,
      );
    }
    const [period, service, module, tenantId, cost, currency] = fields as [
      string, string, string, string, string, string,
    ];
    if (!periodValid(period)) {
      throw new FinopsLineInvalidError(lineNo, `billing_period must be YYYY-MM (got '${period}')`);
    }
    if (service.length < 1 || service.length > 80) {
      throw new FinopsLineInvalidError(lineNo, `service must be 1..80 chars (got ${service.length})`);
    }
    if (module !== "" && (module.length < 1 || module.length > 60)) {
      throw new FinopsLineInvalidError(lineNo, "module must be empty or 1..60 chars");
    }
    if (tenantId !== "" && !UUID_SHAPE.test(tenantId)) {
      throw new FinopsLineInvalidError(lineNo, "tenant_id must be empty (the shared line) or a uuid");
    }
    if (!COST_SHAPE.test(cost)) {
      throw new FinopsLineInvalidError(
        lineNo,
        `cost_amount must be a non-negative decimal of <= 4 dp (got '${cost}')`,
      );
    }
    if (!isCurrencyCode(currency)) {
      throw new FinopsLineInvalidError(lineNo, `currency '${currency}' is not in the supported set`);
    }
    parsed.push({
      billingPeriod: period,
      service,
      module: module === "" ? null : module,
      tenantId: tenantId === "" ? null : tenantId,
      costAmount: cost,
      currency,
    });
  }
  return parsed;
}

/** One tenant's allocation row (the board's wire shape). */
export interface AllocationTenantRow {
  readonly tenantId: string;
  readonly name: string;
  /** The allocation weight (the four-axis mean share, normalized so the
   * fleet sums to 1 — the board self-documents the formula). */
  readonly weight: string;
  readonly currencies: readonly {
    readonly currency: string;
    readonly direct: string;
    readonly allocated: string;
    readonly total: string;
  }[];
  /** The direct lines' per-module fold (the export's own attribution). */
  readonly modules: readonly { readonly module: string; readonly cost: string }[];
}

/** The allocation board (the console view under platform.finops). */
export interface AllocationBoard {
  readonly period: string;
  readonly formula: "four-axis-mean";
  /** The shared (NULL-tenant) pool per currency — what the split divides. */
  readonly sharedPool: readonly { readonly currency: string; readonly cost: string; readonly lines: number }[];
  /** An EMPTY fleet leaves the pool unsplit — the honest verdict. */
  readonly fleetSize: number;
  readonly rows: readonly AllocationTenantRow[];
}

/** The four canon axes (0194's own vocabulary — the W-157 counters the
 * allocation weights ride; the order is the axes array's own). */
const WEIGHT_AXES = ["storage", "documents", "api_calls", "report_runs"] as const;

/** One fleet member's working state (mutable through the assembly —
 * frozen into the wire shape at the end). */
interface MemberWork {
  readonly tenantId: string;
  readonly name: string;
  readonly rows: readonly store.FinopsCostRow[];
  readonly axes: readonly number[] | undefined;
  weight: Decimal;
  directByCurrency: Map<string, Money[]>;
  modulesByCurrency: Map<string, Map<string, Money[]>>;
  currencies: { currency: string; direct: string; allocated: string; total: string }[];
}

@Injectable()
export class FinopsService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /**
   * THE INGESTION ACT (the console's operator act — audited): the
   * validation-first parse, then the idempotent inserts — ONE platform
   * UoW, the tenant-labeled lines through the per-operation tenant
   * scoping, the shared lines through the platform GUC. The counts
   * are the honest record (inserted vs skipped on the natural key).
   */
  async ingest(
    actorId: string | undefined,
    input: { readonly source: string; readonly csv: string },
  ): Promise<{ lines: number; inserted: number; skipped: number; periods: string[] }> {
    const source = input.source.trim();
    if (source.length < 1 || source.length > 40) {
      throw new FinopsSourceInvalidError(source);
    }
    const lines = parseFinopsCsv(input.csv);
    const periods = [...new Set(lines.map((line) => line.billingPeriod))].sort();
    let inserted = 0;
    let anchorId: string | undefined;
    await withPlatformScope(async (tx) => {
      // THE TENANT-AXIS VALIDATION (the live register — a shared line
      // never claims a dead tenant's id; the whole import refuses BEFORE
      // the first insert when a tenant id does not resolve).
      for (const [index, line] of lines.entries()) {
        if (line.tenantId === null) continue;
        if (!(await platformTenantExists(tx, line.tenantId))) {
          throw new FinopsLineInvalidError(index + 2, `tenant_id '${line.tenantId}' does not exist`);
        }
      }
      for (const [index, line] of lines.entries()) {
        const rawLine = { line: index + 2, ...line };
        const landed = line.tenantId === null
          ? await store.insertRecord(tx, {
              tenantId: null,
              billingPeriod: line.billingPeriod,
              service: line.service,
              module: line.module,
              costAmount: line.costAmount,
              currency: line.currency,
              source,
              rawLine,
            })
          : await withTenantOnTx(line.tenantId, tx, () =>
              store.insertRecord(tx, {
                tenantId: line.tenantId,
                billingPeriod: line.billingPeriod,
                service: line.service,
                module: line.module,
                costAmount: line.costAmount,
                currency: line.currency,
                source,
                rawLine,
              }),
            );
        if (landed !== undefined) {
          inserted += 1;
          if (anchorId === undefined) {
            anchorId = landed;
          }
        }
      }
      // THE AUDIT ANCHOR (the platform ledger's uuid axis): the FIRST
      // landed row's id — or, on the pure re-ingest (every line
      // skipped), the first line's EXISTING row (the skip's own
      // meaning: the row exists; the natural-key lookup resolves it).
      if (anchorId === undefined) {
        const first = lines[0]!;
        anchorId =
          first.tenantId === null
            ? await store.findRecordIdByNaturalKey(tx, {
                tenantId: null,
                billingPeriod: first.billingPeriod,
                service: first.service,
                module: first.module,
                source,
              })
            : await withTenantOnTx(first.tenantId, tx, () =>
                store.findRecordIdByNaturalKey(tx, {
                  tenantId: first.tenantId,
                  billingPeriod: first.billingPeriod,
                  service: first.service,
                  module: first.module,
                  source,
                }),
              );
      }
      await this.audit.recordPlatform({
        action: "platform.finops.ingested",
        entityType: "finops_cost_records",
        entityId: anchorId!,
        actorId,
        after: { source, lines: lines.length, inserted, periods },
      });
    });
    const skipped = lines.length - inserted;
    log.info(
      { action: "finops-ingested", source, lines: lines.length, inserted, skipped },
      "the billing export ingested",
    );
    return { lines: lines.length, inserted, skipped, periods };
  }

  /**
   * THE ALLOCATION BOARD (the console view under platform.finops): the
   * period's per-tenant/module allocation — the direct lines (the
   * export's own attribution, read per-operation tenant-scoped) + the
   * shared pool's split by THE FOUR-AXIS MEAN SHARE (the W-157 quota
   * counters' weights, exact minor-unit math, the residue on the
   * highest-weight tenant so the split sums EXACTLY).
   */
  async allocationBoard(period: string): Promise<AllocationBoard> {
    if (!periodValid(period)) {
      throw new FinopsPeriodInvalidError(period);
    }
    return withPlatformScope(async (tx) => {
      const fleet = await store.platformListActiveTenants(tx);
      // THE SHARED POOL (the platform GUC's own read — the NULL-tenant
      // lines' per-currency pools, folded in SQL at the DB's numeric).
      const sharedPoolRows = await store.periodPools(tx, period);
      // THE DIRECT LINES + THE QUOTA COUNTERS — each member's read in
      // its OWN tenant UoW (THE ISOLATION FIX, disclosed in the
      // wave's message: the withTenantOnTx-on-the-platform-UoW shape
      // would leave BOTH GUCs on the one transaction — the register's
      // own policy would then show the NULL-tenant shared lines to the
      // member's read (the platform_scope arm), a leak the pure
      // tenant UoW never has; the member read opens its own
      // transaction where only the tenant GUC rides, exactly as the
      // RLS policy reads — the same store, the honest scope).
      const members: MemberWork[] = [];
      for (const member of fleet) {
        const { rows, quota } = await withTenant(member.tenantId, async (memberTx) => ({
          rows: await store.listRecords(memberTx, { period, limit: 5000 }),
          quota: await findQuotaRow(memberTx),
        }));
        members.push({
          tenantId: member.tenantId,
          name: member.name,
          rows,
          axes: quota === undefined ? undefined : [
            Number(quota.storageBytesUsed),
            quota.documentCountUsed,
            quota.apiCallsMonthlyUsed,
            quota.reportRunsMonthlyUsed,
          ],
          weight: new Decimal(0),
          directByCurrency: new Map<string, Money[]>(),
          modulesByCurrency: new Map<string, Map<string, Money[]>>(),
          currencies: [],
        });
      }
      // THE WEIGHTS (FINOPS.md §3 — the four-axis mean share): each
      // axis's fleet total, then each member's mean of the four
      // normalized shares; the all-zero fleet splits EVENLY; a member
      // with NO quota row carries NO evidence → NO share (the honest
      // floor — never a fabricated one).
      const axisTotals = WEIGHT_AXES.map((_, axisIndex) =>
        members.reduce((sum, member) => sum + (member.axes?.[axisIndex] ?? 0), 0),
      );
      const even = axisTotals.every((total) => total === 0);
      const evidenced = members.filter((member) => member.axes !== undefined);
      for (const member of evidenced) {
        if (even) {
          member.weight = new Decimal(1);
          continue;
        }
        let shareSum = new Decimal(0);
        let countedAxes = 0;
        WEIGHT_AXES.forEach((_, axisIndex) => {
          const total = axisTotals[axisIndex] ?? 0;
          if (total === 0) return; // a silent axis contributes no evidence.
          const used = member.axes?.[axisIndex] ?? 0;
          shareSum = shareSum.plus(new Decimal(used).div(new Decimal(total)));
          countedAxes += 1;
        });
        member.weight = countedAxes === 0 ? new Decimal(0) : shareSum.div(new Decimal(countedAxes));
      }
      const weightSum = evidenced.reduce((sum, member) => sum.plus(member.weight), new Decimal(0));
      // THE DIRECT FOLDS per member (the export's own attribution).
      for (const member of members) {
        for (const row of member.rows) {
          if (!isCurrencyCode(row.currency)) continue;
          const money = Money.fromString(row.costAmount, row.currency);
          member.directByCurrency.set(row.currency, [
            ...(member.directByCurrency.get(row.currency) ?? []),
            money,
          ]);
          const moduleKey = row.module ?? "unallocated";
          const moduleMap = member.modulesByCurrency.get(row.currency) ?? new Map<string, Money[]>();
          moduleMap.set(moduleKey, [...(moduleMap.get(moduleKey) ?? []), money]);
          member.modulesByCurrency.set(row.currency, moduleMap);
        }
      }
      // THE ALLOCATED SPLIT per currency — exact minor-unit math
      // (Decimal half-up per share; a zero-weight member takes zero).
      for (const member of members) {
        for (const pool of sharedPoolRows) {
          if (!isCurrencyCode(pool.currency)) continue;
          const poolMinor = Money.fromString(pool.cost, pool.currency).toMinorUnits();
          let shareMinor = new Decimal(0);
          if (weightSum.gt(0) && member.weight.gt(0)) {
            shareMinor = new Decimal(poolMinor.toString())
              .times(member.weight)
              .div(weightSum)
              .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
          }
          const allocated = Money.fromMinorUnits(BigInt(shareMinor.toString()), pool.currency);
          const directList = member.directByCurrency.get(pool.currency) ?? [];
          const direct = directList.length === 0
            ? Money.fromMinorUnits(0n, pool.currency)
            : Money.sum(directList);
          member.currencies.push({
            currency: pool.currency,
            direct: direct.format(),
            allocated: allocated.format(),
            total: direct.add(allocated).format(),
          });
        }
      }
      // THE RESIDUE LAW (FINOPS.md §3): the split must sum EXACTLY to
      // the pool — the per-currency rounding residue lands on the
      // HIGHEST-WEIGHT member (the dominant consumer absorbs it); an
      // empty/zero-weight fleet keeps the residue on the pool axis
      // (the board's honest UNSPLIT verdict).
      for (const pool of sharedPoolRows) {
        if (!isCurrencyCode(pool.currency)) continue;
        const poolCurrency = pool.currency;
        const poolMinor = Money.fromString(pool.cost, poolCurrency).toMinorUnits();
        const allocatedSum = members.reduce(
          (sum, member) =>
            sum +
            (Money.fromString(
              member.currencies.find((entry) => entry.currency === poolCurrency)?.allocated ?? "0",
              poolCurrency,
            ).toMinorUnits()),
          0n,
        );
        const residue = poolMinor - allocatedSum;
        if (residue === 0n) continue;
        const heaviest = evidenced
          .slice()
          .sort((left, right) => right.weight.comparedTo(left.weight))[0];
        if (heaviest === undefined) continue;
        const entry = heaviest.currencies.find((candidate) => candidate.currency === pool.currency);
        if (entry === undefined) continue;
        const bumped = Money.fromString(entry.allocated, pool.currency).toMinorUnits() + residue;
        const allocated = Money.fromMinorUnits(bumped, pool.currency);
        const direct = Money.fromString(entry.direct, pool.currency);
        entry.allocated = allocated.format();
        entry.total = direct.add(allocated).format();
      }
      // The wire assembly (frozen by construction — readonly arrays).
      const rows: AllocationTenantRow[] = members.map((member) => ({
        tenantId: member.tenantId,
        name: member.name,
        weight: weightSum.gt(0)
          ? member.weight.div(weightSum).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toString()
          : "0",
        currencies: member.currencies,
        modules: [...member.modulesByCurrency.entries()]
          .flatMap(([currency, moduleMap]) =>
            [...moduleMap.entries()].map(([moduleKey, moneys]) => ({
              module: moduleKey,
              cost: `${Money.sum(moneys).format()} ${currency}`,
            })),
          )
          .sort((left, right) => left.module.localeCompare(right.module)),
      }));
      rows.sort((left, right) => left.name.localeCompare(right.name));
      return {
        period,
        formula: "four-axis-mean",
        sharedPool: sharedPoolRows.map((row) => ({
          currency: row.currency,
          cost: row.cost,
          lines: row.lines,
        })),
        fleetSize: fleet.length,
        rows,
      };
    });
  }

  /**
   * THE EVIDENCE PAGE (the register read): the period's rows in the
   * caller's chosen scope — a tenantId reads that tenant's lines (the
   * per-operation scoping), no tenantId reads the platform-shared
   * lines (the platform GUC's own rows). Keyset-paginated, newest first.
   */
  async records(
    input: {
      readonly period: string;
      readonly tenantId?: string;
      readonly cursor?: { readonly ingestedAt: string; readonly id: string };
      readonly limit?: number;
    },
  ): Promise<{ rows: readonly store.FinopsCostRow[]; hasMore: boolean; nextCursor?: string }> {
    if (!periodValid(input.period)) {
      throw new FinopsPeriodInvalidError(input.period);
    }
    const limit = Math.min(200, Math.max(1, input.limit ?? 50));
    return withPlatformScope(async (tx: TenantDb) => {
      // The tenant-scoped branch opens its OWN tenant UoW (the same
      // isolation fix as the board's member reads — the platform GUC
      // never rides the tenant read; the register's own RLS policy is
      // the only scoping).
      const page = input.tenantId === undefined
        ? await store.listRecords(tx, { period: input.period, cursor: input.cursor, limit: limit + 1 })
        : await withTenant(input.tenantId, async (memberTx) =>
            store.listRecords(memberTx, { period: input.period, cursor: input.cursor, limit: limit + 1 }),
          );
      const hasMore = page.length > limit;
      const rows = page.slice(0, limit);
      const last = rows[rows.length - 1];
      const nextCursor =
        hasMore && last !== undefined
          ? JSON.stringify({ ingestedAt: last.ingestedAt, id: last.id })
          : undefined;
      return { rows, hasMore, nextCursor };
    });
  }
}
