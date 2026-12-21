import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AllocationScheduleService } from "../../accounting/application/allocation-schedule-service";
import type { AllocationLineInput } from "../../accounting/domain/allocation/allocation-grid";
import { ScheduleStatusInvalidError } from "../../accounting/domain/allocation/allocation-errors";
import type { JournalLineSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { FeatureNotEntitledError } from "../../tenancy/domain/tenancy-errors";
import { tenantActiveEntitlements } from "../../tenancy/infrastructure/tenancy.store";
import { InvoiceLineTargetInvalidError } from "../domain/purchasing-errors";

/**
 * PHASE-068 (W-323 — T-05, CR-44) · **THE PREPAID-EXPENSE ROUTING — THE
 * SUPPLIER SIDE'S OWN SEAM over the standing allocation-schedule engine**
 * (the master plan's W-323 row: «the supplier-invoice prepaid flagging +
 * the amortization slices [DR prepaid-asset at invoice, CR → expense per
 * slice] + the coverage balance report data»; the W-321 deferred-revenue
 * delivery's exact supplier-side MIRROR — the same engine, the same
 * register, the same conventions — never a second engine).
 *
 * THE FLOW (bound to the W-319 schema columns — migration 0267 §4's
 * `supplier_invoice_lines.is_prepaid` + `prepaid_schedule_id`; the terms
 * live ON THE SCHEDULE itself, one register row per prepaid line — the
 * schema carries no terms columns, so the schedule IS the terms'
 * persistence):
 *
 * 1. **AUTHORING (at supplier-invoice CREATE)** — a line flagged
 *    `isPrepaid` carries its prepaid terms (rule + coverage window + THE
 *    PREPAID-ASSET ACCOUNT + the explicit weighted lines when the rule is
 *    BY_MILESTONES/BY_DELIVERABLES/STRAIGHT_LINE_UNITS). The service
 *    authors the linked schedule through the standing
 *    `AllocationScheduleService.create` (the register's own authoring act
 *    — the floors + the grid generation + the completeness law Σ grid =
 *    amount EXACTLY all re-run, never a second authoring path): kind
 *    PREPAID_EXPENSE, amount = THE LINE'S NET, source link
 *    `SUPPLIER_INVOICE_LINE` → the pre-generated line id, and THE
 *    POSTING ACCOUNT PAIR — debit = the line's OWN expense account (the
 *    account the non-prepaid posting would have debited — the release
 *    debits the expense exactly where it belongs), credit = the
 *    prepaid-asset account the terms bind (the W-322 caller-binds-the-
 *    position shape: the house chart carries no PREPAID purpose, so the
 *    authoring binds the position account explicitly). The line lands
 *    with the pair stamped (the 0267 composite FK +
 *    `ck_…_prepaid_shape` — a link implies the flag).
 *
 * 2. **ROUTING (at supplier-invoice POST)** — the flagged line's net
 *    amount leaves the settlement journal's expense/inventory legs
 *    ENTIRELY and lands in ONE aggregate DEBIT leg per prepaid-asset
 *    account (the J-PRE shape: the prepaid leg is settlement-plain —
 *    it rides the invoice's own `supplier_invoice:post` entry through
 *    the standing PostingService, D-04 — the posting-engine monopoly,
 *    never a direct journal INSERT, never a forked path): the AP
 *    credit + the VAT legs are UNCHANGED; the expense + prepaid + VAT
 *    debits partition the same gross.
 *
 * 3. **ACTIVATION (at supplier-invoice POST, same UoW)** — the
 *    pre-linked schedule activates (DRAFT → ACTIVE — the period-run's
 *    scan plane; the asset exists only once the invoice posts, so a
 *    DRAFT invoice's schedule stays DRAFT). The amortization releases
 *    themselves are the standing engine's own act (W-320's
 *    PeriodRunService: per slice DR the schedule's debit account [the
 *    expense] / CR its credit account [the prepaid-asset], exactly once
 *    per (schedule, period) — BR-117; re-proven at W-320, never
 *    re-implemented here).
 *
 * THE FLOORS (all typed, fail-closed, zero residue — the 0267 §4 shape
 * laws + the family flag):
 * - the flag without terms refuses (the terms ARE the schedule);
 * - a prepaid line is an ACCOUNT line without a GRN link (a stock line
 *   rides the inventory revalue + the GRNI-clear journal — a different
 *   shape entirely; a prepaid expense is a coverage-type account line:
 *   insurance, rent, a service period paid in advance);
 * - a tenant without the `accounting.accrual_engine` entitlement never
 *   authors a prepaid (the family's closed-catalog flag — the
 *   receipt-service service-level entitlement precedent);
 * - a foreign-currency line refuses (the amortization slices post at
 *   the tenant's base currency — the engine's own law, surfaced at
 *   authoring instead of stranding an unamortizable asset);
 * - the terms bind the prepaid-asset account explicitly (the W-322
 *   caller-binds-the-position law — the house chart carries no PREPAID
 *   purpose; a guessed fallback account near money is never honest);
 * - at post, a prepaid line without its stamped link refuses (the
 *   linkage invariant — 0267's own CHECK shape), and a terminal
 *   (RETIRED/COMPLETED) linked schedule refuses the post typed (an
 *   unamortizable asset never lands; an already-ACTIVE schedule is the
 *   idempotent belt — a manual board activation before the invoice
 *   posted).
 */
@Injectable()
export class SupplierPrepaidRoutingService {
  constructor(
    @Inject(AllocationScheduleService)
    private readonly schedules: AllocationScheduleService,
  ) {}

  /**
   * **THE AUTHORING ACT'S SCHEDULE** — one register row per prepaid
   * supplier-invoice line, created at invoice-create inside the same
   * ambient transaction (the invoice + its lines + the schedule land
   * together or not at all). Returns the schedule id the line stamps as
   * its `prepaid_schedule_id`.
   */
  async authorForLine(input: {
    actorId: string | null;
    invoiceId: string;
    /** The pre-generated line id (the schedule's source link binds to it). */
    lineId: string;
    lineNo: number;
    /** The line's OWN expense account (an ACCOUNT line, floored at the
     * create seam) — the release's DR side, exactly where the
     * non-prepaid posting would have debited. */
    expenseAccountId: string;
    netAmount: string;
    currencyCode: string;
    baseCurrency: string;
    terms: InvoiceLinePrepaidTerms;
  }): Promise<{ scheduleId: string }> {
    // THE FAMILY FLAG (the closed catalog — business + enterprise): a
    // tenant without the accrual engine never authors a prepaid (the
    // service-level entitlement precedent; fail-closed at the boundary).
    const entitlements = await tenantActiveEntitlements(requireTenantContext().tenantId);
    if (!entitlements.some((row) => row.featureKey === ACCOUNTING_ACCRUAL_ENGINE_FLAG)) {
      throw new FeatureNotEntitledError(ACCOUNTING_ACCRUAL_ENGINE_FLAG);
    }
    // THE BASE-CURRENCY LAW (the engine's own release floor surfaced at
    // authoring): the amortization slices post at the tenant's base — a
    // foreign-currency prepaid line would strand an unamortizable asset,
    // so the authoring refuses it typed.
    if (input.currencyCode !== input.baseCurrency) {
      throw new InvoiceLineTargetInvalidError(
        `line ${String(input.lineNo)} is prepaid in ${input.currencyCode} — the amortization engine releases at the tenant's base currency ${input.baseCurrency} (never a guessed rate); a foreign-currency line cannot defer into a prepaid asset`,
      );
    }
    // THE PREPAID-ASSET ACCOUNT (the release's CR side + the invoice
    // leg's DR side): the terms bind it explicitly — the W-322
    // caller-binds-the-position shape (the house chart carries no
    // PREPAID purpose; a guessed fallback account near money is never
    // honest). The create seam floors its presence.
    const prepaidAssetAccountId = input.terms.prepaidAccountId;
    // THE POSTING ACCOUNT PAIR — the amortization's own routing (D-04:
    // the accounts are the register's routing, never a direct journal
    // INSERT): per slice DR the expense account (the line's own —
    // exactly where the non-prepaid posting debits) / CR the
    // prepaid-asset account.
    const { schedule } = await this.schedules.create(input.actorId, {
      // The code derives from the LINE (the schedule's own subject) —
      // a fresh uuidv7 line id makes it unique per tenant by
      // construction (the register's uq [tenant, code] is the belt).
      code: `PRE-${input.lineId}`,
      name: `Prepaid expense — invoice ${input.invoiceId} line ${String(input.lineNo)}`,
      nameAr: `مصروفات مقدمة — فاتورة سطر ${String(input.lineNo)}`,
      description:
        `the supplier-invoice line ${String(input.lineNo)} of invoice ${input.invoiceId} amortized over its coverage window ` +
        `(is_prepaid, migration 0267 §4) — the release posts DR expense / CR prepaid-asset per period slice through the standing engine (D-04)`,
      sourceDocType: "SUPPLIER_INVOICE_LINE",
      sourceDocId: input.lineId,
      scheduleKind: "PREPAID_EXPENSE",
      rule: input.terms.rule,
      amount: input.netAmount,
      startDate: input.terms.startDate,
      endDate: input.terms.endDate,
      currencyCode: input.currencyCode,
      debitAccountId: input.expenseAccountId,
      creditAccountId: prepaidAssetAccountId,
      lines: input.terms.lines ?? [],
    });
    return { scheduleId: schedule.id };
  }

  /**
   * **THE POST-TIME ACTIVATION** — the pre-linked schedules open their
   * amortization plane at the invoice's own post (the asset has landed;
   * DRAFT → ACTIVE, the period-run's scan plane). Same ambient UoW as
   * the posting journal: the schedule activates or the whole post rolls
   * back.
   */
  async activateLinkedSchedules(
    actorId: string | null,
    lines: readonly {
      lineNo: number;
      isPrepaid: boolean;
      prepaidScheduleId: string | null;
    }[],
  ): Promise<string[]> {
    const activated: string[] = [];
    const seen = new Set<string>();
    for (const line of lines) {
      if (!line.isPrepaid) continue;
      // THE LINKAGE INVARIANT (0267's own shape law): a prepaid line
      // carries its schedule — a stamped flag without the link is an
      // integrity anomaly, never a silent expense posting.
      if (line.prepaidScheduleId === null) {
        throw new InvoiceLineTargetInvalidError(
          `line ${String(line.lineNo)} is flagged prepaid but carries no prepaid_schedule_id — the linkage is authored with the flag (migration 0267 §4's own shape)`,
        );
      }
      if (seen.has(line.prepaidScheduleId)) continue; // one activation per schedule
      seen.add(line.prepaidScheduleId);
      const { schedule } = await this.schedules.get(line.prepaidScheduleId);
      if (schedule.status === "ACTIVE") {
        // The idempotent belt: a manual board activation before the
        // invoice posted — the amortization plane is already open.
        activated.push(schedule.id);
        continue;
      }
      if (schedule.status !== "DRAFT") {
        // A terminal linked schedule would strand the asset: the
        // posting refuses typed (fail-closed; the tenant re-authors the
        // line's prepaid terms, never an unamortizable debit).
        throw new ScheduleStatusInvalidError(schedule.status, "ACTIVE (the prepaid-amortization plane at supplier-invoice post)");
      }
      await this.schedules.activate(actorId, schedule.id);
      activated.push(schedule.id);
    }
    return activated;
  }

  /**
   * **THE POSTING JOURNAL'S PREPAID LEGS** — the aggregate DEBIT per
   * prepaid-asset account for Σ the flagged lines' net amounts (the
   * J-PRE shape: settlement-plain, the same fold as the revalue legs —
   * two prepaid lines binding the same asset account aggregate into ONE
   * leg; sibling asset accounts keep their own). The prepaid-asset
   * account is read off each line's LINKED SCHEDULE's credit side (the
   * register's own routing — the line row carries only the 0267 §4
   * pair; never a second account column).
   */
  async prepaidAssetLegs(input: {
    invoiceNo: string | null;
    invoiceId: string;
    lines: readonly {
      lineNo: number;
      netAmount: string;
      isPrepaid: boolean;
      prepaidScheduleId: string | null;
    }[];
  }): Promise<JournalLineSpec[]> {
    // One schedule read per DISTINCT link (the fold's own dedupe — the
    // linkage invariant fires per line, fail-closed).
    const assetAccountBySchedule = new Map<string, string>();
    for (const line of input.lines) {
      if (!line.isPrepaid) continue;
      if (line.prepaidScheduleId === null) {
        throw new InvoiceLineTargetInvalidError(
          `line ${String(line.lineNo)} is flagged prepaid but carries no prepaid_schedule_id — the linkage is authored with the flag (migration 0267 §4's own shape)`,
        );
      }
      if (!assetAccountBySchedule.has(line.prepaidScheduleId)) {
        const { schedule } = await this.schedules.get(line.prepaidScheduleId);
        assetAccountBySchedule.set(line.prepaidScheduleId, schedule.creditAccountId);
      }
    }
    // Σ the flagged nets per prepaid-asset account (Decimal-exact,
    // ADR-0009 — the revalue fold's own shape).
    const totals = new Map<string, Decimal>();
    for (const line of input.lines) {
      if (!line.isPrepaid) continue;
      const assetAccountId = assetAccountBySchedule.get(line.prepaidScheduleId!)!;
      totals.set(
        assetAccountId,
        (totals.get(assetAccountId) ?? new Decimal(0)).plus(new Decimal(line.netAmount)),
      );
    }
    return [...totals.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([accountId, sum]) => this.prepaidDebitLeg({
        invoiceNo: input.invoiceNo,
        invoiceId: input.invoiceId,
        accountId,
        amount: sum.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      }));
  }

  /**
   * **THE PREPAID-ASSET DEBIT LEG'S OWN SHAPE** (the J-PRE law: the
   * prepaid leg carries the explicit account the terms bound — the
   * W-322 position shape; neither partner nor project rides it, the
   * asset is settlement-plain). Pure.
   */
  prepaidDebitLeg(input: {
    invoiceNo: string | null;
    invoiceId: string;
    accountId: string;
    amount: string;
  }): JournalLineSpec {
    return {
      accountId: input.accountId,
      direction: "DEBIT",
      amount: input.amount,
      memo: {
        en: `Prepaid asset — supplier invoice ${input.invoiceNo ?? input.invoiceId}`,
        ar: `مصروفات مقدمة — فاتورة مورد ${input.invoiceNo ?? input.invoiceId}`,
      },
    };
  }
}

/** The prepaid terms riding the supplier-invoice-line authoring (the
 * schedule's own vocabulary — rule + coverage window + THE PREPAID-ASSET
 * ACCOUNT + the explicit weighted lines when the rule carries them). */
export interface InvoiceLinePrepaidTerms {
  rule: string;
  startDate: string;
  endDate: string;
  /** The prepaid-asset account (the position the invoice debits and each
   * amortization slice credits) — bound explicitly by the caller, the
   * W-322 caller-binds-the-position law (the house chart carries no
   * PREPAID purpose). */
  prepaidAccountId: string;
  lines?: readonly AllocationLineInput[];
}

/** The 0270-seeded accrual-family flag (the closed catalog — business +
 * enterprise; consumed never re-registered, the same literal the
 * accounting family's routes gate on — the W-321 twin's own export). */
export const ACCOUNTING_ACCRUAL_ENGINE_FLAG = "accounting.accrual_engine";
