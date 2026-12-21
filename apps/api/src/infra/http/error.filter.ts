import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import type { Request, Response } from "express";

import { ZodError } from "zod";

import { DomainError } from "@erp/domain-core";

import { getCorrelationId } from "../observability/request-context";
import { setRetryAfter } from "./envelope";
// PHASE-058 (W-136 — T-04, CR-28/IN-30): the SCIM 2.0 plane's typed
// family — the credential plane (401: the missing presentation + the
// generic invalid), the refused floors (403: revoked/expired/suspended
// tenant — the 055 api-keys class), the resource plane (404: A7 parity
// — unknown == foreign), the conflict (409), and the RFC 7644 §3.12
// syntax floors (400 — the RFC's own table, not the platform's 422).
import {
  ScimTenantRefusedError,
  ScimTokenExpiredError,
  ScimTokenInvalidError,
  ScimTokenRequiredError,
  ScimTokenRevokedError,
  ScimUserAlreadyExistsError,
  ScimUserNotFoundError,
  ScimSchemaInvalidError,
  ScimPatchUnsupportedError,
  ScimGroupRuleUnknownError,
} from "../../modules/identity/domain/scim-errors";
// PHASE-058 (W-137 — T-05, CR-29/IN-29): the LDAP bridge's typed
// family — the profile validation floors (422), the not-found (404:
// A7 parity — unknown == foreign), the ladder + one-active conflicts
// (409), and the connection refusal (502 — the remote directory is
// unreachable: the actionable-error law's own status, never a 500 —
// the refusal is the honest verdict of a server-side connector run,
// not a server fault).
import {
  LdapConfigNotFoundError,
  LdapConnectionFailedError,
  LdapStatusTransitionError,
  LdapActiveConflictError,
} from "../../modules/identity/domain/ldap-errors";
// PHASE-058 (W-138 — T-06, CR-28/IN-31/IN-32/G-20): the passkey plane's
// typed family — the credential floor (401: a failed factor rides the
// same class as an invalid TOTP code — the assertion/attestation
// refusals + the clone-detection refusal + the challenge state's
// refusal), the not-found (404: A7 parity — the row is the user's own
// or it is not), and the nickname floor (422 — the validation class).
import {
  PasskeyAssertionInvalidError,
  PasskeyAttestationInvalidError,
  PasskeyChallengeInvalidError,
  PasskeyCounterRegressionError,
  PasskeyNicknameRequiredError,
  PasskeyNotFoundError,
} from "../../modules/identity/domain/passkey-errors";
import {
  DsrExportNotAvailableError,
  DsrIdentityNotVerifiedError,
  DsrLegalHoldError,
  DsrNotFoundError,
  DsrReasonRequiredError,
  DsrRectificationDetailRequiredError,
  DsrRequestTypeInvalidError,
  DsrSlaInvalidError,
  DsrStatusTransitionError,
  DsrSubjectNotFoundError,
  DsrSubjectTypeInvalidError,
} from "../../modules/governance/domain/dsr-errors";
import {
  ConsentChannelInvalidError,
  ConsentContactNotFoundError,
  ConsentEvidenceRequiredError,
  ConsentNotFoundError,
  ConsentPurposeInvalidError,
  ConsentWithdrawnError,
} from "../../modules/governance/domain/consent-errors";
import {
  RetentionActionInvalidError,
  RetentionClassInvalidError,
  RetentionLegalHoldError,
  RetentionPeriodInvalidError,
  RetentionPolicyExistsError,
  RetentionPolicyNotFoundError,
  RetentionReasonRequiredError,
} from "../../modules/governance/domain/retention-errors";
import {
  AuditFieldsShapeError,
  AuditFindingStatusError,
  AuditKindInvalidError,
  AuditParentInvalidError,
  AuditPeriodInvalidError,
  AuditProgramStatusError,
  AuditRecordNotFoundError,
  AuditSeverityInvalidError,
} from "../../modules/governance/domain/audit-errors";
import {
  RiskAxesInvalidError,
  RiskCategoryInvalidError,
  RiskCycleInvalidError,
  RiskEntryNotFoundError,
  RiskStatusTransitionError,
  RiskTreatmentInvalidError,
} from "../../modules/governance/domain/risk-errors";
import {
  FraudCaseNotFoundError,
  FraudCaseTransitionError,
  FraudDispositionInvalidError,
  FraudDispositionRequiredError,
  FraudRuleCronInvalidError,
  FraudRuleKindInvalidError,
  FraudRuleNotFoundError,
  FraudRuleParamsInvalidError,
  FraudRuleSeverityInvalidError,
  FraudRuleTargetInvalidError,
} from "../../modules/governance/domain/fraud-errors";
import {
  SodAssignmentNotFoundError,
  SodConflictError,
  SodExceptionInvalidError,
  SodPairInvalidError,
  SodRoleNotFoundError,
  SodRoleShapeInvalidError,
  SodRuleExistsError,
  SodRuleNotFoundError,
  SodSeverityInvalidError,
} from "../../modules/governance/domain/sod-errors";
import {
  SignatureDocTypeInvalidError,
  SignatureExpiredError,
  SignatureHashDriftError,
  SignatureHashInvalidError,
  SignatureRequestNotFoundError,
  SignatureSignerAxisError,
  SignatureSignerNotFoundError,
  SignatureStatusTransitionError,
} from "../../modules/governance/domain/signature-errors";
import {
  AuthorityCeilingInvalidError,
  AuthorityDelegationInvalidError,
  AuthorityOutsideMatrixError,
  AuthorityRuleNotFoundError,
  AuthorityShapeInvalidError,
  AuthorityWindowInvalidError,
  ObligationDueRuleInvalidError,
  ObligationFamilyInvalidError,
  ObligationNotFoundError,
  ObligationPenaltyInvalidError,
  ObligationStatusTransitionError,
  ResolutionAmendmentRequiredError,
  ResolutionDatesInvalidError,
  ResolutionNotFoundError,
  ResolutionStatusTransitionError,
} from "../../modules/governance/domain/v31-errors";
import {
  AccountLockedError,
  ForbiddenError,
  InvalidCredentialsError,
  InvalidResetTokenError,
  InvalidTotpCodeError,
  InvitationNotAcceptableError,
  MfaBootstrapNotEligibleError,
  MfaEnrollmentRequiredError,
  MfaRequiredError,
  NotFoundError,
  RateLimitedError,
  StaleVersionError,
  TenantContextRequiredError,
  SandboxTenantExpiredError,
  SandboxUserQuotaExceededError,
  TenantSuspendedError,
  UnauthenticatedError,
} from "../../modules/identity/domain/identity-errors";
// PHASE-055 (W-84 — T-03/T-04): the API-platform typed refusals — the
// credential plane (401: the missing presentation + the generic invalid),
// the scope/privilege floors (403), the not-found + the public-surface
// eligibility (404: A7 parity — unknown == foreign), the rotation-pair
// lifecycle conflict (409); the validation floors fall to the 422 default.
import {
  ApiKeyRequiredError,
  ApiKeyInvalidError,
  ApiKeyRevokedError,
  ApiKeyExpiredError,
  ApiKeyScopeRequiredError,
  ApiScopePrivilegeFloorError,
  ApiKeyNotFoundError,
  ApiKeyRouteNotPublicError,
  ApiKeyRotationPairError,
  ApiKeyRateLimitedError,
  ApiKeyIpNotAllowedError,
  // PHASE-055 (W-88 — T-08): the webhook engine's typed family — the
  // validation floors (422: the transport floor + the eligibility
  // floor + the required set), the not-found pair (404: A7 parity —
  // unknown == foreign), the disabled-endpoint lifecycle conflict (409).
  WebhookUrlError,
  WebhookEventTypesRequiredError,
  WebhookEventTypeUnknownError,
  WebhookNotFoundError,
  WebhookDeliveryNotFoundError,
  WebhookEndpointDisabledError,
  // PHASE-055 (W-89 — T-09): the CDC streams' typed family — the
  // whitelist + the endpoint-required floors (422), the not-found
  // (404: A7 parity — the unknown and the foreign render identically).
  StreamEntityUnknownError,
  StreamEndpointRequiredError,
  StreamEndpointNotFoundError,
} from "../../modules/api_platform/domain/api-platform-errors";
// PHASE-055 (W-90 — T-10): the BI feed's own typed refusal (the honest
// subset floor — an out-of-subset query refuses, never silently
// ignores).
import { BiFeedInvalidError } from "../../modules/api_platform/application/bi-feed";
import { InvalidAuditEventError } from "../../modules/audit/api/audit";
import { WeakPasswordError } from "../../modules/identity/domain/password-policy";
import {
  BranchCodeTakenError,
  BranchNotActiveError,
  BranchScopeViolationError,
  EmailAlreadyRegisteredError,
  FeatureDependenciesMissingError,
  FeatureNotEntitledError,
  InvalidRegistrationInputError,
  InvalidTenantTransitionError,
  ManualGrantExpiryRequiredError,
  PlanClosureInvalidError,
  PlanNotFoundError,
  SupportAccessDeniedError,
  SupportSessionExpiredError,
  SupportSessionNotActiveError,
  UnknownFeatureKeyError,
} from "../../modules/tenancy/domain/tenancy-errors";
import {
  InvalidSettingValueError,
  UnknownSettingKeyError,
} from "../../modules/configuration/api";
import {
  CustomFieldNotFoundError,
  CustomFieldUnknownKeyError,
  CustomFieldArchivedError,
  CustomFieldValueInvalidError,
  CustomFieldRequiredError,
  CustomFieldKeyTakenError,
  PicklistNotFoundError,
  PicklistOptionNotFoundError,
  PicklistKeyTakenError,
  FormLayoutNotFoundError,
} from "../../modules/configuration/domain/custom-field-errors";
// PHASE-050 (W-25, dated 2026-11-23): the quality module's typed
// refusals (the specifications + NCR planes' statuses — see domainStatus).
import {
  QualitySpecificationNotFoundError,
  QualitySpecificationDuplicateError,
  QualityInspectionNotFoundError,
  NcrRecordNotFoundError,
  NcrStateError,
  // PHASE-050 (W-26 — T-07 + T-08): the CAPA + calibration planes'
  // statuses (see domainStatus).
  CapaRecordNotFoundError,
  CalibrationRecordNotFoundError,
  QualityInstrumentNotFoundError,
  CapaStateError,
  CapaCostAlreadyRecordedError,
  // PHASE-050 (W-27 — T-09 + T-10 + T-11): the SPC + supplier-score +
  // COA planes' statuses (see domainStatus).
  SupplierQualityPartnerNotFoundError,
  CoaDocumentNotFoundError,
  // PHASE-050 (W-28 — T-12 + T-13 + T-14): the complaints · holds ·
  // recall planes' statuses (see domainStatus).
  BatchQualityHoldNotFoundError,
  ComplaintNotFoundError,
  RecallRecordNotFoundError,
  BatchQualityHoldError,
  BatchHoldAlreadyActiveError,
  BatchQualityHoldStateError,
  ComplaintStateError,
  RecallStateError,
  // PHASE-050 (W-30 — T-16): the reviews + hazards planes' statuses
  // (see domainStatus).
  ManagementReviewNotFoundError,
  HazardRegisterNotFoundError,
  HazardRegisterDuplicateError,
  HazardRegisterStateError,
} from "../../modules/quality/domain/quality-errors";
// PHASE-051 (W-34 — T-05 + T-06, dated 2026-11-25): the trade module's
// typed refusals (the LC plane's statuses — see domainStatus).
import {
  LcRecordNotFoundError,
  LcDuplicateError,
  LcStateError,
  LcMarginShapeError,
  LcBankAccountInvalidError,
  LcChecklistStateError,
  LcDocumentDuplicateError,
} from "../../modules/trade/domain/trade-errors";
// PHASE-051 (W-35 — T-07 + T-08, dated 2026-11-25): the trade module's
// typed refusals (the collections + incoterms planes' statuses — see
// domainStatus).
import {
  CollectionRecordNotFoundError,
  CollectionDuplicateError,
  CollectionStateError,
  IncotermRecordNotFoundError,
  IncotermDuplicateError,
  IncotermInactiveError,
  IncotermCodeFrozenError,
  BlRecordNotFoundError,
  BlDuplicateError,
  PackingListRecordNotFoundError,
  PackingListDuplicateError,
  DeclarationLinkNotFoundError,
} from "../../modules/trade/domain/trade-errors";
// PHASE-051 (W-37 — T-10, dated 2026-11-25): the trade module's typed
// refusals (the customs plane's statuses — see domainStatus).
import {
  DeclarationRecordNotFoundError,
  DeclarationDuplicateError,
  DeclarationStateError,
  DeclarationLandedCostDuplicateError,
  DeclarationRequiredError,
  DeclarationIncompleteError,
  HsCodeRecordNotFoundError,
  HsCodeDuplicateError,
  HsCodeFrozenError,
} from "../../modules/trade/domain/trade-errors";
// PHASE-051 (W-38 — T-11 + T-12, dated 2026-11-25): the trade module's
// typed refusals (the bonded + drawback planes' statuses — see
// domainStatus).
import {
  BondedMoveRecordNotFoundError,
  BondedMoveDuplicateError,
  BondedMoveStateError,
  BondedStockSuspendedError,
  BondedReleaseShapeError,
  DrawbackClaimRecordNotFoundError,
  DrawbackClaimDuplicateError,
  DrawbackClaimStateError,
  DrawbackEvidenceRequiredError,
} from "../../modules/trade/domain/trade-errors";
import {
  WorkflowDelegationCircularError,
  WorkflowInstanceImmutableError,
  WorkflowSelfApprovalBlockedError,
  WorkflowStepAlreadyActedError,
  WorkflowStepInstanceNotFoundError,
  WorkflowStepStateError,
  WorkflowTokenActorMismatchError,
  WorkflowTokenExpiredError,
} from "../../modules/workflow/domain/workflow-errors";
import {
  AttachmentNotFoundError,
  AttachmentOwnerNotFoundError,
  CreditTermsCodeTakenError,
  CreditTermsNotFoundError,
  OpeningBalanceDraftError,
  OpeningBalanceDraftExistsError,
  PartnerArchivedError,
  PartnerCodeTakenError,
  PartnerInvalidTransitionError,
  PartnerKindChangeForbiddenError,
  PartnerNotFoundError,
  PriceListNotFoundError as PartnerPriceListNotFound,
  SystemCreditTermsImmutableError,
} from "../../modules/partners/domain/partner-errors";
import {
  VehicleArchivedError,
  VehicleChassisInvalidError,
  VehicleDuplicateChassisError,
  VehicleNotFoundError,
} from "../../modules/partners/vehicles/domain/vehicle-errors";
import {
  FreeGoodsRuleCodeDuplicateError,
  FreeGoodsRuleNotFoundError,
  SettlementDayLockedError,
  SettlementNotFoundError,
  SettlementStateError,
  TierCodeDuplicateError,
  TierNotFoundError,
} from "../../modules/distribution/domain/distribution-errors";
import { CommissionRunNotFoundError } from "../../modules/sales/commissions/domain/commission-errors";
import {
  BomActiveExistsError,
  BomCycleError,
  BomItemNotStockError,
  BomLineInvalidError,
  BomNotFoundError,
  BomNotActiveError,
  BomNotDraftError,
  BomRequiredError,
  BomSelfReferenceError,
  BomTooDeepError,
  BomUomMismatchError,
  BomVersionConflictError,
  BomYieldInvalidError,
  CompleteWithoutConsumptionError,
  ConsumptionNotPlannedError,
  FgShelfLifeRequiredError,
  OrderNotCancelableError,
  ProductionCostRoundingError,
  ProductionOrderInputInvalidError,
  ProductionOrderItemNotStockError,
  ProductionOrderNotFoundError,
  ProductionOrderStateError,
  ScrapExceedsWipError,
  ScrapReasonRequiredError,
  GenealogyBatchNotFoundError,
  InspectionDispositionInvalidError,
  InspectionDispositionRequiredError,
  InspectionInputInvalidError,
  InspectionNotFoundError,
  InspectionTargetInvalidError,
  InspectionTargetNotFoundError,
  QcScrapEmptyBatchError,
  QcScrapBatchNotQuarantinedError,
} from "../../modules/manufacturing/domain/manufacturing-errors";
import {
  ActivityInputInvalidError,
  AdvanceInsufficientOnAccountError,
  AdvanceStateError,
  ContractInputInvalidError,
  ContractNotFoundError,
  ContractStateError,
  ContractTermInvalidError,
  LeadConvertedError,
  LeadInputInvalidError,
  LeadLostReasonRequiredError,
  LeadMergeTargetRequiredError,
  LeadNotFoundError,
  ScheduleEntryNotFoundError,
  ServiceOrderInputInvalidError,
  ServiceOrderLineError,
  ServiceOrderNotFoundError,
  ServiceOrderPostingNotConfiguredError,
  ServiceOrderStateError,
  TaskInputInvalidError,
  TaskNotFoundError,
  TaskStateError,
  TimeEntryCaseRequiredError,
  TimeEntryInputInvalidError,
  TimeEntryNotFoundError,
  TimeEntryStateError,
  TimesheetEmptyError,
  // PHASE-060 (W-186 — the same-session repair, disclosed): the pipeline
  // (W-175) + campaigns (W-177) + forecasting (W-185) families shipped
  // their routes without this registry's rows — the NOT_FOUNDs fell to the
  // 422 default (the W-47 drift class, self-caught at the portal wave's
  // gates pass; the A7 parity itself was never broken — the identical
  // shape held for unknown-vs-foreign; the STATUS was the defect).
  CampaignInputInvalidError,
  CampaignMemberError,
  CampaignNotFoundError,
  // Aliased: the treasury forecast family (PHASE-012) already owns the
  // ForecastInputInvalidError name at this file's treasury import — the
  // CRM forecasting family (W-185) aliases apart.
  ForecastInputInvalidError as CrmForecastInputInvalidError,
  ForecastPeriodAlreadySnapshottedError,
  ForecastSnapshotNotFoundError,
  // PHASE-060 (W-187 — T-14, D-15): the credit-scoring family — the A7
  // not-found (unknown == foreign on the partner read) + the validation
  // floors (the 422 policy class), registered in the SAME increment (the
  // W-186 error-filter lesson's own letter).
  CreditScoreNotFoundError,
  CreditScoreInputInvalidError,
  OpportunityClosedError,
  OpportunityInputInvalidError,
  OpportunityNotFoundError,
  OpportunityStageMoveError,
  PipelineStageInputInvalidError,
  PipelineStageLawError,
  PipelineStageNotFoundError,
} from "../../modules/crm/domain/crm-errors";
import {
  BarcodeNotFoundError,
  BarcodeTakenError,
  CategoryCodeTakenError,
  CategoryCycleError,
  CategoryNotFoundError,
  CategoryParentArchivedError,
  ConversionDuplicateError,
  ConversionNotFoundError,
  ImportCommitConflictError,
  ImportFileInvalidError,
  ImportJobNotFoundError,
  ImportNotPreviewedError,
  ItemArchivedError,
  ItemNotFoundError,
  ItemSkuTakenError,
  PriceListInvalidError,
  PriceListNotFoundError,
  PriceListRowNotFoundError,
  SystemUomImmutableError,
  TrackingFlagsInvalidError,
  UomCodeTakenError,
  UomNotFoundError,
} from "../../modules/items/domain/items-errors";
// PHASE-040 (matrix §3.18): the onboarding toolkit's typed errors — aliased
// where the names collide with the items engine's family (the codes differ:
// ONBOARDING_IMPORT_*).
import {
  ImportJobNotFoundError as OnboardingImportJobNotFoundError,
  ImportCommitConflictError as OnboardingImportCommitConflictError,
  ImportNotPreviewedError as OnboardingImportNotPreviewedError,
  ImportAcknowledgementRequiredError as OnboardingImportAcknowledgementRequiredError,
  ImportFileInvalidError as OnboardingImportFileInvalidError,
  ImportKindUnknownError as OnboardingImportKindUnknownError,
  ImportMappingNotFoundError as OnboardingImportMappingNotFoundError,
  ImportMappingConflictError as OnboardingImportMappingConflictError,
  ImportMappingInvalidError as OnboardingImportMappingInvalidError,
  ImportOptionsMissingError as OnboardingImportOptionsMissingError,
  ImportBudgetInvalidError as OnboardingImportBudgetInvalidError,
  ImportPreviewStaleError as OnboardingImportPreviewStaleError,
  DemoSeedRefusedError as OnboardingDemoSeedRefusedError,
  SandboxProvisioningError as OnboardingSandboxProvisioningError,
  SandboxConsolidationMemberError as OnboardingSandboxConsolidationMemberError,
} from "../../modules/onboarding/domain/onboarding-errors";
import { PostingError } from "../../modules/accounting/domain/posting-engine/posting-errors";
import {
  StatementAlreadyReconciledError,
  BankRecPeriodLockedError,
  CashAccountAlreadyExistsError,
  CashAccountNotCloseableError,
  CashAccountClosedError,
  CashAccountCurrencyMismatchError,
  CashAccountTypeInvalidError,
  BankingDetailsInvalidError,
  ExpenseCategoryCodeTakenError,
  MovementAlreadyMatchedError,
  PettyCashLimitExceededError,
  ShiftAlreadyOpenError,
  ShiftSupervisorPinInvalidError,
  ShiftSupervisorRequiredError,
  ShiftReasonRequiredError,
  StatementTooLargeError,
  StatementFormatInvalidError,
  TREASURY_NOT_FOUND_ERRORS,
  TreasuryDocumentStateError,
  ForecastStateError,
  ForecastInputInvalidError,
  GuaranteeStateError,
  GuaranteeInputInvalidError,
  VaultStateError,
  VaultInputInvalidError,
  TransferClearingError,
  CustodyStateError,
  CustodyInputInvalidError,
  CustodyAccountUnmappedError,
  TravelRequestStateError,
  TravelRequestInputInvalidError,
  SpendRateUnresolvedError,
  CorporateCardStateError,
  CorporateCardInputInvalidError,
} from "../../modules/treasury/domain/treasury-errors";
// PHASE-027 (in-phase): the notes error taxonomy (T2 — the phase's doc-sync
// step completes the action keys for discount/return; the HTTP mapping
// registers here per the fixed_assets-intended-but-skipped pattern — see
// the SF-027 finding: the 026 fixed_assets classes were never registered,
// fixed below as the honest in-phase repair).
import {
  NoteAlreadyResolvedError,
  NoteCashAccountNotFoundError,
  NoteNotFoundError,
  NotePartnerNotFoundError,
  NoteSourceInvalidError,
} from "../../modules/notes/domain/notes-errors";
// PHASE-028 (in-phase): the budgeting error taxonomy (T2 — registration
// is expected in-phase per the SF-027-001 lesson): 404 not-founds (A7
// parity — unknown == foreign ids, never an existence disclosure), 409
// lifecycle conflicts (the state machine, SoD self-approval, DRAFT-only
// grid immutability, the BR-050 one-ACTIVE race backstop); the 422
// validation family (period mismatch, scope dimensions, line caps,
// duplicate keys, BUDGET_EXCEEDED, import shape) falls through to the
// 422 default by design.
import {
  BudgetActiveExistsError,
  BudgetBranchNotFoundError,
  BudgetCostCenterNotFoundError,
  BudgetImmutableError,
  BudgetNotFoundError,
  BudgetNotApprovedError,
  BudgetSelfApprovalError,
  BudgetStateError,
} from "../../modules/budgeting/domain/budgeting-errors";
// PHASE-029 (in-phase): the payroll error taxonomy (registration is
// expected in-phase per the SF-027-001 lesson): 404 not-founds (A7
// parity — unknown == foreign ids, never an existence disclosure), 409
// lifecycle conflicts (run state machine, SoD self-approval, IMMUTABLE_
// DOCUMENT on posted runs/loan schedules, the one-live-run-per-period
// law, BR-052 structure freeze); the 422 family (currency/shape, cap,
// EOS basis, payout bound, code conflicts) falls through to the 422
// default by design.
import {
  ComponentAccountNotFoundError,
  ComponentNotFoundError,
  EmployeeNotFoundError,
  EosSettlementExceedsBalanceError,
  LoanLineNotFoundError,
  LoanNotFoundError,
  PayrollCodeConflictError,
  PayrollStateError,
  RunImmutableError,
  RunNotFoundError,
  RunPeriodExistsError,
  RunSelfApprovalError,
  StructureInUseError,
  StructureNotActiveError,
  StructureNotFoundError,
} from "../../modules/payroll/domain/payroll-errors";
// PHASE-046 (W-2, in-phase): the statutory-compliance taxonomy
// (statutory-errors.ts — the SF-027-001 lesson: registration is
// in-phase): 404 not-founds (A7 parity — unknown == foreign
// profile/bracket/rule/calculation ids); 409 lifecycle conflicts (the
// verify CAS loss + the SoD law, D-10); the 422 fail-closed family
// (BR-085's REQUIRES_VERIFICATION gate, the bracket set-consistency
// law, the EOSB no-rule/fail-closed shapes, D-02's nationality laws)
// falls through to the 422 default by design.
import {
  EosbCalculationNotFoundError,
  EosbRuleNotFoundError,
  PitBracketNotFoundError,
  StatutoryAlreadyVerifiedError,
  StatutoryProfileNotFoundError,
  StatutoryVerifySoDError,
} from "../../modules/payroll/domain/statutory-errors";
// SF-027-001 (the honest 026 gap repair): the fixed_assets error classes
// were never registered in domainStatus (verified at 027 HEAD — they
// surfaced over HTTP with the 422 fallback while the codes stayed typed at
// the service level). Registered here exactly as the depreciation-errors
// header's status map documents them (404 not-founds, 409 lifecycle
// conflicts, 422 fall-through for the policy/validation family).
import {
  AlreadyCapitalizedError,
  AssetCategoryCodeConflictError,
  AssetCategoryNotFoundError,
  AssetCodeConflictError,
  AssetNotFoundError,
} from "../../modules/fixed_assets/domain/fixed-assets-errors";
import {
  DepreciationRunNotFoundError,
  RunAlreadyExistsError,
  RunNotPostableError,
} from "../../modules/fixed_assets/application/depreciation-errors";
import {
  DisposalNotApprovedError,
  DisposalNotFoundError,
  DisposedAssetReuseError,
  LiveDraftConflictError,
  RevaluationNotFoundError,
  RevaluationNotPostableError,
} from "../../modules/fixed_assets/application/lifecycle-errors";
import {
  AccountNotFoundError,
  DimensionDefinitionNotFoundError,
  FiscalYearNotFoundError,
  FxRunNotFoundError,
  FxRunStateError,
  IcVoucherNotFoundError,
  IcVoucherStateError,
  IcTradeLinkNotFoundError,
  IcTradeStateError,
  NettingNotFoundError,
  NettingStateError,
  ClosingChecklistNotFoundError,
  ClosingChecklistItemNotFoundError,
  ClosingChecklistStateError,
  ClosingItemStateError,
  ClosingGroupNotFoundError,
  GlAccountNotFoundError,
  JournalDraftNotFoundError,
  PeriodNotFoundError,
  ProjectCodeTakenError,
  ProjectNotFoundError,
  RecurringJournalNotFoundError,
} from "../../modules/accounting/domain/accounting-errors";
// PHASE-068 (W-320 — T-02, CR-44): the allocation-schedule engine's typed
// taxonomy — the register's authoring + ladder + exactly-once + amendment
// floors (the BR-117/BR-118 anchors; the error-filter registration the
// W-186 same-increment law).
import {
  AmendmentAffectsPostedPeriodError,
  ScheduleCodeConflictError,
  ScheduleGridIncompleteError,
  ScheduleInputInvalidError,
  ScheduleNotFoundError,
  SchedulePeriodAlreadyPostedError,
  ScheduleStatusInvalidError,
} from "../../modules/accounting/domain/allocation/allocation-errors";
// PHASE-068 (W-324 — T-06, CR-44): the accrual auto-reversal engine's
// typed taxonomy — **THE BR-119 PAIR LAW** (the accrual leg's
// exactly-once replay + the reversal leg's exactly-once replay + the
// orphan floor: the reversal NEVER posts without its posted accrual)
// + the authoring floors (the error-filter registration the W-186
// same-increment law).
import {
  AccrualPeriodAlreadyGeneratedError,
  AccrualReversalAlreadyPostedError,
  AccrualReversalOrphanedError,
  AccrualTemplateInputInvalidError,
  AccrualTemplateNotFoundError,
  AccrualTemplateStatusInvalidError,
} from "../../modules/accounting/domain/accrual/accrual-errors";
// PHASE-068 (W-325 — T-07, CR-44): the generic recurring sales-invoice
// register's typed taxonomy — the authoring/act floors (422) + the A7
// not-found + the status-ladder guard (409). The exactly-once law
// surfaces as the graceful SKIPPED on the runs ledger, never a typed
// replay rejection (the `contract_invoices` precedent generalized).
import {
  RecurringTemplateInputInvalidError,
  RecurringTemplateNotFoundError,
  RecurringTemplateStatusInvalidError,
} from "../../modules/sales/domain/recurring-invoice/recurring-invoice-errors";
// PHASE-068 (W-326 — T-08, CR-44): the customer standing-order register's
// typed taxonomy — the `blanket_orders` family's own mirror: the
// authoring/act floors (422) + the A7 not-found (404) + the ladder guard
// + the validity-window expiry + **THE OVER-RELEASE REJECTION** (409 —
// the commitment-cap state's own conflict class; the blanket sibling
// falls to the 422 default [no explicit row], the grants'
// GrantReleaseCompleteError 409 precedent is the house class this
// mirror registers — disclosed). The per-period idempotency law
// surfaces as the graceful SKIPPED on the register's own cursor,
// never a typed replay rejection.
import {
  StandingOrderInputInvalidError,
  StandingOrderNotFoundError,
  StandingOrderOverReleaseError,
  StandingOrderStatusInvalidError,
  StandingOrderWindowExpiredError,
} from "../../modules/sales/domain/standing-order/standing-order-errors";
// PHASE-068 (W-327 — T-09, CR-44): the subscription-depth family's typed
// taxonomy — the usage/escalation/repricing input floors (422) + the
// usage event's A7 not-found (404) + **THE ESCALATION CONTRACT-STATE
// GUARD** (409 — the clause amends a LIVE subscription: an ACTIVE
// contract only; a DRAFT's prices edit through the shipped update
// path, a terminal contract never escalates) + **THE RENEWAL-REPRICING
// REFUSAL** (422 — the reprice flag on a contract carrying NO clause:
// never a guessed factor). The unrated queue is NEVER an error — it is
// the register's own honest state (D-07/BR-120).
import {
  SubscriptionInputInvalidError,
  UsageEventNotFoundError,
  EscalationContractStateError,
  RenewalRepricingUnavailableError,
} from "../../modules/crm/domain/subscription-depth/subscription-errors";
import {
  PurchasingDocumentStateError,
  PurchaseRequestNotFoundError,
  PurchaseOrderNotFoundError,
  GoodsReceiptNotFoundError,
  SupplierInvoiceNotFoundError,
  DebitNoteNotFoundError,
  LandedCostNotFoundError,
  SupplierNotFoundError,
} from "../../modules/purchasing/domain/purchasing-errors";
import {
  ForbiddenAtRunError,
  AssertionFailedExportBlockedError,
  ReportNotFoundError,
  ReportRunNotFoundError,
  ReportParamsInvalidError,
  ContractVersionMismatchError,
} from "../../modules/reporting/domain/reporting-errors";
import {
  SubscriptionReadOnlyError,
  LimitExceededError,
  DowngradeBlockedError,
  WebhookSignatureInvalidError,
  WebhookReplayError,
  CheckoutSessionNotFoundError,
  CheckoutSessionSettledError,
  ManualPaymentNotAllowedError,
  ManualPaymentReasonRequiredError,
  InvalidSubscriptionTransitionError,
  PlanUnchangedError,
  SubscriptionInvoiceNotFoundError,
} from "../../modules/tenancy/domain/subscription-errors";
// PHASE-065 (W-269 — T-02): the growth family's typed refusals — the
// referral engine's DomainError classes (the ai-errors + tenancy-errors
// precedent: every failure a typed error, never a 500).
// PHASE-065 (W-270 — T-03): the partner program's typed family — the
// console's input floors + the honest not-founds + the statement seal
// + the portal credential's shape-uniform refusal (the 060 portal
// statuses' exact class: 401 login · 409 conflict/ladder/seal ·
// 404 A7 parity · 422 input floors).
// PHASE-065 (W-271 — T-04): the partner portal's typed pair — the
// session plane's shape-uniform refusal (the 060
// PortalSessionInvalidError class, 401) + the white-label brand's input
// floor (the 062 tenant_branding class, 422).
import {
  InvalidReferralCodeConfigError,
  ReferralCodeExhaustedError,
  ReferralCodeNotFoundError,
  RewardCreditLedgerReadOnlyError,
  PartnerBrandInvalidError,
  PartnerCodeConflictError,
  PartnerCodeInvalidError,
  PartnerConsentInvalidError,
  PartnerLinkNotFoundError,
  PartnerLoginError,
  PartnerMarginInvalidError,
  PartnerNotFoundError as GrowthPartnerNotFoundError,
  PartnerSessionInvalidError,
  PartnerStatusInvalidError,
  StatementFinalizedError,
  StatementNotFoundError,
} from "../../modules/growth/domain/growth-errors";
// PHASE-066 (W-287 — T-02, CR-42): the IFRS family's first typed set —
// the IAS 24 related-party graph's refusals (the W-186 same-increment
// law: every typed refusal registers in the filter at the SAME wave
// — never the silent fall-through drift class). The SoD refusal + the
// register conflicts (409), the A7 not-found (404), the taxonomy/share/
// evidence floors (422 — the D-05 REQUIRES_VERIFICATION refusal rides
// the 422 validation class, the no-fabricated-rates CLI's own family).
// PHASE-066 (W-288 — T-03, CR-42): the IAS 20 government-grants family's
// typed set joins the same import — the grants' named refusals
// registered in the filter at THIS wave (the W-186 law): the
// code-conflict + the status-ladder + **THE BR-111 FORFEITURE-FLIP
// refusal** + the fully-released schedule (409), the A7 not-found
// (404), the election/vesting/amount/conditions/evidence/asset-link/
// currency/release-seq floors (422 — the D-05 evidence refusal + the
// asset-link law + the base-currency law ride the validation class).
// PHASE-066 (W-289 — T-04, CR-42): the IFRS 5 + IAS 40 asset-extensions
// family's typed set joins the same import (the W-186 law at its third
// ifrs wave): the HFS status ladder (NULL → HELD_FOR_SALE → WITHDRAWN,
// the WITHDRAWN terminal never re-classifies) + **THE IAS 40.30
// RE-ELECTION REFUSAL** (409), the A7 not-found at the ifrs asset
// plane (404), and the floors (422 — **THE IFRS 5 CRITERIA CHECKLIST
// GATE** [every criterion present AND met], the checklist's closed
// vocabulary, **THE WITHIN-A-YEAR CLOCK**, the FVLCTS amount floors,
// **THE D-05 EVIDENCE LAW**, the no-op remeasurement, **THE BR-112
// REVERSAL CAP**, the IAS 40 model vocabulary, and the FV-model law).
// PHASE-066 (W-290 — T-05, CR-42): the IAS 36 CGU + impairment family's
// typed set joins the same import (the W-186 law at its fourth ifrs
// wave): **THE D-15 SoD REFUSALS** (the CGU author never approves what
// they authored; the worksheet's author never posts it — 409) + the
// CGU status ladder + the allocation state floors + the test workflow's
// state floors (the target shape law, the double-post guard, the
// no-impairment-to-recover refusal) + **THE BR-109 CAPPED REVERSAL**
// (the above-cap recovery refuses typed, never a silent clamp — 409),
// the A7 not-founds at the CGU/allocation/test planes (404), and the
// floors (422 — **THE IAS 36 INDICATOR CHECKLIST GATE** [the closed
// vocabulary's shape + the every-indicator-recorded completeness law],
// **THE D-05 EVIDENCE LAW** at the FVCTS/VIU legs [no rate or
// measurement without its cited source — the worksheet mode refuses to
// post without it], the allocation rationale law, and the
// recoverable-amount input floors [at least one leg, the shapes, the
// discount-rate band]).
import {
  AssetExtensionNotFoundError,
  CguAllocationNotFoundError,
  CguAllocationReasonRequiredError,
  CguAllocationStateError,
  CguCodeConflictError,
  CguCodeInvalidError,
  CguNotFoundError,
  CguSodRefusedError,
  CguStatusInvalidError,
  GrantAmountInvalidError,
  GrantAssetLinkInvalidError,
  GrantAssetLinkRequiredError,
  GrantCodeConflictError,
  GrantCodeInvalidError,
  GrantConditionsInvalidError,
  GrantCurrencyUnsupportedError,
  GrantEvidenceRequiredError,
  GrantForfeitureFlipsRecognitionError,
  GrantInputInvalidError,
  GrantMethodInvalidError,
  GrantNotFoundError,
  GrantReleaseCompleteError,
  GrantReleaseSeqInvalidError,
  GrantStatusInvalidError,
  GrantVestingInvalidError,
  GoodwillAccumulatedReadOnlyError,
  GoodwillAllocationNotFoundError,
  GoodwillAllocationReasonRequiredError,
  GoodwillAllocationStateError,
  GoodwillAmountInvalidError,
  GoodwillAnnualTestScheduleInvalidError,
  GoodwillAnnualTestStateError,
  GoodwillCodeConflictError,
  GoodwillCodeInvalidError,
  GoodwillNotFoundError,
  GoodwillStatusInvalidError,
  ProvisionBalanceInvalidError,
  ProvisionChecklistIncompleteError,
  ProvisionChecklistInvalidError,
  ProvisionCodeConflictError,
  ProvisionCodeInvalidError,
  ProvisionEvidenceRequiredError,
  ProvisionMeasurementBasisRequiredError,
  ProvisionMovementKindInvalidError,
  ProvisionMovementNotFoundError,
  ProvisionMovementStateError,
  ProvisionNotFoundError,
  ProvisionReleaseIncompleteError,
  ProvisionScheduleInvalidError,
  ProvisionStatusInvalidError,
  ProvisionTypeInvalidError,
  ProvisionAmountInvalidError,
  ProvisionWarrantyLinkInvalidError,
  ContingencyCodeConflictError,
  ContingencyCodeInvalidError,
  ContingencyEvidenceRequiredError,
  ContingencyNatureInvalidError,
  ContingencyNotFoundError,
  ContingencyOutflowInvalidError,
  ContingencyStatusInvalidError,
  GoingConcernChecklistIncompleteError,
  GoingConcernChecklistInvalidError,
  GoingConcernCodeConflictError,
  GoingConcernCodeInvalidError,
  GoingConcernConclusionInvalidError,
  GoingConcernDisclosureDraftRequiredError,
  GoingConcernEvaluationRequiredError,
  GoingConcernEvidenceInvalidError,
  GoingConcernForecastLinkInvalidError,
  GoingConcernNotFoundError,
  GoingConcernPeriodConflictError,
  GoingConcernPeriodInvalidError,
  GoingConcernRiskLinkInvalidError,
  GoingConcernStatusInvalidError,
  EclRateBucketInvalidError,
  EclRateLossRateInvalidError,
  EclRateEvidenceRequiredError,
  EclRateEffectiveInvalidError,
  EclRateConflictError,
  EclRateNotFoundError,
  EclRunCodeInvalidError,
  EclRunCodeConflictError,
  EclRunAsOfInvalidError,
  EclRunEvidenceMissingError,
  EclRunNoOpError,
  EclRunNotFoundError,
  CombinationCodeInvalidError,
  CombinationCodeConflictError,
  CombinationPartiesInvalidError,
  CombinationDateInvalidError,
  CombinationAmountInvalidError,
  CombinationContingentInvalidError,
  CombinationNciInvalidError,
  CombinationEvidenceRequiredError,
  CombinationSodRefusedError,
  CombinationStatusInvalidError,
  CombinationNotFoundError,
  PpaAllocationInvalidError,
  PpaAllocationEvidenceRequiredError,
  PpaAllocationStatusError,
  PpaReversalInvalidError,
  PpaAllocationNotFoundError,
  PpaAllocationIncompleteError,
  CombinationAlreadyPostedError,
  CombinationPostingInputError,
  CombinationCurrencyUnsupportedError,
  CombinationConsolidationStateError,
  ContingentConsiderationEquityClassError,
  ContingentConsiderationAbsentError,
  ContingentConsiderationAmountInvalidError,
  ContingentConsiderationDateInvalidError,
  ContingentConsiderationEvidenceRequiredError,
  ContingentConsiderationNoOpError,
  SbpPlanCodeInvalidError,
  SbpPlanCodeConflictError,
  SbpPlanInputInvalidError,
  SbpSettlementInvalidError,
  SbpVestingConditionsInvalidError,
  SbpPlanNotFoundError,
  SbpPlanStatusInvalidError,
  SbpPlanRetiresInFlightError,
  SbpGrantCodeInvalidError,
  SbpGrantCodeConflictError,
  SbpGrantInputInvalidError,
  SbpModelInputInvalidError,
  SbpGrantEvidenceRequiredError,
  SbpEmployeeNotFoundError,
  SbpGrantNotFoundError,
  SbpGrantStatusInvalidError,
  SbpForfeitureFlipsRecognitionError,
  SbpScheduleCompleteError,
  SbpScheduleSeqInvalidError,
  SbpConditionUnknownError,
  SbpConditionAlreadyMetError,
  SbpVestingIncompleteError,
  SbpEquitySettledRemeasureError,
  SbpRemeasurementAmountInvalidError,
  SbpRemeasurementDateInvalidError,
  SbpRemeasurementEvidenceRequiredError,
  SbpRemeasurementNoOpError,
  DbPlanCodeInvalidError,
  DbPlanCodeConflictError,
  DbPlanInputInvalidError,
  DbPlanCurrencyInvalidError,
  DbPlanCurrencyUnsupportedError,
  DbPlanNotFoundError,
  DbPlanStatusInvalidError,
  DbRunCodeInvalidError,
  DbRunCodeConflictError,
  DbRunInputInvalidError,
  DbRunEvidenceRequiredError,
  DbPlanAssumptionsMissingError,
  DbRunNoOpError,
  ActuarialAssumptionCodeConflictError,
  ActuarialAssumptionStatusInvalidError,
  ActuarialAssumptionVersionOrderError,
  ActuarialAssumptionCodeInvalidError,
  ActuarialAssumptionInputInvalidError,
  ActuarialAssumptionEvidenceRequiredError,
  ActuarialAssumptionNotFoundError,
  ActuarialRunNotFoundError,
  ActuarialSensitivityInputInvalidError,
  ActuarialSensitivityEvidenceRequiredError,
  HyperinflationIndexCodeConflictError,
  HyperinflationIndexStatusInvalidError,
  HyperinflationNotDesignatedError,
  HyperinflationRunCodeConflictError,
  HyperinflationIndexNotFoundError,
  HyperinflationEntityNotFoundError,
  HyperinflationRunNotFoundError,
  HyperinflationIndexCodeInvalidError,
  HyperinflationIndexInputInvalidError,
  HyperinflationIndexDesignationEvidenceRequiredError,
  HyperinflationIndexSourceEvidenceRequiredError,
  HyperinflationIndexCurrencyUnsupportedError,
  HyperinflationRunCodeInvalidError,
  HyperinflationRunInputInvalidError,
  HyperinflationRunEvidenceRequiredError,
  HyperinflationRunNotBoundedError,
  HyperinflationRunNoOpError,
  NciConsolidationRunNotFoundError,
  NciGoodwillInconsistentError,
  NciGroupEntityNotFoundError,
  NciGroupEntityStatusInvalidError,
  NciOwnershipComplementError,
  NciOwnershipEvidenceRequiredError,
  NciOwnershipInputInvalidError,
  NciOwnershipNotFormalizedError,
  XbrlCodeConflictError,
  XbrlCodeInvalidError,
  XbrlExportBlockedError,
  XbrlMappingInputInvalidError,
  XbrlMappingLineConflictError,
  XbrlMappingNotFoundError,
  XbrlMappingStatusInvalidError,
  XbrlPeriodNotFoundError,
  XbrlRunNotFoundError,
  XbrlRunParamsInvalidError,
  HfsAmountInvalidError,
  HfsClockExpiredError,
  HfsCriteriaIncompleteError,
  HfsCriteriaInvalidError,
  HfsEvidenceRequiredError,
  HfsRemeasureNoOpError,
  HfsReversalCapExceededError,
  HfsStatusInvalidError,
  ImpairmentAmountInvalidError,
  ImpairmentChecklistIncompleteError,
  ImpairmentChecklistInvalidError,
  ImpairmentEvidenceRequiredError,
  ImpairmentReversalCapExceededError,
  ImpairmentSodRefusedError,
  ImpairmentTestNotFoundError,
  ImpairmentTestStateError,
  IpFairValueNotAllowedError,
  IpModelInvalidError,
  IpModelReelectionError,
  RelatedPartyCodeConflictError,
  RelatedPartyCodeInvalidError,
  RelatedPartyEvidenceRequiredError,
  RelatedPartyNotFoundError,
  RelatedPartyPartyTypeError,
  RelatedPartyRelationTypeError,
  RelatedPartyShareInvalidError,
  RelatedPartySodRefusedError,
  RelatedPartyStatusInvalidError,
} from "../../modules/ifrs/domain/ifrs-errors";
import {
  BatchNotActiveError,
  BatchNotQuarantinedError,
  BatchProvenanceConflictError,
  BatchQuarantinedError,
} from "../../modules/inventory/domain/inventory-errors";
import {
  SyncCommandInvalidError,
  SyncContractUnsupportedError,
  SyncDeviceRevokedError,
  SyncEntityNotPulledError,
  SyncRateLimitedError,
  SyncTenantSuspendedError,
} from "../../modules/sync/domain/sync-errors";
// PHASE-059 (W-157 — T-05, D-05): the quota engine's typed family (the
// four canon axes' clear quota_exceeded refusals — never silent
// degradation; the console's config floors + the A7 not-found).
import {
  QuotaConfigInvalidError,
  QuotaExceededError,
  QuotaRowNotFoundError,
} from "../../modules/platform_ops/domain/quota-errors";
// PHASE-059 (W-159 — T-07, D-07): the jobs console's typed family — the
// boss catalog's honest not-founds (A7 parity) + the retry act's state
// guard (the 409 contract class: only FAILED rows can be retried —
// pg-boss's own retry plan moves those only, the console surfaces the
// boundary typed, never a silent no-op).
import {
  JobNotFoundError,
  JobQueueNotFoundError,
  JobRetryInvalidError,
} from "../../modules/platform_ops/domain/jobs-console-errors";
import {
  DeviceAttestationFailedError,
  DeviceAttestationUnavailableError,
  DeviceNotFoundError,
} from "../../modules/sync/application/device-registry-service";
import {
  DeviceRefreshInvalidError,
  DeviceRevokedError,
} from "../../modules/sync/application/device-tokens";
// PHASE-039 (L1-11): the public agency-callback port's typed token
// rejection — 401-shaped like every credential error (ERROR_MODEL §2).
import { AgencyTokenInvalidError } from "../../modules/sales/domain/sales-errors";
import { SalesOrderNotFoundError } from "../../modules/sales/domain/sales-errors";
// PHASE-060 (W-186 — the same-session repair, disclosed): the targets
// (W-178) + rebates (W-179) + agreements (W-180) + rules (W-181) +
// channels (W-182) + drop-ship (W-184) families shipped their routes
// without this registry's rows — the NOT_FOUNDs fell to the 422 default
// (the W-47 drift class, self-caught at the portal wave's gates pass);
// plus the W-186 portal family's own rows (the customer portal — the
// 401 credential plane, the 404 register, the 409 ladder, the 422
// validation floors).
import {
  DropShipInvalidError,
  DropShipNotFoundError,
  DropShipStateError,
  PriceAgreementInvalidError,
  PriceAgreementNotFoundError,
  PriceAgreementStateError,
  PriceRuleInvalidError,
  PriceRuleNotFoundError,
  PriceRuleStateError,
  RebateAccrualNotFoundError,
  RebateAccrualStateError,
  RebateAgreementInvalidError,
  RebateAgreementNotFoundError,
  RebateAgreementStateError,
  RebateSettlementInvalidError,
  SalesChannelInvalidError,
  SalesChannelNotFoundError,
  SalesChannelStateError,
  SalesTargetInvalidError,
  SalesTargetNotFoundError,
  TerritoryAssignmentError,
  TerritoryAssignmentOverlapError,
  TerritoryInputInvalidError,
  TerritoryNotFoundError,
} from "../../modules/sales/domain/sales-errors";
import {
  PortalAccountInvalidError,
  PortalAccountNotFoundError,
  PortalAccountStateError,
  PortalDisputeInvalidError,
  PortalLoginInvalidError,
  PortalSessionInvalidError,
} from "../../modules/sales/domain/portal-errors";
// PHASE-061 (W-194 — T-02): the loyalty core's typed family (the W-186
// same-increment law — every typed refusal registers in the filter at the
// SAME wave): the 404 register, the 409 ladder (the duplicate enrollment,
// the suspended account), and the 422 validation floors (the program
// shape, the earn rule, the G-77 redemption bound — never the silent
// fall-through class).
import {
  LoyaltyAccountExistsError,
  LoyaltyAccountNotFoundError,
  LoyaltyAccountSuspendedError,
  LoyaltyEarnInvalidError,
  LoyaltyProgramInvalidError,
  LoyaltyProgramNotFoundError,
  LoyaltyRedeemInsufficientError,
} from "../../modules/pos/domain/loyalty-errors";
// PHASE-061 (W-196 — T-04): the gift-card core's typed family — the 404
// register (the A7 card probe), the 409 ladder (the duplicate code, the
// non-ACTIVE status, the void floor), and the 422 floors (the shape +
// INV-044's online bound) — registered in the SAME wave as the writers
// (the W-186 law).
import {
  GiftCardCodeExistsError,
  GiftCardInsufficientBalanceError,
  GiftCardInvalidError,
  GiftCardNotFoundError,
  GiftCardNotActiveError,
  GiftCardVoidFloorError,
} from "../../modules/pos/domain/gift-card-errors";
// PHASE-061 (W-199 — T-07): the external-POS token plane's typed family
// (the W-186 same-increment law): the credential plane (401: the required +
// the generic invalid — the A7 no-existence oracle), the register floors
// (403: revoked/expired/scope; 404: the A7 register + the payload-ref
// resolutions; 409: the rotation pair law), the per-token rate window
// (429 + the Retry-After), and the validation floors (422). Registered in
// the SAME wave as the writers (never the silent fall-through class).
import {
  PosExternalBarcodeUnknownError,
  PosExternalCustomerUnknownError,
  PosExternalOrderInvalidError,
  PosExternalTerminalUnknownError,
  PosTokenExpiredError,
  PosTokenInvalidError,
  PosTokenNameRequiredError,
  PosTokenNotFoundError,
  PosTokenRateLimitedError,
  PosTokenRequiredError,
  PosTokenRevokedError,
  PosTokenRotationPairError,
  PosTokenScopeRequiredError,
  PosTokenScopeUnknownError,
  PosTokenScopesRequiredError,
} from "../../modules/pos/domain/pos-external-errors";
// PHASE-061 (W-201 — T-10, D-12 — the W-186 same-increment law): the
// scale parse's typed family — the corrupt-read floor (422: the code
// matched a configured prefix but the GTIN-13 checksum fails — the
// label is corrupt or the scanner misread; the operator re-scans) + the
// unresolvable item code (404: A7 parity — the prefix matched but no
// item's barcode or sku equals the sliced code; the refusal names only
// the configured prefix's own surface). Registered in the SAME wave as
// the writer (never the silent fall-through class).
import {
  PosScaleCheckDigitError,
  PosScaleItemUnknownError,
} from "../../modules/pos/application/scale-parse-service";
// PHASE-061 (W-202 — T-11/T-12, D-11 — the W-186 same-increment law): the
// hardware profile register's typed family — the A7 not-found (404:
// unknown and foreign ids render identically), the active-collision
// (409: the uq backstop's own catch — ONE ACTIVE profile per terminal ×
// kind × serial path, never a silent twin), and the validation floors
// (422: the enum shapes, the terminal FK, the overrides' hard floors).
import {
  PosHardwareProfileActiveExistsError,
  PosHardwareProfileInvalidError,
  PosHardwareProfileNotFoundError,
} from "../../modules/pos/application/hardware-profile-service";
// PHASE-056 (W-100 — T-05, D-09): the payment-link lifecycle's typed
// family — the not-founds (404; A7 parity: an unknown token, a malformed
// token, and a foreign tenant's token render identically, never an
// existence disclosure) + the lifecycle conflicts (409: the standing
// live-link floor + the state-invalid ladder refusals). The validation
// floors (the invoice not-POSTED, the provider outside the registry, the
// money floor, the channel/recipient shapes) fall through to the 422
// default by design.
import {
  PaymentLinkNotFoundError,
  PaymentLinkTokenInvalidError,
  PaymentLinkInvoiceNotFoundError,
  PaymentLinkAlreadyIssuedError,
  PaymentLinkStateInvalidError,
  // PHASE-056 (W-102 — T-07, D-08): the refund lifecycle refusal — 409
  // (only a PAID link refunds; a partial refund KEEPS the row PAID, the
  // full remainder flips REFUNDED — the 0172 ladder's own floor). The
  // money floors (the never-over-refund bounds, the missing provider
  // payment ref, the missing mirror-anchor receipt) fall through to the
  // 422 default by design.
  PaymentRefundStateInvalidError,
  // PHASE-056 (W-101 — T-06, D-07): the webhook's resolution refusal —
  // 404 (A7 parity: an unresolvable provider ref renders identically for
  // unknown and foreign refs, no oracle on the public plane). The
  // validation floors (the envelope shape, the registry set, the unmapped
  // settlement account) fall through to the 422 default by design.
  PaymentWebhookUnresolvedError,
} from "../../modules/payments/domain/payment-link-errors";

// PHASE-057 (W-126 — T-11): the analytics share resolution refusal — 404
// with A7 parity (an unknown token, a malformed token, a revoked share and
// an expired share render IDENTICALLY — no existence oracle on the public
// plane; the sealed-token law's own floor at the HTTP seam).
import { ShareNotFoundError } from "../../modules/analytics/application/share-service";

// PHASE-057 (W-127 — T-12): the saved views' typed family — the not-found
// (404: an unknown view and another user's PRIVATE view render IDENTICALLY
// — an invisible row is a nonexistent row, no existence oracle), the
// ownership floor (403: a shared view of another user is visible in the
// register but never modifiable or deletable), and the duplicate-name
// lifecycle conflict (409: the register's own 4-column unique — the honest
// refusal, never a silent overwrite).
import {
  ViewNameExistsError,
  ViewNotFoundError,
  ViewNotOwnedError,
} from "../../modules/analytics/application/view-service";

// PHASE-045 (T-04 — the hr core): the attendance not-found (404; A7
// parity) + THE DATED T-03 REPAIR (2026-11-15): the T-03 hr error family
// landed without its filter rows, so ShiftNotFoundError and the hr
// EmployeeNotFoundError fell through to the 422 default — a not-found
// rendering as 422. Surfaced by T-04's shared-gates sweep (the same
// shape as the 59085a0 round's permissions-drift spec repair); the
// codes never changed, only the HTTP status now matches the A-series
// 404 convention every other not-found in the house follows.
// PHASE-045 (T-05 — the device import): the quarantine not-found joins
// the 404 family; the fingerprint floor (the same file never commits
// twice) and the resolve-on-resolved anomaly are 409 lifecycle
// conflicts (the payroll state-conflict precedent).
import {
  AttendanceAnomalyNotFoundError as HrAttendanceAnomalyNotFoundError,
  AttendanceAnomalyResolvedError as HrAttendanceAnomalyResolvedError,
  AttendanceImportAlreadyCommittedError,
  AttendanceRecordNotFoundError as HrAttendanceRecordNotFoundError,
  EmployeeNotFoundError as HrEmployeeNotFoundError,
  ShiftNotFoundError,
} from "../../modules/hr/domain/hr-errors";
// PHASE-045 (T-09 — the identity bridge): the user not-found joins the
// 404 family (A7 parity); the already-linked/not-linked lifecycle
// conflicts are 409; the not-a-member shape and the TERMINATED
// lifecycle refusal fall through to the 422 default by design.
import {
  BridgeAlreadyLinkedError,
  BridgeNotLinkedError,
  BridgeUserNotFoundError,
} from "../../modules/hr/domain/bridge-errors";
// PHASE-045 (T-10 — the variable feeds): the pay-period not-found is
// 404 (A7 parity — fiscal_periods is tenant-RLS'd); the feed shape
// family (FEED_INVALID) falls through to the 422 default.
import { FeedPeriodNotFoundError } from "../../modules/hr/domain/feed-errors";
// PHASE-045 (T-11 — the goldens G-50/G-51): the posting families
// (LEAVE_ACCRUAL_POSTING_DISABLED · LEAVE_ACCRUAL_PERIOD_INVALID ·
// LEAVE_ENCASHMENT_INSUFFICIENT · LEAVE_ENCASHMENT_INVALID) fall
// through to the 422 default BY DESIGN — no imports needed; the
// not-founds reuse the 404 rows (leave type / employee / period).
// PHASE-047 (W-2, in-phase — the SF-027-001 lesson): the talent
// taxonomy's consumed families. The 404s (A7 parity — unknown ==
// foreign, no existence disclosure): cycle / competency / competency
// level. The 409 lifecycle conflicts: the cycle CAS family
// (CYCLE_STATE_CONFLICT — a raced or stale ladder move), the submitted
// review's immutability (REVIEW_ALREADY_SUBMITTED), the taken code
// (TALENT_CODE_TAKEN). The 422 fail-closed family (BR-088/089/090's
// laws, D-09's cycle guard, the shape family TALENT_INVALID,
// COMPETENCY_SCALE_INVALID, and the W-2-consumed
// FeedbackBelowThresholdError/GoalWeightsInvalidError) fall through
// to the 422 default BY DESIGN — validation/policy refusals, never
// lifecycle conflicts. The recruitment/training/org not-founds
// (vacancy/applicant/program/org-unit/position/document) join with
// the W-3 engines that consume them.
import {
  ApplicantAlreadyHiredError,
  CertificationNotFoundError,
  CompetencyLevelNotFoundError,
  CompetencyNotFoundError,
  CycleStateConflictError,
  DuplicateEnrollmentError,
  InterviewNotFoundError,
  InterviewSlotTakenError,
  ReviewAlreadySubmittedError,
  TalentCodeTakenError,
  TalentCycleNotFoundError,
  TrainingEnrollmentNotFoundError,
  TrainingProgramNotFoundError,
  VacancyNotFoundError,
  VacancyStateConflictError,
} from "../../modules/hr/domain/talent-errors";
// PHASE-064 (W-252 — T-04): the AI family's typed refusals — the plane
// the copilot's guardrails surface at (INV-045's own floors, mapped at
// the FIRST feature surface that throws them at a controller): the
// opt-in floor + the cost hard stop (403 — a refusal of the TENANT's
// own recorded state, never a client fault and never a server fault),
// the degraded/misconfigured provider floor (503 — the fail-closed
// unavailability, retryable only in the unavailable arm), the
// out-of-coverage refusal (422 — the honest refusal shape), and the
// tool-permission refusal (403 — the dual-scoping law's answer-path
// arm; the audit row, never the answer text, carries the details).
import {
  AiCostCapExceededError,
  AiNotOptedInError,
  AiOutOfCoverageError,
  AiProviderMisconfiguredError,
  AiProviderUnavailableError,
  // PHASE-064 (W-253 — T-06): the staged-suggestion review refusals —
  // DomainError subclasses (the lifecycle classes; 404/409 below).
  AiSuggestionNotFoundError,
  AiSuggestionStateError,
  AiToolPermissionRefusedError,
  // PHASE-064 (W-255 — the plan-own R-15 wave, dated 2026-12-17): the
  // invoice-by-email intake's public-webhook refusals — the signature
  // IS the authentication on the public plane (401, the billing-webhook
  // precedent) and the unset platform secret is the fail-closed 503
  // (the JoFotara GATE class; mapped here so a typed refusal never
  // surfaces as a 500 INTERNAL_ERROR).
  AiIntakeNotConfiguredError,
  AiIntakeSignatureInvalidError,
  // PHASE-064 (W-261 — T-13, D-08): the narration family's typed
  // refusals — the run/subject unavailability · the unsupported
  // source type · the degraded empty adapter text (fail closed —
  // never an empty paragraph wearing the label).
  AiNarrationEmptyError,
  AiNarrationRunUnavailableError,
  AiNarrationSourceUnsupportedError,
  // PHASE-064 (W-262 — T-14, D-13): the voice assist's typed refusal —
  // the degraded empty transcript (fail closed: never an empty
  // suggestion wearing the confirmation chip).
  AiTranscriptEmptyError,
} from "../../modules/ai/domain/ai-errors";

/**
 * ERROR_MODEL exception filter: the single error envelope —
 * `{ error: { code, message, details, traceId, retryable } }`. Codes are
 * contracts; messages are display-only. Domain errors map to their stable
 * HTTP statuses (§2); lockout stays indistinguishable from credential
 * failure (§5.2); 429 always carries Retry-After; anything unmapped is a
 * 500 INTERNAL_ERROR that never leaks internals.
 */

const log = new Logger("http-errors");

interface ErrorBody {
  code: string;
  message: string;
  details?: unknown;
  retryable: boolean;
}

interface ErrorEnvelope {
  error: ErrorBody & { traceId: string };
}

@Catch()
export class ErrorModelFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const { status, body, retryAfter } = this.map(exception);

    if (status >= 500) {
      log.error(exception instanceof Error ? exception.stack : String(exception));
    } else {
      log.debug(
        `http ${status} ${body.code} — ${exception instanceof Error ? exception.message : String(exception)}`,
      );
    }
    if (retryAfter !== undefined) {
      setRetryAfter(response, retryAfter);
    }
    // PHASE-058 (W-136 — T-04): THE SCIM ERROR ENVELOPE (RFC 7644 §3.12)
    // — the /scim/v2 plane renders the RFC's OWN error shape (schemas +
    // status + detail + the RFC's own scimType where it has one), NEVER
    // the platform envelope: the IdP's parser contract is the RFC's, and
    // the plane's every refusal — including the zod/validation shapes
    // mapped above — carries it. The correlation id rides the standing
    // response header (never a platform field).
    const request = ctx.getRequest<Request>();
    const scimUrl = request.originalUrl?.split("?")[0] ?? "";
    if (scimUrl.startsWith("/scim/v2/")) {
      response.status(status).json({
        schemas: ["urn:ietf:params:scim:api:messages:2.0:Error"],
        status: String(status),
        detail: body.message,
        ...scimTypeOf(body.code),
      });
      return;
    }
    const envelope: ErrorEnvelope = {
      error: { ...body, traceId: getCorrelationId() ?? "" },
    };
    response.status(status).json(envelope);
  }

  private map(exception: unknown): { status: number; body: ErrorBody; retryAfter?: number } {
    if (exception instanceof ZodError) {
      // API_CONVENTIONS §3: unknown/malformed fields are rejected loudly —
      // zod issues surface as typed fieldErrors inside details.
      return {
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        body: {
          code: "VALIDATION_ERROR",
          message: "request payload failed validation",
          details: {
            fieldErrors: exception.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
              code: issue.code,
            })),
          },
          retryable: false,
        },
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (exception instanceof InternalServerErrorException) {
        return internal();
      }
      return {
        status,
        body: {
          code: nestCode(status),
          message: exception.message,
          retryable: status >= 500,
        },
      };
    }
    if (exception instanceof DomainError) {
      return { status: domainStatus(exception), body: fromDomain(exception), retryAfter: retryAfterOf(exception) };
    }
    // PHASE-064 (W-252 — T-04): the AI family's typed refusals — plain
    // Errors by design (the domain's own module error law), mapped
    // here so the copilot's typed guardrails NEVER surface as a 500
    // INTERNAL_ERROR (a refusal is the honest verdict, never a server
    // fault — the LDAP-connection precedent's own reading).
    if (
      exception instanceof AiNotOptedInError ||
      exception instanceof AiCostCapExceededError ||
      exception instanceof AiProviderUnavailableError ||
      exception instanceof AiProviderMisconfiguredError ||
      exception instanceof AiOutOfCoverageError ||
      exception instanceof AiToolPermissionRefusedError ||
      exception instanceof AiIntakeSignatureInvalidError ||
      exception instanceof AiIntakeNotConfiguredError ||
      exception instanceof AiNarrationRunUnavailableError ||
      exception instanceof AiNarrationSourceUnsupportedError ||
      exception instanceof AiNarrationEmptyError ||
      exception instanceof AiTranscriptEmptyError
    ) {
      return aiRefusal(exception);
    }
    return internal();
  }
}

function internal(): { status: number; body: ErrorBody } {
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    body: { code: "INTERNAL_ERROR", message: "internal server error", retryable: true },
  };
}

/** PHASE-064 (W-252 — T-04): the AI family's refusal mapping — the
 * typed errors carry stable codes the web board localizes; the
 * messages stay the errors' own bilingual texts (display-only). */
function aiRefusal(
  error:
    | AiNotOptedInError
    | AiCostCapExceededError
    | AiProviderUnavailableError
    | AiProviderMisconfiguredError
    | AiOutOfCoverageError
    | AiToolPermissionRefusedError
    // PHASE-064 (W-255): the intake's public-webhook refusals (below).
    | AiIntakeSignatureInvalidError
    | AiIntakeNotConfiguredError
    // PHASE-064 (W-261 — T-13): the narration family's refusals (below).
    | AiNarrationRunUnavailableError
    | AiNarrationSourceUnsupportedError
    | AiNarrationEmptyError
    // PHASE-064 (W-262 — T-14): the voice assist's refusal (below).
    | AiTranscriptEmptyError,
): { status: number; body: ErrorBody } {
  // PHASE-064 (W-255 — the plan-own R-15 wave, dated 2026-12-17): the
  // intake webhook's signature refusal — 401 on the PUBLIC plane (the
  // presented HMAC IS the authentication, the billing-webhook
  // precedent; never a 500, never a processed payload) and the unset
  // platform secret — the 503 fail-closed unavailability (retryable:
  // the operator sets the env and the very next delivery passes).
  if (error instanceof AiIntakeSignatureInvalidError) {
    return {
      status: HttpStatus.UNAUTHORIZED,
      body: { code: "AI_INTAKE_SIGNATURE_INVALID", message: error.message, retryable: false },
    };
  }
  if (error instanceof AiIntakeNotConfiguredError) {
    return {
      status: HttpStatus.SERVICE_UNAVAILABLE,
      body: { code: "AI_INTAKE_NOT_CONFIGURED", message: error.message, retryable: true },
    };
  }
  // PHASE-064 (W-261 — T-13, dated 2026-12-18): the narration family —
  // the subject unavailability (a run not found/queued/failed, or a
  // missing source doc) + the unsupported source type are the honest
  // 422 refusals (the PP-08 deterministic floor stays beneath); the
  // degraded empty adapter text is the fail-closed 503 (retryable —
  // the provider may recover; NEVER an empty paragraph wearing the
  // label).
  if (error instanceof AiNarrationRunUnavailableError) {
    return {
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      body: { code: "AI_NARRATION_UNAVAILABLE", message: error.message, retryable: false },
    };
  }
  if (error instanceof AiNarrationSourceUnsupportedError) {
    return {
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      body: { code: "AI_NARRATION_SOURCE_UNSUPPORTED", message: error.message, retryable: false },
    };
  }
  if (error instanceof AiNarrationEmptyError) {
    return {
      status: HttpStatus.SERVICE_UNAVAILABLE,
      body: { code: "AI_NARRATION_EMPTY", message: error.message, retryable: true },
    };
  }
  // PHASE-064 (W-262 — T-14, dated 2026-12-18): the voice assist's
  // degraded empty transcript — the fail-closed 503 (retryable: the
  // provider may recover; never an empty suggestion wearing the
  // confirmation chip).
  if (error instanceof AiTranscriptEmptyError) {
    return {
      status: HttpStatus.SERVICE_UNAVAILABLE,
      body: { code: "AI_TRANSCRIPT_EMPTY", message: error.message, retryable: true },
    };
  }
  if (error instanceof AiProviderUnavailableError) {
    return {
      status: HttpStatus.SERVICE_UNAVAILABLE,
      body: { code: "AI_PROVIDER_UNAVAILABLE", message: error.message, retryable: true },
    };
  }
  if (error instanceof AiProviderMisconfiguredError) {
    return {
      status: HttpStatus.SERVICE_UNAVAILABLE,
      body: { code: "AI_PROVIDER_MISCONFIGURED", message: error.message, retryable: false },
    };
  }
  if (error instanceof AiCostCapExceededError) {
    return {
      status: HttpStatus.FORBIDDEN,
      body: {
        code: "AI_COST_CAP_EXCEEDED",
        message: error.message,
        details: { spent: error.spent, cap: error.cap },
        retryable: false,
      },
    };
  }
  if (error instanceof AiNotOptedInError) {
    return {
      status: HttpStatus.FORBIDDEN,
      body: { code: "AI_NOT_OPTED_IN", message: error.message, retryable: false },
    };
  }
  if (error instanceof AiOutOfCoverageError) {
    return {
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      body: { code: "AI_OUT_OF_COVERAGE", message: error.message, retryable: false },
    };
  }
  return {
    status: HttpStatus.FORBIDDEN,
    body: {
      code: "AI_TOOL_PERMISSION_REFUSED",
      message: error.message,
      details: { toolName: error.toolName, requiredPermission: error.requiredPermission },
      retryable: false,
    },
  };
}

function nestCode(status: number): string {
  switch (status) {
    case HttpStatus.UNAUTHORIZED:
      return "UNAUTHENTICATED";
    case HttpStatus.FORBIDDEN:
      return "FORBIDDEN";
    case HttpStatus.NOT_FOUND:
      return "NOT_FOUND";
    case HttpStatus.CONFLICT:
      return "STALE_VERSION";
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return "VALIDATION_ERROR";
    case HttpStatus.SERVICE_UNAVAILABLE:
      return "SERVICE_UNAVAILABLE";
    case HttpStatus.BAD_REQUEST:
      return "BAD_REQUEST";
    default:
      return "INTERNAL_ERROR";
  }
}

/** PHASE-058 (W-136 — T-04): the SCIM error envelope's optional
 * `scimType` (RFC 7644 §3.12's own table) — the schema violation and the
 * group-rule floor carry `invalidValue`; the unsupported patch path
 * carries `invalidPath`; every other refusal renders no scimType (the
 * RFC's own default). */
function scimTypeOf(code: string): { scimType?: string } {
  switch (code) {
    case "SCIM_SCHEMA_INVALID":
    case "SCIM_GROUP_RULE_UNKNOWN":
      return { scimType: "invalidValue" };
    case "SCIM_PATCH_UNSUPPORTED":
      return { scimType: "invalidPath" };
    default:
      return {};
  }
}

function domainStatus(error: DomainError): number {
  if (
    error instanceof InvalidCredentialsError ||
    error instanceof AccountLockedError ||
    error instanceof UnauthenticatedError
  ) {
    return HttpStatus.UNAUTHORIZED;
  }
  if (error instanceof RateLimitedError) {
    return HttpStatus.TOO_MANY_REQUESTS;
  }
  if (error instanceof MfaRequiredError) {
    return HttpStatus.LOCKED; // 423 per ERROR_MODEL §2
  }
  // PHASE-024: the enrollment-gate + bootstrap-eligibility contracts.
  if (error instanceof MfaEnrollmentRequiredError) {
    return HttpStatus.LOCKED; // 423 — same family as MFA_REQUIRED
  }
  if (error instanceof MfaBootstrapNotEligibleError) {
    return HttpStatus.CONFLICT; // 409 — conflicts with the account state
  }
  if (
    error instanceof ForbiddenError ||
    error instanceof TenantContextRequiredError ||
    error instanceof WeakPasswordError ||
    error instanceof BranchScopeViolationError ||
    error instanceof BranchNotActiveError ||
    error instanceof FeatureNotEntitledError ||
    error instanceof SubscriptionReadOnlyError ||
    error instanceof ForbiddenAtRunError ||
    error instanceof SupportAccessDeniedError ||
    error instanceof SupportSessionExpiredError
  ) {
    return HttpStatus.FORBIDDEN;
  }
  if (
    error instanceof NotFoundError ||
    error instanceof PlanNotFoundError ||
    // PHASE-006 master-data not-founds (404; A7 404-parity).
    error instanceof PartnerNotFoundError ||
    error instanceof CreditTermsNotFoundError ||
    error instanceof ItemNotFoundError ||
    error instanceof CategoryNotFoundError ||
    error instanceof BarcodeNotFoundError ||
    error instanceof UomNotFoundError ||
    error instanceof PriceListNotFoundError ||
    error instanceof PartnerPriceListNotFound ||
    error instanceof PriceListRowNotFoundError ||
    error instanceof ImportJobNotFoundError ||
    error instanceof OnboardingImportJobNotFoundError ||
    error instanceof OnboardingImportMappingNotFoundError ||
    error instanceof AttachmentNotFoundError ||
    error instanceof AttachmentOwnerNotFoundError ||
    // PHASE-013 reporting not-founds (404-shaped; A-series parity).
    error instanceof ReportNotFoundError ||
    error instanceof ReportRunNotFoundError ||
    error instanceof ConversionNotFoundError ||
    // PHASE-014 billing not-founds (404; A7 parity).
    error instanceof CheckoutSessionNotFoundError ||
    error instanceof SubscriptionInvoiceNotFoundError ||
    // PHASE-065 (W-269 — T-02): the referral code's resolution refusal —
    // unknown, retired, and shape-invalid render IDENTICALLY to the
    // anonymous signup surface (A7 parity — no existence oracle).
    error instanceof ReferralCodeNotFoundError ||
    // PHASE-065 (W-270 — T-03): the partner program's honest not-founds —
    // the partner register, the attribution link (the consent act's own
    // order floor), and the commission statement (A7 parity — unknown and
    // foreign render identically, no existence oracle). NOTE the alias:
    // the trade plane's PartnerNotFoundError (partners/partner-errors,
    // line ~365) is the standing import — the growth family's own
    // same-named refusal takes the Growth- prefix at the import.
    error instanceof GrowthPartnerNotFoundError ||
    error instanceof PartnerLinkNotFoundError ||
    error instanceof StatementNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-007 accounting not-founds (404; A7 404-parity — identical shape
  // for unknown-vs-foreign ids, no existence disclosure).
  if (
    error instanceof AccountNotFoundError ||
    // PHASE-053 (W-53 — T-03): the dimension definitions' register — the
    // same A7 parity class.
    error instanceof DimensionDefinitionNotFoundError ||
    // PHASE-053 (W-54 — T-05): the revaluation run register — the same
    // A7 parity class.
    error instanceof FxRunNotFoundError ||
    // PHASE-053 (W-56 — T-07): the netting document register — the same
    // A7 parity class.
    error instanceof NettingNotFoundError ||
    // PHASE-053 (W-57 — T-08): the intercompany voucher register — the
    // same A7 parity class.
    error instanceof IcVoucherNotFoundError ||
    // PHASE-053 (W-57 — item 18): the IC trade links — the same A7 parity
    // class (the mirrored PO's proposal source rides the sales module's
    // own SO not-found class — the same 404 shape).
    error instanceof IcTradeLinkNotFoundError ||
    // PHASE-053 (W-62 — T-12): the closing checklist register + the
    // group-close read — the same A7 parity class.
    error instanceof ClosingChecklistNotFoundError ||
    error instanceof ClosingChecklistItemNotFoundError ||
    error instanceof ClosingGroupNotFoundError ||
    error instanceof SalesOrderNotFoundError ||
    error instanceof FiscalYearNotFoundError ||
    error instanceof PeriodNotFoundError ||
    error instanceof JournalDraftNotFoundError ||
    error instanceof RecurringJournalNotFoundError ||
    error instanceof GlAccountNotFoundError ||
    // PHASE-019 (T44): the projects dimension's controller surface — PATCH
    // by id is a resource lookup (the module's 404 shape, A7 parity).
    error instanceof ProjectNotFoundError ||
    // PHASE-068 (W-320 — T-02): the allocation-schedule register — the same
    // A7 parity class (unknown and foreign ids indistinguishable).
    error instanceof ScheduleNotFoundError ||
    // PHASE-068 (W-324 — T-06): the accrual-template register (the standing
    // recurring_journals walk) — the same A7 parity class.
    error instanceof AccrualTemplateNotFoundError ||
    // PHASE-068 (W-325 — T-07): the recurring sales-invoice template
    // register (the 0268 walk) — the same A7 parity class.
    error instanceof RecurringTemplateNotFoundError ||
    // PHASE-068 (W-326 — T-08): the customer standing-order register (the
    // 0268 §3 walk) — the same A7 parity class.
    error instanceof StandingOrderNotFoundError ||
    // PHASE-068 (W-327 — T-09): the subscription metered-usage register
    // (the 0269 walk) — the same A7 parity class.
    error instanceof UsageEventNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-008 treasury not-founds (404; same A7 parity).
  if (TREASURY_NOT_FOUND_ERRORS.some((type) => error instanceof type)) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-011 purchasing not-founds (404; A7 parity — identical shape for
  // unknown-vs-foreign ids, no existence disclosure).
  if (
    error instanceof PurchaseRequestNotFoundError ||
    error instanceof PurchaseOrderNotFoundError ||
    error instanceof GoodsReceiptNotFoundError ||
    error instanceof SupplierInvoiceNotFoundError ||
    error instanceof DebitNoteNotFoundError ||
    error instanceof LandedCostNotFoundError ||
    error instanceof SupplierNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-017 vehicle registry (404/409/422; same A7 parity): unknown vs
  // foreign ids, the chassis natural-key + archive lifecycle conflicts,
  // and the VIN-shape pre-check.
  if (error instanceof VehicleNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-017 rep settlements (404/409; same A7 parity): unknown vs foreign
  // ids, lifecycle/state violations, and the POSTED day lock (uq + the
  // immutable-day rule — corrections are new documents). The policy-class
  // rejections (reason/approval/pending-gate/self-approval) fall through to
  // the 422 default.
  if (error instanceof SettlementNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-017 commission runs (404; state/rule rejections stay 422).
  if (error instanceof CommissionRunNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-027 notes (T2 — 404/409; A7 parity: unknown == foreign ids, never
  // an existence disclosure). The 422 family (custody transitions, reason
  // required, rate/currency/account validation, immutability) falls through
  // to the 422 default by design.
  if (
    error instanceof NoteNotFoundError ||
    error instanceof NotePartnerNotFoundError ||
    error instanceof NoteSourceInvalidError ||
    error instanceof NoteCashAccountNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof NoteAlreadyResolvedError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-028 budgeting (T2 — 404/409; A7 parity: unknown == foreign
  // budget/cost-center/branch ids, never an existence disclosure). The
  // reused accounting not-founds (FiscalYear/Period/Account/Project) are
  // registered above. The 422 family (period mismatch, scope dimensions,
  // line caps, duplicate keys, BUDGET_EXCEEDED, import shape) falls
  // through to the 422 default by design.
  if (
    error instanceof BudgetNotFoundError ||
    error instanceof BudgetCostCenterNotFoundError ||
    error instanceof BudgetBranchNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof BudgetStateError ||
    error instanceof BudgetSelfApprovalError ||
    error instanceof BudgetImmutableError ||
    error instanceof BudgetNotApprovedError ||
    error instanceof BudgetActiveExistsError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-029 payroll (in-phase): 404 not-founds (A7 parity — unknown ==
  // foreign employee/structure/component/run/loan/line/account ids);
  // 409 lifecycle conflicts (the run state machine + SoD, posted-run
  // immutability + loan-schedule immutability + the one-live-run law +
  // the BR-052 structure freeze). The 422 family (structure currency,
  // component shape, employee structure missing, BR-054 cap, EOS basis,
  // settlement/payout bounds, code conflicts) falls through to the 422
  // default by design.
  if (
    error instanceof EmployeeNotFoundError ||
    error instanceof StructureNotFoundError ||
    error instanceof ComponentNotFoundError ||
    error instanceof ComponentAccountNotFoundError ||
    error instanceof RunNotFoundError ||
    error instanceof LoanNotFoundError ||
    error instanceof LoanLineNotFoundError ||
    // PHASE-046 statutory (in-phase): A7 parity.
    error instanceof StatutoryProfileNotFoundError ||
    error instanceof PitBracketNotFoundError ||
    error instanceof EosbRuleNotFoundError ||
    error instanceof EosbCalculationNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof PayrollStateError ||
    error instanceof RunSelfApprovalError ||
    error instanceof RunImmutableError ||
    error instanceof RunPeriodExistsError ||
    error instanceof StructureInUseError ||
    error instanceof StructureNotActiveError ||
    error instanceof PayrollCodeConflictError ||
    error instanceof EosSettlementExceedsBalanceError ||
    // PHASE-046 statutory (in-phase): the verify CAS loss (one flip per
    // row — the concurrent loser) + the SoD law (the verifier ≠ the last
    // editor, D-10) — the self-approval conflict precedent.
    error instanceof StatutoryAlreadyVerifiedError ||
    error instanceof StatutoryVerifySoDError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-045 hr not-founds (404; A7 parity — identical shape for
  // unknown-vs-foreign ids, no existence disclosure). The dated T-03
  // repair: ShiftNotFoundError + the hr EmployeeNotFoundError rendered
  // 422 from T-03's landing until this row (2026-11-15) — codes stable,
  // statuses corrected to the house 404 convention; T-04's
  // AttendanceRecordNotFoundError and T-05's AttendanceAnomalyNotFoundError
  // land with their correct status from the start.
  if (
    error instanceof HrEmployeeNotFoundError ||
    error instanceof ShiftNotFoundError ||
    error instanceof HrAttendanceRecordNotFoundError ||
    error instanceof HrAttendanceAnomalyNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-045 (T-05): the device-import lifecycle conflicts — the
  // fingerprint floor (the same file never commits twice) and a
  // resolve attempt on an already-resolved anomaly — 409 (the payroll
  // state-conflict precedent); the import shape family
  // (ATTENDANCE_IMPORT_INVALID) falls through to the 422 default.
  if (
    error instanceof AttendanceImportAlreadyCommittedError ||
    error instanceof HrAttendanceAnomalyResolvedError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-045 (T-09 — the identity bridge): the bridge user not-found
  // is 404 (A7 parity — no existence disclosure); the already-linked
  // guard (both arms: the employee carries a link / the user is taken —
  // the 0085 partial-UNIQUE floor) and the unlink-of-unlinked are 409
  // lifecycle conflicts (the bridge state is explicit, never
  // idempotently silent); the not-a-member shape (BRIDGE_USER_NOT_MEMBER)
  // and the TERMINATED refusal (BRIDGE_INVALID) fall through to the 422
  // default.
  if (error instanceof BridgeUserNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof BridgeAlreadyLinkedError ||
    error instanceof BridgeNotLinkedError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-047 (W-2, in-phase): the talent not-founds — 404 (A7 parity:
  // unknown == foreign, no existence disclosure). The W-2-consumed
  // three; the recruitment/training/org family joins with W-3's
  // engines.
  if (
    error instanceof TalentCycleNotFoundError ||
    error instanceof CompetencyNotFoundError ||
    error instanceof CompetencyLevelNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-047 (W-3, in-phase): the W-1 taxonomy's remaining
  // not-founds, consumed by the W-3 engines — 404 (A7 parity: unknown
  // == foreign, no existence disclosure — the same law, the families
  // promised at W-2's registration).
  if (
    error instanceof VacancyNotFoundError ||
    error instanceof TrainingProgramNotFoundError ||
    error instanceof TrainingEnrollmentNotFoundError ||
    error instanceof CertificationNotFoundError ||
    error instanceof InterviewNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-047 (W-2, in-phase): the talent lifecycle conflicts — 409
  // (the cycle CAS ladder's raced/stale move, the submitted review's
  // immutability until calibration, the taken code). The 422
  // fail-closed family (BR-088/089/090's laws, D-09's cycle guard,
  // the shape family) falls through to the 422 default BY DESIGN.
  if (
    error instanceof CycleStateConflictError ||
    error instanceof ReviewAlreadySubmittedError ||
    error instanceof TalentCodeTakenError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-047 (W-3, in-phase): the W-3 lifecycle conflicts — 409 (the
  // vacancy CAS ladder's raced/stale move, the hire link's
  // written-once law, the panel-slot unique, the duplicate enrollment
  // — DuplicateEnrollmentError rides the W-1 import). The 422
  // fail-closed family (the stage law's typed refusals, the reopen
  // law, the own-rows scorecard law, the org-cycle guard, the shape
  // family) falls through to the 422 default BY DESIGN.
  if (
    error instanceof VacancyStateConflictError ||
    error instanceof ApplicantAlreadyHiredError ||
    error instanceof InterviewSlotTakenError ||
    error instanceof DuplicateEnrollmentError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-045 (T-10): the variable feed's pay-period not-found — 404
  // (A7 parity); FEED_INVALID falls through to the 422 default.
  if (error instanceof FeedPeriodNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-045 (T-11 — G-50/G-51): the posting families fall through to
  // the 422 default BY DESIGN — the policy-disabled gate (the BR-055
  // discipline), the monthly-period law, the encashment's INV-031
  // refusal, and the shape laws are validation/policy refusals, never
  // lifecycle conflicts; the not-founds reuse the 404 rows above.
  // PHASE-045 (T-14): the self-service plane's one law of its own —
  // HR_SELF_NOT_LINKED (the acting user is nobody's employee in this
  // tenant) — likewise falls through to the 422 default BY DESIGN: it
  // is a state precondition (the BRIDGE_USER_NOT_MEMBER precedent),
  // never a not-found (the summary route renders the same state as
  // `employee: null` — the scoped routes' typed refusal is defense in
  // depth, never the page's only gate).
  // SF-027-001: the fixed_assets 404s + 409s (the policy/validation family
  // falls through to the 422 default — PERIOD_LOCKED, CATEGORY_NOT_USABLE,
  // NBV_FLOOR_VIOLATION, SELF_APPROVAL_BLOCKED, … exactly as the 026
  // depreciation-errors header documents them).
  if (
    error instanceof AssetCategoryNotFoundError ||
    error instanceof AssetNotFoundError ||
    error instanceof DepreciationRunNotFoundError ||
    error instanceof RevaluationNotFoundError ||
    error instanceof DisposalNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof AssetCategoryCodeConflictError ||
    error instanceof AssetCodeConflictError ||
    error instanceof AlreadyCapitalizedError ||
    error instanceof LiveDraftConflictError ||
    error instanceof RevaluationNotPostableError ||
    error instanceof DisposalNotApprovedError ||
    error instanceof DisposedAssetReuseError ||
    error instanceof RunAlreadyExistsError ||
    error instanceof RunNotPostableError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-017 customer tiers + free-goods rules (T11; 404/409; same A7
  // parity): unknown vs foreign ids, and the tenant-unique natural keys
  // (uq_customer_tiers_tenant_code / uq_free_goods_rules_tenant_code).
  // The policy-class rejections (tier price-list kind, discount caps, rule
  // windows/quantities) fall through to the 422 default.
  if (error instanceof TierNotFoundError || error instanceof FreeGoodsRuleNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof TierCodeDuplicateError || error instanceof FreeGoodsRuleCodeDuplicateError) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof SettlementStateError || error instanceof SettlementDayLockedError) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof VehicleDuplicateChassisError || error instanceof VehicleArchivedError) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof VehicleChassisInvalidError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // Purchasing lifecycle conflicts (409): wrong-state transitions,
  // immutable posted documents, duplicate invoices (BR-011), GRN over-
  // receipt, PO state.
  if (error instanceof PurchasingDocumentStateError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-064 (W-253 — T-06): the staged-suggestion review refusals —
  // the OCR confirmation gate's own lifecycle classes: an unknown
  // suggestion id is 404 (A7 parity — no existence disclosure), a
  // not-pending row is the 409 conflict (the review-pair law: only
  // pending rows transition — the PurchasingDocumentStateError
  // precedent applied to the AI staged-drafts register).
  if (error instanceof AiSuggestionNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof AiSuggestionStateError) {
    return HttpStatus.CONFLICT;
  }
  // BR-022 fixed: the period lock + the reconcile-once rule are conflicts.
  if (
    error instanceof StatementAlreadyReconciledError ||
    error instanceof BankRecPeriodLockedError ||
    error instanceof MovementAlreadyMatchedError
  ) {
    return HttpStatus.CONFLICT;
  }
  // Treasury lifecycle conflicts (409): duplicate names/codes, closed
  // accounts, a not-closeable account, an OPEN shift, IMMUTABLE_DOCUMENT-
  // style state violations.
  if (
    error instanceof CashAccountAlreadyExistsError ||
    error instanceof ExpenseCategoryCodeTakenError ||
    error instanceof CashAccountClosedError ||
    error instanceof CashAccountNotCloseableError ||
    error instanceof ShiftAlreadyOpenError ||
    error instanceof TreasuryDocumentStateError ||
    // PHASE-053 (W-59 — T-09): the forecast ladder's lifecycle refusals
    // (a FINAL snapshot is frozen — manual lines/removal refused typed).
    error instanceof ForecastStateError ||
    // PHASE-053 (W-60 — T-10): the guarantees ladder's lifecycle refusals
    // (only an ACTIVE guarantee releases/cancels — the stamp law).
    error instanceof GuaranteeStateError ||
    // PHASE-053 (W-60 — T-07/T-08): the vaults ladder's lifecycle refusals
    // (a CLOSED vault receives no movements — the wrong-side acts
    // refuse typed).
    error instanceof VaultStateError ||
    // PHASE-053 (W-60 — T-06): the clearing legs' lifecycle refusals
    // (only a POSTED transfer with an OPEN in-transit leg settles —
    // the ledger's own outstanding probe).
    error instanceof TransferClearingError ||
    // PHASE-053 (W-61 — T-11): the custody ladder's lifecycle refusals
    // (only an OPEN custody settles/refunds/cancels — the ceiling law's
    // own wrong-side acts refuse typed) + the travel-request ladder's
    // lifecycle refusals (the completion gate — the advance custody
    // settled or none) + the corporate-card ladder's lifecycle
    // refusals (a SUSPENDED/CANCELLED card receives no statements).
    error instanceof CustodyStateError ||
    error instanceof TravelRequestStateError ||
    error instanceof CorporateCardStateError
  ) {
    return HttpStatus.CONFLICT;
  }
  // Treasury policy rejections (422): caps, attestation, format, currency
  // compatibility (INV-005-style), bounds.
  if (
    error instanceof PettyCashLimitExceededError ||
    error instanceof ShiftSupervisorRequiredError ||
    error instanceof ShiftSupervisorPinInvalidError ||
    error instanceof ShiftReasonRequiredError ||
    error instanceof StatementTooLargeError ||
    error instanceof StatementFormatInvalidError ||
    error instanceof CashAccountCurrencyMismatchError ||
    error instanceof CashAccountTypeInvalidError ||
    // PHASE-053 (W-60 — T-04): the banking family's shape floors (the
    // IBAN ISO-13616 + the SWIFT BIC shapes typed before the 0139
    // CHECKs — the migration is the backstop).
    error instanceof BankingDetailsInvalidError ||
    // PHASE-053 (W-59 — T-09): the forecast input floors (the horizon
    // law, the magnitude law, the never-fabricated rate).
    error instanceof ForecastInputInvalidError ||
    // PHASE-053 (W-60 — T-10): the guarantees input floors (the window
    // law, the magnitude law, the never-fabricated rate).
    error instanceof GuaranteeInputInvalidError ||
    // PHASE-053 (W-60 — T-07/T-08): the vaults input floors (the code
    // shape, the bilingual pair, the never-fabricated rate).
    error instanceof VaultInputInvalidError ||
    // PHASE-053 (W-61 — T-11): the employee-spend family's input floors
    // (the custody magnitude/shape laws, the unmapped control account's
    // fail-closed refusal, the travel-request window/estimate laws, the
    // BR-055 never-fabricated-rate refusals, the card register's PCI
    // floors).
    error instanceof CustodyInputInvalidError ||
    error instanceof CustodyAccountUnmappedError ||
    error instanceof TravelRequestInputInvalidError ||
    error instanceof SpendRateUnresolvedError ||
    error instanceof CorporateCardInputInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-055 (W-84 — T-03/T-04): the API-platform family — the credential
  // plane (401), the scope/privilege floors (403), the not-found + the
  // public eligibility (404, A7 parity), the rotation-pair conflict (409);
  // the validation floors (the scope shape, the name) fall to the 422
  // default.
  // PHASE-055 (W-85 — T-05, D-10): the per-key floors — the exact-match
  // allowlist refusal joins the 403 family (a credential-plane
  // authorization refusal, the scope floor's own class); the rate-limit
  // floor rides the 429 family with the window-reset Retry-After header
  // (retryAfterOf below).
  if (
    error instanceof ApiKeyRequiredError ||
    error instanceof ApiKeyInvalidError
  ) {
    return HttpStatus.UNAUTHORIZED;
  }
  if (
    error instanceof ApiKeyRevokedError ||
    error instanceof ApiKeyExpiredError ||
    error instanceof ApiKeyScopeRequiredError ||
    error instanceof ApiKeyIpNotAllowedError ||
    error instanceof ApiScopePrivilegeFloorError
  ) {
    return HttpStatus.FORBIDDEN;
  }
  if (
    error instanceof ApiKeyNotFoundError ||
    error instanceof ApiKeyRouteNotPublicError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof ApiKeyRotationPairError) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof ApiKeyRateLimitedError) {
    return HttpStatus.TOO_MANY_REQUESTS;
  }
  // PHASE-055 (W-88 — T-08): the webhook engine's typed statuses — the
  // validation floors (422), the not-found pair (404: A7 parity — the
  // unknown and the foreign render identically), the disabled-endpoint
  // lifecycle conflict (409).
  if (
    error instanceof WebhookUrlError ||
    error instanceof WebhookEventTypesRequiredError ||
    error instanceof WebhookEventTypeUnknownError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  if (error instanceof WebhookNotFoundError || error instanceof WebhookDeliveryNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof WebhookEndpointDisabledError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-055 (W-89 — T-09): the CDC streams' typed statuses.
  if (
    error instanceof StreamEntityUnknownError ||
    error instanceof StreamEndpointRequiredError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  if (error instanceof StreamEndpointNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof BiFeedInvalidError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // Posting-engine taxonomy (POSTING_ENGINE §3; ERROR_MODEL §2): stable
  // codes with their documented statuses.
  if (error instanceof PostingError) {
    if (error.code === "ALREADY_POSTED" || error.code === "ALREADY_REVERSED") {
      return HttpStatus.CONFLICT;
    }
    if (
      error.code === "PERIOD_NOT_FOUND" ||
      error.code === "ACCOUNT_NOT_POSTABLE" ||
      error.code === "ACCOUNT_ARCHIVED" ||
      error.code === "PURPOSE_NOT_MAPPED" ||
      // PHASE-053 (W-53 — T-03): the EMPLOYEE hot slot's registry check —
      // the PROJECT_NOT_FOUND 404-parity class.
      error.code === "EMPLOYEE_NOT_FOUND"
    ) {
      return HttpStatus.NOT_FOUND;
    }
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-053 (W-54 — T-05): the run lifecycle's state conflicts (409 —
  // the lifecycle class).
  if (error instanceof FxRunStateError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-053 (W-56 — T-07): the netting document lifecycle's state
  // conflicts (409 — the same lifecycle class).
  if (error instanceof NettingStateError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-053 (W-57 — T-08): the intercompany voucher lifecycle's state
  // conflicts (409 — the same lifecycle class).
  if (error instanceof IcVoucherStateError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-053 (W-57 — item 18): the IC trade link lifecycle's state
  // conflicts (409 — the same lifecycle class).
  if (error instanceof IcTradeStateError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-053 (W-62 — T-12): the closing checklist's own ladder + the
  // item stamps — the same lifecycle class (409).
  if (
    error instanceof ClosingChecklistStateError ||
    error instanceof ClosingItemStateError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-068 (W-320 — T-02, CR-44): the allocation-schedule engine's
  // conflict family (409) — the register's uq (tenant, code) conflict +
  // the DRAFT/ACTIVE/COMPLETED/RETIRED ladder (RETIRED an UPDATE never a
  // delete, D-03) + **THE BR-117 EXACTLY-ONCE REPLAY REJECTION** (the
  // (schedule, period) pair posts exactly once — the replayed period run
  // the typed refusal naming the standing journal) + **THE BR-118
  // AMENDMENT-PAST-PERIOD REJECTION** (the effective period must sit
  // strictly after the posted-through cursor — the posted grid is
  // immutable history, D-05).
  if (
    error instanceof ScheduleCodeConflictError ||
    error instanceof ScheduleStatusInvalidError ||
    error instanceof SchedulePeriodAlreadyPostedError ||
    error instanceof AmendmentAffectsPostedPeriodError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-068 (W-324 — T-06, CR-44): the accrual auto-reversal engine's
  // conflict family (409) — **THE BR-119 PAIR LAW** (the accrual leg's
  // (template, period) exactly-once replay rejection + the reversal
  // leg's exactly-once replay rejection naming the standing journal +
  // THE ORPHAN FLOOR — the reversal NEVER posts without its posted
  // accrual) + the register's ACTIVE/PAUSED ladder guard.
  if (
    error instanceof AccrualTemplateStatusInvalidError ||
    error instanceof AccrualPeriodAlreadyGeneratedError ||
    error instanceof AccrualReversalAlreadyPostedError ||
    error instanceof AccrualReversalOrphanedError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-068 (W-325 — T-07, CR-44): the recurring sales-invoice
  // register's conflict family (409) — the DRAFT/ACTIVE/PAUSED/RETIRED
  // ladder guard (the terminals are UPDATEs never deletes; the sweep
  // scans ACTIVE templates — pause stops FUTURE generations, never
  // the standing ledger).
  if (error instanceof RecurringTemplateStatusInvalidError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-068 (W-326 — T-08, CR-44): the customer standing-order
  // register's conflict family (409) — the `blanket_orders` release
  // discipline's own mirror: **THE OVER-RELEASE REJECTION** (the
  // commitment-cap state — the cap never silently truncates an order;
  // the typed refusal carries the remaining headroom) + the
  // DRAFT/ACTIVE/PAUSED/CLOSED/RETIRED ladder guard + the
  // validity-window expiry (the blanket expiry mirror — the expired
  // order never generates).
  if (
    error instanceof StandingOrderOverReleaseError ||
    error instanceof StandingOrderStatusInvalidError ||
    error instanceof StandingOrderWindowExpiredError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-068 (W-327 — T-09): the subscription-depth family's conflict
  // class (409) — **THE ESCALATION CONTRACT-STATE GUARD** (the clause
  // amends a LIVE subscription: an ACTIVE contract only — a DRAFT's
  // prices edit through the shipped update path, a terminal contract
  // never escalates).
  if (error instanceof EscalationContractStateError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-068 (W-320 — T-02): the engine's input floors (422) — the
  // authoring shape + **THE COMPLETENESS LAW** (Σ the period grid must
  // equal the schedule amount EXACTLY — the typed refusal otherwise,
  // at authoring AND at every amendment re-grid).
  if (error instanceof ScheduleInputInvalidError || error instanceof ScheduleGridIncompleteError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-068 (W-324 — T-06): the accrual engine's input floors (422) —
  // the authoring shape (the MONTHLY cadence + the accrual-kind
  // taxonomy + the balanced template lines — the mirror law's own
  // floor) + the run-act preconditions (the due window + the period
  // gate + the nothing-to-reverse floor).
  if (error instanceof AccrualTemplateInputInvalidError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-068 (W-325 — T-07): the recurring sales-invoice engine's
  // input floors (422) — the authoring shape (the code/name/cycle/
  // validity/lines payload) + the run-act preconditions (the asOf
  // shape, the branch floor, the not-due windows).
  if (error instanceof RecurringTemplateInputInvalidError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-068 (W-326 — T-08): the customer standing-order engine's
  // input floors (422) — the authoring shape (the title/cycle/validity
  // window/max-commitment cap/price-lock/lines payload) + the
  // release-act preconditions (the asOf shape, the branch/warehouse
  // floors, the board filters).
  if (error instanceof StandingOrderInputInvalidError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-068 (W-327 — T-09): the subscription-depth family's input
  // floors (422) — the usage-ingestion shape (the contract/fee-item
  // existence, the timestamp, the quantity/unit pair) + the escalation
  // clause shape (the FIXED_STEP exactly-one-step law + the INDEXED
  // sourced-factor law) + **THE RENEWAL-REPRICING REFUSAL** (the
  // reprice flag on a contract carrying NO clause — never a guessed
  // factor).
  if (
    error instanceof SubscriptionInputInvalidError ||
    error instanceof RenewalRepricingUnavailableError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  if (
    error instanceof StaleVersionError ||
    error instanceof EmailAlreadyRegisteredError ||
    error instanceof BranchCodeTakenError ||
    error instanceof InvalidTenantTransitionError ||
    error instanceof SupportSessionNotActiveError ||
    // PHASE-014 billing conflicts (409).
    error instanceof InvalidSubscriptionTransitionError ||
    error instanceof PlanUnchangedError ||
    error instanceof CheckoutSessionSettledError ||
    // PHASE-006 natural-key conflicts + lifecycle states (409).
    error instanceof PartnerCodeTakenError ||
    error instanceof CreditTermsCodeTakenError ||
    error instanceof ItemSkuTakenError ||
    error instanceof CategoryCodeTakenError ||
    error instanceof BarcodeTakenError ||
    error instanceof UomCodeTakenError ||
    error instanceof ConversionDuplicateError ||
    error instanceof ImportCommitConflictError ||
    error instanceof OnboardingImportCommitConflictError ||
    error instanceof PartnerKindChangeForbiddenError ||
    error instanceof OpeningBalanceDraftExistsError ||
    error instanceof PartnerArchivedError ||
    error instanceof ItemArchivedError ||
    error instanceof PartnerInvalidTransitionError ||
    // PHASE-019 (T44): the projects natural key (uq_projects_tenant_code
    // surfaced typed — duplicate project codes are 409 conflicts).
    error instanceof ProjectCodeTakenError
  ) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof TenantSuspendedError) {
    return HttpStatus.SERVICE_UNAVAILABLE;
  }
  // PHASE-040 (OA-05): an expired SANDBOX tenant — 410 GONE (the demo's
  // time box is over; the account itself survives).
  if (error instanceof SandboxTenantExpiredError) {
    return HttpStatus.GONE;
  }
  // PHASE-018 (migration 0026): the manufacturing quarantine/provenance
  // lifecycle conflicts (409) — the internal inventory surface the QC gate
  // and completion flow call. The policy-class rejections
  // (WAREHOUSE_ROLE_INVALID, ITEM_SHELF_LIFE_INVALID) fall through to the
  // 422 default.
  if (
    error instanceof BatchQuarantinedError ||
    error instanceof BatchNotActiveError ||
    error instanceof BatchNotQuarantinedError ||
    error instanceof BatchProvenanceConflictError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-018 manufacturing (T38a — the BOM slice; same A7 parity): the
  // version-lifecycle conflicts (409) — one-active invariant, version
  // collision, DRAFT/ACTIVE-gated transitions — the 404 not-found, and the
  // 422 policy class (recipe shape, uom equality, cycle/depth guards).
  if (
    error instanceof BomVersionConflictError ||
    error instanceof BomNotDraftError ||
    error instanceof BomNotActiveError ||
    error instanceof BomActiveExistsError
  ) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof BomNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof BomLineInvalidError ||
    error instanceof BomCycleError ||
    error instanceof BomTooDeepError ||
    error instanceof BomItemNotStockError ||
    error instanceof BomSelfReferenceError ||
    error instanceof BomYieldInvalidError ||
    error instanceof BomUomMismatchError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-018 manufacturing (T38b — the production-order slice): lifecycle
  // state conflicts (409) — off-matrix transitions + the cancel-after-
  // consumption guard; the 404 not-found; and the 422 policy class
  // (input shape, unplanned consumption, BOM-required at release, scrap
  // reason policy + WIP-balance guard, completion guards, cost rounding).
  if (
    error instanceof ProductionOrderStateError ||
    error instanceof OrderNotCancelableError
  ) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof ProductionOrderNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof ProductionOrderInputInvalidError ||
    error instanceof ProductionOrderItemNotStockError ||
    error instanceof BomRequiredError ||
    error instanceof ConsumptionNotPlannedError ||
    error instanceof ScrapReasonRequiredError ||
    error instanceof ScrapExceedsWipError ||
    error instanceof CompleteWithoutConsumptionError ||
    error instanceof ProductionCostRoundingError ||
    error instanceof FgShelfLifeRequiredError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-018 manufacturing (T39 — QC + genealogy): the QC gate's not-founds
  // (inspection, GRN target, genealogy batch — A7 parity), the one 409
  // (FAIL+SCRAP without a QUARANTINED FG batch to empty), and the 422 policy
  // class (target shape, sampled/sampleSize consistency, FAIL-without-
  // disposition, PASS/RETURN_TO_SUPPLIER disposition mismatches, scrap of an
  // already-empty quarantined batch).
  if (
    error instanceof InspectionNotFoundError ||
    error instanceof InspectionTargetNotFoundError ||
    error instanceof GenealogyBatchNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof QcScrapBatchNotQuarantinedError) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof InspectionTargetInvalidError ||
    error instanceof InspectionInputInvalidError ||
    error instanceof InspectionDispositionRequiredError ||
    error instanceof InspectionDispositionInvalidError ||
    error instanceof QcScrapEmptyBatchError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-019 crm (T45 — leads + tasks/activities): the 404 not-founds
  // (lead, task — A7 parity; the MERGE target probe reads identically for
  // unknown vs foreign partners), the 409 state conflicts (the converted
  // lead's immutability + off-lifecycle task transitions), and the 422
  // policy class (input shapes, the lost-reason requirement).
  // PHASE-019 crm (T46 — contracts/schedule/advances/time): the same three
  // classes — 404 not-founds (contract, schedule entry, time entry), 409
  // state conflicts (contract lifecycle, advance guards, timeslip
  // transitions), 422 policy class (contract input/term shapes, the
  // on-account insufficiency, the case-required policy, timeslip shapes,
  // the empty-timesheet review).
  // PHASE-019 crm (T48 — service orders): the job-card error family mapped
  // — 404 not-found (A7), 409 lifecycle (the folded never-cancelable guard
  // rides the same code, the T46 ADVANCE_STATE precedent), 422 the
  // input/line classes. SERVICE_ORDER_POSTING_NOT_CONFIGURED is a wiring
  // fault, not a client input: 503 (retryable posture — the module wires
  // the port at controller construction, so this is the belt).
  if (
    error instanceof LeadNotFoundError ||
    error instanceof TaskNotFoundError ||
    error instanceof LeadMergeTargetRequiredError ||
    error instanceof ContractNotFoundError ||
    error instanceof ScheduleEntryNotFoundError ||
    error instanceof TimeEntryNotFoundError ||
    error instanceof ServiceOrderNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof LeadConvertedError ||
    error instanceof TaskStateError ||
    error instanceof ContractStateError ||
    error instanceof AdvanceStateError ||
    error instanceof TimeEntryStateError ||
    error instanceof ServiceOrderStateError
  ) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof ServiceOrderPostingNotConfiguredError) {
    return HttpStatus.SERVICE_UNAVAILABLE;
  }
  if (
    error instanceof LeadInputInvalidError ||
    error instanceof LeadLostReasonRequiredError ||
    error instanceof TaskInputInvalidError ||
    error instanceof ActivityInputInvalidError ||
    error instanceof ContractInputInvalidError ||
    error instanceof ContractTermInvalidError ||
    error instanceof AdvanceInsufficientOnAccountError ||
    error instanceof TimeEntryCaseRequiredError ||
    error instanceof TimeEntryInputInvalidError ||
    error instanceof TimesheetEmptyError ||
    error instanceof ServiceOrderInputInvalidError ||
    error instanceof ServiceOrderLineError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  if (
    error instanceof InvalidResetTokenError ||
    error instanceof InvalidTotpCodeError ||
    error instanceof InvitationNotAcceptableError ||
    error instanceof InvalidAuditEventError ||
    error instanceof UnknownSettingKeyError ||
    error instanceof InvalidSettingValueError ||
    error instanceof InvalidRegistrationInputError ||
    error instanceof FeatureDependenciesMissingError ||
    error instanceof UnknownFeatureKeyError ||
    error instanceof ManualGrantExpiryRequiredError ||
    error instanceof PlanClosureInvalidError ||
    // PHASE-006 rule violations (422): draft shapes/signs, tracking flags,
    // price-list windows, import files, immutable seeds, category trees.
    error instanceof OpeningBalanceDraftError ||
    error instanceof TrackingFlagsInvalidError ||
    error instanceof PriceListInvalidError ||
    error instanceof ImportFileInvalidError ||
    error instanceof ImportNotPreviewedError ||
    error instanceof OnboardingImportNotPreviewedError ||
    error instanceof OnboardingImportAcknowledgementRequiredError ||
    error instanceof OnboardingImportFileInvalidError ||
    error instanceof OnboardingImportKindUnknownError ||
    error instanceof OnboardingImportMappingConflictError ||
    error instanceof OnboardingImportMappingInvalidError ||
    error instanceof OnboardingImportOptionsMissingError ||
    error instanceof OnboardingImportBudgetInvalidError ||
    error instanceof OnboardingImportPreviewStaleError ||
    error instanceof OnboardingDemoSeedRefusedError ||
    error instanceof OnboardingSandboxProvisioningError ||
    error instanceof SandboxUserQuotaExceededError ||
    error instanceof OnboardingSandboxConsolidationMemberError ||
    error instanceof CategoryCycleError ||
    error instanceof CategoryParentArchivedError ||
    error instanceof SystemCreditTermsImmutableError ||
    error instanceof SystemUomImmutableError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-013 reporting policy rejections (422): params, export block,
  // version mismatch (ERROR_MODEL; ASSERTION_FAILED export block).
  if (
    error instanceof AssertionFailedExportBlockedError ||
    error instanceof ReportParamsInvalidError ||
    error instanceof ContractVersionMismatchError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-014 billing policy rejections (422 per ERROR_MODEL; the phase
  // doc's limit_exceeded / downgrade_blocked / webhook concepts): §6 hard
  // blocks on creation actions, the §8 downgrade gate, manual-payment
  // shape, and webhook signature/replay validation (400).
  if (
    error instanceof LimitExceededError ||
    error instanceof DowngradeBlockedError ||
    error instanceof ManualPaymentNotAllowedError ||
    error instanceof ManualPaymentReasonRequiredError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  if (error instanceof WebhookSignatureInvalidError || error instanceof WebhookReplayError) {
    return HttpStatus.BAD_REQUEST;
  }
  // PHASE-065 (W-269 — T-02): the referral engine's conflict family —
  // the redemption-cap exhaustion (409 — the register's own state) and
  // the append-only ledger guard (the D-07 law's typed refusal).
  if (error instanceof ReferralCodeExhaustedError || error instanceof RewardCreditLedgerReadOnlyError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-065 (W-269 — T-02): the console act's input floor (the
  // max-redemption cap's own shape — a whole number >= 1 or null).
  if (error instanceof InvalidReferralCodeConfigError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-065 (W-270 — T-03): the partner program's conflict family —
  // the taken code (the uq register's own state), the status ladder's
  // illegal move (RETIRED terminal — the 060 portal-account class), and
  // the sealed statement's guard (a FINAL statement never recomputes —
  // CR-29's own typed seal).
  if (
    error instanceof PartnerCodeConflictError ||
    error instanceof PartnerStatusInvalidError ||
    error instanceof StatementFinalizedError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-065 (W-270 — T-03): the partner console's input floors — the
  // code shape, the margin band (0..100, two decimals), and the consent
  // review-pair's service mirror (a non-empty granted-by + the closed
  // scope vocabulary).
  if (
    error instanceof PartnerCodeInvalidError ||
    error instanceof PartnerMarginInvalidError ||
    error instanceof PartnerConsentInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-065 (W-270 — T-03): the partner portal credential plane (401 —
  // the 060 PortalLoginInvalidError class: malformed, unknown, and
  // retired/suspended render the IDENTICAL refusal, no oracle).
  // PHASE-065 (W-271 — T-04): the partner portal SESSION plane (401 —
  // the 060 PortalSessionInvalidError class: missing, malformed,
  // tampered, expired, and post-issuance-suspended render the
  // IDENTICAL refusal on every partner-plane route, no oracle).
  if (
    error instanceof PartnerLoginError ||
    error instanceof PartnerSessionInvalidError
  ) {
    return HttpStatus.UNAUTHORIZED;
  }
  // PHASE-065 (W-271 — T-04, D-10): the partner brand's input floor
  // (422 — the 062 tenant_branding class: the HEX color, the logo
  // reference, and the enabled floor "a color or a logo").
  if (error instanceof PartnerBrandInvalidError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-066 (W-287 — T-02, CR-42): the IFRS related-party register's
  // conflict family — the taken code (the uq register's own state), the
  // STATUS LADDER's illegal move (RETIRED terminal — the D-03 register
  // law), and **THE SoD REFUSAL** (the author of a relation row can
  // never be its approver — the ISLAMIC_FINANCE_SOD_REFUSED register-
  // floor class: the separation-of-duties refusal is a state conflict,
  // zero residue).
  if (
    error instanceof RelatedPartyCodeConflictError ||
    error instanceof RelatedPartyStatusInvalidError ||
    error instanceof RelatedPartySodRefusedError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-066 (W-287 — T-02): the related-party register's honest
  // not-found (A7 parity — unknown and foreign render identically under
  // RLS, no existence oracle).
  if (error instanceof RelatedPartyNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-066 (W-287 — T-02): the related-party authoring floors (422 —
  // the closed taxonomy's two vocabulary guards, the code shape, the
  // 0..100 ≤2dp share band with the OWNERSHIP quantification, and **THE
  // D-05 EVIDENCE LAW** — no relation without its cited source).
  if (
    error instanceof RelatedPartyCodeInvalidError ||
    error instanceof RelatedPartyPartyTypeError ||
    error instanceof RelatedPartyRelationTypeError ||
    error instanceof RelatedPartyShareInvalidError ||
    error instanceof RelatedPartyEvidenceRequiredError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-066 (W-288 — T-03, CR-42): the government-grants register's
  // conflict family — the taken code (the uq register's own state),
  // the STATUS LADDER's illegal move (the FORFEITED/RETIRED terminals
  // never re-enter — the D-03 register law), **THE BR-111
  // FORFEITURE-FLIP REFUSAL** (the flip requires a posted recognition
  // pattern to reverse — zero residue, never a silent status move),
  // and the fully-released schedule's honest refusal (the ladder is
  // complete).
  if (
    error instanceof GrantCodeConflictError ||
    error instanceof GrantStatusInvalidError ||
    error instanceof GrantForfeitureFlipsRecognitionError ||
    error instanceof GrantReleaseCompleteError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-066 (W-288 — T-03): the grants register's honest not-found
  // (A7 parity — unknown and foreign render identically under RLS, no
  // existence oracle).
  if (error instanceof GrantNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-066 (W-288 — T-03): the grants authoring + posting floors
  // (422 — the code shape, the method-election vocabulary, the
  // vesting-span law, the positive-amount floor, the conditions jsonb
  // shape, the generic input floors, **THE D-05 EVIDENCE LAW** — no
  // grant without its cited source, the asset-link requirement + the
  // ASSET-type floor, the base-currency law, and the release seq's own
  // schedule band).
  if (
    error instanceof GrantCodeInvalidError ||
    error instanceof GrantMethodInvalidError ||
    error instanceof GrantVestingInvalidError ||
    error instanceof GrantAmountInvalidError ||
    error instanceof GrantConditionsInvalidError ||
    error instanceof GrantInputInvalidError ||
    error instanceof GrantEvidenceRequiredError ||
    error instanceof GrantAssetLinkRequiredError ||
    error instanceof GrantAssetLinkInvalidError ||
    error instanceof GrantCurrencyUnsupportedError ||
    error instanceof GrantReleaseSeqInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-066 (W-289 — T-04, CR-42): the asset-extensions family's
  // conflict family — **THE HFS STATUS LADDER** (an unclassified asset
  // never remeasures; an already-classified asset never re-classifies;
  // the WITHDRAWN terminal never re-enters — the declassified asset's
  // exit is the disposal act, its recovery the impairment machinery's)
  // + **THE IAS 40.30 RE-ELECTION REFUSAL** (the model election is once
  // per property — the transfer between models is the standard's own
  // extremely-rare presentation change, never a silent flip).
  if (
    error instanceof HfsStatusInvalidError ||
    error instanceof IpModelReelectionError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-066 (W-289 — T-04): the asset-extensions family's honest
  // not-found (A7 parity — unknown and foreign render identically
  // under RLS, no existence oracle).
  if (error instanceof AssetExtensionNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-066 (W-289 — T-04): the asset-extensions family's floors
  // (422 — **THE IFRS 5 CRITERIA CHECKLIST GATE** [the classification
  // refuses unless every criterion of the closed vocabulary is present
  // AND met], the checklist's closed vocabulary + the declassification
  // reason floor, **THE WITHIN-A-YEAR CLOCK**, the FVLCTS amount
  // floors, **THE D-05 EVIDENCE LAW** — no fair value without its cited
  // source, the no-op remeasurement, **THE BR-112 REVERSAL CAP** — the
  // recovery limited to the prior write-down, the IAS 40 model
  // vocabulary, and the FV-model law).
  if (
    error instanceof HfsCriteriaIncompleteError ||
    error instanceof HfsCriteriaInvalidError ||
    error instanceof HfsClockExpiredError ||
    error instanceof HfsAmountInvalidError ||
    error instanceof HfsEvidenceRequiredError ||
    error instanceof HfsRemeasureNoOpError ||
    error instanceof HfsReversalCapExceededError ||
    error instanceof IpModelInvalidError ||
    error instanceof IpFairValueNotAllowedError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-066 (W-290 — T-05, CR-42): the IAS 36 CGU + impairment
  // family's conflict family — **THE D-15 SoD REFUSALS** (the CGU's own
  // author never approves the definition; the worksheet's own author
  // never posts the measurement — the separation of duties is a state
  // conflict with ZERO residue) + the CGU code conflict + the CGU
  // status ladder (the RETIRED terminal never re-enters — the
  // definition change is a new CGU) + the allocation state floors (the
  // DRAFT unit never takes allocations; the HFS asset never joins a
  // CGU; the one-open-window law) + the test workflow's state floors
  // (the exactly-one-target shape law, the CGU-active/non-empty
  // floors, the double-post guard, the no-impairment-to-recover
  // refusal) + **THE BR-109 CAPPED REVERSAL** (the recovery limited
  // to the accumulated-impairment balance — the above-cap recovery
  // refuses typed, never a silent clamp).
  if (
    error instanceof CguCodeConflictError ||
    error instanceof CguStatusInvalidError ||
    error instanceof CguSodRefusedError ||
    error instanceof CguAllocationStateError ||
    error instanceof ImpairmentTestStateError ||
    error instanceof ImpairmentReversalCapExceededError ||
    error instanceof ImpairmentSodRefusedError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-066 (W-290 — T-05): the IAS 36 family's honest not-founds
  // (A7 parity — unknown and foreign render identically under RLS, no
  // existence oracle: the CGU, the allocation window, and the test
  // planes).
  if (
    error instanceof CguNotFoundError ||
    error instanceof CguAllocationNotFoundError ||
    error instanceof ImpairmentTestNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-066 (W-290 — T-05): the IAS 36 family's floors (422 — **THE
  // INDICATOR CHECKLIST GATE** [the closed IAS 36.12 vocabulary's
  // shape + the every-indicator-recorded completeness law], **THE D-05
  // EVIDENCE LAW** at the FVCTS/VIU legs [no rate or measurement
  // without its cited source — the worksheet mode refuses to post
  // without it], the allocation rationale law, the CGU code shape, and
  // the recoverable-amount input floors [at least one leg, the
  // shapes, the discount-rate band, the VIU projection rows]).
  if (
    error instanceof CguCodeInvalidError ||
    error instanceof CguAllocationReasonRequiredError ||
    error instanceof ImpairmentChecklistInvalidError ||
    error instanceof ImpairmentChecklistIncompleteError ||
    error instanceof ImpairmentEvidenceRequiredError ||
    error instanceof ImpairmentAmountInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-066 (W-291 — T-06, CR-42): the goodwill register family's
  // conflict family — **THE READ-ONLY FOLD REFUSAL** (an act carrying
  // the accumulated-impairment figure refuses typed with ZERO writes:
  // the column moves only through the W-290 engine's posted
  // allocation rungs, never a direct edit, never a fabricated opening
  // balance) + the code conflict (the register's own tenant-unique
  // floor) + the status ladder (the DRAFT-only edit; the ACTIVE
  // terminal never re-enters — the D-03 register law) + the
  // allocation state floors (only an ACTIVE row moves between units;
  // only an ACTIVE CGU carries goodwill; the no-op re-allocation; the
  // window-close absence) + the annual-test state floors (the cadence
  // rides an ACTIVE row; the pinned-CGU sweep rides an approved unit).
  if (
    error instanceof GoodwillCodeConflictError ||
    error instanceof GoodwillStatusInvalidError ||
    error instanceof GoodwillAllocationStateError ||
    error instanceof GoodwillAccumulatedReadOnlyError ||
    error instanceof GoodwillAnnualTestStateError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-066 (W-291 — T-06): the goodwill register family's honest
  // not-founds (A7 parity — unknown and foreign render identically
  // under RLS, no existence oracle: the register row and the
  // allocation window planes).
  if (
    error instanceof GoodwillNotFoundError ||
    error instanceof GoodwillAllocationNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-066 (W-291 — T-06): the goodwill register family's floors
  // (422 — the code shape, the gross-amount shape, **THE ALLOCATION
  // RATIONALE LAW** [no membership change without its documented
  // reason — the D-15 movement-history law], and **THE ANNUAL-TEST
  // DUE-DATE FLOOR** [a real calendar date — the tenant's own
  // cadence, never a guessed default]).
  if (
    error instanceof GoodwillCodeInvalidError ||
    error instanceof GoodwillAmountInvalidError ||
    error instanceof GoodwillAllocationReasonRequiredError ||
    error instanceof GoodwillAnnualTestScheduleInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-066 (W-292 — T-07, CR-42): the provisions + contingencies
  // family's conflict family — **THE BR-110 PRESENT-OBLIGATION
  // CHECKLIST GATE** (the recognition act REFUSES typed unless the
  // IAS 37 trio [present obligation / probable outflow / reliable
  // estimate] is complete — zero journals, the row stays DRAFT) + the
  // register's own tenant-unique conflict + the status ladders (both
  // registers) + the movement state floors (movements ride the
  // recognized register; the REVERSAL requires its row) + **THE
  // BALANCE FLOOR** (a movement never drives the folded balance below
  // zero — never an over-draw) + **THE HONEST COMPLETION LAW** at the
  // RELEASED terminal (the folded balance must be EXACTLY zero,
  // never a silent truncation).
  // PHASE-066 (W-293 — T-08, CR-42): the going-concern family's typed
  // set joins the same import (the W-186 law at its seventh ifrs
  // wave): the completion gate's conflict family (409) — **THE
  // INDICATOR-CHECKLIST COMPLETENESS GATE** [every indicator of the
  // closed IAS 1 vocabulary recorded present/absent] + the honest
  // not-found (404, A7 parity) + the floors (422 — the code shape, the
  // conclusion ladder, the checklist shape, **THE D-05 MANAGEMENT-
  // EVALUATION LAW**, **THE D-16 EVIDENCE LAWS** [the typed source
  // vocabulary + the 053 cash-flow-forecast link + the 058
  // risk-register citations, every link validated to exist], the
  // period link) + **THE MATERIAL-UNCERTAINTY DRAFT LAW** at the
  // completion gate (409 — a MATERIAL_UNCERTAINTY conclusion carries
  // its bilingual disclosure draft, 0251's CHECK the final belt).
  // PHASE-066 (W-294 — T-13, CR-42/R-01): the IFRS 9 ECL family's
  // typed set joins the same import (the W-186 law at its NINTH ifrs
  // wave): **THE BR-113 RUN REFUSAL** (422 — a bucket carrying aging
  // exposure without its evidenced rate refuses the post, the REFUSED
  // row on the append-only run ledger, zero journals) + the honest
  // not-founds (404 — the rate + the run planes, A7 parity) + the
  // floors (422 — the closed ar.aging bucket vocabulary [the D-13
  // DATA-SLOT law], the 0..100 six-decimal loss-rate band, **THE D-05
  // EVIDENCE LAW at the rate plane**, the effective-date + as-of
  // floors, the run code shape) + the conflicts (409 — the rate's
  // tenant+bucket+effective uniqueness, the run's tenant+code
  // uniqueness [a run row is a fact once written]) + **THE
  // ZERO-DELTA NO-OP** (422 — the computed allowance equals the
  // standing allowance: the run posts no journal, the honest refusal
  // — the HfsRemeasureNoOpError precedent class).
  if (
    error instanceof ProvisionCodeConflictError ||
    error instanceof ProvisionChecklistIncompleteError ||
    error instanceof ProvisionStatusInvalidError ||
    error instanceof ProvisionMovementStateError ||
    error instanceof ProvisionBalanceInvalidError ||
    error instanceof ProvisionReleaseIncompleteError ||
    error instanceof ContingencyCodeConflictError ||
    error instanceof ContingencyStatusInvalidError ||
    error instanceof GoingConcernCodeConflictError ||
    error instanceof GoingConcernPeriodConflictError ||
    error instanceof GoingConcernStatusInvalidError ||
    error instanceof GoingConcernChecklistIncompleteError ||
    error instanceof GoingConcernDisclosureDraftRequiredError ||
    error instanceof EclRateConflictError ||
    error instanceof EclRunCodeConflictError ||
    // PHASE-067 (W-303 — T-02, CR-43): the IFRS 3 combination family's
    // conflict set (the W-186 same-increment law at the TENTH ifrs
    // wave) — the register's uq (tenant, code) conflict + **THE SoD
    // REFUSAL** (the author of a combination never approves it — the
    // 0265 ifrs.combinations.approve authority's own law: arbitrary
    // allocations distort goodwill; the typed rejection with ZERO
    // residue, the row stays DRAFT) + the status ladder (COMPLETED is
    // the W-304 engine's own flip, RETIRED never re-enters) + the
    // worksheet's state floor (a COMPLETED combination's worksheet is
    // FROZEN — posted facts) + the correction model's shape floor (a
    // REVERSAL references a not-already-reversed ORIGINAL of the same
    // combination).
    error instanceof CombinationCodeConflictError ||
    error instanceof CombinationSodRefusedError ||
    error instanceof CombinationStatusInvalidError ||
    error instanceof PpaAllocationStatusError ||
    error instanceof PpaReversalInvalidError ||
    // PHASE-067 (W-304 — T-03): the combination posting engine's
    // conflict set — **THE IDEMPOTENCE REFUSAL** (a COMPLETED
    // combination never re-posts — the typed refusal naming the
    // standing journal link, the 066 engine idempotence class) + the
    // consolidation-entry preconditions (the 034 machinery's own
    // register shape: the parties share ONE ACTIVE group, the
    // acquisition date sits in an OPEN period).
    error instanceof CombinationAlreadyPostedError ||
    error instanceof CombinationConsolidationStateError ||
    // PHASE-067 (W-305 — T-04): the contingent consideration's conflict
    // set — **THE IFRS 3.32 LAW** (an equity-classified contingent
    // consideration is NEVER remeasured after acquisition — the
    // attempted remeasurement is the typed refusal with ZERO residue)
    // + the honest absent-instrument refusal (a zero acquisition-date
    // fair value carries no instrument to remeasure).
    error instanceof ContingentConsiderationEquityClassError ||
    error instanceof ContingentConsiderationAbsentError ||
    // PHASE-067 (W-306 — T-05): the share-based-payments family's
    // conflict set — the two registers' code conflicts + the honest
    // status ladders (the plan's DRAFT → ACTIVE → RETIRED; the grant's
    // DRAFT → ACTIVE → VESTED/FORFEITED vesting state machine) + the
    // retire-act in-flight floor + **THE FORFEITURE LAW** (the DRAFT
    // arm refuses — nothing posted to reverse) + the schedule-complete
    // refusal + the already-met condition floor + the VESTED flip's
    // completeness floors + **THE IFRS 2.13 LAW** (an equity-settled
    // grant is NEVER remeasured after the grant date — the typed
    // refusal with ZERO residue, the W-305 equity-class shape).
    error instanceof SbpPlanCodeConflictError ||
    error instanceof SbpGrantCodeConflictError ||
    error instanceof SbpPlanStatusInvalidError ||
    error instanceof SbpPlanRetiresInFlightError ||
    error instanceof SbpGrantStatusInvalidError ||
    error instanceof SbpForfeitureFlipsRecognitionError ||
    error instanceof SbpScheduleCompleteError ||
    error instanceof SbpConditionAlreadyMetError ||
    error instanceof SbpVestingIncompleteError ||
    error instanceof SbpEquitySettledRemeasureError ||
    // PHASE-067 (W-307 — T-06): the defined-benefit family's conflict
    // set — the plan register's honest wind-down ladder (DRAFT → ACTIVE
    // → CLOSED → RETIRED; the valuation runs compute only on the ACTIVE
    // register, an ACTIVE plan closes before it retires) + the two
    // registers' code conflicts + **THE ASSUMPTION-REGISTER SEAM** (a
    // run on a plan with no ACTIVE assumption version yet refuses
    // typed — the versioned register's authoring act lands at the
    // W-308 writer, never a guessed rate).
    error instanceof DbPlanCodeConflictError ||
    error instanceof DbRunCodeConflictError ||
    error instanceof DbPlanStatusInvalidError ||
    error instanceof DbPlanAssumptionsMissingError ||
    // PHASE-067 (W-308 — T-07): the actuarial-assumptions family's conflict
    // set — **THE ONE-ACTIVE SUPERSEDE LADDER** (the versioned register's
    // honest refusals: a RETIRED version never re-enters, the supersede
    // act requires DRAFT) + the code conflict (versions are NEW rows) +
    // **THE SUPERSEDE ORDER LAW** (a superseding version carries a
    // strictly later effective_from — the version walk stays time-ordered).
    error instanceof ActuarialAssumptionCodeConflictError ||
    error instanceof ActuarialAssumptionStatusInvalidError ||
    error instanceof ActuarialAssumptionVersionOrderError ||
    // PHASE-067 (W-309 — T-08): the hyperinflation family's conflict set
    // — the two registers' code conflicts (the series + the append-only
    // run ledger's re-runs-are-NEW-rows law) + the index register's
    // honest one-active-per-currency ladder (a RETIRED series never
    // re-enters) + **THE DESIGNATION GATE (D-08/BR-115)** — a
    // restatement run on an entity whose functional-currency economy
    // carries NO verified designation (no ACTIVE index series) is the
    // typed state refusal (the DbPlanAssumptionsMissing class — no
    // journal, no run row, ZERO residue; never a guesswork flag).
    error instanceof HyperinflationIndexCodeConflictError ||
    error instanceof HyperinflationRunCodeConflictError ||
    error instanceof HyperinflationIndexStatusInvalidError ||
    error instanceof HyperinflationNotDesignatedError ||
    // PHASE-067 (W-310 — T-09): the NCI family's conflict set — the
    // ownership register's own status floor (the 034 machinery's
    // membership ladder: only an ACTIVE member formalizes ownership)
    // + **THE PARTIAL-GOODWILL CONSISTENCY GATE (D-07/D-10)** — the
    // acquiree of a COMPLETED PARTIAL-arm combination cannot
    // formalize a drifted NCI (the 066 register's partial goodwill
    // sits at the acquisition-time ownership split; the typed refusal
    // with ZERO residue — no column moves).
    error instanceof NciGroupEntityStatusInvalidError ||
    error instanceof NciGoodwillInconsistentError ||
    // PHASE-067 (W-311 — T-10): the XBRL family's conflict set —
    // the mapping + run registers' code conflicts (the honest uq
    // floors) + **THE ONE-CONCEPT-PER-STATEMENT-LINE LAW** (0264 §1's
    // own uq_xbrl_mappings_tenant_statement_line — the duplicate
    // authoring act refuses typed, never a silent second concept on
    // the same line) + the mapping register's status ladder floor (the
    // DRAFT-only correction · the guarded ACTIVE gate · the RETIRED
    // terminal) + **THE D-09/BR-116 EXPORT LAW** — the export refuses
    // typed with the report's own counts when ANY unmapped/failing
    // fact sits in its scope (ZERO residue — no file, no audit row;
    // never a silent partial export).
    error instanceof XbrlCodeConflictError ||
    error instanceof XbrlMappingLineConflictError ||
    error instanceof XbrlMappingStatusInvalidError ||
    error instanceof XbrlExportBlockedError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-066 (W-292 — T-07): the provisions + contingencies family's
  // honest not-founds (A7 parity — unknown and foreign render
  // identically under RLS: the provision, the movement, and the
  // contingency planes).
  if (
    error instanceof ProvisionNotFoundError ||
    error instanceof ProvisionMovementNotFoundError ||
    error instanceof ContingencyNotFoundError ||
    error instanceof GoingConcernNotFoundError ||
    error instanceof EclRateNotFoundError ||
    error instanceof EclRunNotFoundError ||
    // PHASE-067 (W-303 — T-02, CR-43): the combination family's honest
    // not-founds (A7 parity — the combination + the PPA line planes).
    error instanceof CombinationNotFoundError ||
    error instanceof PpaAllocationNotFoundError ||
    // PHASE-067 (W-306 — T-05): the share-based-payments family's honest
    // not-founds (A7 parity — the plan + the grant + the employee-link
    // planes [the payroll register's own row, the read-only probe]).
    error instanceof SbpPlanNotFoundError ||
    error instanceof SbpGrantNotFoundError ||
    error instanceof SbpEmployeeNotFoundError ||
    // PHASE-067 (W-307 — T-06): the defined-benefit family's honest
    // not-founds (A7 parity — the plan register's own plane).
    error instanceof DbPlanNotFoundError ||
    // PHASE-067 (W-308 — T-07): the actuarial-assumptions family's honest
    // not-founds (A7 parity — the versioned register's own row + the
    // append-only run-history board's own row; foreign/unknown render
    // identically under RLS).
    error instanceof ActuarialAssumptionNotFoundError ||
    error instanceof ActuarialRunNotFoundError ||
    // PHASE-067 (W-309 — T-08): the hyperinflation family's honest
    // not-founds (A7 parity — the index-series register's own row +
    // the entity plane [the 034 machinery's OWN group_entities
    // register, the sanctioned read-only probe] + the append-only
    // run-history board's own row; foreign/unknown render identically
    // under RLS).
    error instanceof HyperinflationIndexNotFoundError ||
    error instanceof HyperinflationEntityNotFoundError ||
    error instanceof HyperinflationRunNotFoundError ||
    // PHASE-067 (W-310 — T-09): the NCI family's honest not-founds
    // (A7 parity — the 034 machinery's OWN group_entities register
    // plane [the ownership register's own row] + the 034 snapshot
    // plane [no COMPLETED run for the group + period means no fold
    // to split — the presentation reads snapshots, never live member
    // books]; foreign/unknown render identically under RLS).
    error instanceof NciGroupEntityNotFoundError ||
    error instanceof NciConsolidationRunNotFoundError ||
    // PHASE-067 (W-311 — T-10): the XBRL family's honest not-founds
    // (A7 parity — the taxonomy mapping register's own row + the
    // fiscal period plane [the tagging run's own anchor, the 0264 §2
    // composite FK party] + the append-only tagged-fact run ledger's
    // own row; foreign/unknown render identically under RLS).
    error instanceof XbrlMappingNotFoundError ||
    error instanceof XbrlPeriodNotFoundError ||
    error instanceof XbrlRunNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-066 (W-292 — T-07): the provisions + contingencies family's
  // floors (422 — the code shapes, **THE CLOSED IAS 37 TAXONOMY**, the
  // measured-amount shape, **THE MEASUREMENT-BASIS LAW**, the
  // checklist shape, **THE D-05 EVIDENCE LAW** at both registers, the
  // kind↔sign law, the D-06 schedule floors, **THE POSSIBLE-OUTFLOW
  // LADDER**, the nature band).
  if (
    error instanceof ProvisionCodeInvalidError ||
    error instanceof ProvisionTypeInvalidError ||
    error instanceof ProvisionAmountInvalidError ||
    error instanceof ProvisionMeasurementBasisRequiredError ||
    error instanceof ProvisionChecklistInvalidError ||
    error instanceof ProvisionEvidenceRequiredError ||
    error instanceof ProvisionMovementKindInvalidError ||
    error instanceof ProvisionScheduleInvalidError ||
    error instanceof ContingencyCodeInvalidError ||
    error instanceof ContingencyOutflowInvalidError ||
    error instanceof ContingencyNatureInvalidError ||
    error instanceof ContingencyEvidenceRequiredError ||
    error instanceof ProvisionWarrantyLinkInvalidError ||
    error instanceof GoingConcernCodeInvalidError ||
    error instanceof GoingConcernConclusionInvalidError ||
    error instanceof GoingConcernChecklistInvalidError ||
    error instanceof GoingConcernEvaluationRequiredError ||
    error instanceof GoingConcernEvidenceInvalidError ||
    error instanceof GoingConcernForecastLinkInvalidError ||
    error instanceof GoingConcernRiskLinkInvalidError ||
    error instanceof GoingConcernPeriodInvalidError ||
    error instanceof EclRateBucketInvalidError ||
    error instanceof EclRateLossRateInvalidError ||
    error instanceof EclRateEvidenceRequiredError ||
    error instanceof EclRateEffectiveInvalidError ||
    error instanceof EclRunCodeInvalidError ||
    error instanceof EclRunAsOfInvalidError ||
    error instanceof EclRunEvidenceMissingError ||
    error instanceof EclRunNoOpError ||
    // PHASE-067 (W-303 — T-02, CR-43): the IFRS 3 combination family's
    // input floors (422) — the header's own (the code shape, the
    // acquirer ≠ acquiree parties law + the group-entity membership,
    // the ISO acquisition date, the nonnegative ≤4dp consideration
    // amounts, **THE IFRS 3.32 CONTINGENT SHAPE** [a nonzero contingent
    // fair value carries its liability/equity class + its evidence],
    // the NCI band with the PARTIAL/FULL goodwill-method election,
    // **THE D-05 EVIDENCE LAW at the acquisition plane** [no combination
    // without its cited agreement]) + the worksheet line's own (the
    // closed ASSET/LIABILITY vocabulary, the nonnegative ≤4dp amounts,
    // **THE D-05 WORKSHEET LAW at the line plane** — no fair value
    // without its cited source, the ecl_rates class verbatim).
    error instanceof CombinationCodeInvalidError ||
    error instanceof CombinationPartiesInvalidError ||
    error instanceof CombinationDateInvalidError ||
    error instanceof CombinationAmountInvalidError ||
    error instanceof CombinationContingentInvalidError ||
    error instanceof CombinationNciInvalidError ||
    error instanceof CombinationEvidenceRequiredError ||
    error instanceof PpaAllocationInvalidError ||
    error instanceof PpaAllocationEvidenceRequiredError ||
    // PHASE-067 (W-304 — T-03): the combination posting engine's floors
    // (422) — **THE BR-114 COMPLETENESS REFUSAL** (the journal balances
    // only against a COMPLETE allocation — no live lines / the fold
    // count mismatch / any live line still REQUIRES_VERIFICATION; zero
    // residue) + the posting act's own input floors (the acquiring CGU
    // the D-07 goodwill landing requires, the goodwill-code shape) +
    // **THE BASE-CURRENCY LAW** (a non-base acquisition currency
    // refuses typed — never a guessed rate, the grants-wave class).
    error instanceof PpaAllocationIncompleteError ||
    error instanceof CombinationPostingInputError ||
    error instanceof CombinationCurrencyUnsupportedError ||
    // PHASE-067 (W-305 — T-04): the contingent consideration's floors
    // (422) — the new fair value's canonical amount shape + the ISO
    // measurement-date shape + **THE D-05 EVIDENCE LAW at the
    // remeasurement plane** (no new fair value without its cited
    // source) + the zero-delta no-op refusal (a zero journal never
    // posts — the EclRunNoOpError class).
    error instanceof ContingentConsiderationAmountInvalidError ||
    error instanceof ContingentConsiderationDateInvalidError ||
    error instanceof ContingentConsiderationEvidenceRequiredError ||
    error instanceof ContingentConsiderationNoOpError ||
    // PHASE-067 (W-306 — T-05): the share-based-payments family's floors
    // (422) — the plan's own (the code shape, the name/description/
    // vesting-months band, the closed settlement vocabulary, the
    // conditions-ladder shape) + the grant's own (the code shape, the
    // ISO grant date, the positive units, the non-negative fair value
    // per unit) + **THE D-05 MODEL-INPUTS LAW at the grant plane** (every
    // valuation input carries its name, its value, and its cited
    // evidence — no fabricated prices ever post) + **THE D-05 EVIDENCE
    // LAW at the remeasurement plane** + the schedule-seq floor + the
    // unknown-condition floor + the cash-settled remeasurement's amount/
    // date shapes + the zero-delta no-op refusal.
    error instanceof SbpPlanCodeInvalidError ||
    error instanceof SbpPlanInputInvalidError ||
    error instanceof SbpSettlementInvalidError ||
    error instanceof SbpVestingConditionsInvalidError ||
    error instanceof SbpGrantCodeInvalidError ||
    error instanceof SbpGrantInputInvalidError ||
    error instanceof SbpModelInputInvalidError ||
    error instanceof SbpGrantEvidenceRequiredError ||
    error instanceof SbpScheduleSeqInvalidError ||
    error instanceof SbpConditionUnknownError ||
    error instanceof SbpRemeasurementAmountInvalidError ||
    error instanceof SbpRemeasurementDateInvalidError ||
    error instanceof SbpRemeasurementEvidenceRequiredError ||
    error instanceof SbpRemeasurementNoOpError ||
    // PHASE-067 (W-307 — T-06): the defined-benefit family's floors
    // (422) — the plan's own (the code shape, the name/description/
    // benefit-formula band, the 3-letter presentation-currency shape)
    // + the valuation run's own (the code shape, the ISO as-of date,
    // the canonical nonnegative service-cost/closing-DBO amounts) +
    // **THE D-05 EVIDENCE LAW at the valuation plane** (no run without
    // its cited actuarial valuation report — the service cost and the
    // closing DBO are the actuary's sourced figures, never fabricated
    // numbers) + **THE SINGLE-CURRENCY LAW** (the G-87 journals post
    // through the engine at the tenant's base — never a guessed rate,
    // the grants-wave class) + the zero-movement no-op refusal (a zero
    // journal never posts).
    error instanceof DbPlanCodeInvalidError ||
    error instanceof DbPlanInputInvalidError ||
    error instanceof DbPlanCurrencyInvalidError ||
    error instanceof DbPlanCurrencyUnsupportedError ||
    error instanceof DbRunCodeInvalidError ||
    error instanceof DbRunInputInvalidError ||
    error instanceof DbRunEvidenceRequiredError ||
    error instanceof DbRunNoOpError ||
    // PHASE-067 (W-308 — T-07): the actuarial-assumptions family's floors
    // (422) — the versioned register's own (the code shape, the canonical
    // rate shapes + the 0262 §2's 0…100 band, the mortality-table citation
    // band, the ISO effective-from date) + **THE D-05 SOURCED-RATE LAW at
    // the assumption plane** (every rate carries its cited source — no
    // fabricated rates, ever) + **THE ±SENSITIVITY DISCLOSURE FLOORS** (the
    // arm vocabulary, the canonical shapes, the symmetric ±pair law, the
    // direction-consistency law) + **THE D-05 EVIDENCE LAW at the
    // sensitivity plane** (the measured DBO under each shift is the
    // actuary's sourced figure).
    error instanceof ActuarialAssumptionCodeInvalidError ||
    error instanceof ActuarialAssumptionInputInvalidError ||
    error instanceof ActuarialAssumptionEvidenceRequiredError ||
    error instanceof ActuarialSensitivityInputInvalidError ||
    error instanceof ActuarialSensitivityEvidenceRequiredError ||
    // PHASE-067 (W-309 — T-08): the hyperinflation family's floors (422)
    // — the index-series register's own (the code shape, the name/basis
    // band, the 3-letter currency shape, the observations map's own
    // law [≥2 strictly time-ordered ISO observations each a positive
    // canonical index level]) + **THE D-08 DESIGNATION LAW at the
    // register plane** (no series without its cited official designation
    // of the hyperinflationary economy — IAS 29's own precondition, no
    // tenant flagged by guesswork) + **THE D-05 SOURCE LAW at the
    // register plane** (no observations without their cited
    // official-statistics source) + the run's own (the code shape, the
    // ISO as-of date) + **THE D-05 EVIDENCE LAW at the run plane** (the
    // cited restatement analysis) + **THE BOUNDED-RUN LAW** (every
    // monetary line's transaction date AND the reporting date within
    // the consumed series' observed band — never an extrapolated index
    // value) + **THE SINGLE-CURRENCY LAW** (the designated series is
    // the base currency's own — never a guessed rate) + the
    // zero-gain/loss no-op refusal (a zero journal never posts).
    error instanceof HyperinflationIndexCodeInvalidError ||
    error instanceof HyperinflationIndexInputInvalidError ||
    error instanceof HyperinflationIndexDesignationEvidenceRequiredError ||
    error instanceof HyperinflationIndexSourceEvidenceRequiredError ||
    error instanceof HyperinflationIndexCurrencyUnsupportedError ||
    error instanceof HyperinflationRunCodeInvalidError ||
    error instanceof HyperinflationRunInputInvalidError ||
    error instanceof HyperinflationRunEvidenceRequiredError ||
    error instanceof HyperinflationRunNotBoundedError ||
    error instanceof HyperinflationRunNoOpError ||
    // PHASE-067 (W-310 — T-09): the NCI family's floors (422) — the
    // ownership formalization act's own (the canonical percentage
    // shape + the strictly-between-0-and-100 band [a 0% NCI is no
    // formalization at all — the honest NULL is the register's own
    // state; a 100% NCI is not a group member] + the ISO
    // formalization date) + **THE D-05 OWNERSHIP EVIDENCE LAW** (no
    // formalized NCI without its cited ownership evidence — the
    // shareholders'/register agreement, never a percentage by
    // guesswork) + **THE DR-006 COMPLEMENT LAW** (the NCI is the
    // register's own ownership's exact complement — the register
    // formalizes the presentation, it never re-states the ownership
    // fact) + the revoke act's honest no-op (nothing formalized to
    // revoke — the NULL state is the honest posture, never a
    // fabricated zero).
    error instanceof NciOwnershipInputInvalidError ||
    error instanceof NciOwnershipEvidenceRequiredError ||
    error instanceof NciOwnershipComplementError ||
    error instanceof NciOwnershipNotFormalizedError ||
    // PHASE-067 (W-311 — T-10): the XBRL family's floors (422) — the
    // register code shape (the ^[A-Z0-9._-]{2,40}$ house shape) + the
    // authoring input floors (the closed XBRL statement set · the
    // line key band · the taxonomy/concept shapes · the bilingual label
    // bands — the 0264 §1 columns' own service floors) + the statement
    // engine's own params refusal at the tagging run (the zod seam's
    // typed verdict).
    error instanceof XbrlCodeInvalidError ||
    error instanceof XbrlMappingInputInvalidError ||
    error instanceof XbrlRunParamsInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-020 (the sync plane; MASTER-PLAN §1.6 — codes double as the
  // push rejection registry, these are the request-level spellings): the
  // feed-group 404-equivalent (no existence leak across device classes),
  // the device/registry not-founds + revocation/suspension gates, the
  // credential-exchange 401, the v2 contract gate 422, the per-device
  // rate limiter 429, and the malformed-envelope 400s.
  if (
    error instanceof SyncEntityNotPulledError ||
    error instanceof DeviceNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof SyncDeviceRevokedError ||
    error instanceof DeviceRevokedError ||
    error instanceof SyncTenantSuspendedError
  ) {
    return HttpStatus.FORBIDDEN;
  }
  if (error instanceof DeviceRefreshInvalidError) {
    return HttpStatus.UNAUTHORIZED;
  }
  // PHASE-039 (L1-11): the agency callback's token IS the credential — an
  // invalid/suspended/revoked one is a 401-shaped rejection (the device
  // refresh-token pattern; shape-uniform, no oracle).
  if (error instanceof AgencyTokenInvalidError) {
    return HttpStatus.UNAUTHORIZED;
  }
  if (error instanceof SyncContractUnsupportedError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  if (error instanceof SyncRateLimitedError) {
    return HttpStatus.TOO_MANY_REQUESTS;
  }
  // PHASE-059 (W-157 — T-05, D-05): the quota engine's typed statuses —
  // the ceiling refusal is 429 (the resource-limit class: the monthly
  // axes carry the window-reset Retry-After; the lifetime axes' verdict
  // is the honest upgrade-or-clean-up, never a fabricated reset), the
  // config floors 422, the row not-found 404 (A7 parity).
  if (error instanceof QuotaExceededError) {
    return HttpStatus.TOO_MANY_REQUESTS;
  }
  if (error instanceof QuotaConfigInvalidError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  if (error instanceof QuotaRowNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-059 (W-159 — T-07, D-07): the jobs console's typed statuses —
  // the unknown queue/job are the honest 404s (A7 parity), the retry
  // state guard is the 409 contract class (the act is only ever legal
  // on a FAILED row — never a silent zero-effect command).
  if (error instanceof JobQueueNotFoundError || error instanceof JobNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof JobRetryInvalidError) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof SyncCommandInvalidError ||
    error instanceof DeviceAttestationUnavailableError ||
    error instanceof DeviceAttestationFailedError
  ) {
    return HttpStatus.BAD_REQUEST;
  }
  // PHASE-036 custom fields (ADR-0019): 404 not-founds (A7 parity — unknown
  // == foreign ids, never an existence disclosure), 409 natural-key
  // conflicts (the uq tenant/entity/key + tenant/key laws), and the VALUE
  // guard's typed 400 failure packs (wrong type, regex/min/max violations,
  // unknown picklist options, unknown field keys, writes against ARCHIVED
  // definitions — acceptance 3; zero partial writes). The definition/
  // policy family (entity registry, BR-058 namespace, config shape,
  // BR-059 native protection) falls through to the 422 default by design.
  if (
    error instanceof CustomFieldNotFoundError ||
    error instanceof PicklistNotFoundError ||
    error instanceof PicklistOptionNotFoundError ||
    error instanceof FormLayoutNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof CustomFieldKeyTakenError || error instanceof PicklistKeyTakenError) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof CustomFieldUnknownKeyError ||
    error instanceof CustomFieldArchivedError ||
    error instanceof CustomFieldValueInvalidError ||
    error instanceof CustomFieldRequiredError
  ) {
    return HttpStatus.BAD_REQUEST;
  }
  // PHASE-050 (W-25, dated 2026-11-23): the quality module's statuses —
  // registered in the SAME increment that ships the routes (the
  // PHASE-045 T-03 lesson: never the 422 fall-through drift for a
  // not-found). The 404s: the specification + inspection + NCR
  // not-founds (A7 parity — unknown == foreign, never an existence
  // disclosure). The 409s: the NCR lifecycle ladder's conflicts (the
  // single-use disposition stamp, the CLOSED register, the duplicate
  // parameter natural key). The policy class — BR-102's own
  // NCR_DISPOSITION_REQUIRED closure gate, the G-62 band/on-hand
  // floors, BR-103's CAPA_ACTIONS_PENDING/CAPA_EFFECTIVENESS_REQUIRED
  // closure gates (W-26), the G-63 floors, the input vocabulary — falls
  // through to the 422 default exactly as the family law documents it.
  if (
    error instanceof QualitySpecificationNotFoundError ||
    error instanceof QualityInspectionNotFoundError ||
    error instanceof NcrRecordNotFoundError ||
    error instanceof CapaRecordNotFoundError ||
    error instanceof CalibrationRecordNotFoundError ||
    error instanceof QualityInstrumentNotFoundError ||
    // PHASE-050 (W-27 — T-10 + T-11): the supplier-score recompute
    // target + the certificate reads' not-founds (A7 parity).
    error instanceof SupplierQualityPartnerNotFoundError ||
    error instanceof CoaDocumentNotFoundError ||
    // PHASE-050 (W-28 — T-12 + T-13 + T-14): the hold + complaint +
    // recall registers' not-founds (A7 parity).
    error instanceof BatchQualityHoldNotFoundError ||
    error instanceof ComplaintNotFoundError ||
    error instanceof RecallRecordNotFoundError ||
    // PHASE-050 (W-30 — T-16, dated 2026-11-23): the management review +
    // hazard register reads' not-founds (A7 parity — unknown == foreign).
    error instanceof ManagementReviewNotFoundError ||
    error instanceof HazardRegisterNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof QualitySpecificationDuplicateError ||
    error instanceof NcrStateError ||
    error instanceof CapaStateError ||
    error instanceof CapaCostAlreadyRecordedError ||
    // PHASE-050 (W-28 — T-13): INV-035's own blocking refusal surfaces
    // as the 409 conflict — the caller's document keeps its state, ZERO
    // residue (the gate fires inside planIssue BEFORE any slice is
    // valued or applied); the one-active-per-batch law and the register
    // ladders' conflicts ride the same status.
    error instanceof BatchQualityHoldError ||
    error instanceof BatchHoldAlreadyActiveError ||
    error instanceof BatchQualityHoldStateError ||
    error instanceof ComplaintStateError ||
    error instanceof RecallStateError ||
    // PHASE-050 (W-30 — T-16, dated 2026-11-23): the hazard register's
    // natural-key conflict (the (tenant, name) unique, refused at the
    // service floor) and the register's own state law (a retired row is
    // frozen evidence). The HACCP CCP floor
    // (HAZARD_CCP_LIMIT_REQUIRED) is the policy class — it falls through
    // to the 422 default exactly as the family law documents it.
    error instanceof HazardRegisterDuplicateError ||
    error instanceof HazardRegisterStateError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-051 (W-34 — T-05 + T-06, dated 2026-11-25): the trade LC
  // plane's statuses — registered in the SAME increment that ships the
  // routes (the PHASE-045 T-03 lesson: never the 422 fall-through drift
  // for a not-found). The 404s: the LC register's not-found (A7 parity
  // — unknown == foreign, never an existence disclosure). The 409s:
  // the lifecycle ladder's conflicts (the single-use CAS stamps, the
  // terminal register, the duplicate lc_no natural key) + G-64's own
  // margin-shape conflicts (the margined cancellation refused — the
  // deposit's exit is the retirement pair; the margin-free retirement
  // refused — the reversal has nothing to reverse) + the bank-account
  // currency/status floor (the treasury discipline's trade face) + the
  // checklist monotone law's refusals + the checklist natural key. The
  // policy class — the typed-change law's missing shapes
  // (LC_AMENDMENT_INVALID), the input vocabulary (TRADE_INPUT_INVALID),
  // the sweep thresholds' zod refusal (LC_SWEEP_THRESHOLDS_INVALID) —
  // falls through to the 422 default exactly as the family law
  // documents it.
  if (error instanceof LcRecordNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof LcDuplicateError ||
    error instanceof LcStateError ||
    error instanceof LcMarginShapeError ||
    error instanceof LcBankAccountInvalidError ||
    error instanceof LcChecklistStateError ||
    error instanceof LcDocumentDuplicateError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-051 (W-35 — T-07 + T-08, dated 2026-11-25): the trade
  // collections + incoterms planes' statuses — registered in the SAME
  // increment that ships the routes (the PHASE-045 T-03 lesson: never
  // the 422 fall-through drift for a not-found). The 404s: the
  // collections register's and the incoterms registry's not-founds
  // (A7 parity — unknown == foreign, never an existence disclosure).
  // The 409s: the collections lifecycle ladder's conflicts (the
  // single-use CAS stamps, the terms gate, the stamp law's OPEN-only
  // exit, the terminals) + the two natural keys (the (tenant,
  // collection_no) and (tenant, code) uqs, refused at the service
  // floor) + the registry-state floors (the retired code's selection
  // refusal — the bank-account precedent's own class; the code-rewrite
  // refusal — the frozen-evidence register's own class). The policy
  // class — the usance floor (COLLECTION_USANCE_INVALID), the
  // settlement pair's shape (COLLECTION_SETTLEMENT_INVALID), the
  // registry write's shapes (INCOTERM_INVALID), BR-106's mandate
  // itself (ORDER_INCOTERM_REQUIRED — the order lacks a required
  // field under a policy) and the input vocabulary
  // (TRADE_INPUT_INVALID) — falls through to the 422 default exactly
  // as the family law documents it.
  if (
    error instanceof CollectionRecordNotFoundError ||
    error instanceof IncotermRecordNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-051 (W-36 — T-09 + T-13, dated 2026-11-25): the trade
  // transport + tracking planes' statuses — registered in the SAME
  // increment that ships the routes (the PHASE-045 T-03 lesson). The
  // 404s: the B/L register's, the packing lists' and the event's
  // declaration-link not-founds (A7 parity). The 409s: the two natural
  // keys ((tenant, bl_no) and (tenant, pl_no), refused at the service
  // floor). The policy class — the transport documents' input shapes
  // (TRANSPORT_INPUT_INVALID: the multimodal vocabulary, the pack
  // lines' physical law) and the tracking event's floor
  // (TRACKING_EVENT_INVALID: the milestone vocabulary — D-14's
  // unknown-event refusal — and the event shapes) — falls through to
  // the 422 default exactly as the family law documents it.
  if (
    error instanceof BlRecordNotFoundError ||
    error instanceof PackingListRecordNotFoundError ||
    error instanceof DeclarationLinkNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof CollectionDuplicateError ||
    error instanceof CollectionStateError ||
    error instanceof IncotermDuplicateError ||
    error instanceof IncotermInactiveError ||
    error instanceof IncotermCodeFrozenError ||
    error instanceof BlDuplicateError ||
    error instanceof PackingListDuplicateError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-051 (W-37 — T-10, dated 2026-11-25): the trade customs plane's
  // statuses — registered in the SAME increment that ships the routes
  // (the PHASE-045 T-03 lesson). The 404s: the declaration register's
  // and the HS registry's not-founds (A7 parity). The 409s: the ladder's
  // conflicts (the stamp law's raced/terminal moves, the empty-lines
  // floor, the import-receipt law, the exactly-once completion) + the
  // two natural keys ((tenant, declaration_no) and (tenant, hs_code))
  // + the exactly-once landed-cost duplicate (the 0125 unique index's
  // caller-side face) + INV-036's completeness refusals
  // (DECLARATION_REQUIRED/DECLARATION_INCOMPLETE — the allocation's own
  // floor, D-07's wordings). The policy class — the line shapes
  // (DECLARATION_LINE_INVALID: the fold's verdicts, the HS pattern), the
  // tie's exactness laws (DECLARATION_LINE_TIE_INVALID), the
  // fail-closed purpose mapping (CUSTOMS_PURPOSE_NOT_MAPPED), the
  // registry write floors (HS_CODE_INVALID) — falls through to the 422
  // default exactly as the family law documents it.
  if (
    error instanceof DeclarationRecordNotFoundError ||
    error instanceof HsCodeRecordNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof DeclarationDuplicateError ||
    error instanceof DeclarationStateError ||
    error instanceof DeclarationLandedCostDuplicateError ||
    error instanceof DeclarationRequiredError ||
    error instanceof DeclarationIncompleteError ||
    error instanceof HsCodeDuplicateError ||
    error instanceof HsCodeFrozenError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-051 (W-38 — T-11 + T-12, dated 2026-11-25): the trade
  // bonded/drawback plane's statuses — registered in the SAME
  // increment that ships the routes (the PHASE-045 T-03 lesson). The
  // 404s: the two registers' not-founds (A7 parity). The 409s: the
  // registers' ladder conflicts (the stamp law's raced/terminal moves,
  // the exactly-once replay refusal) + the two natural keys ((tenant,
  // move_no) and (tenant, claim_no)) + **G-66's own structural face —
  // THE SHARED GATE'S TYPED REFUSAL (BONDED_STOCK_SUSPENDED — the
  // duty-suspended stock blocked from customer issue; the conflict is
  // the position's own state, resolved by the release)** + BR-107's
  // release-shape laws + BR-108's export-evidence gate. The policy
  // class — the line shapes (BONDED_LINE_INVALID) — falls through to
  // the 422 default exactly as the family law documents it.
  if (
    error instanceof BondedMoveRecordNotFoundError ||
    error instanceof DrawbackClaimRecordNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof BondedMoveDuplicateError ||
    error instanceof BondedMoveStateError ||
    error instanceof BondedStockSuspendedError ||
    error instanceof BondedReleaseShapeError ||
    error instanceof DrawbackClaimDuplicateError ||
    error instanceof DrawbackClaimStateError ||
    error instanceof DrawbackEvidenceRequiredError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-052 (W-47 — T-06, dated 2026-11-27): the workflow plane's
  // statuses — registered in the SAME increment that ships the module's
  // FIRST routes (the PHASE-045 T-03 lesson: never the 422 fall-through
  // drift). The 404s: the step-instance lookup floor (A7 parity —
  // identical shape for unknown-vs-foreign ids, no existence
  // disclosure). The 403s: the deep-link ACTOR MISMATCH (the link's
  // bound user vs the session's own — an authorization refusal, never
  // an input shape). The 409s: the D-09 family's own state conflicts
  // — the CAS single-use replay (WORKFLOW_STEP_ALREADY_ACTED — the
  // acted_at stamp is the ledger), the claim's own deadline
  // (WORKFLOW_TOKEN_EXPIRED — the link's lifecycle state, the
  // BudgetStateError family; the identity plane's merged-class
  // InvalidResetTokenError 422 is the single-class precedent, not the
  // split-class one), the ladder's illegal moves
  // (WORKFLOW_STEP_STATE), INV-037's terminal immutability
  // (WORKFLOW_INSTANCE_IMMUTABLE), G-67's self-approval block
  // (WORKFLOW_SELF_APPROVAL_BLOCKED — the BudgetSelfApprovalError
  // precedent verbatim), and the delegation circularity. The policy
  // class — the input/condition/assignee families
  // (WORKFLOW_INPUT_INVALID · WORKFLOW_CONDITION_INVALID ·
  // WORKFLOW_ASSIGNEE_UNRESOLVABLE) — falls through to the 422 default
  // exactly as the family law documents it.
  if (error instanceof WorkflowStepInstanceNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof WorkflowTokenActorMismatchError) {
    return HttpStatus.FORBIDDEN;
  }
  if (
    error instanceof WorkflowStepAlreadyActedError ||
    error instanceof WorkflowTokenExpiredError ||
    error instanceof WorkflowStepStateError ||
    error instanceof WorkflowInstanceImmutableError ||
    error instanceof WorkflowSelfApprovalBlockedError ||
    error instanceof WorkflowDelegationCircularError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-056 (W-100 — T-05, D-09): the payment-links' not-found family —
  // 404 with A7 parity (an unknown token, a malformed token and a foreign
  // link render identically — no existence oracle on the public plane).
  if (
    error instanceof PaymentLinkNotFoundError ||
    error instanceof PaymentLinkTokenInvalidError ||
    error instanceof PaymentLinkInvoiceNotFoundError ||
    error instanceof PaymentWebhookUnresolvedError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-056 (W-102 — T-07): the refund lifecycle floor — only a PAID
  // link refunds (the 409 conflict family — the ladder's own state
  // machine, the cancel/deliver twin's own class).
  if (error instanceof PaymentRefundStateInvalidError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-056 (W-100 — T-05, D-09): the payment-links' lifecycle conflicts
  // — 409 (the standing live-link floor + the state-invalid ladder
  // refusals: a lapsed link reads EXPIRED at runtime, a paid link is the
  // provider event's own record).
  if (
    error instanceof PaymentLinkAlreadyIssuedError ||
    error instanceof PaymentLinkStateInvalidError
  ) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-057 (W-126 — T-11): the report-share resolution refusal — 404
  // with A7 parity (unknown, malformed, revoked and expired render
  // IDENTICALLY — no existence oracle on the public resolve plane).
  if (error instanceof ShareNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-057 (W-127 — T-12): the saved views' typed family — the not-found
  // (404: unknown == private-of-another, no existence oracle) + the
  // ownership floor (403) + the duplicate-name conflict (409).
  if (error instanceof ViewNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof ViewNotOwnedError) {
    return HttpStatus.FORBIDDEN;
  }
  if (error instanceof ViewNameExistsError) {
    return HttpStatus.CONFLICT;
  }
  // PHASE-058 (W-136 — T-04): the SCIM 2.0 plane's typed statuses — the
  // credential plane (401: the missing presentation + the generic
  // invalid — no existence disclosure at the bearer plane), the refused
  // floors (403: revoked · expired · the suspended/sandbox tenant — the
  // 055 api-keys class), the resource plane (404: A7 parity — unknown ==
  // foreign), the userName/externalId conflict (409 — RFC 7644 §3.5.1's
  // own class). The RFC 7644 §3.12 floors (the schema violation · the
  // unsupported patch path · the group without a configured role rule)
  // render 400 — the RFC's own invalidValue class; the provisioning
  // never guesses, never silently defaults.
  if (error instanceof ScimTokenRequiredError || error instanceof ScimTokenInvalidError) {
    return HttpStatus.UNAUTHORIZED;
  }
  if (
    error instanceof ScimTokenRevokedError ||
    error instanceof ScimTokenExpiredError ||
    error instanceof ScimTenantRefusedError
  ) {
    return HttpStatus.FORBIDDEN;
  }
  if (error instanceof ScimUserNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof ScimUserAlreadyExistsError) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof ScimSchemaInvalidError ||
    error instanceof ScimPatchUnsupportedError ||
    error instanceof ScimGroupRuleUnknownError
  ) {
    return HttpStatus.BAD_REQUEST;
  }
  // PHASE-058 (W-137 — T-05): the LDAP bridge's typed statuses — the
  // ladder's refusal (409 — the conflict with the connector's state),
  // the one-active-per-tenant conflict (409 — the incumbent's own
  // number rides the typed refusal), the not-found (404: A7 parity —
  // unknown == foreign), and THE CONNECTION REFUSAL (502 — the remote
  // directory is unreachable: the acceptance #3 law's actionable-error
  // carrier; the remaining profile validation floors fall to the 422
  // default — the platform's validation class).
  if (
    error instanceof LdapStatusTransitionError ||
    error instanceof LdapActiveConflictError
  ) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof LdapConfigNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof LdapConnectionFailedError) {
    return HttpStatus.BAD_GATEWAY;
  }
  // PHASE-058 (W-138 — T-06, D-07): the passkey plane's typed statuses —
  // the failed factor (401 — the same class as an invalid TOTP code: the
  // MFA gate's uniform refusal, never an oracle), the not-found (404:
  // A7 parity — the self plane's own row), the nickname + challenge
  // state floors (422 — the validation class; the challenge refusal
  // names the SAME 422 so "absent, expired, or used" stays one shape).
  if (
    error instanceof PasskeyAssertionInvalidError ||
    error instanceof PasskeyAttestationInvalidError ||
    error instanceof PasskeyCounterRegressionError
  ) {
    return HttpStatus.UNAUTHORIZED;
  }
  if (error instanceof PasskeyNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof PasskeyNicknameRequiredError ||
    error instanceof PasskeyChallengeInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-058 (W-140 — T-08, D-11): the DSR register's typed statuses —
  // the not-founds (404: A7 parity — the register's own row + the
  // subject resolution: unknown == foreign, one shape, no oracle), the
  // ladder + verification + legal-hold + export-state conflicts (409 —
  // the register's state: the transition refuses, the unverified
  // fulfillment refuses, the held subject's erase refuses INV-042's
  // supremacy, the export deliverable conflicts with the request's own
  // state), and the validation floors (422 — the subject/request-type
  // axes, the SLA window, the reason/detail requirements: the honest
  // clock + evidence floors).
  if (
    error instanceof DsrNotFoundError ||
    error instanceof DsrSubjectNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof DsrStatusTransitionError ||
    error instanceof DsrIdentityNotVerifiedError ||
    error instanceof DsrLegalHoldError ||
    error instanceof DsrExportNotAvailableError
  ) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof DsrSubjectTypeInvalidError ||
    error instanceof DsrRequestTypeInvalidError ||
    error instanceof DsrSlaInvalidError ||
    error instanceof DsrReasonRequiredError ||
    error instanceof DsrRectificationDetailRequiredError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-058 (W-141 — T-09, D-12): the consent register's typed
  // statuses — the not-founds (404: A7 parity — the register's own row
  // + the grant's contact floor), the suppression refusal (409 — the
  // send conflicts with the register's withdrawn state: the ADDITIVE
  // law's own refusal carrier, never a silent drop), and the validation
  // floors (422 — the purpose shape, the channel axis, the GDPR
  // demonstrability evidence requirement).
  if (
    error instanceof ConsentNotFoundError ||
    error instanceof ConsentContactNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof ConsentWithdrawnError) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof ConsentPurposeInvalidError ||
    error instanceof ConsentChannelInvalidError ||
    error instanceof ConsentEvidenceRequiredError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-058 (W-142 — T-10, D-13): the retention register's typed
  // statuses — the not-found (404: A7 parity), the legal-hold block
  // (409 — INV-042's supremacy: the held policy's execution refuses
  // typed, the block recorded), the one-policy-per-class conflict (409
  // — the incumbent's own number rides the refusal), and the
  // validation floors (422 — the closed class catalog, the period, the
  // INV-042 action pin (the journal-bearing classes' PURGE refusal),
  // the reason requirement).
  if (error instanceof RetentionPolicyNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof RetentionLegalHoldError ||
    error instanceof RetentionPolicyExistsError
  ) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof RetentionClassInvalidError ||
    error instanceof RetentionActionInvalidError ||
    error instanceof RetentionPeriodInvalidError ||
    error instanceof RetentionReasonRequiredError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-058 (W-143 — T-11, D-14/D-15): the audit/risk/fraud family's
  // typed statuses — the not-founds (404: A7 parity across all three
  // registers), the ladder refusals (409 — the program/finding ladders,
  // the risk status ladder, the case ladder: the readable explanation is
  // the acceptance #6/#7 family's own carrier), and the validation
  // floors (422 — the depth-ladder parent resolution, the kind ↔ fields
  // shape, the severity axes, the period pair, the params' closed
  // shape, the cron, the disposition floors).
  if (
    error instanceof AuditRecordNotFoundError ||
    error instanceof RiskEntryNotFoundError ||
    error instanceof FraudRuleNotFoundError ||
    error instanceof FraudCaseNotFoundError ||
    error instanceof SodRuleNotFoundError ||
    error instanceof SodRoleNotFoundError ||
    error instanceof SodAssignmentNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof AuditProgramStatusError ||
    error instanceof AuditFindingStatusError ||
    error instanceof RiskStatusTransitionError ||
    error instanceof FraudCaseTransitionError ||
    error instanceof FraudDispositionRequiredError ||
    error instanceof SodConflictError ||
    error instanceof SodRuleExistsError
  ) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof AuditKindInvalidError ||
    error instanceof AuditParentInvalidError ||
    error instanceof AuditFieldsShapeError ||
    error instanceof AuditSeverityInvalidError ||
    error instanceof AuditPeriodInvalidError ||
    error instanceof RiskAxesInvalidError ||
    error instanceof RiskCategoryInvalidError ||
    error instanceof RiskCycleInvalidError ||
    error instanceof RiskTreatmentInvalidError ||
    error instanceof FraudRuleKindInvalidError ||
    error instanceof FraudRuleTargetInvalidError ||
    error instanceof FraudRuleParamsInvalidError ||
    error instanceof FraudRuleCronInvalidError ||
    error instanceof FraudRuleSeverityInvalidError ||
    error instanceof FraudDispositionInvalidError ||
    error instanceof SodPairInvalidError ||
    error instanceof SodRoleShapeInvalidError ||
    error instanceof SodSeverityInvalidError ||
    error instanceof SodExceptionInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-058 (W-145 — T-13, D-17): the e-signature register's typed
  // statuses — the not-found (404: A7 parity), the drift block + the
  // expiry refusal + the ladder refusals (409 — the visible
  // invalidation and the honest terminal are the register's own
  // carriers), and the validation floors (422 — the hash anchor shape,
  // the doc axis, the signer XOR floor).
  if (
    error instanceof SignatureRequestNotFoundError ||
    error instanceof SignatureSignerNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof SignatureHashDriftError ||
    error instanceof SignatureExpiredError ||
    error instanceof SignatureStatusTransitionError
  ) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof SignatureHashInvalidError ||
    error instanceof SignatureDocTypeInvalidError ||
    error instanceof SignatureSignerAxisError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-058 (W-146 — T-13b, D-18): the v3.1 registers' typed statuses
  // — the not-founds (404: A7 parity), the outside-matrix rejection at
  // signature time + the ladder refusals (409 — the acceptance #8
  // law's carrier), and the validation floors (422 — the shapes, the
  // windows, the delegation's floors, the due/recurrence closed shape,
  // the penalty pair, the amendment text).
  if (
    error instanceof AuthorityRuleNotFoundError ||
    error instanceof ResolutionNotFoundError ||
    error instanceof ObligationNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (
    error instanceof AuthorityOutsideMatrixError ||
    error instanceof ResolutionStatusTransitionError ||
    error instanceof ObligationStatusTransitionError
  ) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof AuthorityShapeInvalidError ||
    error instanceof AuthorityWindowInvalidError ||
    error instanceof AuthorityCeilingInvalidError ||
    error instanceof AuthorityDelegationInvalidError ||
    error instanceof ResolutionDatesInvalidError ||
    error instanceof ResolutionAmendmentRequiredError ||
    error instanceof ObligationFamilyInvalidError ||
    error instanceof ObligationDueRuleInvalidError ||
    error instanceof ObligationPenaltyInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-060 (W-186 — THE SAME-SESSION REPAIR, disclosed in this wave's
  // commit message): the targets (W-178) + rebates (W-179) + agreements
  // (W-180) + rules (W-181) + channels (W-182) + drop-ship (W-184) +
  // pipeline (W-175) + campaigns (W-177) + forecasting (W-185) families
  // shipped their routes WITHOUT this registry's rows — every typed
  // refusal fell through to the 422 default (the PHASE-045 T-03 drift
  // class, the W-47 lesson's own shape). Self-caught at the portal
  // wave's gates pass; the A7 parity itself was never broken (the
  // identical shape held for unknown-vs-foreign on every family) — the
  // STATUS was the defect. Registered here in the SAME increment as the
  // portal family's own rows, per the W-47 law: never the 422
  // fall-through drift for a shipping module's first routes.
  //
  // The 404s (A7 parity): the register lookups.
  if (
    error instanceof TerritoryNotFoundError ||
    error instanceof SalesTargetNotFoundError ||
    error instanceof RebateAgreementNotFoundError ||
    error instanceof RebateAccrualNotFoundError ||
    error instanceof PriceAgreementNotFoundError ||
    error instanceof PriceRuleNotFoundError ||
    error instanceof SalesChannelNotFoundError ||
    error instanceof DropShipNotFoundError ||
    error instanceof PipelineStageNotFoundError ||
    error instanceof OpportunityNotFoundError ||
    error instanceof CampaignNotFoundError ||
    error instanceof ForecastSnapshotNotFoundError ||
    error instanceof CreditScoreNotFoundError ||
    error instanceof LoyaltyProgramNotFoundError ||
    error instanceof LoyaltyAccountNotFoundError ||
    error instanceof GiftCardNotFoundError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  // The 409s (the ladder + overlap + one-row-per-period laws): the
  // state-conflict family.
  if (
    error instanceof TerritoryAssignmentOverlapError ||
    error instanceof RebateAgreementStateError ||
    error instanceof RebateAccrualStateError ||
    error instanceof PriceAgreementStateError ||
    error instanceof PriceRuleStateError ||
    error instanceof SalesChannelStateError ||
    error instanceof DropShipStateError ||
    error instanceof PipelineStageLawError ||
    error instanceof OpportunityClosedError ||
    error instanceof OpportunityStageMoveError ||
    error instanceof CampaignMemberError ||
    error instanceof ForecastPeriodAlreadySnapshottedError ||
    error instanceof LoyaltyAccountExistsError ||
    error instanceof LoyaltyAccountSuspendedError ||
    error instanceof GiftCardCodeExistsError ||
    error instanceof GiftCardNotActiveError ||
    error instanceof GiftCardVoidFloorError
  ) {
    return HttpStatus.CONFLICT;
  }
  // The 422s (the validation floors — explicit per the W-47 law, never
  // the silent fall-through for a shipping family).
  if (
    error instanceof TerritoryInputInvalidError ||
    error instanceof TerritoryAssignmentError ||
    error instanceof SalesTargetInvalidError ||
    error instanceof RebateAgreementInvalidError ||
    error instanceof RebateSettlementInvalidError ||
    error instanceof PriceAgreementInvalidError ||
    error instanceof PriceRuleInvalidError ||
    error instanceof SalesChannelInvalidError ||
    error instanceof DropShipInvalidError ||
    error instanceof PipelineStageInputInvalidError ||
    error instanceof OpportunityInputInvalidError ||
    error instanceof CampaignInputInvalidError ||
    error instanceof CrmForecastInputInvalidError ||
    error instanceof CreditScoreInputInvalidError ||
    error instanceof LoyaltyProgramInvalidError ||
    error instanceof LoyaltyEarnInvalidError ||
    error instanceof LoyaltyRedeemInsufficientError ||
    error instanceof GiftCardInvalidError ||
    error instanceof GiftCardInsufficientBalanceError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-061 (W-199 — T-07, D-07 — the 055 api-keys family's statuses
  // adapted): the credential plane (401 — the required + the GENERIC
  // invalid, never an existence oracle; A7 parity), the register floors
  // (403 — the revoked/expired/scope refusals; frozen evidence), the A7
  // register + payload-ref resolutions (404 — the token, the terminal,
  // the customer, the barcode all render identically for unknown vs
  // foreign), the rotation pair law (409 — a non-ACTIVE token never
  // rotates), the per-token numeric window (429 + the window-reset
  // Retry-After via retryAfterOf), and the validation floors (422).
  if (error instanceof PosTokenRequiredError || error instanceof PosTokenInvalidError) {
    return HttpStatus.UNAUTHORIZED;
  }
  if (
    error instanceof PosTokenRevokedError ||
    error instanceof PosTokenExpiredError ||
    error instanceof PosTokenScopeRequiredError
  ) {
    return HttpStatus.FORBIDDEN;
  }
  if (
    error instanceof PosTokenNotFoundError ||
    error instanceof PosExternalTerminalUnknownError ||
    error instanceof PosExternalCustomerUnknownError ||
    error instanceof PosExternalBarcodeUnknownError
  ) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof PosTokenRotationPairError) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof PosTokenRateLimitedError) {
    return HttpStatus.TOO_MANY_REQUESTS;
  }
  if (
    error instanceof PosTokenNameRequiredError ||
    error instanceof PosTokenScopesRequiredError ||
    error instanceof PosTokenScopeUnknownError ||
    error instanceof PosExternalOrderInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-061 (W-201 — T-10, D-12): the scale parse's typed statuses —
  // the corrupt-read floor (422: the matched-prefix code failed the
  // GTIN-13 checksum) + the unresolvable item code (404: A7 parity —
  // the barcodes probe and the sku fallback both missed).
  if (error instanceof PosScaleCheckDigitError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  if (error instanceof PosScaleItemUnknownError) {
    return HttpStatus.NOT_FOUND;
  }
  // PHASE-061 (W-202 — T-11/T-12, D-11): the hardware profile register's
  // typed statuses — the A7 not-found (404) + the active-collision
  // (409) + the validation floors (422).
  if (error instanceof PosHardwareProfileNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof PosHardwareProfileActiveExistsError) {
    return HttpStatus.CONFLICT;
  }
  if (error instanceof PosHardwareProfileInvalidError) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  // PHASE-060 (W-186 — T-13, D-14): the customer portal's typed
  // statuses — the credential plane (401: the login + the session render
  // the SHAPE-UNIFORM refusal — unknown, malformed, suspended, tampered
  // and expired all identical, no oracle; the SCIM bearer class), the
  // register plane (404: A7 parity), the status ladder (409), and the
  // validation floors (422 — the honeypot trip rides the dispute's own
  // 422, the per-account limiter throws the identity plane's own 429).
  if (error instanceof PortalLoginInvalidError || error instanceof PortalSessionInvalidError) {
    return HttpStatus.UNAUTHORIZED;
  }
  if (error instanceof PortalAccountNotFoundError) {
    return HttpStatus.NOT_FOUND;
  }
  if (error instanceof PortalAccountStateError) {
    return HttpStatus.CONFLICT;
  }
  if (
    error instanceof PortalAccountInvalidError ||
    error instanceof PortalDisputeInvalidError
  ) {
    return HttpStatus.UNPROCESSABLE_ENTITY;
  }
  return HttpStatus.UNPROCESSABLE_ENTITY;
}

function fromDomain(error: DomainError): ErrorBody {
  return {
    code: error.code,
    message: error.message,
    details: error.details,
    retryable: false,
  };
}

function retryAfterOf(error: DomainError): number | undefined {
  if (error instanceof RateLimitedError) {
    return error.retryAfterSeconds;
  }
  if (error instanceof AccountLockedError) {
    return error.retryAfterSeconds; // header only — body stays uniform (§5.2)
  }
  // PHASE-055 (W-85 — T-05, D-10): the per-key rate-limit floor — the
  // window-reset semantics (the seconds to the CURRENT bucket's end, never
  // below 1 — the RATE_LIMITED precedent's own arithmetic, computed at
  // the limiter).
  if (error instanceof ApiKeyRateLimitedError) {
    return error.retryAfterSeconds;
  }
  // PHASE-061 (W-199 — T-07): the external-POS token plane's per-token
  // numeric window — the same window-reset semantics (computed at the
  // in-memory limiter, ceiled, never below 1).
  if (error instanceof PosTokenRateLimitedError) {
    return error.retryAfterSeconds;
  }
  // PHASE-059 (W-157 — T-05, D-05): the quota ceiling's window-reset
  // semantics (the monthly axes carry the seconds to the window's end —
  // computed at the seam, ceiled, never below 1; the lifetime axes carry
  // 0 = NO header, the honest upgrade-or-clean-up verdict).
  if (error instanceof QuotaExceededError) {
    const retryAfter = (error.details as { retryAfterSeconds?: number } | undefined)
      ?.retryAfterSeconds;
    return retryAfter !== undefined && retryAfter > 0 ? retryAfter : undefined;
  }
  return undefined;
}
