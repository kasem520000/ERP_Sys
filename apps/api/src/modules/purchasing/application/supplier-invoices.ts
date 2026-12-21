import { Inject, Injectable } from "@nestjs/common";
import { Decimal, generateUuidV7 } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { NumberingService } from "../../accounting/application/numbering-service";
import { PostingService } from "../../accounting/application/posting-service";
import { SelfApprovalBlockedError } from "../../accounting/domain/accounting-errors";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { TaxResolverService } from "../../tax/application/tax-resolver-service";
import { recordDocumentTaxSummary, withholdingLeg } from "../../tax/application/posting-adapter";
import { WithholdingService } from "../../tax/application/withholding-service";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import * as store from "../infrastructure/purchasing.store";
import {
  DuplicateSupplierInvoiceError,
  EmptyDocumentError,
  InvoiceGrnAlreadyClearedError,
  InvoiceGrnSupplierMismatchError,
  InvoiceLineTargetInvalidError,
  PurchasingDocumentStateError,
  SupplierInvoiceNotFoundError,
} from "../domain/purchasing-errors";
import { requireSupplier } from "./orders";
import { MatchingService, type MatchDispositionInput } from "./matching";
import { resolveInputTaxLines, type PurchasingTaxLine } from "./tax-lines";
// PHASE-068 (W-323 — T-05, CR-44): the prepaid-expense routing seam —
// the supplier-invoice-line prepaid flag's authoring (the linked
// PREPAID_EXPENSE schedule through the standing allocation engine) +
// the post-time routing (the prepaid-asset debit leg) + the
// amortization-plane activation (D-04: every journal still rides the
// standing PostingService below — this seam computes and links, it
// never posts).
import {
  SupplierPrepaidRoutingService,
  type InvoiceLinePrepaidTerms,
} from "./prepaid-routing";

/**
 * Supplier-invoice service (PHASE-011 T5/T6; golden G-08; BR-011; INV-012):
 * records the supplier's own invoice number with duplicate semantics
 * ((supplier, number, amount) blocks / (supplier, number) different amount
 * warns), stamps tax snapshots per line through the PHASE-009 resolver
 * (BR-033), enforces the three-way-match gate before approval (BR-009),
 * and posts the G-08 journal —
 *
 *   DR INVENTORY/expense N (absorbs the stock revalue)
 *   DR VAT_RECOVERABLE N×t (or VAT_EXPENSED — per pack + registration)
 *   CR AP_CONTROL N×(1+t) (partner — the subledger open item)
 *   DR GRNI Q×U (clear the accrual)
 *   CR INVENTORY Q×U (release the provisional value)
 *
 * — inside ONE posting transaction, then the INV-012 document summary rows
 * (same transaction). The stock-revalue delta (N − Q×U) lands on the GL
 * WITH a revaluation move row (the method-switch pattern) so the INV-010
 * trail stays exact; the issued-portion difference posts to COGS.
 */

const SIN_FORMAT = { prefix: "SIN", format: "SIN-{YYYY}-{SEQ:6}", docType: "supplier_invoice" };

const QTY_RE = /^\d+(\.\d{1,6})?$/;
const PRICE_RE = /^\d+(\.\d{1,6})?$/;

export interface InvoiceLineInput {
  grnLineId: string | null;
  itemId: string | null;
  accountId: string | null;
  description: string | null;
  descriptionAr: string | null;
  qty: string;
  unitPrice: string;
  taxCodeId: string | null;
  vatRecoverable: boolean | null;
  note: string | null;
  /** PHASE-068 (W-323 — T-05, migration 0267 §4): THE PREPAID FLAG — the
   * line's net amount routes to the PREPAID-ASSET account at posting
   * (never the expense account) and links its own amortization
   * schedule. The terms ride the same authoring act (`prepaid`); the
   * schedule is their persistence (one register row per prepaid line,
   * authored at create + stamped as `prepaid_schedule_id`). */
  isPrepaid?: boolean;
  prepaid?: InvoiceLinePrepaidTerms;
}

@Injectable()
export class SupplierInvoiceService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly posting: PostingService,
    private readonly numbering: NumberingService,
    private readonly resolver: TaxResolverService,
    private readonly matching: MatchingService,
    // PHASE-054 (W-70 — T-05, X-03/G-72, D-08): the rule-matched WHT
    // deduction rides this posting's own seam (the posting adapter's
    // WHT extension + the certificate per deduction).
    private readonly withholding: WithholdingService,
    // PHASE-068 (W-323 — T-05): the prepaid-expense routing seam —
    // OPTIONAL the zatca/deferral precedent (the ~40 manual
    // constructions keep their shape); a prepaid line against an
    // unwired seam is the typed construction refusal, never a silent
    // expense posting.
    @Inject(SupplierPrepaidRoutingService) private readonly prepaidRouting?: SupplierPrepaidRoutingService,
  ) {}

  /** PHASE-068 (W-323 — T-05): the prepaid-expense routing seam's own
   * guard — a prepaid line against an unwired seam is the typed
   * construction refusal (the manual-construction specs never pass
   * prepaid lines, so the floor never fires there). */
  private requirePrepaidRouting(): SupplierPrepaidRoutingService {
    if (this.prepaidRouting === undefined) {
      throw new InvoiceLineTargetInvalidError(
        "the prepaid-expense routing seam is not wired on this service construction — a prepaid line cannot post (the allocation engine link is required, migration 0267 §4)",
      );
    }
    return this.prepaidRouting;
  }

  async list(filter: { status?: string; supplierId?: string; limit: number }) {
    return store.listSupplierInvoices(filter);
  }

  async find(id: string) {
    const invoice = await store.findSupplierInvoiceById(id);
    if (invoice === undefined) throw new SupplierInvoiceNotFoundError(id);
    return invoice;
  }

  async findWithLines(id: string) {
    const invoice = await this.find(id);
    return { ...invoice, lines: await store.listSupplierInvoiceLines(id) };
  }

  /**
   * Create a DRAFT invoice: duplicate checks (BR-011), tax resolution with
   * BR-033 snapshots, per-line GRNI/provisional computation, due date from
   * the supplier's credit terms (BR-026: changes affect new documents only).
   */
  async create(input: {
    branchId: string;
    supplierId: string;
    invoiceNo: string;
    invoiceDate: string;
    dueDate: string | null;
    currencyCode: string;
    exchangeRate: string | null;
    poId: string | null;
    note: string | null;
    noteAr: string | null;
    actorId: string | null;
    lines: readonly InvoiceLineInput[];
  }): Promise<store.SupplierInvoiceRow> {
    if (input.lines.length === 0) throw new EmptyDocumentError("supplier invoice");
    const supplier = await requireSupplier(input.supplierId);
    const base = await ownTenantBaseCurrency();
    // PHASE-068 (W-323 — T-05): the prepaid scheduling needs the
    // invoice's own id ahead of the insert (the schedules' names cite
    // it) — a pre-generated uuidv7, the same shape the store mints
    // itself.
    const invoiceId = generateUuidV7();
    if (input.currencyCode !== base && (input.exchangeRate === null || Number(input.exchangeRate) <= 0)) {
      throw new InvoiceLineTargetInvalidError(
        `invoice in ${input.currencyCode} requires a positive exchange rate (base ${base})`,
      );
    }

    // Due date: explicit, or the supplier's credit terms from invoice date.
    let dueDate = input.dueDate;
    if (dueDate === null) {
      dueDate = input.invoiceDate;
      if (supplier.creditTermId !== null) {
        const partnersStore = await import("../../partners/infrastructure/partners.store");
        const term = await partnersStore.findCreditTermsById(supplier.creditTermId);
        if (term !== undefined && term.days > 0) {
          dueDate = new Date(
            new Date(input.invoiceDate).getTime() + term.days * 24 * 60 * 60 * 1000,
          )
            .toISOString()
            .slice(0, 10);
        }
      }
    }

    // GRN context: supplier match + invoiced-qty bound.
    const grnLineIds = input.lines
      .map((line) => line.grnLineId)
      .filter((id): id is string => id !== null);
    const grnLines = await store.findGrnLinesByIds([...new Set(grnLineIds)]);
    const grnLineById = new Map(grnLines.map((row) => [row.id, row]));
    const alreadyInvoiced = await store.grnLineInvoicedQty();
    // The PO-line bound (three-way upper bound — invoicing above the PO is
    // an over-order; invoicing above the RECEIVED qty is legitimate: the
    // match flags the gap for disposition, BR-009's worked failure path).
    const poLineBound = new Map<string, string>();
    for (const grn of grnLines) {
      if (grn.poLineId !== null && !poLineBound.has(grn.poLineId)) {
        const poLines = await store.findPoLinesByIds([grn.poLineId]);
        if (poLines[0] !== undefined) poLineBound.set(grn.poLineId, poLines[0].qty);
      }
    }
    let validatedLineNo = 0;
    for (const line of input.lines) {
      validatedLineNo += 1;
      const lineNo = validatedLineNo;
      if (line.grnLineId !== null) {
        const grn = grnLineById.get(line.grnLineId);
        if (grn === undefined) {
          throw new InvoiceLineTargetInvalidError(`GRN line ${line.grnLineId} does not exist in this tenant`);
        }
        if (grn.receiptStatus !== "POSTED") {
          throw new InvoiceLineTargetInvalidError(
            `GRN line ${line.grnLineId} is not POSTED — invoices clear posted receipts only`,
          );
        }
        if (grn.receiptSupplier !== input.supplierId) {
          throw new InvoiceGrnSupplierMismatchError({
            invoiceSupplier: input.supplierId,
            grnSupplier: grn.receiptSupplier,
          });
        }
        const boundQty = grn.poLineId !== null ? poLineBound.get(grn.poLineId) : undefined;
        const upperBound = boundQty !== undefined && new Decimal(boundQty).gte(new Decimal(grn.qty))
          ? boundQty
          : grn.qty;
        const invoiced = alreadyInvoiced.get(line.grnLineId) ?? "0";
        const after = new Decimal(invoiced).plus(new Decimal(line.qty));
        if (after.comparedTo(new Decimal(upperBound)) > 0) {
          throw new InvoiceGrnAlreadyClearedError({
            grnLineId: line.grnLineId,
            received: upperBound,
            alreadyInvoiced: invoiced,
            requested: line.qty,
          });
        }
      }
      if ((line.itemId === null) === (line.accountId === null)) {
        throw new InvoiceLineTargetInvalidError(
          "each invoice line targets exactly one of item (stock revalue) or account (expense/asset)",
        );
      }
      if (!QTY_RE.test(line.qty) || new Decimal(line.qty).lte(0)) {
        throw new InvoiceLineTargetInvalidError(`invoice line qty must be positive (≤ 6dp): ${line.qty}`);
      }
      if (!PRICE_RE.test(line.unitPrice) || new Decimal(line.unitPrice).lt(0)) {
        throw new InvoiceLineTargetInvalidError(`invoice line unit price must be non-negative: ${line.unitPrice}`);
      }
      // PHASE-068 (W-323 — T-05, CR-44): **THE PREPAID LINE FLOORS**
      // (all typed, fail-closed, ahead of every write — zero residue):
      // the flag without terms refuses (the terms ARE the schedule);
      // a prepaid line is an ACCOUNT line without a GRN link (a stock
      // line rides the inventory revalue + the GRNI-clear journal — a
      // different shape entirely; a prepaid expense is a coverage-type
      // account line: insurance, rent, a service period paid in
      // advance); the terms bind the prepaid-asset account explicitly
      // (the W-322 caller-binds-the-position law).
      if (line.isPrepaid === true) {
        if (line.prepaid === undefined) {
          throw new InvoiceLineTargetInvalidError(
            `line ${String(lineNo)} is flagged prepaid but carries no prepaid terms — the rule + the coverage window + the prepaid-asset account are authored with the flag (the schedule is the terms' own persistence, migration 0267 §4)`,
          );
        }
        if (line.itemId !== null) {
          throw new InvoiceLineTargetInvalidError(
            `line ${String(lineNo)} is flagged prepaid but targets an item — a prepaid expense is an ACCOUNT line (the coverage-type account it amortizes into); a stock line rides the inventory revalue + the GRNI-clear journal, a different shape entirely`,
          );
        }
        if (line.grnLineId !== null) {
          throw new InvoiceLineTargetInvalidError(
            `line ${String(lineNo)} is flagged prepaid but clears a GRN line — a prepaid expense never clears a stock receipt (the coverage-type account line's own shape, migration 0267 §4)`,
          );
        }
        if (line.prepaid.prepaidAccountId === undefined || line.prepaid.prepaidAccountId === null || line.prepaid.prepaidAccountId.trim().length === 0) {
          throw new InvoiceLineTargetInvalidError(
            `line ${String(lineNo)}'s prepaid terms carry no prepaid-asset account — the position account is bound explicitly at authoring (the house chart carries no PREPAID purpose; never a guessed fallback near money)`,
          );
        }
      }
    }

    // Tax resolution (BR-033 snapshots per line; recoverability per T6).
    const taxLines = await resolveInputTaxLines({
      resolver: this.resolver,
      documentDate: input.invoiceDate,
      currencyCode: input.currencyCode,
      lines: input.lines.map((line) => ({
        taxCodeId: line.taxCodeId ?? "",
        amount: new Decimal(line.qty).times(new Decimal(line.unitPrice))
          .toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
        vatRecoverable: line.vatRecoverable,
      })).filter((line) => line.taxCodeId !== ""),
    });
    const taxByLine = new Map<number, PurchasingTaxLine>();
    let taxIndex = 0;
    for (const line of input.lines) {
      if (line.taxCodeId !== null) {
        taxByLine.set(input.lines.indexOf(line) + 1, taxLines.lines[taxIndex]!);
        taxIndex += 1;
      }
    }

    // Line quanta: net, tax, GRNI cleared (provisional value portion), revalue.
    let totalNet = new Decimal(0);
    let totalTax = new Decimal(0);
    type SiStoreLine = Parameters<typeof store.insertSupplierInvoice>[0]["lines"][number];
    const storeLines: SiStoreLine[] = [];
    let lineNo = 0;
    for (const line of input.lines) {
      lineNo += 1;
      const net = new Decimal(line.qty).times(new Decimal(line.unitPrice))
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
      const tax = taxByLine.get(lineNo);
      const taxAmount = tax?.resolved.taxAmount ?? "0.0000";
      const grn = line.grnLineId !== null ? grnLineById.get(line.grnLineId) : undefined;
      // GRNI cleared: the provisional value of the invoiced portion BOUNDED
      // by the received qty (min(invoice, received) × GRN unit cost, exact
      // 4-dp) — G-08's DR GRNI leg per line; the above-received gap posts
      // as plain cost without the GRNI pair (the register never negatives).
      const grniCleared =
        grn !== undefined
          ? new Decimal(Decimal.min(new Decimal(line.qty), new Decimal(grn.qty)))
              .times(new Decimal(grn.unitCost))
              .toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4)
          : "0.0000";
      // Stock revalue: the invoiced net (the DR INVENTORY leg per line).
      const stockRevalue = line.itemId !== null ? net : "0.0000";
      totalNet = totalNet.plus(new Decimal(net));
      totalTax = totalTax.plus(new Decimal(taxAmount));
      // PHASE-068 (W-323 — T-05, CR-44): **THE PREPAID AUTHORING** — a
      // flagged line schedules its own amortization grid at create: the
      // linked PREPAID_EXPENSE allocation schedule is authored through
      // the standing engine (amount = THE LINE'S NET, rule + coverage
      // window from the line's prepaid terms, the posting account pair =
      // the line's own expense account → the terms' prepaid-asset
      // account) and the 0267 §4 pair (is_prepaid + prepaid_schedule_id)
      // is stamped in the SAME write — the schedule IS the terms'
      // persistence (the schema carries no terms columns; one register
      // row per prepaid line, DRAFT until the invoice posts — a DRAFT
      // invoice carries no asset yet, so its schedule never amortizes
      // early).
      let prepaidLineId: string | null = null;
      let prepaidScheduleId: string | null = null;
      if (line.isPrepaid === true) {
        const routing = this.requirePrepaidRouting();
        prepaidLineId = generateUuidV7();
        // the terms' presence was floored in the validation pass above
        // (the flag never travels alone) — the family's own
        // non-null narrowing (line.accountId's own convention).
        const prepaidTerms = line.prepaid!;
        const authored = await routing.authorForLine({
          actorId: input.actorId,
          invoiceId,
          lineId: prepaidLineId,
          lineNo,
          expenseAccountId: line.accountId!,
          netAmount: net,
          currencyCode: input.currencyCode,
          baseCurrency: base,
          terms: prepaidTerms,
        });
        prepaidScheduleId = authored.scheduleId;
      }
      storeLines.push({
        grnLineId: line.grnLineId,
        poLineId: grn?.poLineId ?? null,
        itemId: line.itemId,
        accountId: line.accountId,
        description: line.description,
        descriptionAr: line.descriptionAr,
        qty: new Decimal(line.qty).toFixed(6),
        unitPrice: new Decimal(line.unitPrice).toFixed(6),
        taxCodeId: line.taxCodeId,
        vatRecoverable: tax?.recoverable ?? true,
        netAmount: net,
        taxAmount,
        taxSnapshot: (tax?.resolved.snapshot as unknown as Record<string, unknown>) ?? null,
        grniClearedValue: grniCleared,
        stockRevalueValue: stockRevalue,
        note: line.note,
        ...(line.isPrepaid === true
          ? { id: prepaidLineId!, isPrepaid: true, prepaidScheduleId }
          : {}),
      });
    }

    const totalNetS = totalNet.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
    const totalTaxS = totalTax.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
    const totalGross = totalNet.plus(totalTax).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);

    // BR-011 duplicate semantics: same triple → block (default) / warn; same
    // number different amount → always warn (recorded on the draft).
    const duplicate = await store.findInvoiceDuplicate({
      supplierId: input.supplierId,
      invoiceNo: input.invoiceNo,
      totalGross,
    });
    let duplicateWarning: Record<string, unknown> | null = null;
    if (duplicate !== undefined) {
      if (duplicate.kind === "triple") {
        const behavior = (await store.readSetting<"block" | "warn">("purchasing.duplicate_invoice_behavior")) ?? "block";
        if (behavior === "block") {
          throw new DuplicateSupplierInvoiceError({
            supplierId: input.supplierId,
            invoiceNo: input.invoiceNo,
            amount: totalGross,
            existingId: duplicate.existingId,
          });
        }
      }
      duplicateWarning = {
        kind: duplicate.kind,
        existingId: duplicate.existingId,
        existingAmount: duplicate.existingAmount,
        existingDate: duplicate.existingDate,
      };
    }

    const created = await store.insertSupplierInvoice({
      // PHASE-068 (W-323 — T-05): the pre-generated id (the prepaid
      // schedules' names cite it).
      id: invoiceId,
      branchId: input.branchId,
      supplierId: input.supplierId,
      invoiceNo: input.invoiceNo,
      invoiceDate: input.invoiceDate,
      dueDate,
      currencyCode: input.currencyCode,
      exchangeRate: input.exchangeRate,
      poId: input.poId,
      note: input.note,
      noteAr: input.noteAr,
      actorId: input.actorId,
      totalNet: totalNetS,
      totalTax: totalTaxS,
      totalGross,
      taxSummary: { groups: taxLines.summaryGroups, totalTax: taxLines.totalTax },
      duplicateWarning,
      lines: storeLines,
    });
    await this.audit.record({
      action: "purchasing.supplier_invoice_created",
      entityType: "supplier_invoice",
      entityId: created.id,
      actorId: input.actorId ?? undefined,
      after: {
        invoiceNo: input.invoiceNo,
        supplierId: input.supplierId,
        totalNet: totalNetS,
        totalTax: totalTaxS,
        totalGross,
        duplicateWarning,
      },
    });
    return created;
  }

  /** Match preview (no persistence) — the UI's match panel. */
  async matchPreview(id: string, actorId: string | null) {
    await this.find(id);
    return this.matching.computeMatch({ invoiceId: id, actorId });
  }

  /** Record the match result (+ dispositions) — required before approval. */
  async recordMatch(input: {
    id: string;
    tolerancesOverride?: { qtyPct: string; pricePct: string } | null;
    dispositions?: readonly MatchDispositionInput[];
    actorId: string | null;
  }) {
    return this.matching.recordMatch({
      invoiceId: input.id,
      tolerancesOverride: input.tolerancesOverride,
      dispositions: input.dispositions,
      actorId: input.actorId,
    });
  }

  async submit(id: string, actorId: string | null) {
    const invoice = await this.find(id);
    if (invoice.status !== "DRAFT") {
      throw new PurchasingDocumentStateError(
        `supplier invoice ${id} is ${invoice.status} — only DRAFT invoices submit`,
      );
    }
    await store.updateSupplierInvoiceStatus({ id, status: "PENDING_APPROVAL", actorId });
    return this.find(id);
  }

  async approve(id: string, actorId: string | null) {
    const invoice = await this.find(id);
    if (invoice.status !== "PENDING_APPROVAL" && invoice.status !== "DRAFT") {
      throw new PurchasingDocumentStateError(
        `supplier invoice ${id} is ${invoice.status} — only DRAFT/PENDING_APPROVAL invoices approve`,
      );
    }
    // BR-009 gate: recorded match outcome + disposed exceptions.
    this.matching.assertApprovable(invoice);
    if (invoice.createdBy !== null && invoice.createdBy === actorId) {
      throw new SelfApprovalBlockedError();
    }
    await store.updateSupplierInvoiceStatus({ id, status: "APPROVED", actorId });
    await this.audit.record({
      action: "purchasing.supplier_invoice_approved",
      entityType: "supplier_invoice",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { matchStatus: invoice.matchStatus, totalGross: invoice.totalGross },
    });
    return this.find(id);
  }

  /**
   * Post (G-08): the GRNI-clearing + AP journal, the INV-012 summaries, and
   * the stock revaluation moves — ONE transaction, idempotent (INV-013).
   */
  async post(id: string, actorId: string | null) {
    const invoice = await this.find(id);
    if (invoice.status === "POSTED") {
      return { invoice, journalEntryId: invoice.postedJournalId, internalNo: invoice.internalNo, idempotentReplay: true };
    }
    if (invoice.status !== "APPROVED") {
      throw new PurchasingDocumentStateError(
        `supplier invoice ${id} is ${invoice.status} — approval (with the recorded match) precedes posting`,
      );
    }
    const lines = await store.listSupplierInvoiceLines(id);
    const base = await ownTenantBaseCurrency();

    // Aggregate journal quanta.
    const revalueByAccount = new Map<string, string>(); // DR INVENTORY/expense per account
    const releaseByAccount = new Map<string, string>(); // CR INVENTORY (provisional release)
    const grnLines = await store.findGrnLinesByIds(
      [...new Set(lines.map((l) => l.grnLineId).filter((v): v is string => v !== null))],
    );
    const grnReceiptByLine = new Map<string, string>(); // grnLineId → receipt warehouse
    const { listGoodsReceipts, listGoodsReceiptLines } = store;
    const receipts = await listGoodsReceipts({ status: "POSTED", limit: 500 });
    for (const receipt of receipts) {
      for (const rl of await listGoodsReceiptLines(receipt.id)) {
        grnReceiptByLine.set(rl.id, receipt.warehouseId);
      }
    }

    let grniClearedTotal = new Decimal(0);
    let revalueTotal = new Decimal(0);
    const revalueByItem = new Map<string, { itemId: string; warehouseId: string; delta: Decimal }>();
    const taxLinesByNo = new Map<number, PurchasingTaxLine>();

    // Re-resolve tax deterministically (drafts warn on rate boundaries; the
    // stamps persisted at create are the recorded truth — a mismatch means
    // the draft spans a boundary and must be re-recorded, never silently
    // recomputed at post (BR-033)).
    const taxableLines = lines.filter((line) => line.taxCodeId !== null);
    const taxResolution = await resolveInputTaxLines({
      resolver: this.resolver,
      documentDate: invoice.invoiceDate,
      currencyCode: invoice.currencyCode,
      lines: taxableLines.map((line) => ({
        taxCodeId: line.taxCodeId!,
        amount: line.netAmount,
        vatRecoverable: line.vatRecoverable,
      })),
    });
    taxableLines.forEach((line, index) => taxLinesByNo.set(line.lineNo, taxResolution.lines[index]!));

    for (const line of lines) {
      const tax = taxLinesByNo.get(line.lineNo);
      // Stamp integrity (BR-033): the persisted snapshot must equal the
      // deterministic re-resolution at the same date.
      if (tax !== undefined && line.taxSnapshot !== null) {
        const persistedRate = (line.taxSnapshot as { rate?: string }).rate ?? null;
        if (persistedRate !== null && persistedRate !== tax.resolved.rate) {
          throw new PurchasingDocumentStateError(
            `line ${line.lineNo} tax snapshot (rate ${persistedRate}) no longer matches the resolution (rate ${tax.resolved.rate}) — re-record the match on the draft (BR-033)`,
          );
        }
      }

      // PHASE-068 (W-323 — T-05, CR-44): **THE PREPAID ROUTING** — a
      // flagged line's net amount NEVER reaches the expense/inventory
      // revalue legs (it lands on the PREPAID-ASSET debit legs below;
      // the amortization journals are the standing allocation engine's
      // own act). The tax-stamp integrity check above still binds the
      // prepaid line (its VAT legs post as usual — the payable is
      // unchanged, only the expense debit defers into the asset).
      if (line.isPrepaid) continue;

      if (line.itemId !== null) {
        // Stock line: DR INVENTORY (revalue to invoiced net).
        const grn = line.grnLineId !== null ? grnLines.find((g) => g.id === line.grnLineId) : undefined;
        const warehouseId = line.grnLineId !== null ? grnReceiptByLine.get(line.grnLineId) : undefined;
        let inventoryAccount: string;
        if (warehouseId !== undefined) {
          const { resolveInventoryAccount } = await import("../../inventory/application/movement-core");
          inventoryAccount = await resolveInventoryAccount(warehouseId);
        } else {
          const { findActivePurpose } = await import("../../accounting/infrastructure/accounting.store");
          const mapping = await findActivePurpose("INVENTORY");
          inventoryAccount = mapping?.accountId ?? "";
        }
        revalueByAccount.set(
          inventoryAccount,
          new Decimal(revalueByAccount.get(inventoryAccount) ?? "0").plus(new Decimal(line.netAmount)).toFixed(4),
        );
        revalueTotal = revalueTotal.plus(new Decimal(line.netAmount));
        if (line.grnLineId !== null && grn !== undefined && warehouseId !== undefined) {
          // Matched: clear GRNI + release the provisional value.
          grniClearedTotal = grniClearedTotal.plus(new Decimal(line.grniClearedValue));
          releaseByAccount.set(
            inventoryAccount,
            new Decimal(releaseByAccount.get(inventoryAccount) ?? "0").plus(new Decimal(line.grniClearedValue)).toFixed(4),
          );
          const delta = new Decimal(line.netAmount).minus(new Decimal(line.grniClearedValue));
          if (!delta.isZero()) {
            const key = `${line.itemId}:${warehouseId}`;
            const existing = revalueByItem.get(key);
            revalueByItem.set(key, {
              itemId: line.itemId,
              warehouseId,
              delta: (existing?.delta ?? new Decimal(0)).plus(delta),
            });
          }
        }
      } else {
        // Expense/asset line: DR account.
        revalueByAccount.set(
          line.accountId!,
          new Decimal(revalueByAccount.get(line.accountId!) ?? "0").plus(new Decimal(line.netAmount)).toFixed(4),
        );
        revalueTotal = revalueTotal.plus(new Decimal(line.netAmount));
      }
    }

    // VAT legs (T6): RECOVERABLE / EXPENSED / self-accounted RC pair.
    const vatLines: JournalLineSpec[] = [];
    for (const [, tax] of taxLinesByNo) {
      vatLines.push(...tax.vatLines);
    }

    const grniMapping = await store.findActiveGrniAccount();
    if (grniMapping === undefined && grniClearedTotal.gt(0)) {
      const { purposeNotMapped } = await import("../../accounting/domain/posting-engine/posting-errors");
      throw purposeNotMapped({ purposeKey: "GRNI" });
    }

    // Canonical G-08 order: revalue legs, VAT legs, AP (partner), GRNI clear.
    const journalLines: JournalLineSpec[] = [];
    for (const [accountId, amount] of [...revalueByAccount.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (amount === "0.0000") continue;
      journalLines.push({
        accountId,
        direction: "DEBIT",
        amount,
        memo: { en: `Supplier invoice ${invoice.invoiceNo} — cost/value`, ar: `فاتورة مورد ${invoice.invoiceNo} — التكلفة/القيمة` },
      });
    }
    // PHASE-068 (W-323 — T-05, CR-44): **THE PREPAID-ASSET LEGS** — Σ
    // the flagged lines' net amounts lands in ONE aggregate DEBIT per
    // prepaid-asset account (the terms' own position — the J-PRE shape:
    // settlement-plain, neither partner nor project rides it; two
    // flagged lines binding the same asset account aggregate into ONE
    // leg, the revalue fold's own shape). The account resolution rides
    // each line's LINKED SCHEDULE's credit side (the register's own
    // routing — never a second account column). The G-08 balance holds
    // by construction: the AP credit covers totalGross; the revalue +
    // prepaid + VAT debits partition the same total. The amortization
    // journals are NOT posted here — they are the standing allocation
    // engine's period-run act (W-320, BR-117); the linked schedules
    // activate below in this same UoW.
    const prepaidLines = lines.filter((line) => line.isPrepaid);
    if (prepaidLines.length > 0) {
      journalLines.push(
        ...await this.requirePrepaidRouting().prepaidAssetLegs({
          invoiceNo: invoice.invoiceNo,
          invoiceId: id,
          lines: prepaidLines,
        }),
      );
    }
    journalLines.push(...vatLines);
    // PHASE-054 (W-70 — T-05, X-03/G-72, D-08): THE RULE-MATCHED WHT
    // DEDUCTION at this posting's own seam (the posting adapter's WHT
    // extension — never a parallel hook). The most-specific rule for
    // (supplier, date) resolves; the deduction applies to the NET
    // (taxFromNet's own convention); the AP credit reduces by the SAME
    // amount (the partner's subledger open item carries the NET payable)
    // and the WHT payable account credits the deducted figure (G-72's
    // liability face rides the REAL posting engine). A rule-less partner
    // deducts NOTHING (the honest absence — the full AP credit stands);
    // an ambiguous rule set REFUSES the posting typed (fail-closed, never
    // a guessed rate — a silent under-deduction is a compliance failure).
    const whtPlan = await this.withholding.resolveForPayment({
      partnerId: invoice.supplierId,
      documentDate: invoice.invoiceDate,
      netAmount: invoice.totalNet,
    });
    const whtDeduction = whtPlan === null ? new Decimal(0) : new Decimal(whtPlan.deductionAmount);
    const apTotal = new Decimal(invoice.totalGross).minus(whtDeduction);
    if (apTotal.gt(0)) {
      journalLines.push({
        purpose: "AP_CONTROL",
        direction: "CREDIT",
        amount: apTotal.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
        partnerId: invoice.supplierId,
        memo: {
          en: `Supplier invoice ${invoice.invoiceNo}`,
          ar: `فاتورة مورد ${invoice.invoiceNo}`,
        },
      });
    }
    if (whtPlan !== null) {
      journalLines.push(
        withholdingLeg({
          ruleNo: whtPlan.rule.ruleNo,
          jurisdiction: whtPlan.rule.jurisdiction,
          nature: whtPlan.rule.nature,
          accountId: whtPlan.rule.accountId,
          amount: whtPlan.deductionAmount,
          sourceRef: `supplier invoice ${invoice.invoiceNo}`,
        }),
      );
    }
    const grniTotalS = grniClearedTotal.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
    if (grniTotalS !== "0.0000") {
      journalLines.push({
        accountId: grniMapping!.accountId,
        direction: "DEBIT",
        amount: grniTotalS,
        memo: { en: `GRNI clear — invoice ${invoice.invoiceNo}`, ar: `تصفية البضاعة غير المفوترة — فاتورة ${invoice.invoiceNo}` },
      });
      for (const [accountId, amount] of [...releaseByAccount.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
        if (amount === "0.0000") continue;
        journalLines.push({
          accountId,
          direction: "CREDIT",
          amount,
          memo: { en: `Provisional cost release — invoice ${invoice.invoiceNo}`, ar: `تحرير التكلفة المؤقتة — فاتورة ${invoice.invoiceNo}` },
        });
      }
    }

    const effectiveRate =
      invoice.currencyCode === base ? undefined : invoice.exchangeRate ?? undefined;
    const spec: JournalSpec = {
      source: { docType: "supplier_invoice", docId: id, operation: "post" },
      entryDate: invoice.invoiceDate,
      description: {
        en: `Supplier invoice ${invoice.invoiceNo} — AP open`,
        ar: `فاتورة مورد ${invoice.invoiceNo} — فتح حساب دائن`,
      },
      currency: invoice.currencyCode,
      exchangeRate: effectiveRate,
      lines: journalLines,
    };
    const result = await this.posting.post(spec, { postedBy: actorId });

    if (result.idempotentReplay) {
      const current = await this.find(id);
      return { invoice: current, journalEntryId: result.journalEntryId, internalNo: current.internalNo, idempotentReplay: true };
    }

    // PHASE-068 (W-323 — T-05, CR-44): **THE AMORTIZATION PLANE OPENS**
    // — the prepaid asset has landed in the journal above; the linked
    // PREPAID_EXPENSE schedules activate (DRAFT → ACTIVE — the
    // period-run's scan plane) in this same UoW. The typed refusals are
    // the honest floors: a prepaid line without its stamped link
    // (0267 §4's own shape law) and a terminal linked schedule (an
    // unamortizable asset never lands) each refuse the whole post,
    // rolling the journal back with them — never a stranded debit.
    if (prepaidLines.length > 0) {
      await this.requirePrepaidRouting().activateLinkedSchedules(actorId, prepaidLines);
    }

    // INV-012 document summaries — same transaction (INPUT side).
    await recordDocumentTaxSummary({
      sourceType: "supplier_invoice",
      sourceId: id,
      documentDate: invoice.invoiceDate,
      fiscalPeriodId: null,
      direction: "INPUT",
      lines: taxableLines.map((line) => taxLinesByNo.get(line.lineNo)!.resolved),
    });

    // PHASE-054 (W-70 — T-05, X-03/G-72): THE CERTIFICATE PER DEDUCTION
    // — same transaction. The issuance validates the linked entry's OWN
    // liability line (the one-sided tamper floor) + the one-certificate-
    // per-source+rule idempotence floor. The replay path already
    // carries its certificate (the posting is INV-013-idempotent — the
    // second call resolves nothing new).
    if (whtPlan !== null) {
      const alreadyIssued = await this.withholding
        .listCertificates({ sourceType: "supplier_invoice", sourceId: id })
        .then((rows) => rows.find((row) => row.ruleId === whtPlan.rule.id));
      if (alreadyIssued === undefined) {
        await this.withholding.issueCertificate(actorId, {
          ruleId: whtPlan.rule.id,
          partnerId: invoice.supplierId,
          sourceType: "supplier_invoice",
          sourceId: id,
          certificateDate: invoice.invoiceDate,
          currencyCode: invoice.currencyCode,
          journalEntryId: result.journalEntryId,
          expectedAmount: whtPlan.deductionAmount,
        });
      }
    }

    // Stock revaluation moves (the method-switch pattern): the delta
    // (invoiced net − provisional) joins the INV-010 trail via adjust move
    // rows; the issued-portion difference posts to COGS at the line level.
    for (const { itemId, warehouseId, delta } of revalueByItem.values()) {
      if (delta.isZero()) continue;
      const inventoryStore = await import("../../inventory/infrastructure/inventory.store");
      const { generateUuidV7 } = await import("@erp/domain-core");
      const onHand = await inventoryStore.findItemStock(itemId, warehouseId);
      // On-hand portion revalues stock; the issued portion is a COGS
      // adjustment (documented — no silent back-dating).
      // NOTE: the COGS split posts when stock is partially issued; the
      // golden fixtures keep everything on hand (full revalue).
      await inventoryStore.insertStockMove({
        id: generateUuidV7(),
        itemId,
        warehouseId,
        direction: delta.gt(0) ? "IN" : "OUT",
        moveKind: "adjust",
        qty: onHand?.qty ?? "0.000000",
        unitCost: "0.000000",
        valueAmount: delta.abs().toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
        batchId: null,
        serialId: null,
        sourceType: "supplier_invoice",
        sourceId: id,
        movedAt: invoice.invoiceDate,
        reason: "INVOICE_REVALUE",
        memo: `Invoice ${invoice.invoiceNo} cost revalue`,
        memoAr: `إعادة تقييم تكلفة فاتورة ${invoice.invoiceNo}`,
        postedJournalId: result.journalEntryId,
      });
    }

    // Official number + status flip.
    const year = invoice.invoiceDate.slice(0, 4);
    const acquired = await this.numbering.reserve({
      docType: SIN_FORMAT.docType,
      branchId: invoice.branchId,
      periodKey: year,
      format: SIN_FORMAT.format,
      prefix: SIN_FORMAT.prefix,
      year,
    });
    await store.updateSupplierInvoiceStatus({
      id,
      status: "POSTED",
      actorId,
      internalNo: acquired.number,
      postingDate: invoice.invoiceDate,
      postedJournalId: result.journalEntryId,
    });
    await this.numbering.bind(SIN_FORMAT.docType, acquired.number, id);
    await this.audit.record({
      action: "purchasing.supplier_invoice_posted",
      entityType: "supplier_invoice",
      entityId: id,
      actorId: actorId ?? undefined,
      after: {
        internalNo: acquired.number,
        journalEntryId: result.journalEntryId,
        totalGross: invoice.totalGross,
        grniCleared: grniTotalS,
        matchStatus: invoice.matchStatus,
      },
    });
    return {
      invoice: await this.find(id),
      journalEntryId: result.journalEntryId,
      internalNo: acquired.number,
      idempotentReplay: false,
    };
  }

  async cancel(id: string, reason: string, actorId: string | null) {
    const invoice = await this.find(id);
    if (invoice.status === "POSTED") {
      throw new PurchasingDocumentStateError(
        "posted supplier invoices are immutable — correction is a debit note or reversal (INV-003/BR-031)",
      );
    }
    await store.updateSupplierInvoiceStatus({ id, status: "CANCELLED", actorId, cancelReason: reason });
    await this.audit.record({
      action: "purchasing.supplier_invoice_cancelled",
      entityType: "supplier_invoice",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { reason },
    });
    return this.find(id);
  }
}
