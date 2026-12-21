import { Inject, Injectable } from "@nestjs/common";

import { AllocationScheduleService } from "../../accounting/application/allocation-schedule-service";
import type { AllocationLineInput } from "../../accounting/domain/allocation/allocation-grid";
import { ScheduleStatusInvalidError } from "../../accounting/domain/allocation/allocation-errors";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { FeatureNotEntitledError } from "../../tenancy/domain/tenancy-errors";
import { tenantActiveEntitlements } from "../../tenancy/infrastructure/tenancy.store";
import { InvoiceLineInvalidError } from "../domain/sales-errors";

/**
 * PHASE-068 (W-321 — T-03, CR-44) · **THE DEFERRED-REVENUE ROUTING — THE
 * SALES SIDE'S OWN SEAM over the standing allocation-schedule engine**
 * (the master plan's W-321 row: «the invoice-line deferral flag routing
 * billed amounts to the schedule + the release journals [DR
 * deferred-revenue / CR revenue per period] + the liability balance
 * report data»).
 *
 * THE FLOW (bound to the W-319 schema columns — migration 0267 §4's
 * `sales_invoice_lines.is_deferred` + `deferral_schedule_id`; the terms
 * live ON THE SCHEDULE itself, one register row per deferred line — the
 * schema carries no terms columns, so the schedule IS the terms'
 * persistence):
 *
 * 1. **AUTHORING (at invoice CREATE)** — a line flagged `isDeferred`
 *    carries its deferral terms (rule + window + the explicit weighted
 *    lines when the rule is BY_MILESTONES/BY_DELIVERABLES/
 *    STRAIGHT_LINE_UNITS). The service authors the linked schedule
 *    through the standing `AllocationScheduleService.create` (the
 *    register's own authoring act — the floors + the grid generation +
 *    the completeness law Σ grid = amount EXACTLY all re-run, never a
 *    second authoring path): kind DEFERRED_REVENUE, amount = THE LINE'S
 *    NET, source link `SALES_INVOICE_LINE` → the pre-generated line id,
 *    and THE POSTING ACCOUNT PAIR — debit = the DEFERRED_REVENUE
 *    liability purpose's account, credit = the line's natural revenue
 *    account (the account the non-deferred posting would have credited:
 *    the line's own accountId for ACCOUNT lines, SALES_REVENUE /
 *    SERVICE_REVENUE by item kind for ITEM lines — the release credits
 *    exactly where the revenue belongs). The line lands with the pair
 *    stamped (the 0267 composite FK + `ck_…_deferral_shape` — a link
 *    implies the flag).
 *
 * 2. **ROUTING (at invoice POST)** — the flagged line's net amount
 *    leaves the settlement journal's revenue legs ENTIRELY and lands in
 *    ONE aggregate credit leg on the DEFERRED_REVENUE purpose (the
 *    standing liability, the J-DEF shape — neither partner nor project
 *    rides the deferred leg): DR AR/cash unchanged · CR deferred
 *    liability instead of CR revenue. The journal rides the standing
 *    PostingService (D-04 — the posting-engine monopoly, never a direct
 *    journal INSERT; the invoice's own `sales_invoice:post` entry, no
 *    forked path).
 *
 * 3. **ACTIVATION (at invoice POST, same UoW)** — the pre-linked
 *    schedule activates (DRAFT → ACTIVE — the period-run's scan plane;
 *    the liability exists only once the invoice posts, so a DRAFT
 *    invoice's schedule stays DRAFT). The release journals themselves
 *    are the standing engine's own act (W-320's PeriodRunService: DR
 *    deferred-liability / CR revenue per period slice, exactly once per
 *    (schedule, period) — BR-117; re-proven at W-320, never re-proved
 *    here).
 *
 * THE FLOORS (all typed, fail-closed, zero residue — the 0267 §4 shape
 * laws + the family flag):
 * - the flag without terms refuses (the terms ARE the schedule);
 * - a tenant without the `accounting.accrual_engine` entitlement never
 *   authors a deferral (the family's closed-catalog flag — the
 *   receipt-service service-level entitlement precedent);
 * - a foreign-currency line refuses (the release slices post at the
 *   tenant's base currency — the engine's own law, surfaced at
 *   authoring instead of stranding an unreleaseable liability);
 * - the DEFERRED_REVENUE / revenue purpose mappings resolve
 *   fail-closed (PURPOSE_NOT_MAPPED — the J-DEF convention);
 * - at post, a deferred line without its stamped link refuses (the
 *   linkage invariant — 0267's own CHECK shape), and a terminal
 *   (RETIRED/COMPLETED) linked schedule refuses the post typed (an
 *   unreleaseable liability never lands; an already-ACTIVE schedule is
 *   the idempotent belt — a manual board activation before the invoice
 *   posted).
 */
@Injectable()
export class SalesDeferralRoutingService {
  constructor(
    @Inject(AllocationScheduleService)
    private readonly schedules: AllocationScheduleService,
  ) {}

  /**
   * **THE AUTHORING ACT'S SCHEDULE** — one register row per deferred
   * invoice line, created at invoice-create inside the same ambient
   * transaction (the invoice + its lines + the schedule land together
   * or not at all). Returns the schedule id the line stamps as its
   * `deferral_schedule_id`.
   */
  async authorForLine(input: {
    actorId: string | null;
    invoiceId: string;
    /** The pre-generated line id (the schedule's source link binds to it). */
    lineId: string;
    lineNo: number;
    itemId: string | null;
    accountId: string | null;
    netAmount: string;
    currencyCode: string;
    baseCurrency: string;
    terms: InvoiceLineDeferralTerms;
  }): Promise<{ scheduleId: string }> {
    // THE FAMILY FLAG (the closed catalog — business + enterprise): a
    // tenant without the accrual engine never authors a deferral (the
    // service-level entitlement precedent; fail-closed at the boundary).
    const entitlements = await tenantActiveEntitlements(requireTenantContext().tenantId);
    if (!entitlements.some((row) => row.featureKey === ACCOUNTING_ACCRUAL_ENGINE_FLAG)) {
      throw new FeatureNotEntitledError(ACCOUNTING_ACCRUAL_ENGINE_FLAG);
    }
    // THE BASE-CURRENCY LAW (the engine's own release floor surfaced at
    // authoring): the release slices post at the tenant's base — a
    // foreign-currency deferred line would strand an unreleaseable
    // liability, so the authoring refuses it typed.
    if (input.currencyCode !== input.baseCurrency) {
      throw new InvoiceLineInvalidError(
        `line ${String(input.lineNo)} is deferred in ${input.currencyCode} — the deferral engine releases at the tenant's base currency ${input.baseCurrency} (never a guessed rate); a foreign-currency line cannot defer`,
      );
    }
    // THE POSTING ACCOUNT PAIR — the release's own routing (D-04: the
    // accounts are the register's routing, never a direct journal
    // INSERT): DR the DEFERRED_REVENUE liability · CR the line's natural
    // revenue account.
    const accountingStore = await import("../../accounting/infrastructure/accounting.store");
    const deferredMapping = await accountingStore.findActivePurpose("DEFERRED_REVENUE");
    if (deferredMapping === undefined) {
      const { purposeNotMapped } = await import("../../accounting/domain/posting-engine/posting-errors");
      throw purposeNotMapped({ purposeKey: "DEFERRED_REVENUE" });
    }
    let revenueAccountId: string;
    if (input.itemId !== null) {
      const itemsStore = await import("../../items/infrastructure/items.store");
      const item = await itemsStore.findItemById(input.itemId);
      const purposeKey = item?.kind === "SERVICE" ? "SERVICE_REVENUE" : "SALES_REVENUE";
      const revenueMapping = await accountingStore.findActivePurpose(purposeKey);
      if (revenueMapping === undefined) {
        const { purposeNotMapped } = await import("../../accounting/domain/posting-engine/posting-errors");
        throw purposeNotMapped({ purposeKey });
      }
      revenueAccountId = revenueMapping.accountId;
    } else {
      // An ACCOUNT line's own account IS its posting target — the
      // release credits exactly where the non-deferred posting would
      // have credited.
      revenueAccountId = input.accountId!;
    }
    const { schedule } = await this.schedules.create(input.actorId, {
      // The code derives from the LINE (the schedule's own subject) —
      // a fresh uuidv7 line id makes it unique per tenant by
      // construction (the register's uq [tenant, code] is the belt).
      code: `DEF-${input.lineId}`,
      name: `Deferred revenue — invoice ${input.invoiceId} line ${String(input.lineNo)}`,
      nameAr: `إيراد مؤجل — فاتورة سطر ${String(input.lineNo)}`,
      description:
        `the sales-invoice line ${String(input.lineNo)} of invoice ${input.invoiceId} deferred over its coverage window ` +
        `(is_deferred, migration 0267 §4) — the release posts DR deferred-revenue / CR revenue per period slice through the standing engine (D-04)`,
      sourceDocType: "SALES_INVOICE_LINE",
      sourceDocId: input.lineId,
      scheduleKind: "DEFERRED_REVENUE",
      rule: input.terms.rule,
      amount: input.netAmount,
      startDate: input.terms.startDate,
      endDate: input.terms.endDate,
      currencyCode: input.currencyCode,
      debitAccountId: deferredMapping.accountId,
      creditAccountId: revenueAccountId,
      lines: input.terms.lines ?? [],
    });
    return { scheduleId: schedule.id };
  }

  /**
   * **THE POST-TIME ACTIVATION** — the pre-linked schedules open their
   * release plane at the invoice's own post (the liability has landed;
   * DRAFT → ACTIVE, the period-run's scan plane). Same ambient UoW as
   * the posting journal: the schedule activates or the whole post rolls
   * back.
   */
  async activateLinkedSchedules(
    actorId: string | null,
    lines: readonly {
      lineNo: number;
      isDeferred: boolean;
      deferralScheduleId: string | null;
    }[],
  ): Promise<string[]> {
    const activated: string[] = [];
    const seen = new Set<string>();
    for (const line of lines) {
      if (!line.isDeferred) continue;
      // THE LINKAGE INVARIANT (0267's own shape law): a deferred line
      // carries its schedule — a stamped flag without the link is an
      // integrity anomaly, never a silent revenue posting.
      if (line.deferralScheduleId === null) {
        throw new InvoiceLineInvalidError(
          `line ${String(line.lineNo)} is flagged deferred but carries no deferral_schedule_id — the linkage is authored with the flag (migration 0267 §4's own shape)`,
        );
      }
      if (seen.has(line.deferralScheduleId)) continue; // one activation per schedule
      seen.add(line.deferralScheduleId);
      const { schedule } = await this.schedules.get(line.deferralScheduleId);
      if (schedule.status === "ACTIVE") {
        // The idempotent belt: a manual board activation before the
        // invoice posted — the release plane is already open.
        activated.push(schedule.id);
        continue;
      }
      if (schedule.status !== "DRAFT") {
        // A terminal linked schedule would strand the liability: the
        // posting refuses typed (fail-closed; the tenant re-authors the
        // line's deferral, never an unreleaseable credit).
        throw new ScheduleStatusInvalidError(schedule.status, "ACTIVE (the deferred-release plane at invoice post)");
      }
      await this.schedules.activate(actorId, schedule.id);
      activated.push(schedule.id);
    }
    return activated;
  }

  /**
   * **THE POSTING JOURNAL'S DEFERRED LEG** — the aggregate credit on the
   * DEFERRED_REVENUE purpose for Σ the flagged lines' net amounts (the
   * J-DEF shape: neither partner nor project rides the deferred leg —
   * the liability is settlement-plain). Pure: the posting engine's own
   * account-resolution stage resolves the purpose fail-closed
   * (PURPOSE_NOT_MAPPED — the same floor as every purpose leg).
   */
  deferredCreditLeg(input: {
    invoiceNo: string | null;
    invoiceId: string;
    amount: string;
  }): {
    purpose: "DEFERRED_REVENUE";
    direction: "CREDIT";
    amount: string;
    memo: { en: string; ar: string };
  } {
    return {
      purpose: "DEFERRED_REVENUE",
      direction: "CREDIT",
      amount: input.amount,
      memo: {
        en: `Deferred revenue — invoice ${input.invoiceNo ?? input.invoiceId}`,
        ar: `إيراد مؤجل — فاتورة ${input.invoiceNo ?? input.invoiceId}`,
      },
    };
  }
}

/** The deferral terms riding the invoice-line authoring (the schedule's
 * own vocabulary — rule + window + the explicit weighted lines when the
 * rule carries them). */
export interface InvoiceLineDeferralTerms {
  rule: string;
  startDate: string;
  endDate: string;
  lines?: readonly AllocationLineInput[];
}

/** The 0270-seeded accrual-family flag (the closed catalog — business +
 * enterprise; consumed never re-registered, the same literal the
 * accounting family's routes gate on). */
export const ACCOUNTING_ACCRUAL_ENGINE_FLAG = "accounting.accrual_engine";
