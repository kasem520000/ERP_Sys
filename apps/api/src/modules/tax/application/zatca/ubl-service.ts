import { Injectable } from "@nestjs/common";

import { findSalesInvoiceById, listSalesInvoiceLines } from "../../../sales/infrastructure/sales.store";
import { findPartnerById } from "../../../partners/infrastructure/partners.store";
import { ownTenantName } from "../../../../infra/settings/setting-reader";
import { findTaxRegistrationByCountry } from "../../infrastructure/tax.store";
import { UblGenerationInvalidError } from "../../domain/zatca/zatca-errors";
import {
  generateUblInvoice,
  type UblInvoiceLine,
} from "./ubl-generator";

/**
 * PHASE-054 (W-75 — T-10, X-08/D-14): THE UBL 2.1 ASSEMBLY SERVICE —
 * the standard-invoice source assembly over the REAL read model (the
 * invoice row + the Phase-1 stamp columns + the line rows with their
 * OWN stamped taxSnapshots + the seller/buyer registers) into the pure
 * generator's source shape:
 *
 * - THE SHAPE FLOORS (the typed family): only a POSTED, STAMPED
 *   (an enrolled device's Phase-1 chain columns — qrPayload + icv +
 *   the hashes, all four together per the 0050 stamp shape) invoice
 *   generates; the seller's
 *   SA VAT registration must resolve (an authority-bound document never
 *   carries a guessed identification — the BR-060 honesty); the buyer
 *   renders the register's own facts (the CompanyID only when the
 *   partner carries a tax number — never a placeholder).
 *
 * - THE CHANNEL ROUTING (W-77 — T-12): the classification binds the
 *   document to its ZATCA-2 channel — the STANDARD B2B invoice rides
 *   the CLEARANCE profile, the SIMPLIFIED B2C invoice rides the
 *   REPORTING profile (the W-75 promise "the SIMPLIFIED reporting
 *   profile lands with the reporting flow (W-77)" — delivered); an
 *   unset classification refuses typed.
 *
 * - THE RATE-HONESTY LAW (D-05): every line's tax category percent
 *   reads the line's OWN stamped taxSnapshot (the resolver's snapshot —
 *   the applied rate, never a category default, never a guess); a line
 *   without a tax code renders honestly with NO line TaxTotal (the
 *   absence the register's own).
 *
 * - PURE GENERATION (the pipeline's payload builder): the service
 *   computes the XML and its byte size — it persists NOTHING (the
 *   zatca_submissions pipeline at W-77 owns the storage + the state
 *   machine; this wave delivers the generation the pipeline consumes).
 */

export interface UblGenerationResult {
  readonly invoiceId: string;
  readonly invoiceNo: string;
  readonly xml: string;
  readonly bytes: number;
  /** The ZATCA-2 channel the classification bound the document to
   * (W-77: the pipeline maps ACCEPTED → CLEARED (clearance) · REPORTED
   * (reporting) on this flag — the artifact's own channel). */
  readonly mode: "clearance" | "reporting";
  /** THE PHASE-1 STAMPS carried verbatim (W-77: the pipeline's own
   * columns — the hardened PIH/ICV counters read the SAME stamp). */
  readonly stamp: {
    readonly icv: number;
    readonly previousInvoiceHash: string;
    readonly invoiceHash: string;
  };
}

@Injectable()
export class UblService {
  /** The seller's SA VAT registration number (a REGISTERED SA row). */
  private async sellerVatNumber(): Promise<string> {
    const registration = await findTaxRegistrationByCountry("SA");
    if (
      registration === undefined ||
      registration.status !== "REGISTERED" ||
      registration.registrationNumber === null
    ) {
      throw new UblGenerationInvalidError(
        "the seller's SA VAT registration is missing or not REGISTERED — an authority-bound UBL document never carries a guessed identification (the BR-060 honesty)",
        { seller: "SA", registrationStatus: registration?.status ?? "MISSING" },
      );
    }
    return registration.registrationNumber;
  }

  async generateForInvoice(invoiceId: string): Promise<UblGenerationResult> {
    const invoice = await findSalesInvoiceById(invoiceId);
    if (invoice === undefined) {
      throw new UblGenerationInvalidError(
        `invoice ${invoiceId} does not exist in this tenant (A7: unknown == foreign)`,
        { invoiceId },
      );
    }
    if (invoice.status !== "POSTED") {
      throw new UblGenerationInvalidError(
        `invoice ${invoiceId} is ${invoice.status} — only a POSTED invoice generates a UBL document (the authority sees issued documents only)`,
        { invoiceId, status: invoice.status },
      );
    }
    // THE CHANNEL ROUTING (W-77 — T-12): the classification binds the
    // document to its ZATCA-2 channel — the STANDARD B2B invoice rides
    // the CLEARANCE profile, the SIMPLIFIED B2C invoice rides the
    // REPORTING profile (the W-75 promise delivered); an unset
    // classification refuses typed (the honest vocabulary — never a
    // guessed channel).
    if (invoice.classification !== "STANDARD" && invoice.classification !== "SIMPLIFIED") {
      throw new UblGenerationInvalidError(
        `invoice ${invoiceId} carries the ${invoice.classification ?? "unset"} classification — the document's ZATCA-2 channel binds by classification (STANDARD → clearance · SIMPLIFIED → reporting); an unset classification never generates`,
        { invoiceId, classification: invoice.classification },
      );
    }
    const mode: "clearance" | "reporting" =
      invoice.classification === "STANDARD" ? "clearance" : "reporting";
    // THE PHASE-1 STAMP FLOOR: all four stamp columns together (the 0050
    // ck_sales_invoices_zatca_stamp_shape law — an unenrolled tenant's
    // unstamped POSTED invoice refuses typed).
    if (
      invoice.qrPayload === null ||
      invoice.icv === null ||
      invoice.previousInvoiceHash === null ||
      invoice.invoiceHash === null ||
      invoice.postedAt === null ||
      invoice.invoiceNo === null
    ) {
      throw new UblGenerationInvalidError(
        `invoice ${invoiceId} carries no complete Phase-1 stamp (${invoice.qrPayload === null ? "no QR payload — " : ""}${invoice.icv === null ? "no ICV — " : ""}the unenrolled tenant never generates: enroll the EIAS device first (the stamp rides the post)`,
        { invoiceId, stamped: invoice.qrPayload !== null },
      );
    }
    const sellerVat = await this.sellerVatNumber();
    const tenantName = await ownTenantName();
    const sellerName = tenantName.nameAr?.trim() || tenantName.name;
    const buyer = await findPartnerById(invoice.customerId);
    if (buyer === undefined) {
      throw new UblGenerationInvalidError(
        `the invoice's customer ${invoice.customerId} does not exist in the register (data corruption — the FK makes this unreachable)`,
        { invoiceId, customerId: invoice.customerId },
      );
    }
    const lineRows = await listSalesInvoiceLines(invoice.id);
    if (lineRows.length === 0) {
      throw new UblGenerationInvalidError(
        `invoice ${invoiceId} carries no lines — an empty document never generates`,
        { invoiceId },
      );
    }
    const lines: UblInvoiceLine[] = lineRows.map((line) => {
      const snapshot = line.taxSnapshot as
        | { treatment?: string; rate?: string; countryCode?: string; verificationStatus?: string }
        | null;
      return {
        lineNo: line.lineNo,
        description: line.description ?? line.descriptionAr ?? `line ${String(line.lineNo)}`,
        descriptionAr: line.descriptionAr,
        qty: line.qty,
        unitPrice: line.unitPrice,
        netAmount: line.netAmount,
        taxAmount: line.taxAmount,
        // THE RATE-HONESTY LAW: the snapshot read verbatim — the applied
        // treatment + rate the resolver stamped at post (never a guess);
        // a null-snapshot line renders with no line TaxTotal.
        taxSnapshot:
          snapshot !== null &&
          typeof snapshot.treatment === "string" &&
          typeof snapshot.rate === "string" &&
          typeof snapshot.countryCode === "string" &&
          typeof snapshot.verificationStatus === "string"
            ? {
                treatment: snapshot.treatment,
                rate: snapshot.rate,
                countryCode: snapshot.countryCode,
                verificationStatus: snapshot.verificationStatus,
              }
            : null,
      };
    });
    const xml = generateUblInvoice({
      invoiceNo: invoice.invoiceNo,
      issueDate: invoice.invoiceDate,
      issueInstant: new Date(invoice.postedAt).toISOString(),
      currencyCode: invoice.currencyCode,
      sellerName,
      sellerVatNumber: sellerVat,
      buyerName: buyer.nameAr?.trim() || buyer.name,
      buyerVatNumber: buyer.taxNumber,
      lines,
      totalNet: invoice.totalNet,
      totalTax: invoice.totalTax,
      totalGross: invoice.totalGross,
      flow: mode,
      stamp: {
        icv: invoice.icv,
        previousInvoiceHash: invoice.previousInvoiceHash,
        invoiceHash: invoice.invoiceHash,
        qrPayload: invoice.qrPayload,
      },
    });
    return {
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      xml,
      bytes: Buffer.byteLength(xml, "utf8"),
      mode,
      stamp: {
        icv: invoice.icv,
        previousInvoiceHash: invoice.previousInvoiceHash,
        invoiceHash: invoice.invoiceHash,
      },
    };
  }
}
