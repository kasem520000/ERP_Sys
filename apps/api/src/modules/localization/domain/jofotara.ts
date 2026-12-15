/**
 * PHASE-063 (W-240 — T-10, D-08 + DF-06/IN-05): THE JOFOTARA (JORDAN)
 * E-INVOICING STUB'S TYPED SHAPE — the ZATCA GATE discipline followed
 * exactly (the PHASE-037 pattern; the 054 no-fabrication law):
 *
 * - GENERATION-SIDE SCAFFOLDING (real, pure computation — zero external
 *   calls): the UBL payload shapes (the public OASIS UBL 2.1 element
 *   vocabulary as a TYPED draft document — the invoice's OWN facts
 *   verbatim, zero recomputation), the COUNTER chain stamp (the
 *   per-device counter + previous-invoice-hash link + the draft digest
 *   over a canonical serialization — the 037 hash-chain discipline
 *   with the genesis sentinel), and the QR BLOCK over the 037
 *   real-QR substrate (the TLV codec + base64 from PHASE-037's own
 *   payload builder, reused verbatim through the cross-module seam).
 *
 * - THE GATE LAW (D-08, binding): stub-until-verified — every
 *   clearance-shaped surface (submit · validate · status) FAILS
 *   CLOSED with the typed REQUIRES_VERIFICATION error naming the
 *   unmet gate items; NO live clearance calls, NO tables, NO real
 *   credentials ever in the repo. The verification lift is a future
 *   OWNER-DRIVEN change against the verified published JoFotara
 *   documentation (the documented integration path below — the
 *   owner's on-site credentials/endpoint, the TestFlight-class law:
 *   never in this repo).
 *
 * - THE HONEST VOCABULARY (the BR-061 precedent): this stub can only
 *   ever produce DRAFTED (a draft payload computed locally) and
 *   REFUSED (a clearance-shaped surface refused typed). No
 *   authority-interaction state is ever produced as an outcome —
 *   the spec pins the vocabulary.
 */
import { createHash } from "node:crypto";

import { tlvEncodeField } from "../../tax/application/zatca/tlv";

/** The stub's adapter id (the IN-05 one-owner-per-gap law: ZATCA (037)
 * · ETA Egypt (054) · JoFotara (063, stub — this file). */
export const JOFOTARA_ADAPTER_ID = "jofotara";

/** The jurisdiction this stub scaffolds (Jordan). */
export const JOFOTARA_COUNTRY_CODE = "JO";

/** The family flag (W-230's closed catalog, CONSUMED never
 * re-registered — the controller's RequireFeature floor: an
 * unflagged tenant gets the typed feature refusal, never a
 * half-family). */
export const JOFOTARA_FEATURE_FLAG = "localization.jofotara";

/** The country-pack family's single 0231-seeded key (the plan's own
 * family-key reading, the sales.rebates precedent — consumed at the
 * routes, never re-registered). */
export const JOFOTARA_COUNTRY_PACKS_MANAGE_KEY = "localization.country-packs.manage";

/**
 * The COMPLETE status vocabulary this stub can ever produce (the
 * BR-061 honest-vocabulary precedent): DRAFTED = the draft payload
 * was computed locally; REFUSED = a clearance-shaped surface refused
 * typed (REQUIRES_VERIFICATION). The vocabulary test greps this
 * family: any authority-interaction state appearing as a produced
 * outcome is a spec failure.
 */
export const JOFOTARA_STUB_STATUS_VOCABULARY = ["DRAFTED", "REFUSED"] as const;

/**
 * THE GATE RECORD (the documented integration path — what a REAL
 * deployment requires before this stub ever goes live). The unmet
 * gate items are named verbatim in every typed refusal; the live
 * path is the owner's own checklist, executed on-site against the
 * official published documentation — the credentials/endpoint are
 * the OWNER'S on-site configuration (the TestFlight-class law:
 * never in this repo, never a guessed wire format).
 */
export const JOFOTARA_UNMET_GATE_ITEMS: readonly { item: string; status: "NOT_VERIFIED" }[] = [
  {
    item:
      "GATE-1 the official JoFotara (Jordanian DTS) e-invoicing documentation review archived — the published ruleset, payload schema, QR specification, and counter-chain semantics verified against the official source",
    status: "NOT_VERIFIED",
  },
  {
    item:
      "GATE-2 the owner's on-site taxpayer enrollment confirmed — the JoFotara portal credentials and the production endpoint are the OWNER'S on-site configuration at the deployment's environment seam, never in this repo",
    status: "NOT_VERIFIED",
  },
  {
    item:
      "GATE-3 the sandbox environment exercised end-to-end with the owner's test credentials — the draft payloads validated, the authority interactions observed, the counter chain walked",
    status: "NOT_VERIFIED",
  },
  {
    item:
      "GATE-4 the scope-approving decision record written + the compliance-matrix verification log's Jordan rows turned VERIFIED — the lift is a future owner-driven change against the verified published documentation",
    status: "NOT_VERIFIED",
  },
];

/** The documented integration path — the steps a future configured
 * deployment takes to go live (read verbatim by the gate surface;
 * each step names its OWNER-DRIVEN act, never a repo change alone). */
export const JOFOTARA_LIVE_INTEGRATION_PATH: readonly string[] = [
  "1. the owner archives the official JoFotara documentation review (the ruleset, the payload schema, the QR specification — GATE-1)",
  "2. the owner enrolls on the JoFotara portal on-site and configures the tenant's endpoint + credentials at the deployment's environment seam (GATE-2 — never in this repo)",
  "3. the owner exercises the sandbox end-to-end and records the evidence (GATE-3)",
  "4. the owner writes the scope-approving decision record + the compliance-matrix Jordan rows turn VERIFIED (GATE-4)",
  "5. the verification lift lands as an owner-driven change: a verified wire adapter replaces this stub at the service seam (the typed interface stays; the fail-closed floors are removed only together with the verified adapter — never before)",
];

/** One line of the draft invoice (the caller's own read-model facts —
 * zero recomputation; the 19,4 decimal-string discipline on every
 * money field, the house money-decimals law). */
export interface JofotaraDraftLine {
  readonly lineNo: number;
  readonly description: string;
  readonly qty: string;
  readonly unitPrice: string;
  readonly netAmount: string;
  readonly taxAmount: string;
}

/**
 * The full source for one draft payload. The counter chain facts are
 * the CALLER'S OWN (the stub is tableless — it persists no chain; the
 * scaffolding carries the stamp's shape, never a claimed authority
 * chain): `counter` is the document's own sequence number and
 * `previousInvoiceHash` its declared predecessor digest (null = the
 * 037 genesis sentinel convention, carried verbatim).
 */
export interface JofotaraDraftSource {
  readonly invoiceNo: string;
  readonly issueDate: string;
  /** The invoice's OWN posting instant (ISO-8601 Z — the QR's timestamp). */
  readonly issueInstant: string;
  readonly currencyCode: string;
  readonly sellerName: string;
  /** The seller's Jordanian taxpayer number — its OFFICIAL shape is
   * REQUIRES_VERIFICATION (the non-empty floor only; never a guessed
   * national-format rule). */
  readonly sellerTaxNumber: string;
  readonly buyerName: string | null;
  readonly buyerTaxNumber: string | null;
  readonly lines: readonly JofotaraDraftLine[];
  readonly totalNet: string;
  readonly totalTax: string;
  readonly totalGross: string;
  readonly counter: number;
  readonly previousInvoiceHash: string | null;
}

/** The draft's counter-chain stamp (the 037 discipline's shape:
 * counter + PIH + the draft digest over the canonical serialization,
 * and the QR block over the 037 real-QR substrate). */
export interface JofotaraDraftStamp {
  readonly counter: number;
  readonly previousInvoiceHash: string;
  readonly invoiceHash: string;
  readonly qrPayload: string;
  readonly hashSpec: typeof JOFOTARA_DRAFT_HASH_SPEC_VERSION;
  readonly qrSpec: typeof JOFOTARA_QR_DRAFT_SPEC_VERSION;
}

/** The draft's UBL payload shape — the public OASIS UBL 2.1 element
 * vocabulary as a typed structured document (the invoice's own
 * facts verbatim). The JoFotara-specific bindings (the profile
 * literal, the subtype encoding, the official XML serialization)
 * stay REQUIRES_VERIFICATION — this draft never claims a wire
 * format (NO-FABRICATION §4 rule 1, the eta-stub's own law). */
export interface JofotaraDraftUblDocument {
  readonly id: string;
  readonly issueDate: string;
  readonly issueTime: string;
  readonly documentCurrencyCode: string;
  readonly accountingSupplierParty: {
    readonly registrationName: string;
    readonly companyTaxId: string;
  };
  readonly accountingCustomerParty: {
    readonly registrationName: string;
    readonly companyTaxId: string | null;
  } | null;
  readonly taxTotal: string;
  readonly legalMonetaryTotal: { readonly lineExtensionAmount: string; readonly taxInclusiveAmount: string };
  readonly invoiceLines: readonly {
    readonly id: string;
    readonly invoicedQuantity: string;
    readonly lineExtensionAmount: string;
    readonly taxAmount: string;
    readonly itemDescription: string;
    readonly priceAmount: string;
  }[];
}

/** The well-formed draft payload (the acceptance criterion's own
 * letter: the stub PRODUCES a well-formed draft — a local artifact,
 * never a transmission claim). */
export interface JofotaraDraftPayload {
  readonly ublDocument: JofotaraDraftUblDocument;
  readonly stamp: JofotaraDraftStamp;
  readonly verification: "REQUIRES_VERIFICATION";
}

/** The generation-side result: the ONLY success outcome this stub
 * produces (DRAFTED — the honest vocabulary). */
export interface JofotaraDraftResult {
  readonly status: "DRAFTED";
  readonly draft: JofotaraDraftPayload;
  readonly payloadDigest: string;
  readonly generatedAt: string;
}

/**
 * The clearance-surface shapes (the submit/validate/status interface
 * a real integration would drive — every method carrying them refuses
 * typed while the gate stays unmet; the shapes exist so the
 * verification lift swaps the refusal floor, never the interface).
 */
export interface JofotaraClearanceAttempt {
  readonly invoiceNo: string;
  readonly draftDigest: string;
}

/** The authority-side validation request (a live interaction — refused). */
export interface JofotaraAuthorityValidation {
  readonly invoiceNo: string;
  readonly draftDigest: string;
}

/** The authority-side clearance status query (a live interaction — refused). */
export interface JofotaraStatusQuery {
  readonly invoiceNo: string;
  readonly submissionReference: string | null;
}

/** Code-level version marker of this draft digest implementation (the
 * 037 hash-chain's own discipline: the digest depends on a canonical
 * serialization; a future verified JoFotara hash spec swaps the
 * marker and re-derives — the version marker makes the path
 * explicit). */
export const JOFOTARA_DRAFT_HASH_SPEC_VERSION = "jofotara-draft-hash-v1";

/** Code-level version marker of the QR draft scaffold (the 037
 * codec substrate over the draft's five facts; the OFFICIAL JoFotara
 * QR schema is REQUIRES_VERIFICATION — bound at the verification
 * lift, never guessed here). */
export const JOFOTARA_QR_DRAFT_SPEC_VERSION = "jofotara-qr-draft-v1";

/** The draft QR's five facts (the 037 five-field discipline carried
 * on the substrate's own shape). */
export interface JofotaraQrDraftFields {
  readonly sellerName: string;
  readonly sellerTaxNumber: string;
  readonly timestamp: string;
  readonly invoiceTotal: string;
  readonly taxTotal: string;
}

/** The draft QR scaffold's own tags (1…5 over the five facts — the
 * 037 substrate's codec; the official JoFotara tag map is
 * REQUIRES_VERIFICATION, never claimed here). */
export const JOFOTARA_QR_DRAFT_TAGS = {
  SELLER_NAME: 1,
  SELLER_TAX_NUMBER: 2,
  TIMESTAMP: 3,
  INVOICE_TOTAL: 4,
  TAX_TOTAL: 5,
} as const;

/**
 * The canonical serialization for the draft digest v1: a
 * newline-joined field vector over the draft's immutable identity +
 * money facts + the caller's counter-chain stamp (the 037 v1
 * discipline: fixed field order, explicit empty marker, no
 * locale/format ambiguity).
 */
export function canonicalJofotaraDraftSerialization(source: JofotaraDraftSource): string {
  return [
    "jofotara:draft-hash:v1",
    source.invoiceNo,
    source.issueDate,
    source.issueInstant,
    source.currencyCode,
    source.sellerName,
    source.sellerTaxNumber,
    source.buyerName ?? "",
    source.buyerTaxNumber ?? "",
    String(source.counter),
    source.previousInvoiceHash ?? "",
    source.totalNet,
    source.totalTax,
    source.totalGross,
    ...source.lines.flatMap((line) => [
      String(line.lineNo),
      line.description,
      line.qty,
      line.unitPrice,
      line.netAmount,
      line.taxAmount,
    ]),
  ].join("\n");
}

/** The draft digest (base64 SHA-256 over the canonical v1 form —
 * pure computation over the source's own facts). */
export function jofotaraDraftHash(source: JofotaraDraftSource): string {
  return Buffer.from(
    createHash("sha256").update(canonicalJofotaraDraftSerialization(source), "utf8").digest(),
  ).toString("base64");
}

/**
 * The QR draft block over the 037 real-QR substrate: the TLV codec +
 * base64 from PHASE-037's payload builder, reused verbatim (the
 * cross-module seam — the substrate, never a claimed official
 * schema: the QR spec marker rides the stamp).
 */
export function buildJofotaraQrDraftPayload(fields: JofotaraQrDraftFields): string {
  const stream = Buffer.concat([
    tlvEncodeField(JOFOTARA_QR_DRAFT_TAGS.SELLER_NAME, fields.sellerName),
    tlvEncodeField(JOFOTARA_QR_DRAFT_TAGS.SELLER_TAX_NUMBER, fields.sellerTaxNumber),
    tlvEncodeField(JOFOTARA_QR_DRAFT_TAGS.TIMESTAMP, fields.timestamp),
    tlvEncodeField(JOFOTARA_QR_DRAFT_TAGS.INVOICE_TOTAL, fields.invoiceTotal),
    tlvEncodeField(JOFOTARA_QR_DRAFT_TAGS.TAX_TOTAL, fields.taxTotal),
  ]);
  return stream.toString("base64");
}
