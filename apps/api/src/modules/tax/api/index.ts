export {
  TAX_TREATMENT_KEYS,
  TAX_REGISTRATION_STATUSES,
  TAX_VERIFICATION_STATUSES,
  VAT_RETURN_STATUSES,
  VAT_STATUSES,
  documentTaxSummarySchema,
  resolvedTaxLineSchema,
  taxPricingModeSchema,
  taxRegistrationStatusSchema,
  taxSnapshotSchema,
  taxSummaryGroupSchema,
  taxTreatmentSchema,
  taxVerificationStatusSchema,
  vatReturnStatusSchema,
  vatStatusSchema,
  type DocumentTaxSummary,
  type ResolvedTaxLine,
  type TaxSnapshot,
  type TaxSummaryGroup,
} from "@erp/contracts";
export { TaxResolverService } from "../application/tax-resolver-service";
export { TaxCodesService } from "../application/codes-service";
export { RegistrationService } from "../application/registration-service";
export { VatReturnService } from "../application/vat-return-service";
// PHASE-054 (W-68 — T-03, X-01/G-71): the CIT provision service — the
// jurisdiction rate profiles (D-05's rate-honesty floor) + the GL-derived
// base + G-71's balanced accrual posting (the domain errors ride the
// tax-errors export below).
// PHASE-054 (W-74 — R-05/IAS 33, the v3.2/CR-50 addition): the EPS
// service — the equity share register's write path + the IAS 33
// weighted-average/basic-EPS fold + the CLEANLY-OMITTED diluted layer
// (the PHASE-067 instruments interface — computed when present, never
// a guess).
export { EpsService } from "../application/eps-service";
// PHASE-054 (W-75 — T-10, X-08/D-14): the UBL 2.1 assembly service — the
// standard-invoice generation over the REAL read model (the Phase-1
// QR/ICV/PIH carried INTACT on the artifact; the pure builder the W-77
// clearance/reporting pipeline consumes).
export { UblService } from "../application/zatca/ubl-service";
// PHASE-054 (W-76 — T-11, X-08/D-14): the CSID lifecycle service + the
// XAdES-EPES signing module (the pure crypto boundary).
export { CsidService } from "../application/zatca/csid-service";
export {
  signUblDocument,
  type XadesSignInput,
  type XadesSignResult,
} from "../application/zatca/xades-signer";
// PHASE-054 (W-77 — T-12, X-08/D-14): the clearance/reporting client
// (the regimeVerified-gated live-call boundary) + the pipeline (the
// zatca_submissions state machine — the structured rejection triage,
// the resubmission chaining, the hardened PIH/ICV counters).
export {
  ZatcaClearanceClient,
  ZATCA2_UNMET_GATE_ITEMS,
  type Zatca2Transport,
} from "../application/zatca/clearance-client";
export { ZatcaSubmissionService } from "../application/zatca/submission-service";
// PHASE-054 (W-78 — T-13, X-09/D-15): the Egypt ETA submission client
// (the gated live-call boundary over the documented stub — DR-003
// standing) + the pipeline (the eta_submissions mirror state machine —
// the provider-swap law's own shape).
export {
  EtaSubmissionClient,
  ETA2_UNMET_GATE_ITEMS,
  type Eta2Transport,
} from "../application/eta/eta-client";
export {
  EtaSubmissionService,
  canonicalSubmissionJson,
  type EtaSubmissionDocument,
} from "../application/eta/eta-submission-service";
export {
  generateUblInvoice,
  type UblInvoiceLine,
  type UblInvoiceSource,
} from "../application/zatca/ubl-generator";
export { TaxProvisionService } from "../application/tax-provision-service";
// PHASE-054 (W-69 — T-04/T-06, X-06/X-07 + X-04/X-05): the non-VAT
// declaration family — the Zakat worksheet + the filing workflow through
// the WorkflowGateway + INV-039's immutability floors (the domain errors
// ride the tax-errors export below).
export { TaxDeclarationService } from "../application/tax-declaration-service";
export { PackService } from "../application/pack-service";
export { EInvoicingService } from "../application/einvoicing-service";
export { TaxReconciliationService } from "../application/tax-reconciliation-service";
export {
  accumulateSummary,
  expenseTaxLeg,
  outputTaxLines,
  recordDocumentTaxSummary,
  type SummaryGroup,
} from "../application/posting-adapter";
export { resolveLine, resolveDocument, taxFromGross, taxFromNet, type ResolvedLine } from "../domain/resolver";
export {
  FakeEInvoicingAdapter,
  type EInvoicingAdapter,
  type EInvoicingStatus,
  type SubmissionOutcome,
  type SubmissionPayload,
} from "../domain/adapter-port";
export * from "../domain/tax-errors";
