/**
 * PHASE-063 (W-240 — T-10, D-08 + DF-06/IN-05): THE JOFOTARA STUB
 * SERVICE — the Jordan e-invoicing adapter in its honest
 * STUB-UNTIL-VERIFIED mode (the ZATCA GATE discipline, the PHASE-037
 * pattern followed exactly — the 054 no-fabrication law):
 *
 * - GENERATION (this wave, real — pure computation over the caller's
 *   own facts, ZERO external calls): `buildDraft` assembles the
 *   well-formed draft payload — the UBL payload shapes (the public
 *   OASIS UBL 2.1 element vocabulary as a typed structured document,
 *   the invoice's OWN facts verbatim), the COUNTER chain stamp (the
 *   caller's own counter + previous-invoice-hash link, the 037
 *   genesis sentinel convention, and the draft digest over the
 *   canonical serialization), and the QR BLOCK over the 037
 *   real-QR substrate (the TLV codec + base64 reused verbatim). The
 *   stub is TABLELESS — no draft, no counter chain, nothing is
 *   persisted (the GATE law: zero tables; the caller holds the
 *   artifact).
 *
 * - THE CLEARANCE SURFACE (submit · validate · status — ALWAYS the
 *   typed refusal, ZERO residue): every clearance-shaped method
 *   fails CLOSED with JofotaraRequiresVerificationError naming the
 *   unmet gate items, thrown BEFORE anything else happens — never a
 *   live clearance call, never a partial submission, never a guessed
 *   wire format, never a fabricated authority interaction. The typed
 *   interface (the submit/validate/status shapes) stays so the
 *   verification lift swaps the refusal floor, never the interface.
 *
 * - THE GATE RECORD (`gate()` — the honest status surface): the
 *   documented integration path read verbatim — what a REAL
 *   deployment requires (the owner's on-site credentials/endpoint
 *   per the TestFlight-class law: never in this repo; the four
 *   unmet gate items; the five owner-driven steps of the live
 *   path). The verification lift is a future owner-driven change
 *   against the verified published JoFotara documentation.
 */
import { Injectable } from "@nestjs/common";

import { GENESIS_PIH } from "../../tax/application/zatca/hash-chain";
import { JofotaraDraftInvalidError, JofotaraRequiresVerificationError } from "../domain/localization-errors";
import {
  JOFOTARA_DRAFT_HASH_SPEC_VERSION,
  JOFOTARA_LIVE_INTEGRATION_PATH,
  JOFOTARA_QR_DRAFT_SPEC_VERSION,
  JOFOTARA_STUB_STATUS_VOCABULARY,
  JOFOTARA_UNMET_GATE_ITEMS,
  buildJofotaraQrDraftPayload,
  jofotaraDraftHash,
  type JofotaraAuthorityValidation,
  type JofotaraClearanceAttempt,
  type JofotaraDraftLine,
  type JofotaraDraftResult,
  type JofotaraDraftSource,
  type JofotaraStatusQuery,
} from "../domain/jofotara";

/** The 19,4 decimal-string discipline (ADR-0009; non-negative — an
 * invoice money field never carries a sign or exponent). */
const MONEY_19_4 = /^\d{1,15}(\.\d{1,4})?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar date (the prayer-times floor's own law: a shape
 * match like 2026-13-01 or 2026-02-30 is NOT an ISO date — never a
 * guessed calendar fact). */
function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!;
  return day <= daysInMonth;
}
/** A real ISO-8601 Z instant: the shape + a real calendar date + a
 * real clock (99:99:99 is not a time — the same never-a-guess floor). */
function isZInstant(value: string): boolean {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?Z$/.exec(value);
  if (match === null) {
    return false;
  }
  if (!isCalendarDate(match[1]!)) {
    return false;
  }
  return Number(match[2]) <= 23 && Number(match[3]) <= 59 && Number(match[4]) <= 59;
}
/** A currency code is a non-empty upper-case ISO-4217-shaped literal
 * (the house floor; never a national format claim). */
const CURRENCY = /^[A-Z]{3}$/;
/** The counter floor: a non-negative integer sequence (its official
 * JoFotara semantics are REQUIRES_VERIFICATION — the caller's own
 * counter fact is carried verbatim, never re-derived). */
const COUNTER_FLOOR = 0;

/** The GATE record read's own shape (the honest status surface). */
export interface JofotaraGateRecord {
  readonly adapterId: string;
  readonly countryCode: string;
  readonly regimeVerified: false;
  readonly status: typeof JOFOTARA_STUB_STATUS_VOCABULARY[number];
  readonly unmetGateItems: readonly string[];
  readonly liveIntegrationPath: readonly string[];
  readonly gateLaw: string;
}

/** The pure validation floors over the draft source (exported for the
 * spec — the family's every other service's own pattern). */
export function jofotaraMoneyFloor(value: string, field: string): string {
  if (!MONEY_19_4.test(value)) {
    throw new JofotaraDraftInvalidError(
      `${field} must carry the 19,4 decimal discipline (a non-negative plain decimal string, at most 4 fraction digits — got "${value}")`,
    );
  }
  return value;
}

export function jofotaraDraftSourceFloor(source: JofotaraDraftSource): void {
  if (source.invoiceNo.length === 0) {
    throw new JofotaraDraftInvalidError("invoiceNo must not be empty");
  }
  if (!ISO_DATE.test(source.issueDate) || !isCalendarDate(source.issueDate)) {
    throw new JofotaraDraftInvalidError(
      `issueDate must be an ISO calendar date (YYYY-MM-DD — got "${source.issueDate}")`,
    );
  }
  if (!isZInstant(source.issueInstant)) {
    throw new JofotaraDraftInvalidError(
      `issueInstant must be an ISO-8601 Z instant (a real calendar date + a real clock, …Z — got "${source.issueInstant}")`,
    );
  }
  if (!CURRENCY.test(source.currencyCode)) {
    throw new JofotaraDraftInvalidError(
      `currencyCode must be a 3-letter ISO-4217-shaped code (got "${source.currencyCode}")`,
    );
  }
  if (source.sellerName.length === 0) {
    throw new JofotaraDraftInvalidError("sellerName must not be empty");
  }
  // The taxpayer number's OFFICIAL shape is REQUIRES_VERIFICATION —
  // the non-empty floor only, never a guessed national format rule.
  if (source.sellerTaxNumber.length === 0) {
    throw new JofotaraDraftInvalidError("sellerTaxNumber must not be empty (its official shape is REQUIRES_VERIFICATION)");
  }
  if (source.lines.length === 0) {
    throw new JofotaraDraftInvalidError("lines must carry at least one line");
  }
  for (const line of source.lines) {
    if (line.description.length === 0) {
      throw new JofotaraDraftInvalidError(`line ${String(line.lineNo)}: description must not be empty`);
    }
    jofotaraMoneyFloor(line.qty, `line ${String(line.lineNo)} qty`);
    jofotaraMoneyFloor(line.unitPrice, `line ${String(line.lineNo)} unitPrice`);
    jofotaraMoneyFloor(line.netAmount, `line ${String(line.lineNo)} netAmount`);
    jofotaraMoneyFloor(line.taxAmount, `line ${String(line.lineNo)} taxAmount`);
  }
  jofotaraMoneyFloor(source.totalNet, "totalNet");
  jofotaraMoneyFloor(source.totalTax, "totalTax");
  jofotaraMoneyFloor(source.totalGross, "totalGross");
  if (!Number.isInteger(source.counter) || source.counter < COUNTER_FLOOR) {
    throw new JofotaraDraftInvalidError(`counter must be a non-negative integer (got ${String(source.counter)})`);
  }
  if (source.previousInvoiceHash !== null && source.previousInvoiceHash.length === 0) {
    throw new JofotaraDraftInvalidError("previousInvoiceHash must be null or a non-empty digest string");
  }
}

/**
 * The JoFotara stub — fail-closed on every clearance surface, pure
 * on the generation side. Injected through the LocalizationModule
 * (the family's own plane; the tax SubmissionRegistry stays
 * untouched — the IN-05 one-owner-per-gap law: a future configured
 * deployment wires the VERIFIED adapter at its own seam).
 */
@Injectable()
export class JofotaraStubService {
  /**
   * GENERATION-SIDE: assemble the well-formed draft payload from the
   * caller's own facts (pure computation — the acceptance criterion's
   * own letter). The counter-chain stamp carries the caller's
   * counter + predecessor (null → the 037 genesis sentinel) and the
   * draft digest over the canonical serialization; the QR block rides
   * the 037 real-QR substrate. NOTHING is persisted (the GATE law:
   * zero tables — the caller holds the artifact, and the payload
   * carries its own REQUIRES_VERIFICATION marker).
   */
  buildDraft(source: JofotaraDraftSource): JofotaraDraftResult {
    jofotaraDraftSourceFloor(source);
    const previousInvoiceHash = source.previousInvoiceHash ?? GENESIS_PIH;
    const invoiceHash = jofotaraDraftHash(source);
    const qrPayload = buildJofotaraQrDraftPayload({
      sellerName: source.sellerName,
      sellerTaxNumber: source.sellerTaxNumber,
      timestamp: source.issueInstant,
      invoiceTotal: source.totalGross,
      taxTotal: source.totalTax,
    });
    const draft: JofotaraDraftResult["draft"] = {
      ublDocument: {
        id: source.invoiceNo,
        issueDate: source.issueDate,
        issueTime: `${source.issueInstant.slice(11, 19)}Z`,
        documentCurrencyCode: source.currencyCode,
        accountingSupplierParty: {
          registrationName: source.sellerName,
          companyTaxId: source.sellerTaxNumber,
        },
        accountingCustomerParty:
          source.buyerName === null
            ? null
            : {
                registrationName: source.buyerName,
                companyTaxId: source.buyerTaxNumber,
              },
        taxTotal: source.totalTax,
        legalMonetaryTotal: {
          lineExtensionAmount: source.totalNet,
          taxInclusiveAmount: source.totalGross,
        },
        invoiceLines: source.lines.map((line: JofotaraDraftLine) => ({
          id: String(line.lineNo),
          invoicedQuantity: line.qty,
          lineExtensionAmount: line.netAmount,
          taxAmount: line.taxAmount,
          itemDescription: line.description,
          priceAmount: line.unitPrice,
        })),
      },
      stamp: {
        counter: source.counter,
        previousInvoiceHash,
        invoiceHash,
        qrPayload,
        hashSpec: JOFOTARA_DRAFT_HASH_SPEC_VERSION,
        qrSpec: JOFOTARA_QR_DRAFT_SPEC_VERSION,
      },
      verification: "REQUIRES_VERIFICATION",
    };
    return {
      status: "DRAFTED",
      draft,
      payloadDigest: invoiceHash,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * THE CLEARANCE SURFACE — submit: ALWAYS the typed refusal, thrown
   * before anything else happens (zero residue). The live wire NEVER
   * fires while the gate stays unmet.
   */
  async submitForClearance(_attempt: JofotaraClearanceAttempt): Promise<never> {
    throw new JofotaraRequiresVerificationError({
      operation: "clearance submission",
      unmetGateItems: JOFOTARA_UNMET_GATE_ITEMS.map((gate) => gate.item),
    });
  }

  /**
   * THE CLEARANCE SURFACE — validate (the authority-side draft
   * validation): ALWAYS the typed refusal (a live interaction — the
   * local draft floors are `buildDraft`'s own, never an authority
   * claim).
   */
  async validateWithAuthority(_validation: JofotaraAuthorityValidation): Promise<never> {
    throw new JofotaraRequiresVerificationError({
      operation: "authority-side draft validation",
      unmetGateItems: JOFOTARA_UNMET_GATE_ITEMS.map((gate) => gate.item),
    });
  }

  /**
   * THE CLEARANCE SURFACE — status (the authority-side clearance
   * status): ALWAYS the typed refusal. There is NO authority state to
   * read — the only status this stub can ever report is its own gate
   * record (`gate()`).
   */
  async clearanceStatus(_query: JofotaraStatusQuery): Promise<never> {
    throw new JofotaraRequiresVerificationError({
      operation: "clearance status query",
      unmetGateItems: JOFOTARA_UNMET_GATE_ITEMS.map((gate) => gate.item),
    });
  }

  /**
   * THE GATE RECORD — the stub's own honest status: the four unmet
   * gate items + the documented integration path (the owner's
   * on-site credentials/endpoint, the TestFlight-class law) + the
   * gate law verbatim. This is the ONLY status surface the stub
   * carries while the gate stays unmet.
   */
  gate(): JofotaraGateRecord {
    return {
      adapterId: "jofotara",
      countryCode: "JO",
      regimeVerified: false,
      status: "REFUSED",
      unmetGateItems: JOFOTARA_UNMET_GATE_ITEMS.map((gate) => gate.item),
      liveIntegrationPath: JOFOTARA_LIVE_INTEGRATION_PATH,
      gateLaw:
        "the ZATCA GATE discipline (PHASE-037's pattern): stub-until-verified, fail-closed, typed REQUIRES_VERIFICATION errors; no live clearance calls, no tables, no real credentials ever in the repo — the verification lift is a future owner-driven change against the verified published JoFotara documentation",
    };
  }
}
