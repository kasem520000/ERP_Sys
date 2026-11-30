import { Inject, Injectable } from "@nestjs/common";

import { Decimal, generateUuidV7 } from "@erp/domain-core";

import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { AuditService } from "../../audit/api/audit";
import { onDocumentCancelled, onDocumentSubmitted, recordApprovalThroughChain, recordRejectionThroughChain } from "../../workflow/infrastructure/workflow-gateway";
import {
  NettingG69RefusedError,
  NettingItemUnknownError,
  NettingNotFoundError,
  NettingOverApplicationError,
  NettingPairingError,
  NettingPartnerNotDualRoleError,
  NettingPeriodClosedError,
  NettingStateError,
} from "../domain/accounting-errors";
import {
  checkPairing,
  checkZeroSum,
  convertAtDocumentRate,
  remainingAfterApplication,
  type NettingApplicationRow as FoldApplicationRow,
} from "../domain/netting-math";
import * as store from "../infrastructure/accounting.store";
import * as nettingStore from "../infrastructure/netting.store";
import type { JournalLineSpec } from "../domain/posting-engine/journal-spec";
import { PostingService } from "./posting-service";

/**
 * PHASE-053 (W-56 — T-07, A-09/D-08, G-69): THE PARTNER NETTING SERVICE
 * — the AR/AP offset for dual-role partners:
 *
 * - THE OPEN-ITEMS READ: the partner's own subledger grouped per
 *   (source_type, source_id) — the documents' own vocabulary (never a
 *   parallel register) — with the prior netting applications' Σ applied
 *   base and the resulting remaining balance (the partial carry);
 * - THE CREATE (DRAFT): the dual-role law (kind BOTH, typed), the
 *   explicit PAIRS (each pair one AR application + its AP counterpart
 *   sharing the pair key — one transaction, both sides, D-08), the
 *   per-item over-application floor (the fold's
 *   remainingAfterApplication on the carried-base axis), the period
 *   guard (both sides' open items in OPEN periods — typed), and G-69
 *   (the fold's checkZeroSum — Σ AR applied = Σ AP applied in the
 *   document currency, never a silent trim);
 * - THE APPROVAL GATE (D-10): the partner_netting_document trigger —
 *   the 0136 widening's own member — through the WorkflowGateway
 *   contract (the FX-run mid-chain shape verbatim);
 * - THE POST (APPROVED → POSTED): the offset journal through the REAL
 *   posting engine (the golden rules; the source key
 *   partner_netting:{doc}:post; base currency) — DR AP_CONTROL / CR
 *   AR_CONTROL at the applications' carried bases, the realized FX
 *   difference (the fold's convertAtDocumentRate — the document-rate
 *   figure vs the carried base) riding the platform's FX_GAIN/FX_LOSS
 *   purpose mapping (fail-closed — never a fabricated rate, never a
 *   silent difference) — + the POSTED floor (the 0135 CHECK's own law:
 *   the zero-sum header + the journal reference, stamped together).
 *
 * THE REGISTER'S FIGURE LAW (declared): the applications'
 * `applied_amount` is the DOCUMENT-currency figure N; `applied_base` is
 * the portion's CARRIED base (the figure the control line moves — the
 * subledger-tie-correct X-axis); `exchange_rate` is the application's
 * EFFECTIVE rate (applied_base ÷ N). The document-rate conversion at
 * POST computes the FX difference per the fold.
 */

const SOURCE_DOC_TYPE = "partner_netting";

export interface NettingPairInput {
  readonly ar: {
    readonly sourceType: string;
    readonly sourceId: string;
    readonly appliedAmount: string;
  };
  readonly ap: {
    readonly sourceType: string;
    readonly sourceId: string;
    readonly appliedAmount: string;
  };
}

@Injectable()
export class PartnerNettingService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly posting: PostingService,
  ) {}

  private async requireDoc(id: string): Promise<nettingStore.NettingDocumentRow> {
    const doc = await nettingStore.findNettingById(id);
    if (doc === undefined) {
      throw new NettingNotFoundError(id);
    }
    return doc;
  }

  /** The partner's AR/AP open items with the netting register's own
   * remaining (the partial carry's read face). */
  async listOpenItems(partnerId: string) {
    await this.requireDualRolePartner(partnerId);
    const { arControl, apControl } = await this.requireControlAccounts();
    const items = await nettingStore.listOpenItems({
      partnerId,
      arControlAccountId: arControl,
      apControlAccountId: apControl,
    });
    return items.map((item) => {
      const remaining = remainingAfterApplication(item.carriedBase, [item.appliedBase]);
      return {
        ...item,
        remainingBase: remaining.refusal === null ? remaining.remaining : "0.0000",
      };
    });
  }

  async get(id: string) {
    const doc = await this.requireDoc(id);
    const applications = await nettingStore.listApplications(id);
    return { document: doc, applications };
  }

  async list(filter: { partnerId?: string; status?: string } = {}) {
    return nettingStore.listNettingDocuments(filter);
  }

  /**
   * CREATE (DRAFT): the pairs validated + the applications inserted +
   * G-69 computed at the header (the 0135 header figures; the POSTED
   * CHECK is the backstop — the fold refuses here first).
   */
  async create(
    actorId: string | null,
    input: {
      partnerId: string;
      entryDate: string;
      currencyCode?: string;
      exchangeRate?: string;
      description?: string | null;
      descriptionAr?: string | null;
      pairs: readonly NettingPairInput[];
    },
  ): Promise<{ document: nettingStore.NettingDocumentRow; applications: nettingStore.NettingApplicationRow[] }> {
    await this.requireDualRolePartner(input.partnerId);
    const base = await ownTenantBaseCurrency();
    const currencyCode = input.currencyCode ?? base;
    let exchangeRate = "1";
    if (currencyCode !== base) {
      const rate = input.exchangeRate;
      if (rate === undefined || rate === null || new Decimal(rate).lessThanOrEqualTo(0)) {
        throw new NettingStateError({
          docId: input.partnerId,
          from: "CREATE",
          to: "DRAFT",
          reason: `a document in ${currencyCode} requires its exchange rate against the base ${base} (never a fabricated rate)`,
        });
      }
      exchangeRate = rate;
    }
    // THE DOCUMENT'S OWN PERIOD (the posted journal lands in it).
    const period = await store.findPeriodForDate(input.entryDate);
    if (period === undefined) {
      throw new NettingStateError({
        docId: input.partnerId,
        from: "CREATE",
        to: "DRAFT",
        reason: `no fiscal period covers ${input.entryDate}`,
      });
    }
    if (period.status !== "OPEN") {
      throw new NettingPeriodClosedError({
        sourceType: "partner_netting_document",
        sourceId: "00000000-0000-0000-0000-000000000000",
        periodName: period.name,
        periodStatus: period.status,
      });
    }

    // THE OPEN SET (fail-closed: every application names a real item).
    const { arControl, apControl } = await this.requireControlAccounts();
    const items = await nettingStore.listOpenItems({
      partnerId: input.partnerId,
      arControlAccountId: arControl,
      apControlAccountId: apControl,
    });
    const itemBySource = new Map(items.map((item) => [`${item.sourceType}:${item.sourceId}`, item]));

    const docRate = new Decimal(exchangeRate);
    const foldRows: FoldApplicationRow[] = [];
    const toInsert: {
      side: "AR" | "AP";
      sourceType: string;
      sourceId: string;
      appliedAmount: string;
      appliedBase: string;
      exchangeRate: string;
      pairKey: string;
    }[] = [];
    // The per-document duplicate floor (the 0135 partial unique's own
    // typed face — the same item never applied twice in ONE document;
    // LATER documents carry the partial carry, the fold's own law).
    const seenItems = new Set<string>();
    // THE PERIOD GUARD's resolution cache (the applied items' own
    // periods — only the APPLIED items guard, never the whole open set).
    const periodByItem = new Map<string, { name: string; status: string }>();

    // THE PAIRS: each pair one AR application + its AP counterpart
    // sharing the pair key (D-08's own law).
    for (const pair of input.pairs) {
      const pairKey = generateUuidV7();
      for (const [side, application] of [
        ["AR", pair.ar],
        ["AP", pair.ap],
      ] as const) {
        const key = `${application.sourceType}:${application.sourceId}`;
        if (seenItems.has(key)) {
          throw new NettingStateError({
            docId: input.partnerId,
            from: "CREATE",
            to: "DRAFT",
            reason: `the open item ${key} is applied twice in this document (later documents carry the partial carry)`,
          });
        }
        seenItems.add(key);
        const item = itemBySource.get(key);
        if (item === undefined) {
          throw new NettingItemUnknownError({
            sourceType: application.sourceType,
            sourceId: application.sourceId,
          });
        }
        if (item.side !== side) {
          throw new NettingItemUnknownError({
            sourceType: application.sourceType,
            sourceId: application.sourceId,
          });
        }
        // THE PERIOD GUARD (the APPLIED item's own period — both sides'
        // open items in OPEN periods, the typed refusal).
        let itemPeriod = periodByItem.get(key);
        if (itemPeriod === undefined) {
          const resolved = await store.findPeriodForDate(item.lastEntryDate);
          itemPeriod =
            resolved === undefined
              ? { name: "<no period>", status: "OPEN" }
              : { name: resolved.name, status: resolved.status };
          periodByItem.set(key, itemPeriod);
        }
        if (itemPeriod.status !== "OPEN") {
          throw new NettingPeriodClosedError({
            sourceType: application.sourceType,
            sourceId: application.sourceId,
            periodName: itemPeriod.name,
            periodStatus: itemPeriod.status,
          });
        }
        const applied = new Decimal(application.appliedAmount);
        if (applied.lessThanOrEqualTo(0)) {
          throw new NettingStateError({
            docId: input.partnerId,
            from: "CREATE",
            to: "DRAFT",
            reason: `the applied amount must be a positive magnitude (got ${application.appliedAmount})`,
          });
        }
        // THE PORTION'S CARRIED BASE: same-currency items extinguish
        // their face N at the item's own effective rate; cross-currency
        // items convert at the DOCUMENT rate (the item-currency face =
        // N × R_doc, carried at the item's rate ≡ N × R_doc).
        const itemRate = new Decimal(item.carriedBase).div(new Decimal(item.openAmount));
        const portionBase =
          item.currencyCode === currencyCode
            ? applied.times(itemRate)
            : applied.times(docRate);
        // THE OVER-APPLICATION FLOOR (the fold, on the carried-base
        // axis; the remaining balances age on).
        const priorApplied = item.appliedBase;
        const carry = remainingAfterApplication(item.carriedBase, [
          priorApplied,
          portionBase.toFixed(4),
        ]);
        if (carry.refusal !== null) {
          throw new NettingOverApplicationError({
            sourceType: application.sourceType,
            sourceId: application.sourceId,
            openAmount: item.carriedBase,
            appliedTotal: carry.refusal.appliedTotal,
          });
        }
        const effectiveRate = portionBase.div(applied);
        foldRows.push({
          side,
          pairKey,
          appliedAmount: application.appliedAmount,
          appliedBase: portionBase.toFixed(4),
        });
        toInsert.push({
          side,
          sourceType: application.sourceType,
          sourceId: application.sourceId,
          appliedAmount: application.appliedAmount,
          appliedBase: portionBase.toFixed(4),
          exchangeRate: effectiveRate.toFixed(8),
          pairKey,
        });
      }
    }

    // G-69 (the fold's own check — the sums named on refusal).
    const zeroSum = checkZeroSum(foldRows);
    if (zeroSum.refusal !== null) {
      throw new NettingG69RefusedError(zeroSum.refusal);
    }
    // THE PAIRING (the fold's structural walk — every pair one AR + one AP).
    const pairing = checkPairing(foldRows);
    if (pairing.length > 0) {
      throw new NettingPairingError({ reason: pairing[0]!.reason });
    }

    const acquired = await store.acquireNumber({
      docType: SOURCE_DOC_TYPE,
      branchId: null,
      periodKey: input.entryDate.slice(0, 4),
      format: "NTG-{YYYY}-{SEQ:4}",
      prefix: "NTG",
      year: input.entryDate.slice(0, 4),
    });
    const document = await nettingStore.insertNettingDocument({
      docNo: acquired.number,
      partnerId: input.partnerId,
      entryDate: input.entryDate,
      fiscalPeriodId: period.id,
      currencyCode,
      exchangeRate,
      arApplied: zeroSum.arSum,
      apApplied: zeroSum.apSum,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    await nettingStore.insertApplications(document.id, toInsert);
    const applications = await nettingStore.listApplications(document.id);
    await this.audit.record({
      action: "accounting.netting_created",
      entityType: "partner_netting_document",
      entityId: document.id,
      actorId: actorId ?? undefined,
      after: {
        docNo: document.docNo,
        partnerId: input.partnerId,
        currency: currencyCode,
        arApplied: zeroSum.arSum,
        apApplied: zeroSum.apSum,
        pairs: input.pairs.length,
      },
    });
    return { document, applications };
  }

  async submit(actorId: string | null, id: string): Promise<nettingStore.NettingDocumentRow> {
    const doc = await this.requireDoc(id);
    if (doc.status !== "DRAFT") {
      throw new NettingStateError({ docId: id, from: doc.status, to: "PENDING_APPROVAL" });
    }
    const updated = await nettingStore.updateNettingStatus(id, "PENDING_APPROVAL");
    const verdict = await onDocumentSubmitted({
      triggerEntity: "partner_netting_document",
      documentId: id,
      actorId,
    });
    await this.audit.record({
      action: "accounting.netting_submitted",
      entityType: "partner_netting_document",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "DRAFT" },
      after: { status: "PENDING_APPROVAL", chainOpened: verdict.chainOpened },
    });
    return updated!;
  }

  async approve(actorId: string | null, id: string, comment?: string | null): Promise<nettingStore.NettingDocumentRow> {
    const doc = await this.requireDoc(id);
    if (doc.status !== "PENDING_APPROVAL") {
      throw new NettingStateError({ docId: id, from: doc.status, to: "APPROVED" });
    }
    const verdict = await recordApprovalThroughChain({
      triggerEntity: "partner_netting_document",
      documentId: id,
      actorId,
      comment: comment ?? null,
    });
    if (verdict.chainOpened && !verdict.completed) {
      // THE MID-CHAIN SHAPE (the journal + the FX-run precedent verbatim).
      return doc;
    }
    const updated = await nettingStore.updateNettingStatus(id, "APPROVED");
    await this.audit.record({
      action: "accounting.netting_approved",
      entityType: "partner_netting_document",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "PENDING_APPROVAL" },
      after: { status: "APPROVED", throughChain: verdict.chainOpened, chainSteps: verdict.completedSteps },
    });
    return updated!;
  }

  async reject(actorId: string | null, id: string, reason: string): Promise<nettingStore.NettingDocumentRow> {
    const doc = await this.requireDoc(id);
    if (doc.status !== "PENDING_APPROVAL") {
      throw new NettingStateError({ docId: id, from: doc.status, to: "CANCELLED" });
    }
    await recordRejectionThroughChain({
      triggerEntity: "partner_netting_document",
      documentId: id,
      actorId,
      comment: reason,
    });
    const updated = await nettingStore.updateNettingStatus(id, "CANCELLED");
    await this.audit.record({
      action: "accounting.netting_rejected",
      entityType: "partner_netting_document",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "PENDING_APPROVAL" },
      after: { status: "CANCELLED", reason },
    });
    return updated!;
  }

  async cancel(actorId: string | null, id: string): Promise<nettingStore.NettingDocumentRow> {
    const doc = await this.requireDoc(id);
    if (doc.status !== "DRAFT" && doc.status !== "PENDING_APPROVAL" && doc.status !== "APPROVED") {
      throw new NettingStateError({ docId: id, from: doc.status, to: "CANCELLED" });
    }
    await onDocumentCancelled({
      triggerEntity: "partner_netting_document",
      documentId: id,
      actorId,
      reason: "netting document cancelled",
    });
    const updated = await nettingStore.updateNettingStatus(id, "CANCELLED");
    await this.audit.record({
      action: "accounting.netting_cancelled",
      entityType: "partner_netting_document",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: doc.status },
      after: { status: "CANCELLED" },
    });
    return updated!;
  }

  /**
   * POST (APPROVED → POSTED): the offset journal through the REAL
   * engine + the POSTED floor. The control lines carry the applications'
   * CARRIED bases (the subledger-tie figures); the realized FX
   * difference (the fold's document-rate conversion vs the carried
   * base) rides the platform's FX_GAIN/FX_LOSS purpose mapping.
   */
  async post(actorId: string | null, id: string): Promise<nettingStore.NettingDocumentRow> {
    const doc = await this.requireDoc(id);
    if (doc.status !== "APPROVED") {
      throw new NettingStateError({ docId: id, from: doc.status, to: "POSTED" });
    }
    const applications = await nettingStore.listApplications(id);
    const foldRows: FoldApplicationRow[] = applications.map((application) => ({
      side: application.side,
      pairKey: application.pairKey,
      appliedAmount: application.appliedAmount,
      appliedBase: application.appliedBase,
    }));
    // G-69 AT POST (the fold again — the POSTED CHECK is the backstop).
    const zeroSum = checkZeroSum(foldRows);
    if (zeroSum.refusal !== null) {
      throw new NettingG69RefusedError(zeroSum.refusal);
    }
    const pairing = checkPairing(foldRows);
    if (pairing.length > 0) {
      throw new NettingPairingError({ reason: pairing[0]!.reason });
    }
    const carriedAr = foldRows
      .filter((row) => row.side === "AR")
      .reduce((sum, row) => sum.plus(new Decimal(row.appliedBase)), new Decimal("0.0000"));
    const carriedAp = foldRows
      .filter((row) => row.side === "AP")
      .reduce((sum, row) => sum.plus(new Decimal(row.appliedBase)), new Decimal("0.0000"));
    // THE REALIZED FX DIFFERENCE (the fold's conversion law, netted):
    // per row the fold's convertAtDocumentRate measures the row's own
    // document-rate-vs-carried gap; the JOURNAL's FX figure is the NET
    // imbalance between the two control lines — D = X_ap − X_ar (the
    // two-sided settlement nets the gaps; the per-row Σ alone would
    // double-count when both sides carry rate gaps — the declared
    // interpretation, W-56's own README note).
    const difference = carriedAp.minus(carriedAr);

    const { arControl, apControl } = await this.requireControlAccounts();
    const lines: JournalLineSpec[] = [
      {
        accountId: apControl,
        direction: "DEBIT",
        amount: carriedAp.toFixed(4),
        partnerId: doc.partnerId,
        memo: { en: `Netting ${doc.docNo} — AP side`, ar: `مقاصة ${doc.docNo} — جانب الدفع` },
      },
      {
        accountId: arControl,
        direction: "CREDIT",
        amount: carriedAr.toFixed(4),
        partnerId: doc.partnerId,
        memo: { en: `Netting ${doc.docNo} — AR side`, ar: `مقاصة ${doc.docNo} — جانب القبض` },
      },
    ];
    // THE FX LINE: the net difference the realized-FX mapping absorbs
    // (fail-closed — an unmapped purpose refuses, never a silent
    // difference; the FX-run precedent verbatim).
    if (!difference.isZero()) {
      const gainMapping = await store.findActivePurpose("FX_GAIN");
      const lossMapping = await store.findActivePurpose("FX_LOSS");
      if (gainMapping === undefined || lossMapping === undefined) {
        throw new NettingStateError({
          docId: id,
          from: "APPROVED",
          to: "POSTED",
          reason: "the FX_GAIN/FX_LOSS purposes are unmapped (CHART_OF_ACCOUNTS §2 — fail-closed, no fallback)",
        });
      }
      if (difference.greaterThan(0)) {
        lines.push({
          accountId: gainMapping.accountId,
          direction: "CREDIT",
          amount: difference.toFixed(4),
          memo: { en: `Netting realized FX gain ${doc.docNo}`, ar: `أرباح فروق مقاصة ${doc.docNo}` },
        });
      } else {
        lines.push({
          accountId: lossMapping.accountId,
          direction: "DEBIT",
          amount: difference.negated().toFixed(4),
          memo: { en: `Netting realized FX loss ${doc.docNo}`, ar: `خسائر فروق مقاصة ${doc.docNo}` },
        });
      }
    }

    const base = await ownTenantBaseCurrency();
    const posted = await this.posting.post(
      {
        source: { docType: SOURCE_DOC_TYPE, docId: doc.id, operation: "post" },
        entryDate: doc.entryDate,
        fiscalPeriodId: doc.fiscalPeriodId,
        description: {
          en: `AR/AP netting ${doc.docNo}`,
          ar: `مقاصة الذمم ${doc.docNo}`,
        },
        currency: base,
        lines,
      },
      { postedBy: actorId },
    );
    const updated = await nettingStore.stampNettingPosted({ id: doc.id, journalEntryId: posted.journalEntryId });
    if (updated === undefined) {
      throw new NettingStateError({ docId: id, from: "APPROVED", to: "POSTED", reason: "the concurrent post already landed" });
    }
    await this.audit.record({
      action: "accounting.netting_posted",
      entityType: "partner_netting_document",
      entityId: doc.id,
      actorId: actorId ?? undefined,
      before: { status: "APPROVED" },
      after: {
        status: "POSTED",
        journalEntryNo: posted.entryNo,
        carriedAr: carriedAr.toFixed(4),
        carriedAp: carriedAp.toFixed(4),
        fxDifference: difference.toFixed(4),
        // THE FOLD'S OWN PER-ROW RECORD (the audit's evidence — each
        // row's document-rate-vs-carried gap, netted into the FX line).
        fxRows: foldRows.map((row) =>
          convertAtDocumentRate(row.appliedAmount, doc.exchangeRate, row.appliedBase).fxDifference,
        ),
      },
    });
    return updated;
  }

  // ---------------------------------------------------------------------------

  private async requireDualRolePartner(partnerId: string): Promise<void> {
    const partner = await nettingStore.findPartnerKindById(partnerId);
    if (partner === undefined) {
      throw new NettingNotFoundError(partnerId);
    }
    if (partner.kind !== "BOTH" || partner.status !== "ACTIVE") {
      throw new NettingPartnerNotDualRoleError({ partnerId, kind: partner.kind });
    }
  }

  /** The AR/AP control purposes (fail-closed — the CHART_OF_ACCOUNTS §2
   * law; no fallback mapping). */
  private async requireControlAccounts(): Promise<{ arControl: string; apControl: string }> {
    const ar = await store.findActivePurpose("AR_CONTROL");
    const ap = await store.findActivePurpose("AP_CONTROL");
    if (ar === undefined || ap === undefined) {
      throw new NettingStateError({
        docId: "controls",
        from: "RESOLVE",
        to: "AR/AP_CONTROL",
        reason: "the AR_CONTROL/AP_CONTROL purposes are unmapped (fail-closed, no fallback)",
      });
    }
    return { arControl: ar.accountId, apControl: ap.accountId };
  }
}
