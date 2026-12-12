import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { POLICY_ACTOR_ID } from "./invoices";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import * as store from "../infrastructure/rebate.store";
import * as sStore from "../infrastructure/sales.store";
import * as partnersStore from "../../partners/infrastructure/partners.store";
import type { RebateAccrualRow, RebateAgreementRow } from "../infrastructure/rebate.store";
import {
  RebateAccrualNotFoundError,
  RebateAccrualStateError,
  RebateAgreementInvalidError,
  RebateAgreementNotFoundError,
  RebateAgreementStateError,
  RebateSettlementInvalidError,
  SalesInvoiceNotFoundError,
} from "../domain/sales-errors";
import { CreditNoteService, type CreditNoteLineInput } from "./credit-notes";

/**
 * Rebate service (PHASE-060 T-06; migration 0203 §4/§5 — the master
 * plan's D-07 letter + **golden G-75**): the volume-rebate plane — the
 * APPEND-ONLY yearly agreements (a version row per amendment; the
 * previous version SUPERSEDED, never rewritten; the close always reads
 * the version in force at the period close), the PERIOD CLOSE that posts
 * the accrual through the standing PostingService seam, and the
 * SETTLEMENT by credit note through the EXISTING sales credit-note
 * plane (never a second posting path).
 *
 * THE ACCRUAL JOURNAL (G-75's own shape — the 0025 commission-pair
 * precedent; the 0207 template markers REBATE_EXPENSE 5255 +
 * REBATE_ACCRUAL 2195, fail-closed PURPOSE_NOT_MAPPED until the tenant
 * maps them):
 *
 *   rebate accrual (per agreement × period, source
 *   `rebate_accrual:{accrualRowId}:accrual`, INV-013 idempotent):
 *     DR REBATE_EXPENSE (the period's qualifying amount × the tier rate)
 *     CR REBATE_ACCRUAL (the liability G-75 proves)
 *
 * **G-75: the accrued rebate liability balance equals Σ the OPEN accrual
 * rows (ACCRUED, never settled/reversed) exactly, at each period close**
 * — the settlement's companion release (source
 * `rebate_settlement:{creditNoteId}:release`) keeps the golden green by
 * derecognizing the liability as the credit note posts (below).
 *
 * THE TIER LADDER (D-07: "periodic accrual as qualification
 * progresses"): the scale = the ordered [{min_qty, rate_percent}] tiers;
 * each period close computes the CUMULATIVE YEARLY volume (from
 * max(starts_on, Jan-1 of the closed year) through the period end) and
 * resolves the HIGHEST tier whose min_qty ≤ the cumulative — the
 * accrual = the PERIOD's qualifying amount × that tier's rate (round₄
 * half-up, ONE rounding at the end — the commission law). Below the
 * first threshold: zero accrual — no row, no journal (nothing to
 * accrue). Amounts are document-currency sums (the commission-base
 * precedent's own single-currency disclosure; ADR-0009 strings).
 *
 * THE SETTLEMENT (D-07 + the phase doc §7's mitigation): the preview
 * BEFORE the posting (the rows, the total, the reference invoice's
 * outstanding, the return window, the chosen line's remaining qty); the
 * settle then rides the EXISTING credit-note plane verbatim —
 * create → approve (the POLICY_ACTOR_ID approval — the job-card
 * warranty-note precedent) → post — ONE line on the reference invoice
 * (qty 1 × the settled total as the unit price, returnToStock false),
 * then the companion liability release:
 *
 *   DR REBATE_ACCRUAL (the settled total)
 *   CR SALES_RETURNS (the plane's own debit leg nets to zero)
 *
 * — the net pair = DR REBATE_ACCRUAL · CR AR_CONTROL exactly (the
 * standard rebate derecognition), decomposed through the plane so no
 * second customer-crediting posting path ever exists. The plane's own
 * typed laws (BR-004's mandatory POSTED-invoice reference, the return
 * window, INV-016, the line shape) surface verbatim; the accrual rows
 * flip SETTLED with the note's id (the ck_rebate_accruals_settled_shape
 * floor). The whole settlement rides ONE ambient UoW — a failure
 * anywhere leaves no note, no release, no SETTLED rows.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const QTY_RE = /^\d+(\.\d{1,6})?$/;
const RATE_RE = /^\d+(\.\d{1,4})?$/;
const NO_RE = /^[\w/-]{1,64}$/;
const MAX_TIERS = 20;

/** The normalized scale tier (the stored jsonb validated + sorted once). */
export interface RebateTier {
  minQty: string;
  ratePercent: string;
}

export interface RebateAgreementInput {
  partnerId: string;
  itemId: string | null;
  itemCategoryId: string | null;
  startsOn: string;
  endsOn: string;
  scale: readonly { min_qty: string | number; rate_percent: string | number }[];
  settlementTerms: string | null;
  settlementTermsAr: string | null;
  note: string | null;
  noteAr: string | null;
}

function money(value: Decimal): string {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

function periodBounds(year: number, month: number): { start: string; end: string } {
  // UTC month arithmetic — the whole-UTC-date discipline (no local DST).
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

/** Validate + normalize the scale (D-07's ordered-tiers law): at least one
 * tier, min_qty ≥ 0 strictly ascending (the CHECK floor guarantees the
 * array shape only — the semantic order is THIS law), the rate within
 * 0..100, at most 20 tiers (the commission MAX_TIERS precedent). */
function normalizeScale(
  scale: readonly { min_qty: string | number; rate_percent: string | number }[],
): RebateTier[] {
  if (!Array.isArray(scale) || scale.length === 0) {
    throw new RebateAgreementInvalidError("the rebate scale requires at least one tier");
  }
  if (scale.length > MAX_TIERS) {
    throw new RebateAgreementInvalidError(`the rebate scale exceeds ${MAX_TIERS} tiers`);
  }
  const tiers: RebateTier[] = [];
  let previous: Decimal | null = null;
  for (const tier of scale) {
    const minQty = String(tier.min_qty);
    const rate = String(tier.rate_percent);
    if (!QTY_RE.test(minQty) || !RATE_RE.test(rate)) {
      throw new RebateAgreementInvalidError(
        `invalid tier shape {min_qty: ${minQty}, rate_percent: ${rate}} — canonical decimal strings (qty ≤ 6dp, rate ≤ 4dp)`,
      );
    }
    const minQtyD = new Decimal(minQty);
    const rateD = new Decimal(rate);
    if (rateD.comparedTo(new Decimal(100)) > 0) {
      throw new RebateAgreementInvalidError(`tier rate ${rate}% exceeds 100`);
    }
    if (previous !== null && minQtyD.comparedTo(previous) <= 0) {
      throw new RebateAgreementInvalidError(
        `tier min_qty ${minQty} must ascend strictly (the previous tier is ${previous.toFixed(6)})`,
      );
    }
    previous = minQtyD;
    tiers.push({ minQty: minQtyD.toFixed(6), ratePercent: rateD.toFixed(4) });
  }
  return tiers;
}

/** D-07's tier resolution: the HIGHEST tier whose min_qty ≤ the cumulative
 * yearly volume ("as qualification progresses"); null = below the first
 * threshold — nothing accrues this period. */
function tierInForce(scale: readonly RebateTier[], cumulativeQty: string): RebateTier | null {
  const cumulative = new Decimal(cumulativeQty);
  let resolved: RebateTier | null = null;
  for (const tier of scale) {
    if (cumulative.comparedTo(new Decimal(tier.minQty)) >= 0) {
      resolved = tier;
    }
  }
  return resolved;
}

/** The close projection per agreement (the preview + the close share
 * this derivation — never two implementations; INV-043's own class of
 * law, applied to the accrual). */
interface CloseProjection {
  state: "ALREADY_CLOSED" | "ZERO" | "PROJECTION";
  periodAmount: string;
  periodQty: string;
  cumulativeQty: string;
  tierRate: string | null;
  projectedAccrual: string;
}

@Injectable()
export class RebateService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PostingService) private readonly posting: PostingService,
    @Inject(CreditNoteService) private readonly creditNotes: CreditNoteService,
  ) {}

  // -- the agreement register (append-only — D-07) --------------------------

  async create(input: RebateAgreementInput & { agreementNo: string; actorId: string | null }) {
    if (!NO_RE.test(input.agreementNo)) {
      throw new RebateAgreementInvalidError(
        `agreement_no ${JSON.stringify(input.agreementNo)} must be 1..64 word characters`,
      );
    }
    if (!DATE_RE.test(input.startsOn) || !DATE_RE.test(input.endsOn)) {
      throw new RebateAgreementInvalidError("starts_on/ends_on must be ISO dates (yyyy-mm-dd)");
    }
    if (new Date(input.endsOn) < new Date(input.startsOn)) {
      throw new RebateAgreementInvalidError("ends_on precedes starts_on");
    }
    // The scope XOR (the 0203 CHECK floor mirrored in the service — the
    // clear 422 before the DB's 23505).
    if ((input.itemId === null) === (input.itemCategoryId === null)) {
      throw new RebateAgreementInvalidError(
        "the agreement scope requires EXACTLY ONE of item_id or item_category_id",
      );
    }
    const scale = normalizeScale(input.scale);
    const existing = await store.findAgreementVersionsByNo(input.agreementNo, 1);
    if (existing.length > 0) {
      throw new RebateAgreementInvalidError(
        `agreement_no ${input.agreementNo} already exists — amend the ladder or choose a new no (the append-only register: one ladder per no)`,
      );
    }
    const partner = await partnersStore.findPartnerById(input.partnerId);
    if (partner === undefined) {
      throw new RebateAgreementInvalidError(`partner ${input.partnerId} does not exist in this tenant`);
    }
    const created = await store.insertAgreementVersion({
      agreementNo: input.agreementNo,
      rowVersion: 1,
      partnerId: input.partnerId,
      itemId: input.itemId,
      itemCategoryId: input.itemCategoryId,
      status: "DRAFT",
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      scale: scale.map((tier) => ({ min_qty: tier.minQty, rate_percent: tier.ratePercent })),
      settlementTerms: input.settlementTerms,
      settlementTermsAr: input.settlementTermsAr,
      note: input.note,
      noteAr: input.noteAr,
      actorId: input.actorId,
    });
    await this.audit.record({
      action: "sales.rebate_agreement_created",
      entityType: "rebate_agreement",
      entityId: created.id,
      actorId: input.actorId ?? undefined,
      after: {
        agreementNo: created.agreementNo,
        rowVersion: 1,
        partnerId: created.partnerId,
        startsOn: created.startsOn,
        endsOn: created.endsOn,
        tiers: scale.length,
      },
    });
    return created;
  }

  async find(id: string): Promise<RebateAgreementRow> {
    const row = await store.findAgreementById(id);
    if (row === undefined) throw new RebateAgreementNotFoundError(id);
    return row;
  }

  async list(filter: { partnerId?: string; status?: string; limit: number }) {
    return store.listAgreements({
      partnerId: filter.partnerId,
      status: filter.status === undefined ? undefined : (filter.status as store.RebateAgreementStatus),
      limit: filter.limit,
    });
  }

  /** The version ladder of one agreement_no (the append-only history). */
  async versions(agreementNo: string) {
    return store.findAgreementVersionsByNo(agreementNo, 50);
  }

  async activate(id: string, actorId: string | null) {
    const row = await this.find(id);
    if (row.status !== "DRAFT") {
      throw new RebateAgreementStateError(
        `rebate agreement version ${id} (${row.agreementNo} v${row.rowVersion}) is ${row.status} — only DRAFT versions activate`,
      );
    }
    await store.flipAgreementStatus(id, "ACTIVE");
    await this.audit.record({
      action: "sales.rebate_agreement_activated",
      entityType: "rebate_agreement",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "DRAFT" },
      after: { status: "ACTIVE", agreementNo: row.agreementNo, rowVersion: row.rowVersion },
    });
    return this.find(id);
  }

  /** THE AMENDMENT (the append-only law): a NEW version row at
   * row_version + 1 carrying the new scale/window/terms; the previous
   * ACTIVE version flips SUPERSEDED — never an in-place rewrite of an
   * in-force scale (D-07 + the phase doc §7's retroactive-dispute
   * mitigation: the posted accruals stand on the version that was in
   * force at their close). */
  async amend(
    id: string,
    input: {
      startsOn: string;
      endsOn: string;
      scale: readonly { min_qty: string | number; rate_percent: string | number }[];
      settlementTerms: string | null;
      settlementTermsAr: string | null;
      note: string | null;
      noteAr: string | null;
    },
    actorId: string | null,
  ) {
    const row = await this.find(id);
    if (row.status !== "ACTIVE") {
      throw new RebateAgreementStateError(
        `rebate agreement version ${id} (${row.agreementNo} v${row.rowVersion}) is ${row.status} — only the ACTIVE version amends (the append-only register)`,
      );
    }
    if (!DATE_RE.test(input.startsOn) || !DATE_RE.test(input.endsOn)) {
      throw new RebateAgreementInvalidError("starts_on/ends_on must be ISO dates (yyyy-mm-dd)");
    }
    if (new Date(input.endsOn) < new Date(input.startsOn)) {
      throw new RebateAgreementInvalidError("ends_on precedes starts_on");
    }
    const scale = normalizeScale(input.scale);
    const ladder = await store.findAgreementVersionsByNo(row.agreementNo, 50);
    const nextVersion = ladder.reduce((max, v) => Math.max(max, v.rowVersion), 0) + 1;
    // The append-only pair, ONE UoW: the new ACTIVE version + the old
    // row's SUPERSEDED flip (the register's one designed mutation).
    const created = await store.insertAgreementVersion({
      agreementNo: row.agreementNo,
      rowVersion: nextVersion,
      partnerId: row.partnerId,
      itemId: row.itemId,
      itemCategoryId: row.itemCategoryId,
      status: "ACTIVE",
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      scale: scale.map((tier) => ({ min_qty: tier.minQty, rate_percent: tier.ratePercent })),
      settlementTerms: input.settlementTerms,
      settlementTermsAr: input.settlementTermsAr,
      note: input.note,
      noteAr: input.noteAr,
      actorId,
    });
    await store.flipAgreementStatus(row.id, "SUPERSEDED");
    await this.audit.record({
      action: "sales.rebate_agreement_amended",
      entityType: "rebate_agreement",
      entityId: created.id,
      actorId: actorId ?? undefined,
      before: {
        agreementNo: row.agreementNo,
        supersededVersionId: row.id,
        supersededRowVersion: row.rowVersion,
        supersededScale: row.scale,
      },
      after: {
        agreementNo: created.agreementNo,
        rowVersion: created.rowVersion,
        startsOn: created.startsOn,
        endsOn: created.endsOn,
        tiers: scale.length,
      },
    });
    return created;
  }

  async cancel(id: string, actorId: string | null) {
    const row = await this.find(id);
    if (row.status === "SUPERSEDED" || row.status === "CANCELLED") {
      throw new RebateAgreementStateError(
        `rebate agreement version ${id} (${row.agreementNo} v${row.rowVersion}) is ${row.status} — history is immutable`,
      );
    }
    await store.flipAgreementStatus(id, "CANCELLED");
    await this.audit.record({
      action: "sales.rebate_agreement_cancelled",
      entityType: "rebate_agreement",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: row.status },
      after: { status: "CANCELLED", agreementNo: row.agreementNo, rowVersion: row.rowVersion },
    });
    return this.find(id);
  }

  // -- the period close (THE ACCRUAL — G-75's own site) ----------------------

  /** The close projection for one in-force agreement (the preview + the
   * close share this derivation — never two implementations). */
  private async projectClose(
    agreement: RebateAgreementRow,
    year: number,
    month: number,
  ): Promise<CloseProjection> {
    const { start, end } = periodBounds(year, month);
    const existing = await store.findAccrualByAgreementNoAndPeriod(agreement.agreementNo, year, month);
    if (existing !== undefined) {
      return {
        state: "ALREADY_CLOSED",
        periodAmount: existing.qualifyingAmount,
        periodQty: "0",
        cumulativeQty: "0",
        tierRate: existing.tierRate,
        projectedAccrual: existing.accrualAmount,
      };
    }
    const period = await store.qualifyingVolume(agreement, start, end);
    // The cumulative yearly window: from max(starts_on, Jan-1) through the
    // period end (a mid-year agreement accumulates from its own start).
    const yearStart = `${year}-01-01`;
    const cumulativeFrom = agreement.startsOn > yearStart ? agreement.startsOn : yearStart;
    const cumulative = await store.qualifyingVolume(agreement, cumulativeFrom, end);
    const scale = normalizeScale(agreement.scale);
    const tier = tierInForce(scale, cumulative.qty);
    if (tier === null) {
      return {
        state: "ZERO",
        periodAmount: period.amount,
        periodQty: period.qty,
        cumulativeQty: cumulative.qty,
        tierRate: null,
        projectedAccrual: "0.0000",
      };
    }
    const accrual = money(
      new Decimal(period.amount).times(new Decimal(tier.ratePercent)).dividedBy(new Decimal(100)),
    );
    return {
      state: "PROJECTION",
      periodAmount: period.amount,
      periodQty: period.qty,
      cumulativeQty: cumulative.qty,
      tierRate: tier.ratePercent,
      projectedAccrual: accrual,
    };
  }

  /** The close preview — read-only (the phase doc §7's evidence class:
   * the recomputation preview BEFORE any posting). */
  async previewClose(filter: { year: number; month: number }) {
    const { start } = periodBounds(filter.year, filter.month);
    const inForce = await store.listActiveAgreementsOverlapping(
      start,
      periodBounds(filter.year, filter.month).end,
    );
    const rows: (CloseProjection & {
      agreementId: string;
      agreementNo: string;
      rowVersion: number;
      partnerId: string;
    })[] = [];
    for (const agreement of inForce) {
      rows.push({
        agreementId: agreement.id,
        agreementNo: agreement.agreementNo,
        rowVersion: agreement.rowVersion,
        partnerId: agreement.partnerId,
        ...(await this.projectClose(agreement, filter.year, filter.month)),
      });
    }
    return { year: filter.year, month: filter.month, agreements: rows };
  }

  /**
   * THE PERIOD CLOSE (the wave's own heart): for every in-force agreement
   * whose window overlaps the period, post the accrual — ONE journal per
   * (agreement, period) through the standing PostingService seam
   * (source `rebate_accrual:{rowId}:accrual`, INV-013 idempotent), the
   * fingerprints (the qualifying amount, the cumulative volume, the tier
   * rate in force) frozen on the row. The whole close rides the caller's
   * ONE ambient UoW: a failure anywhere (a locked period, an unmapped
   * purpose) rolls back every agreement's posting — the period close is
   * all-or-nothing per tenant, and the re-close is cheap (the
   * ALREADY_CLOSED skips + the engine's own source-key idempotence are
   * the double backstop).
   */
  async runClose(
    filter: { year: number; month: number },
    actorId: string | null,
  ): Promise<{
    year: number;
    month: number;
    posted: { agreementNo: string; accrualId: string; accrualAmount: string; journalEntryId: string }[];
    alreadyClosed: string[];
    zeroAccrual: string[];
  }> {
    if (filter.year < 2000 || filter.year > 2100 || filter.month < 1 || filter.month > 12) {
      throw new RebateAccrualStateError(`invalid period ${filter.year}-${filter.month}`);
    }
    const { start, end } = periodBounds(filter.year, filter.month);
    const inForce = await store.listActiveAgreementsOverlapping(start, end);
    const currency = await ownTenantBaseCurrency();
    const posted: { agreementNo: string; accrualId: string; accrualAmount: string; journalEntryId: string }[] = [];
    const alreadyClosed: string[] = [];
    const zeroAccrual: string[] = [];
    for (const agreement of inForce) {
      const projection = await this.projectClose(agreement, filter.year, filter.month);
      if (projection.state === "ALREADY_CLOSED") {
        alreadyClosed.push(agreement.agreementNo);
        continue;
      }
      if (projection.state === "ZERO") {
        zeroAccrual.push(agreement.agreementNo);
        continue;
      }
      const accrualAmount = projection.projectedAccrual;
      if (new Decimal(accrualAmount).comparedTo(new Decimal(0)) <= 0) {
        zeroAccrual.push(agreement.agreementNo);
        continue;
      }
      const row = await store.insertAccrual({
        agreementId: agreement.id,
        periodYear: filter.year,
        periodMonth: filter.month,
        qualifyingAmount: projection.periodAmount,
        tierRate: projection.tierRate!,
        accrualAmount,
        currencyCode: currency,
        note: null,
        noteAr: null,
        actorId,
      });
      const journalLines: JournalLineSpec[] = [
        {
          purpose: "REBATE_EXPENSE",
          direction: "DEBIT",
          amount: accrualAmount,
          memo: {
            en: `Volume rebate — ${agreement.agreementNo} (${filter.year}-${String(filter.month).padStart(2, "0")})`,
            ar: `خصم حجم — ${agreement.agreementNo} (${filter.year}-${String(filter.month).padStart(2, "0")})`,
          },
        },
        {
          purpose: "REBATE_ACCRUAL",
          direction: "CREDIT",
          amount: accrualAmount,
          memo: {
            en: `Accrued volume rebate — ${agreement.agreementNo} (${filter.year}-${String(filter.month).padStart(2, "0")})`,
            ar: `مستحق خصم الحجم — ${agreement.agreementNo} (${filter.year}-${String(filter.month).padStart(2, "0")})`,
          },
        },
      ];
      const spec: JournalSpec = {
        source: { docType: "rebate_accrual", docId: row.id, operation: "accrual" },
        entryDate: end,
        description: {
          en: `Volume-rebate accrual — ${agreement.agreementNo} v${agreement.rowVersion} (${start}…${end})`,
          ar: `استحقاق خصم الحجم — ${agreement.agreementNo} (${start}…${end})`,
        },
        currency,
        lines: journalLines,
      };
      const result = await this.posting.post(spec, { postedBy: actorId });
      await store.markAccrualPosted(row.id, result.journalEntryId);
      await this.audit.record({
        action: "sales.rebate_accrual_posted",
        entityType: "rebate_accrual",
        entityId: row.id,
        actorId: actorId ?? undefined,
        after: {
          agreementNo: agreement.agreementNo,
          rowVersion: agreement.rowVersion,
          periodYear: filter.year,
          periodMonth: filter.month,
          qualifyingAmount: projection.periodAmount,
          cumulativeQty: projection.cumulativeQty,
          tierRate: projection.tierRate,
          accrualAmount,
          journalEntryId: result.journalEntryId,
          entryNo: result.entryNo,
        },
      });
      posted.push({
        agreementNo: agreement.agreementNo,
        accrualId: row.id,
        accrualAmount,
        journalEntryId: result.journalEntryId,
      });
    }
    return { year: filter.year, month: filter.month, posted, alreadyClosed, zeroAccrual };
  }

  // -- the accrual register reads ---------------------------------------------

  async findAccrual(id: string): Promise<RebateAccrualRow> {
    const row = await store.findAccrualById(id);
    if (row === undefined) throw new RebateAccrualNotFoundError(id);
    return row;
  }

  async listAccruals(filter: {
    agreementNo?: string;
    year?: number;
    month?: number;
    status?: string;
    limit: number;
  }) {
    return store.listAccruals({
      agreementNo: filter.agreementNo,
      year: filter.year,
      month: filter.month,
      status: filter.status === undefined ? undefined : (filter.status as store.RebateAccrualStatus),
      limit: filter.limit,
    });
  }

  // -- the settlement (the existing credit-note plane — D-07) -----------------

  /** The settlement preview (READ-ONLY — the phase doc §7's mitigation:
   * the preview BEFORE the posting): the rows to settle, the total, the
   * reference invoice's outstanding + the return window, the chosen
   * line's remaining qty, and the honest fit verdict. */
  async settlePreview(input: { accrualIds: string[]; invoiceId: string; noteDate: string }) {
    const rows = await this.loadSettlementRows(input.accrualIds);
    const invoice = await sStore.findSalesInvoiceById(input.invoiceId);
    if (invoice === undefined) throw new SalesInvoiceNotFoundError(input.invoiceId);
    const agreement = await store.findAgreementById(rows[0]!.agreementId);
    if (agreement === undefined) throw new RebateAgreementNotFoundError(rows[0]!.agreementId);
    if (invoice.status !== "POSTED") {
      throw new RebateSettlementInvalidError(
        `invoice ${input.invoiceId} is ${invoice.status} — the settlement references POSTED invoices only (BR-004, the plane's own law)`,
      );
    }
    if (invoice.customerId !== agreement.partnerId) {
      throw new RebateSettlementInvalidError(
        `invoice ${input.invoiceId} belongs to a different partner than agreement ${agreement.agreementNo} (the settlement credits the agreement's own partner)`,
        { invoicePartnerId: invoice.customerId, agreementPartnerId: agreement.partnerId },
      );
    }
    let total = new Decimal(0);
    for (const row of rows) {
      total = total.plus(new Decimal(row.accrualAmount));
    }
    const totalNet = money(total);
    // The plane's own reads, verbatim (never a second calculation): the
    // INV-016 outstanding bound + the per-line credited-qty map.
    const items = await sStore.arOpenItemsAsOf({
      asOf: new Date().toISOString().slice(0, 10),
      openOnly: false,
      limit: 10000,
      side: "ALL",
    });
    let outstanding = new Decimal(0);
    for (const item of items) {
      if (item.sourceId === invoice.id && item.sourceType === "sales_invoice" && item.direction === "DEBIT") {
        outstanding = outstanding.plus(new Decimal(item.outstanding));
      }
    }
    const notes = await sStore.listCreditNotes({ invoiceId: invoice.id, limit: 500 });
    const credited = new Map<string, string>();
    for (const noteRow of notes) {
      if (noteRow.status !== "POSTED" && noteRow.status !== "APPROVED") continue;
      const noteLines = await sStore.listCreditNoteLines(noteRow.id);
      for (const line of noteLines) {
        credited.set(
          line.invoiceLineId,
          new Decimal(credited.get(line.invoiceLineId) ?? "0").plus(new Decimal(line.qty)).toFixed(6),
        );
      }
    }
    const invoiceLines = await sStore.listSalesInvoiceLines(invoice.id);
    const chosenLine =
      invoiceLines.find((line) =>
        new Decimal(line.qty).minus(new Decimal(credited.get(line.id) ?? "0")).comparedTo(new Decimal(1)) >= 0,
      ) ?? null;
    const windowDays = (await sStore.readSetting<number>("sales.return_window_days")) ?? 14;
    const days =
      (new Date(`${input.noteDate}T00:00:00Z`).getTime() -
        new Date(`${invoice.invoiceDate}T00:00:00Z`).getTime()) /
        (24 * 60 * 60 * 1000) |
      0;
    return {
      rows: rows.map((row) => ({
        id: row.id,
        agreementNo: row.agreementNo,
        periodYear: row.periodYear,
        periodMonth: row.periodMonth,
        accrualAmount: row.accrualAmount,
      })),
      agreementNo: agreement.agreementNo,
      totalNet,
      invoice: {
        id: invoice.id,
        invoiceNo: invoice.invoiceNo,
        invoiceDate: invoice.invoiceDate,
        status: invoice.status,
        outstanding: money(outstanding),
      },
      line: chosenLine === null ? null : { id: chosenLine.id, remainingQty: chosenLine.qty },
      returnWindow: { windowDays, days, withinWindow: windowDays === 0 || days <= windowDays },
      fits: chosenLine !== null && new Decimal(totalNet).comparedTo(money(outstanding)) <= 0,
    };
  }

  /** Load + validate the settlement's accrual rows: every row exists and
   * is OPEN (ACCRUED), and they all share ONE agreement_no (one credit
   * note settles one agreement — the preview's own shape). */
  private async loadSettlementRows(ids: string[]): Promise<RebateAccrualRow[]> {
    if (ids.length === 0) {
      throw new RebateSettlementInvalidError("the settlement requires at least one accrual row");
    }
    const rows: RebateAccrualRow[] = [];
    for (const id of ids) {
      const row = await store.findAccrualById(id);
      if (row === undefined) throw new RebateAccrualNotFoundError(id);
      rows.push(row);
    }
    const agreementNo = rows[0]!.agreementNo;
    for (const row of rows) {
      if (row.agreementNo !== agreementNo) {
        throw new RebateSettlementInvalidError(
          `accrual ${row.id} belongs to agreement ${row.agreementNo} — one settlement covers exactly ONE agreement (got ${agreementNo} + ${row.agreementNo})`,
        );
      }
      if (row.status !== "ACCRUED") {
        throw new RebateAccrualStateError(
          `rebate accrual ${row.id} (${row.agreementNo} ${row.periodYear}-${row.periodMonth}) is ${row.status} — only ACCRUED rows settle`,
        );
      }
    }
    return rows;
  }

  /**
   * THE SETTLEMENT (D-07): issue the credit note through the EXISTING
   * plane (create → the POLICY_ACTOR_ID approval — the job-card
   * warranty-note precedent — → post), post the companion liability
   * release (DR REBATE_ACCRUAL · CR SALES_RETURNS — the SALES_RETURNS
   * debit the plane just posted nets to zero, leaving the standard
   * DR liability · CR AR pair), and flip the rows SETTLED — all in the
   * caller's ONE ambient UoW (a failure anywhere leaves NOTHING behind).
   * The plane's own typed laws (the window, INV-016, the line shape)
   * surface verbatim.
   */
  async settle(
    input: {
      accrualIds: string[];
      invoiceId: string;
      noteDate: string;
      note: string | null;
      noteAr: string | null;
      actorId: string | null;
    },
  ) {
    const rows = await this.loadSettlementRows(input.accrualIds);
    const preview = await this.settlePreview({
      accrualIds: input.accrualIds,
      invoiceId: input.invoiceId,
      noteDate: input.noteDate,
    });
    if (preview.line === null) {
      throw new RebateSettlementInvalidError(
        `invoice ${input.invoiceId} carries no line with remaining qty ≥ 1 — the settlement's credit line has nowhere to land`,
      );
    }
    const invoice = await sStore.findSalesInvoiceById(input.invoiceId);
    if (invoice === undefined) throw new SalesInvoiceNotFoundError(input.invoiceId);
    const totalNet = preview.totalNet;
    const line: CreditNoteLineInput = {
      invoiceLineId: preview.line.id,
      qty: "1",
      unitPrice: totalNet,
      discountAmount: "0",
      taxCodeId: null,
      returnToStock: false,
      batchId: null,
      serialIds: null,
      description: `Volume-rebate settlement — ${preview.agreementNo}`,
      descriptionAr: `تسوية خصم الحجم — ${preview.agreementNo}`,
      note: null,
    };
    const note = await this.creditNotes.create({
      branchId: invoice.branchId,
      salesRepId: null,
      invoiceId: invoice.id,
      noteDate: input.noteDate,
      note: input.note ?? `Volume-rebate settlement — ${preview.agreementNo} (${rows.length} accrual rows)`,
      noteAr: input.noteAr,
      actorId: input.actorId,
      lines: [line],
    });
    await this.creditNotes.approve(note.id, POLICY_ACTOR_ID);
    const posted = await this.creditNotes.post(note.id, input.actorId);
    // The companion liability release: DR REBATE_ACCRUAL · CR
    // SALES_RETURNS at the settled net (the plane's SALES_RETURNS debit
    // nets to zero; the pair leaves DR REBATE_ACCRUAL · CR AR — the
    // documented derecognition shape).
    const release: JournalSpec = {
      source: { docType: "rebate_settlement", docId: note.id, operation: "release" },
      entryDate: input.noteDate,
      description: {
        en: `Volume-rebate settlement release — ${preview.agreementNo} (credit note ${posted.noteNo ?? note.id})`,
        ar: `إبراء تسوية خصم الحجم — ${preview.agreementNo} (إشعار دائن ${posted.noteNo ?? note.id})`,
      },
      currency: await ownTenantBaseCurrency(),
      lines: [
        {
          purpose: "REBATE_ACCRUAL",
          direction: "DEBIT",
          amount: totalNet,
          memo: {
            en: `Rebate liability released — ${preview.agreementNo}`,
            ar: `إبراء مستحقات الخصم — ${preview.agreementNo}`,
          },
        },
        {
          purpose: "SALES_RETURNS",
          direction: "CREDIT",
          amount: totalNet,
          memo: {
            en: `Rebate settlement offset — credit note ${posted.noteNo ?? note.id}`,
            ar: `مقابل تسوية الخصم — إشعار دائن ${posted.noteNo ?? note.id}`,
          },
        },
      ],
    };
    const releaseResult = await this.posting.post(release, { postedBy: input.actorId });
    await store.markAccrualsSettled(
      rows.map((row) => row.id),
      note.id,
    );
    await this.audit.record({
      action: "sales.rebate_settlement_posted",
      entityType: "rebate_accrual",
      entityId: rows[0]!.id,
      actorId: input.actorId ?? undefined,
      after: {
        agreementNo: preview.agreementNo,
        creditNoteId: note.id,
        creditNoteNo: posted.noteNo,
        rows: rows.map((row) => ({ id: row.id, periodYear: row.periodYear, periodMonth: row.periodMonth })),
        totalNet,
        creditJournalEntryId: posted.journalEntryId,
        releaseJournalEntryId: releaseResult.journalEntryId,
      },
    });
    return {
      creditNoteId: note.id,
      creditNoteNo: posted.noteNo,
      totalNet,
      settledRows: rows.length,
      creditJournalEntryId: posted.journalEntryId,
      releaseJournalEntryId: releaseResult.journalEntryId,
    };
  }
}
