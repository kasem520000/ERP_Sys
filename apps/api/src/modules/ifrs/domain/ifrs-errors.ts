/**
 * PHASE-066 (W-287 — T-02, CR-42, L2-01/IAS 24) — the IFRS family's
 * typed errors (the module error law: every failure a typed DomainError,
 * never a string — the growth-errors + localization-errors precedents
 * verbatim). The related-party graph's own named refusals, the work
 * order's deliverable set:
 *
 * - the closed taxonomy's two vocabulary guards (party_type ×
 *   related_type — 0249's CHECK constraints mirrored at the service
 *   BEFORE the insert: the typed refusal at the seam, the constraint as
 *   the final floor, the TelemetryEventKeyError class);
 * - the input floors (the code shape, the share band, the OWNERSHIP
 *   quantification);
 * - **THE D-05 REQUIRES_VERIFICATION LAW** — no relation without its
 *   cited source: the authoring act refuses typed when the evidence
 *   citation is absent/blank (the migration's own letter — «no relation
 *   without its cited source»; the no-fabricated-rates CLI's own class,
 *   the phase doc §7's own mitigation for the highest-risk family);
 * - **THE SoD REFUSAL** — the author of a relation row cannot be its
 *   approver (the ISLAMIC_FINANCE_SOD_REFUSED precedent's register
 *   floor: creator ≠ approver, ZERO residue — the row stays DRAFT; the
 *   work order's own law, the phase doc §6.2's typed rejection);
 * - the register's honest floors (the not-found — A7 parity: unknown
 *   and foreign render identically under RLS; the status ladder — a
 *   RETIRED row never re-enters, the D-03 register law).
 *
 * Later 066 waves (grants W-288, HFS/IP W-289, impairment W-290, …)
 * extend this family file with their own typed errors AT their writer
 * waves — never here pre-built. The W-289 asset-extensions set (IFRS 5
 * + IAS 40) is appended at the file's tail in its own dated section.
 */
import { DomainError } from "@erp/domain-core";

/**
 * The authoring input floor (the closed taxonomy's party_type guard —
 * 0249's CHECK mirrored at the service BEFORE the insert: the typed
 * refusal at the seam, the constraint as the final floor; 422).
 */
export class RelatedPartyPartyTypeError extends DomainError {
  constructor(partyType: string) {
    super(
      "RELATED_PARTY_PARTY_TYPE_INVALID",
      `The party type '${partyType}' is not a member of the closed IAS 24 vocabulary (PARTNER · EMPLOYEE · GROUP_ENTITY — the party is a partner, an employee, or a group entity) / نوع الطرف ليس من التصنيف المعتمد: شريك أو موظف أو كيان مجموعة`,
      { partyType },
    );
  }
}

/**
 * The authoring input floor (the closed taxonomy's related_type guard —
 * the relation's own nature: ownership, control, key-management
 * personnel, or family; 0249's CHECK mirrored at the service; 422).
 */
export class RelatedPartyRelationTypeError extends DomainError {
  constructor(relatedType: string) {
    super(
      "RELATED_PARTY_RELATION_TYPE_INVALID",
      `The relation type '${relatedType}' is not a member of the closed IAS 24 vocabulary (OWNERSHIP · CONTROL · KMP · FAMILY — the standard's own four relation natures) / نوع العلاقة ليس من التصنيف المعتمد: ملكية أو سيطرة أو إدارة عليا أو قرابة`,
      { relatedType },
    );
  }
}

/**
 * The register code's shape floor (0249's varchar(40) + the
 * uq_related_party_relations_tenant_code conflict guard; the
 * PartnerCodeInvalidError/PartnerCodeConflictError pair class; 422/409).
 */
export class RelatedPartyCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "RELATED_PARTY_CODE_INVALID",
      `The relation code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز العلاقة لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The create act's explicit code is already taken on the tenant's own
 * register (the uq floor — the honest conflict, never a silent
 * overwrite; 409). */
export class RelatedPartyCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "RELATED_PARTY_CODE_CONFLICT",
      `A related-party relation already exists with the code '${code}' / توجد علاقة أطراف ذات صلة بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/**
 * The ownership share band (0249's CHECK mirrored at the service: the
 * share must be a decimal 0..100 with at most two decimals — a missed
 * band, a >2dp scale, or a non-numeric shape refuses typed, never a
 * guessed default; the PartnerMarginInvalidError class; 422).
 */
export class RelatedPartyShareInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "RELATED_PARTY_SHARE_INVALID",
      `The ownership share percent is invalid: ${detail} (the band is 0..100 with at most two decimals; an OWNERSHIP relation carries its quantified interest) / نسبة الملكية غير صالحة: النطاق من ٠ إلى ١٠٠ بمنزلتين عشريتين على الأكثر`,
      { detail },
    );
  }
}

/**
 * **THE D-05 REQUIRES_VERIFICATION REFUSAL** — the relation requires
 * its source evidence: the authoring act refuses typed when the
 * evidence citation is absent or blank (no relation without its cited
 * source — the master plan's D-05 law at the IAS 24 plane; the
 * no-fabricated-rates CLI's own class; ZERO writes; 422).
 */
export class RelatedPartyEvidenceRequiredError extends DomainError {
  constructor(code: string) {
    super(
      "RELATED_PARTY_EVIDENCE_REQUIRED",
      `The related-party relation '${code}' requires its source evidence — no relation without its cited source (the REQUIRES_VERIFICATION law: cite the register, the contract, or the disclosure that documents the relation) / تتطلب علاقة الأطراف ذات الصلة دليلًا مصدريًا موثقًا — لا علاقة بلا دليل`,
      { code },
    );
  }
}

/**
 * **THE SoD REFUSAL** (the work order's own law: the author of a
 * relation row cannot be its approver — the
 * ISLAMIC_FINANCE_SOD_REFUSED precedent's register floor): the
 * DRAFT → ACTIVE approval act is refused for the relation's OWN AUTHOR
 * with ZERO residue (no status move — the row stays DRAFT; a different
 * approver holding ifrs.related-parties.manage must approve it; 409).
 */
export class RelatedPartySodRefusedError extends DomainError {
  constructor(details: { relationId: string; createdBy: string; actorId: string }) {
    super(
      "RELATED_PARTY_SOD_REFUSED",
      `Related-party relation approval refused (separation of duties): relation ${details.relationId} was authored by ${details.createdBy} — the author never approves what they authored (a different approver must activate the relation) / رفض اعتماد علاقة الأطراف ذات الصلة (فصل المهام): المُعِدّ لا يعتمد ما أعدّه`,
      details,
    );
  }
}

/**
 * The register's status ladder guard (DRAFT → ACTIVE → RETIRED; RETIRED
 * is terminal — a retired relation never re-enters the ladder, the D-03
 * register law: the terminals are UPDATEs, never deletes; every illegal
 * move refuses typed, never a silent no-op; the PartnerStatusInvalidError
 * class; 409).
 */
export class RelatedPartyStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "RELATED_PARTY_STATUS_INVALID",
      `A ${from} related-party relation cannot move to ${to} (the ladder: DRAFT → ACTIVE → RETIRED; a retired relation never re-enters — corrections are new relations, never edits of the terminal) / لا يمكن لعلاقة بحالة ${from} الانتقال إلى ${to}: التقاعد نهائي والتصحيح علاقة جديدة`,
      { from, to },
    );
  }
}

/**
 * The relation id does not resolve on the tenant's own register (A7
 * parity: unknown and foreign render identically under RLS — no
 * existence oracle; 404).
 */
export class RelatedPartyNotFoundError extends DomainError {
  constructor(relationId: string) {
    super(
      "RELATED_PARTY_NOT_FOUND",
      `No related-party relation resolves for '${relationId}' / لا توجد علاقة أطراف ذات صلة بهذا المعرف`,
      { relationId },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-066 (W-288 — T-03, CR-42, L2-02/IAS 20) — THE GOVERNMENT-GRANT
// FAMILY's typed refusals (the work order's deliverable set; the same
// module error law — every failure a typed DomainError, never a
// string). The named refusals:
//
// - the register floors (the code shape, the code conflict, the amount
//   floor, the conditions jsonb shape);
// - **THE D-05 REQUIRES_VERIFICATION LAW** — no grant without its cited
//   source evidence: the typed refusal, zero writes (the grant never
//   lands DRAFT unaudited — the RelatedPartyEvidenceRequiredError class
//   at the IAS 20 plane);
// - the per-grant recognition-method election's vocabulary + the
//   vesting-span law (DEFERRED_INCOME carries its span; the
//   DEDUCTION_FROM_ASSET election has NO ladder to vest over);
// - the DEDUCTION_FROM_ASSET asset link (the netting at the asset's
//   own carrying account — required, and an ACTIVE postable ASSET-type
//   leaf, never a liability/revenue/group guess);
// - the base-currency law at the posting acts (the register's own
//   currency is the tenant's base — the FX-plane grant amortization is
//   the 067/068 territory, disclosed);
// - the release ladder's honest refusals (the seq floor, the
//   fully-released schedule);
// - **THE BR-111 FORFEITURE FLIP** — the forfeiture REVERSES the posted
//   pattern: the flip on a grant with NO posted recognition (a DRAFT
//   row, or the impossible recognition-journal-missing anomaly) is the
//   typed refusal — never a silent status move (the forfeiture act
//   ALWAYS posts the reversal through the engine when it fires green);
// - the status ladder (DRAFT → ACTIVE → FORFEITED/RETIRED — the
//   terminals are UPDATEs, never deletes; a terminal never re-enters,
//   the D-03 register law);
// - the honest not-found (A7 parity).
// ---------------------------------------------------------------------------

/**
 * The grant register's code shape floor (0249's varchar(40) + the
 * uq_government_grants_tenant_code conflict guard; the
 * RelatedPartyCodeInvalidError class; 422).
 */
export class GrantCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "GRANT_CODE_INVALID",
      `The grant code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز المنحة لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The create act's explicit code is already taken on the tenant's own
 * register (the uq floor — the honest conflict, never a silent
 * overwrite; 409). */
export class GrantCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "GRANT_CODE_CONFLICT",
      `A government grant already exists with the code '${code}' / توجد منحة حكومية بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/**
 * THE PER-GRANT RECOGNITION-METHOD ELECTION floor (IAS 20 — the grant
 * is recognized as deferred income released over the vesting schedule,
 * or nets against the related asset's carrying value at recognition;
 * 0249's CHECK mirrored at the service BEFORE the insert; 422). Also
 * the act-context floor: the DEDUCTION_FROM_ASSET election has NO
 * deferred-income ladder (the release act's typed refusal).
 */
export class GrantMethodInvalidError extends DomainError {
  constructor(method: string, detail: string) {
    super(
      "GRANT_METHOD_INVALID",
      `The recognition method '${method}' is invalid: ${detail} (the per-grant election is DEFERRED_INCOME — the grant as the deferred-income liability released over the vesting schedule — or DEDUCTION_FROM_ASSET — the grant nets against the related asset's carrying value) / أسلوب الاعتراف غير صالح: الإيراد المؤجل أو الخصم من قيمة الأصل`,
      { method, detail },
    );
  }
}

/**
 * THE VESTING-SPAN LAW (the per-grant election's own shape): a
 * DEFERRED_INCOME grant carries its vesting span (the release ladder
 * needs the number of months — 1…600, 0249's CHECK mirrored at the
 * service); a DEDUCTION_FROM_ASSET grant carries NO span (the election
 * nets at recognition — there is no ladder to vest over, never a
 * silently-ignored field; 422).
 */
export class GrantVestingInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GRANT_VESTING_INVALID",
      `The grant's vesting span is invalid: ${detail} (a DEFERRED_INCOME grant carries vestingMonths 1…600; a DEDUCTION_FROM_ASSET grant carries none — the netting is immediate at recognition) / مدة الاستحقاق غير صالحة: إلزامية للإيراد المؤجل وممنوعة للخصم من الأصل`,
      { detail },
    );
  }
}

/**
 * The grant amount's floor (a real instrument carries a real amount —
 * money at most 4dp, strictly positive: a zero grant has no posting leg
 * to stand on; the islamicFinanceAmountsFloor class; 422).
 */
export class GrantAmountInvalidError extends DomainError {
  constructor(amount: string) {
    super(
      "GRANT_AMOUNT_INVALID",
      `The grant amount '${amount}' must be a positive decimal with at most four decimals (a grant carries a real amount — the recognition journal needs a leg to stand on) / مبلغ المنحة يجب أن يكون رقمًا عشريًا موجبًا بأربع منازل عشرية على الأكثر`,
      { amount },
    );
  }
}

/**
 * The conditions jsonb shape floor (the met/unmet tracking rows: an
 * items array of {code, description, met} — the condition_status ladder
 * + the forfeiture_risk flag's own inputs; a malformed shape refuses
 * typed, never a silent best-effort parse; 422).
 */
export class GrantConditionsInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GRANT_CONDITIONS_INVALID",
      `The grant's conditions tracking is invalid: ${detail} (the shape is {items: [{code, description, met}]} — every condition a met/unmet flag) / تتبع شروط المنحة غير صالح: كل شرط بعلم تحقق`,
      { detail },
    );
  }
}

/**
 * The register's generic input floors (the grantor's name 1…200 · the
 * description 1…2000 · the 3-letter ISO-4217 currency code · the real
 * ISO calendar dates — the islamicFinanceStartDateFloor class; 422).
 */
export class GrantInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GRANT_INPUT_INVALID",
      `The government grant's input is invalid: ${detail} / مدخل المنحة الحكومية غير صالح`,
      { detail },
    );
  }
}

/**
 * **THE D-05 REQUIRES_VERIFICATION REFUSAL** — the grant requires its
 * source evidence: the authoring act refuses typed when the citation is
 * absent or blank (no fabricated grant terms — the grantor's own
 * letters, amounts, and conditions carry a documented citation; the
 * RelatedPartyEvidenceRequiredError class at the IAS 20 plane; ZERO
 * writes; 422).
 */
export class GrantEvidenceRequiredError extends DomainError {
  constructor(code: string) {
    super(
      "GRANT_EVIDENCE_REQUIRED",
      `The government grant '${code}' requires its source evidence — no grant without its cited source (the REQUIRES_VERIFICATION law: cite the grant letter, the program register, or the agreement that documents the terms) / تتطلب المنحة الحكومية دليلًا مصدريًا موثقًا — لا منحة بلا دليل`,
      { code },
    );
  }
}

/**
 * THE ASSET-LINK REQUIREMENT (the DEDUCTION_FROM_ASSET election's own
 * law): the netting posts against the RELATED ASSET's carrying account,
 * so the recognize act requires the link (the assetAccountId input);
 * absent is the typed refusal — never a guessed default account (422).
 */
export class GrantAssetLinkRequiredError extends DomainError {
  constructor(grantCode: string) {
    super(
      "GRANT_ASSET_LINK_REQUIRED",
      `The DEDUCTION_FROM_ASSET grant '${grantCode}' requires its asset link — the netting posts against the related asset's own carrying account (pass assetAccountId at the recognize act) / تتطلب منحة الخصم من الأصل ربطًا بحساب الأصل المرتبط`,
      { grantCode },
    );
  }
}

/**
 * THE ASSET-LINK FLOOR: the linked account must be a REAL, ACTIVE,
 * postable ASSET-type leaf — the netting reduces an asset's carrying
 * basis, so a liability/revenue/group account at the link is the typed
 * refusal (the islamicFinanceAccountsFloor class; 422).
 */
export class GrantAssetLinkInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GRANT_ASSET_LINK_INVALID",
      `The grant's asset link is invalid: ${detail} (the linked account must be an ACTIVE, postable, ASSET-type leaf — the netting reduces the asset's carrying basis) / حساب الأصل المرتبط غير صالح: يجب أن يكون أصلًا نشطًا قابلًا للترحيل`,
      { detail },
    );
  }
}

/**
 * THE BASE-CURRENCY LAW at the posting acts: the register's own
 * currency must be the tenant's base currency — the grant journals post
 * through the engine at the base (the FX-plane grant amortization is
 * the 067/068 territory, disclosed; never a guessed rate — the D-05
 * law; 422).
 */
export class GrantCurrencyUnsupportedError extends DomainError {
  constructor(grantCurrency: string, baseCurrency: string) {
    super(
      "GRANT_CURRENCY_UNSUPPORTED",
      `The grant's currency '${grantCurrency}' is not the tenant's base currency '${baseCurrency}' — the grant journals post through the engine at the base (the FX-plane grant amortization is a later phase's own act, never a guessed rate) / عملة المنحة ليست العملة الأساسية للمستأجر — الترحيل بالعملة الأساسية فقط`,
      { grantCurrency, baseCurrency },
    );
  }
}

/**
 * The release row's own floor (the manual schedule step's seq input):
 * an integer within the schedule's own 1…N span — a seq outside the
 * vesting schedule has no row to release (422).
 */
export class GrantReleaseSeqInvalidError extends DomainError {
  constructor(seq: number, scheduleLength: number) {
    super(
      "GRANT_RELEASE_SEQ_INVALID",
      `The release seq ${String(seq)} is not a row of the vesting schedule (the schedule spans 1…${String(scheduleLength)} monthly rows) / رقم التحرير خارج جدول الاستحقاق`,
      { seq, scheduleLength },
    );
  }
}

/**
 * The fully-released schedule's honest refusal: every vesting row has
 * posted its release — there is no next pending row to release (the
 * ladder is complete; the recognition is fully consumed; 409).
 */
export class GrantReleaseCompleteError extends DomainError {
  constructor(grantCode: string) {
    super(
      "GRANT_RELEASE_COMPLETE",
      `The grant '${grantCode}' is fully released — every vesting row has posted its release (the deferred-income ladder is complete; the recognition fully consumed) / اكتمل تحرير المنحة على كامل جدول الاستحقاق`,
      { grantCode },
    );
  }
}

/**
 * **THE BR-111 FORFEITURE-FLIP REFUSAL** — the forfeiture REVERSES the
 * posted pattern, so the flip requires one: a grant with NO posted
 * recognition (a DRAFT row, never recognized) or an ACTIVE grant whose
 * recognition journal is missing (the impossible anomaly — the
 * recognize act posts + flips in ONE transaction) refuses typed with
 * ZERO residue — the forfeiture act never fires silently (when it fires
 * green it ALWAYS posts the reversal through the engine; 409).
 */
export class GrantForfeitureFlipsRecognitionError extends DomainError {
  constructor(details: { grantId: string; status: string }) {
    super(
      "GRANT_FORFEITURE_FLIPS_RECOGNITION",
      `The forfeiture flip refuses: grant ${details.grantId} (status ${details.status}) carries no posted recognition pattern to reverse — recognize the grant first (the forfeiture act reverses the POSTED pattern through the engine, never a silent status move) / رفض قلب المصادرة: لا يوجد نمط اعتراف مرحّل لعكسه — اعترف بالمنحة أولًا`,
      details,
    );
  }
}

/**
 * The register's status ladder guard (DRAFT → ACTIVE → FORFEITED /
 * RETIRED; the terminals are UPDATEs, never deletes — a terminal never
 * re-enters, the D-03 register law; every illegal move refuses typed,
 * never a silent no-op; the RelatedPartyStatusInvalidError class; 409).
 */
export class GrantStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "GRANT_STATUS_INVALID",
      `A ${from} government grant cannot move to ${to} (the ladder: DRAFT → ACTIVE → FORFEITED | RETIRED; the terminals never re-enter — the recognized grant's undo is the forfeiture reversal, never a silent retire) / لا يمكن لمنحة بحالة ${from} الانتقال إلى ${to}: الحالات النهائية لا رجعة فيها`,
      { from, to },
    );
  }
}

/**
 * The grant id does not resolve on the tenant's own register (A7
 * parity: unknown and foreign render identically under RLS — no
 * existence oracle; 404).
 */
export class GrantNotFoundError extends DomainError {
  constructor(grantId: string) {
    super(
      "GRANT_NOT_FOUND",
      `No government grant resolves for '${grantId}' / لا توجد منحة حكومية بهذا المعرف`,
      { grantId },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-066 (W-289 — T-04, CR-42, L2-03/IFRS 5 + L2-04/IAS 40) — THE
// ASSET-EXTENSIONS FAMILY's typed refusals (the held-for-sale + the
// investment-property surfaces over the 0250 §4 additive column family;
// the same module error law — every failure a typed DomainError, never a
// string). The named refusals:
//
// - **THE IFRS 5 CRITERIA CHECKLIST GATE** — the classification act
//   REFUSES typed unless the standard's own criteria checklist is
//   complete (every criterion present AND met — the D-05/BR discipline
//   at the IFRS 5 plane: the framework is the standard's own, the
//   assertion the tenant's);
// - the checklist's own shape floor (the closed IFRS 5 vocabulary —
//   unknown codes refuse typed, never a silent best-effort parse);
// - the HFS status ladder (NULL → HELD_FOR_SALE → WITHDRAWN; the
//   WITHDRAWN terminal never re-classifies — corrections are the
//   disposal/impairment families' own acts, never a silent re-entry);
// - **THE WITHIN-A-YEAR CLOCK** (IFRS 5.8's own law): a remeasurement
//   or reversal act on a classification older than one year refuses
//   typed — the criteria must be re-affirmed (the declassification +
//   a fresh classification) or the asset declassified;
// - the FVLCTS floors (the positive fair value, the non-negative costs
//   to sell — the lower-of measurement's own inputs);
// - the no-op remeasurement refusal (a remeasurement that moves
//   nothing posts nothing — the revaluation's own precedent class);
// - **THE BR-112 REVERSAL CAP** — the reversal is LIMITED TO THE PRIOR
//   WRITE-DOWN (the net contra-asset balance): an above-cap recovery
//   REFUSES typed, never a silent clamp;
// - the IAS 40 model-election vocabulary (fair_value/cost — 0250's
//   CHECK mirrored at the seam) + **THE RE-ELECTION REFUSAL** (a
//   second election on an already-elected property refuses typed — the
//   IAS 40.30 model transfer is the standard's own "extremely rare"
//   act, never a silent flip);
// - **THE FV-MODEL LAW** — the fair-value update rides the 026
//   revaluation machinery on a fair_value-model property ONLY (a
//   cost-model property's carrying is the depreciation machinery's
//   own; a non-IP asset is never the election surface);
// - the honest not-found (A7 parity at the ifrs asset plane).
// ---------------------------------------------------------------------------

/**
 * **THE IFRS 5 CRITERIA CHECKLIST GATE** — the classification act
 * refuses typed unless the standard's own criteria checklist is
 * COMPLETE (every criterion of the closed vocabulary present AND met
 * — sale-active + within-a-year, IFRS 5.7–5.8's own criteria; ZERO
 * writes; 422).
 */
export class HfsCriteriaIncompleteError extends DomainError {
  constructor(details: { assetCode: string; missing: string[]; unmet: string[] }) {
    super(
      "HFS_CRITERIA_INCOMPLETE",
      `The held-for-sale classification of asset ${details.assetCode} refuses: the IFRS 5 criteria checklist is incomplete (missing: [${details.missing.join(", ") || "none"}] · unmet: [${details.unmet.join(", ") || "none"}]) — every criterion of the closed vocabulary must be present AND met before the asset enters held-for-sale (IFRS 5.7–5.8: sale-active + within-a-year) / ترفض تصنيفة الاحتفظ للبيع: قائمة معايير IFRS 5 غير مكتملة`,
      details,
    );
  }
}

/**
 * The checklist's own shape floor (the closed IFRS 5 vocabulary: an
 * items array of {code, met} — unknown codes or a malformed shape
 * refuse typed, never a silent best-effort parse; 422).
 */
export class HfsCriteriaInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "HFS_CRITERIA_INVALID",
      `The held-for-sale criteria checklist is invalid: ${detail} (the shape is {items: [{code, met}]} over the closed IFRS 5 vocabulary — AVAILABLE_IMMEDIATELY · COMMITTED_TO_SELL · ACTIVE_BUYER_SEARCH · MARKETED_REASONABLY · EXPECTED_WITHIN_ONE_YEAR · UNLIKELY_PLAN_CHANGE) / قائمة معايير الاحتفظ للبيع غير صالحة`,
      { detail },
    );
  }
}

/**
 * The HFS status ladder guard (NULL → HELD_FOR_SALE → WITHDRAWN; the
 * WITHDRAWN terminal never re-classifies — the declassified asset's exit
 * is the disposal family's own act, its recovery the W-290 impairment
 * family's, never a silent re-entry; every illegal move refuses typed,
 * never a silent no-op; 409).
 */
export class HfsStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "HFS_STATUS_INVALID",
      `A ${from} asset cannot move to ${to} (the IFRS 5 ladder: unclassified → HELD_FOR_SALE → WITHDRAWN; the declassified asset returns to held-and-used — its exit is the disposal act, its recovery the impairment machinery's, never a silent re-classification) / لا يمكن لأصل بحالة ${from} الانتقال إلى ${to}`,
      { from, to },
    );
  }
}

/**
 * **THE WITHIN-A-YEAR CLOCK** (IFRS 5.8's own law): the remeasurement
 * and reversal acts refuse typed on a classification stamp older than
 * one year — the sale must complete within a year of classification, so
 * a stale clock requires the criteria re-affirmation (declassify + a
 * fresh classification) or the declassification alone; never a silent
 * rollover (422).
 */
export class HfsClockExpiredError extends DomainError {
  constructor(details: { assetCode: string; classifiedAt: string; actDate: string }) {
    super(
      "HFS_CLOCK_EXPIRED",
      `The held-for-sale clock on asset ${details.assetCode} expired: classified ${details.classifiedAt}, the act dated ${details.actDate} — IFRS 5.8 requires the sale within one year of classification (re-affirm the criteria via declassification + a fresh classification, or declassify back to held-and-used) / انقضت سنة التصنيف للبيع: يجب تأكيد المعايير أو سحب التصنيف`,
      details,
    );
  }
}

/**
 * The FVLCTS measurement's own input floors (the fair value a positive
 * decimal ≤4dp, the costs to sell non-negative — the lower-of
 * measurement's own inputs; 422).
 */
export class HfsAmountInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "HFS_AMOUNT_INVALID",
      `The held-for-sale measurement input is invalid: ${detail} (the fair value is a positive decimal with at most four decimals; the costs to sell are non-negative; fair value − costs to sell must not go below zero) / مدخل قياس الاحتفظ للبيع غير صالح`,
      { detail },
    );
  }
}

/**
 * **THE D-05 REQUIRES_VERIFICATION REFUSAL** at the IFRS 5 plane: the
 * fair-value-less-costs-to-sell measurement is a tenant-entered
 * estimate — the remeasurement and reversal acts refuse typed when the
 * source-evidence citation is absent or blank (cite the valuation, the
 * offer, or the broker's letter that documents the fair value; ZERO
 * writes; 422).
 */
export class HfsEvidenceRequiredError extends DomainError {
  constructor(assetCode: string) {
    super(
      "HFS_EVIDENCE_REQUIRED",
      `The held-for-sale measurement of asset ${assetCode} requires its source evidence — no fair value without its cited source (the REQUIRES_VERIFICATION law: cite the valuation, the offer, or the broker's letter that documents the fair value) / يتطلب قياس الاحتفظ للبيع دليلًا مصدريًا موثقًا — لا قيمة عادلة بلا دليل`,
      { assetCode },
    );
  }
}

/**
 * The no-op remeasurement refusal (a remeasurement that moves nothing
 * posts nothing — the lower-of law holds with no journal to post; the
 * revaluation's own RevaluationNotPostableError precedent class; 422).
 */
export class HfsRemeasureNoOpError extends DomainError {
  constructor(details: { assetCode: string; carrying: string; fvlcts: string }) {
    super(
      "HFS_REMEASURE_NO_OP",
      `The remeasurement of asset ${details.assetCode} moves nothing: the fair-value-less-costs-to-sell ${details.fvlcts} equals the carrying amount ${details.carrying} (the lower-of law holds with no write-down to post — the recovery direction rides the reverse act, and a no-op act posts no journal) / إعادة القياس لا تحرك شيئًا: لا قيد بلا فرق`,
      details,
    );
  }
}

/**
 * **THE BR-112 REVERSAL CAP** — the recovery is LIMITED TO THE PRIOR
 * WRITE-DOWN (the net contra-asset balance: Σ write-downs − Σ
 * reversals): an above-cap recovery REFUSES typed, never a silent
 * clamp (the declassification + the impairment machinery own the
 * beyond-cap recovery; 422).
 */
export class HfsReversalCapExceededError extends DomainError {
  constructor(details: {
    assetCode: string;
    requested: string;
    cap: string;
    remainingWriteDown: string;
  }) {
    super(
      "HFS_REVERSAL_CAP_EXCEEDED",
      `The held-for-sale reversal of asset ${details.assetCode} refuses: the recovery ${details.requested} exceeds the prior write-down (the remaining balance ${details.remainingWriteDown} of the BR-112 cap — the reversal is limited to the prior write-down, never above it; declassify and let the impairment machinery measure any further recovery) / رفض قلب الاحتفظ للبيع: التعافي يتجاوز حدود خفض القيمة السابق`,
      details,
    );
  }
}

/**
 * The IAS 40 model-election vocabulary floor (fair_value or cost —
 * 0250's CHECK mirrored at the service BEFORE the update: the typed
 * refusal at the seam, the constraint as the final belt; 422).
 */
export class IpModelInvalidError extends DomainError {
  constructor(model: string) {
    super(
      "IP_MODEL_INVALID",
      `The investment-property model '${model}' is not a member of the closed IAS 40 vocabulary (fair_value — the property rides the fair-value updates through the revaluation machinery — or cost — the property carries at cost less accumulated depreciation) / نموذج العقار الاستثماري غير صالح: القيمة العادلة أو التكلفة`,
      { model },
    );
  }
}

/**
 * **THE RE-ELECTION REFUSAL** (IAS 40.30's own law — a transfer between
 * the fair-value and the cost models is the standard's own "extremely
 * rare" presentation change, never a silent flip): a second election on
 * an already-elected property refuses typed with ZERO residue (409).
 */
export class IpModelReelectionError extends DomainError {
  constructor(details: { assetCode: string; currentModel: string }) {
    super(
      "IP_MODEL_REELECTION_REFUSED",
      `The investment-property model re-election of asset ${details.assetCode} refuses: the property already carries the ${details.currentModel} model (IAS 40.30 — the transfer between models is the standard's own extremely-rare presentation change, never a silent flip; the correction is a documented presentation change, not this act) / رفض إعادة انتخاب نموذج العقار الاستثماري`,
      details,
    );
  }
}

/**
 * **THE FV-MODEL LAW** — the fair-value update rides the 026 revaluation
 * machinery on a fair_value-model investment property ONLY: a
 * cost-model property's carrying is the depreciation machinery's own
 * (the model's own letter), and a non-IP asset is never the election
 * surface (422).
 */
export class IpFairValueNotAllowedError extends DomainError {
  constructor(details: { assetCode: string; model: string }) {
    super(
      "IP_FAIR_VALUE_NOT_ALLOWED",
      `The fair-value update of asset ${details.assetCode} refuses: the property carries the ${details.model} model (the fair-value update is the fair_value election's own instrument — a cost-model property carries at cost less accumulated depreciation, the standing depreciation machinery's own plane; elect the fair_value model at the election act, never a second revaluation path) / رفض تحديث القيمة العادلة: العقار ليس بنموذج القيمة العادلة`,
      details,
    );
  }
}

/**
 * The asset id does not resolve on the tenant's own register (A7
 * parity: unknown and foreign render identically under RLS — no
 * existence oracle; 404).
 */
export class AssetExtensionNotFoundError extends DomainError {
  constructor(assetId: string) {
    super(
      "ASSET_EXTENSION_NOT_FOUND",
      `No asset resolves for '${assetId}' on the IFRS asset-extensions plane / لا يوجد أصل بهذا المعرف`,
      { assetId },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-066 (W-290 — T-05, CR-42, L2-13/IAS 36) — THE CGU + IMPAIRMENT
// FAMILY's typed refusals (the work order's deliverable set; the same
// module error law — every failure a typed DomainError, never a
// string). The named refusals:
//
// - THE CGU REGISTER's floors (the code shape, the code conflict, the
//   status ladder — the D-15 approval gate is the pair below);
// - **THE D-15 SoD REFUSAL** (the W-287 related-party pattern at the
//   CGU plane): the author of a CGU row can never be its approver —
//   the author creates DRAFT, a DIFFERENT actor holding
//   ifrs.impairment.approve activates it; the register's own approved_by
//   ⇔ approved_at review-pair stamps the act;
// - THE ALLOCATION LEDGER's floors (the rationale floor — no membership
//   change without its documented reason, the phase doc §7's own
//   mitigation; the one-open-window law; the definition-change gate:
//   only an ACTIVE CGU takes allocations);
// - **THE IAS 36 INDICATOR CHECKLIST GATE** (the closed vocabulary's
//   shape + completeness floors — every indicator recorded or the
//   typed refusal, never a best-effort parse);
// - **THE D-05 REQUIRES_VERIFICATION LAW** at the IAS 36 plane (no
//   FVCTS without its cited source, no VIU discount rate without its
//   cited source — the worksheet refuses to post without it, the
//   no-fabricated-rates CLI's own class);
// - the recoverable-amount floors (at least one leg, the non-negative
//   shapes, the VIU projection rows);
// - the test workflow's honest floors (the target shape law, the
//   CGU-active + non-empty floors, the double-post guard, the
//   worksheet/posted ladder, the no-op refusal);
// - **THE BR-109 CAPPED REVERSAL** — the recovery limited to the
//   accumulated impairment (the carrying-value-absent-impairment):
//   the above-cap recovery REFUSES typed, never a silent clamp;
// - the honest not-founds (A7 parity).
// ---------------------------------------------------------------------------

/** The CGU register's code shape floor (0250's varchar(40) + the uq
 * pair's own tenant-unique reading; 422). */
export class CguCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "CGU_CODE_INVALID",
      `The CGU code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز وحدة توليد النقد لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The create act's explicit code is already taken on the tenant's own
 * register (the uq floor — the honest conflict; 409). */
export class CguCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "CGU_CODE_CONFLICT",
      `A cash-generating unit already exists with the code '${code}' / توجد وحدة توليد نقد بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/** The CGU register's status ladder guard (DRAFT → ACTIVE → RETIRED;
 * RETIRED is terminal — a retired CGU never re-enters; every illegal
 * move refuses typed, never a silent no-op; the D-03 register law; 409). */
export class CguStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "CGU_STATUS_INVALID",
      `A ${from} cash-generating unit cannot move to ${to} (the ladder: DRAFT → ACTIVE → RETIRED; a retired unit never re-enters — the definition change is a new CGU, never an edit of the terminal) / لا يمكن لوحدة بحالة ${from} الانتقال إلى ${to}: التقاعد نهائي`,
      { from, to },
    );
  }
}

/**
 * **THE D-15 SoD REFUSAL** (the W-287 related-party pattern at the CGU
 * plane): the author of a CGU row can never be its approver — the
 * author creates DRAFT, a DIFFERENT actor holding
 * ifrs.impairment.approve activates it (arbitrary CGU splits distort
 * impairment, the phase doc §7's own mitigation — the approval gate
 * carries the separation of duties verbatim; 409).
 */
export class CguSodRefusedError extends DomainError {
  constructor(details: { cguId: string; createdBy: string; actorId: string }) {
    super(
      "CGU_SOD_REFUSED",
      `Cash-generating unit approval refused (separation of duties): CGU ${details.cguId} was authored by ${details.createdBy} — the author never approves what they authored (a different approver holding ifrs.impairment.approve must activate the definition) / رفض اعتماد وحدة توليد النقد (فصل المهام): المُعِدّ لا يعتمد ما أعدّه`,
      details,
    );
  }
}

/**
 * THE ALLOCATION RATIONALE FLOOR (the D-15 movement-history
 * mitigation's own input law): every asset→CGU membership change
 * carries its documented rationale — absent/blank is the typed refusal,
 * zero writes (a membership change without its reason is the arbitrary
 * split the phase doc §7's mitigation exists to prevent; 422).
 */
export class CguAllocationReasonRequiredError extends DomainError {
  constructor(assetCode: string, cguCode: string) {
    super(
      "CGU_ALLOCATION_REASON_REQUIRED",
      `The allocation of asset ${assetCode} to CGU ${cguCode} requires its documented rationale (the movement-history law: every membership change carries its reason — arbitrary CGU splits distort impairment) / يتطلب تخصيص الأصل للوحدة سببًا موثقًا`,
      { assetCode, cguCode },
    );
  }
}

/**
 * THE ALLOCATION ACT'S STATE FLOORS: only an ACTIVE (approved) CGU
 * takes allocations; the HFS asset never enters a CGU (the IFRS 5
 * plane owns its measurement — the held-and-used population is the
 * IAS 36 plane's); a disposed asset never joins (INV-023's terminal
 * states); re-allocating an asset to the CGU it already carries is
 * the typed no-op refusal (409).
 */
export class CguAllocationStateError extends DomainError {
  constructor(detail: string, context: Record<string, unknown>) {
    super(
      "CGU_ALLOCATION_STATE_INVALID",
      `The allocation act refuses: ${detail} / رفض فعل التخصيص: ${detail}`,
      context,
    );
  }
}

/** The CGU id does not resolve on the tenant's own register (A7 parity;
 * 404). */
export class CguNotFoundError extends DomainError {
  constructor(cguId: string) {
    super(
      "CGU_NOT_FOUND",
      `No cash-generating unit resolves for '${cguId}' / لا توجد وحدة توليد نقد بهذا المعرف`,
      { cguId },
    );
  }
}

/** The allocation window id does not resolve (A7 parity; 404). */
export class CguAllocationNotFoundError extends DomainError {
  constructor(allocationId: string) {
    super(
      "CGU_ALLOCATION_NOT_FOUND",
      `No CGU allocation window resolves for '${allocationId}' / لا يوجد تخصيص وحدة بهذا المعرف`,
      { allocationId },
    );
  }
}

/**
 * **THE IAS 36 INDICATOR CHECKLIST GATE** — the shape floor: the
 * checklist is {items: [{code, present}]} over the closed IAS 36.12
 * vocabulary (the standard's own external + internal sources); unknown
 * codes, duplicates, or a malformed shape refuse typed, never a
 * best-effort parse (422).
 */
export class ImpairmentChecklistInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "IMPAIRMENT_CHECKLIST_INVALID",
      `The IAS 36 indicator checklist is invalid: ${detail} (the shape is {items: [{code, present}]} over the closed vocabulary — the standard's own external + internal sources) / قائمة مؤشرات الإضمحلال غير صالحة`,
      { detail },
    );
  }
}

/**
 * **THE IAS 36 INDICATOR CHECKLIST GATE** — the completeness floor:
 * every indicator of the closed vocabulary must be recorded (present
 * or absent) before the test exists; the missing + unrecorded lists
 * surface in the refusal (the «no checklist → typed rejection» failure
 * pack, the phase doc §6.5; 422).
 */
export class ImpairmentChecklistIncompleteError extends DomainError {
  constructor(details: { code: string; missing: string[]; unrecorded: string[] }) {
    super(
      "IMPAIRMENT_CHECKLIST_INCOMPLETE",
      `Impairment test '${details.code}' refuses: the IAS 36 indicator checklist is incomplete — every indicator of the closed vocabulary must be recorded (missing: ${details.missing.join(" · ") || "none"}; unrecorded: ${details.unrecorded.join(" · ") || "none"}) — the framework is the standard's own, the assessment the tenant's / قائمة مؤشرات الإضمحلال غير مكتملة: سجّل كل مؤشر حضورًا أو غيابًا`,
      details,
    );
  }
}

/**
 * **THE D-05 REQUIRES_VERIFICATION REFUSAL** at the IAS 36 plane — the
 * FVCTS leg: no fair-value-less-costs-to-sell without its cited source;
 * the VIU leg: no discount rate and no cash-flow projection set without
 * their cited source (the worksheet mode refuses to post without it —
 * no fabricated rates or assumptions, ever; 422).
 */
export class ImpairmentEvidenceRequiredError extends DomainError {
  constructor(detail: string) {
    super(
      "IMPAIRMENT_EVIDENCE_REQUIRED",
      `The impairment measurement requires its source evidence: ${detail} (the REQUIRES_VERIFICATION law — cite the valuation report, the market data, the board minute, or the forecast document that evidences the figure; the worksheet refuses to post without it) / القياس يتطلب دليلًا مصدريًا موثقًا — لا تقدير بلا دليل`,
      { detail },
    );
  }
}

/** The recoverable-amount input floors (422): at least one leg, the
 * non-negative shapes, the VIU projection rows (at least one period,
 * the signed decimal shapes), the discount-rate band. */
export class ImpairmentAmountInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "IMPAIRMENT_AMOUNT_INVALID",
      `The impairment measurement amount is invalid: ${detail} / مبلغ القياس غير صالح`,
      { detail },
    );
  }
}

/** The test workflow's honest state floors (409): the target shape law
 * (exactly one of asset/cgu, matching the test type), the CGU-active +
 * non-empty floors, the worksheet/posted ladder, the double-post guard,
 * the reversal's no-impairment-to-recover refusal. */
export class ImpairmentTestStateError extends DomainError {
  constructor(detail: string, context: Record<string, unknown>) {
    super(
      "IMPAIRMENT_TEST_STATE_INVALID",
      `The impairment test act refuses: ${detail} / رفض فعل اختبار الإضمحلال: ${detail}`,
      context,
    );
  }
}

/** The impairment test id does not resolve on the tenant's own register
 * (A7 parity; 404). */
export class ImpairmentTestNotFoundError extends DomainError {
  constructor(testId: string) {
    super(
      "IMPAIRMENT_TEST_NOT_FOUND",
      `No impairment test resolves for '${testId}' / لا يوجد اختبار إضمحلال بهذا المعرف`,
      { testId },
    );
  }
}

/**
 * **THE BR-109 CAPPED REVERSAL** — the reversal of an impairment loss
 * posts ONLY up to the carrying-value-absent-impairment: the
 * accumulated-impairment balance (Σ posted losses − Σ posted reversals
 * on the target). An above-cap recovery REFUSES typed, never a silent
 * clamp (IAS 36.114's own letter — the carrying amount is not
 * increased above what it would have been had no impairment been
 * recognized; 409).
 */
export class ImpairmentReversalCapExceededError extends DomainError {
  constructor(details: {
    target: string;
    requested: string;
    cap: string;
  }) {
    super(
      "IMPAIRMENT_REVERSAL_CAP_EXCEEDED",
      `The impairment reversal of ${details.target} refuses: the requested recovery ${details.requested} exceeds the accumulated-impairment cap ${details.cap} (BR-109 / IAS 36.114 — the reversal never lifts the carrying amount above the carrying-value-absent-impairment; never a silent clamp) / رفض قلب الإضمحلال: المطلوب يتجاوز حد مجمع الإضمحلال`,
      details,
    );
  }
}

/**
 * **THE SoD REFUSAL AT THE POSTING ACT** (the D-15 pair's second arm):
 * the author of the impairment-test worksheet never posts it — the
 * completion act requires a DIFFERENT actor holding
 * ifrs.impairment.approve (the measurement posting is the
 * approval-class act, the work order's own route split; 409).
 */
export class ImpairmentSodRefusedError extends DomainError {
  constructor(details: { testId: string; createdBy: string; actorId: string }) {
    super(
      "IMPAIRMENT_SOD_REFUSED",
      `Impairment test posting refused (separation of duties): test ${details.testId} was authored by ${details.createdBy} — the worksheet's author never posts it (a different approver holding ifrs.impairment.approve completes the measurement) / رفض ترحيل اختبار الإضمحلال (فصل المهام): المُعِدّ لا يرحّل ما أعدّه`,
      details,
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-066 (W-291 — T-06, CR-42, L2-05/IFRS 3): the goodwill register's
// own typed refusals (the register + the annual-test scheduling + the
// D-15 allocation ledger; the work order's deliverable set — every
// failure a typed DomainError, never a string).
// ---------------------------------------------------------------------------

/** The register code's shape floor (0250 §3's varchar(40) + the uq
 * pair's own tenant-unique reading — the related-party/grants/CGU code
 * class; 422). */
export class GoodwillCodeInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GOODWILL_CODE_INVALID",
      `The goodwill register code is invalid: ${detail} (the shape is ^[A-Z0-9._-]{2,40}$, unique per tenant) / رمز سجل الشهرة غير صالح`,
      { detail },
    );
  }
}

/** The exact-code conflict (the create act's uq pre-check — the honest
 * conflict typed at the service, never the 23505 surfaced raw; 409). */
export class GoodwillCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "GOODWILL_CODE_CONFLICT",
      `A goodwill record already exists with the code '${code}' (the register's own tenant-unique floor) / يوجد سجل شهرة بهذا الرمز`,
      { code },
    );
  }
}

/** The register's status ladder floors (409): the DRAFT-only metadata
 * edit (an ACTIVE row's facts are frozen — it stands in the tested
 * population), the DRAFT → ACTIVE activation (re-validated against the
 * CGU's own current state), the ACTIVE → RETIRED terminal (a retired
 * row never re-enters — the D-03 register law; corrections are new
 * rows). */
export class GoodwillStatusInvalidError extends DomainError {
  constructor(detail: string, context: Record<string, unknown> = {}) {
    super(
      "GOODWILL_STATUS_INVALID",
      `The goodwill register act refuses: ${detail} / رفض فعل سجل الشهرة: ${detail}`,
      context,
    );
  }
}

/** The gross-amount input floor (the non-negative ≤4dp canonical wire
 * shape — never a JS float; 422). */
export class GoodwillAmountInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GOODWILL_AMOUNT_INVALID",
      `The goodwill amount is invalid: ${detail} / مبلغ الشهرة غير صالح`,
      { detail },
    );
  }
}

/**
 * **THE READ-ONLY FOLD REFUSAL** — the register's accumulated
 * impairment moves ONLY through the W-290 impairment engine's own
 * postings (the allocation rungs of the posted IAS 36 tests — the work
 * order's READ/allocate letter): a create or edit act that carries the
 * accumulated figure REFUSES typed with ZERO writes — never a direct
 * edit, never a fabricated opening balance (the D-07 law; 409).
 */
export class GoodwillAccumulatedReadOnlyError extends DomainError {
  constructor(detail: string) {
    super(
      "GOODWILL_ACCUMULATED_READ_ONLY",
      `The goodwill accumulated impairment is a read-only fold: ${detail} (it moves only through the posted IAS 36 impairment tests' own allocation rungs — the W-290 engine's postings, never a direct edit; the register never fabricates an opening balance) / مجمع إضمحلال الشهرة للقراءة فقط: لا يتغير إلا بترحيلات اختبارات الإضمحلال`,
      { detail },
    );
  }
}

/** The allocation rationale floor (0257 §1's own CHECK — the D-15
 * movement-history mitigation's input law: no membership change
 * without its documented reason; 422). */
export class GoodwillAllocationReasonRequiredError extends DomainError {
  constructor(goodwillCode: string, cguCode: string) {
    super(
      "GOODWILL_ALLOCATION_REASON_REQUIRED",
      `The allocation of goodwill ${goodwillCode} to CGU ${cguCode} carries no documented rationale — every membership change carries its REQUIRED reason (the D-15 movement-history law; 1…2000 characters) / توزيع الشهرة على الوحدة يتطلب سببًا موثقًا`,
      { goodwillCode, cguCode },
    );
  }
}

/** The allocation ledger's honest state floors (409): only an ACTIVE
 * (approved) CGU carries goodwill (the D-15 gate — a DRAFT/RETIRED
 * unit never takes allocations), only an ACTIVE goodwill row moves
 * between units, the no-op same-CGU re-allocation refuses typed, and
 * the window-close absence refuses typed. */
export class GoodwillAllocationStateError extends DomainError {
  constructor(detail: string, context: Record<string, unknown> = {}) {
    super(
      "GOODWILL_ALLOCATION_STATE_INVALID",
      `The goodwill allocation act refuses: ${detail} / رفض فعل توزيع الشهرة: ${detail}`,
      context,
    );
  }
}

/** The goodwill id does not resolve on the tenant's own register (A7
 * parity — unknown and foreign render identically under RLS, no
 * existence oracle; 404). */
export class GoodwillNotFoundError extends DomainError {
  constructor(goodwillId: string) {
    super(
      "GOODWILL_NOT_FOUND",
      `No goodwill record resolves for '${goodwillId}' / لا يوجد سجل شهرة بهذا المعرف`,
      { goodwillId },
    );
  }
}

/** The allocation window id does not resolve (A7 parity; 404). */
export class GoodwillAllocationNotFoundError extends DomainError {
  constructor(allocationId: string) {
    super(
      "GOODWILL_ALLOCATION_NOT_FOUND",
      `No goodwill allocation window resolves for '${allocationId}' / لا يوجد إطار توزيع شهرة بهذا المعرف`,
      { allocationId },
    );
  }
}

/** The annual-test due date's shape floor (a real calendar date
 * YYYY-MM-DD — the tenant's own cadence, never a guessed default;
 * 422). */
export class GoodwillAnnualTestScheduleInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GOODWILL_ANNUAL_TEST_SCHEDULE_INVALID",
      `The annual-test due date is invalid: ${detail} (the shape is a real calendar date YYYY-MM-DD — the tenant's own cadence, never a default) / تاريخ استحقاق الاختبار السنوي غير صالح`,
      { detail },
    );
  }
}

/** The annual-test discipline's honest state floors (409): the
 * scheduling act rides an ACTIVE row (a DRAFT row has not entered the
 * tested population; a RETIRED row has left it), and the pinned-CGU
 * sweep rides an ACTIVE (approved) unit (the D-15 gate — the tested
 * population is the approved units'). */
export class GoodwillAnnualTestStateError extends DomainError {
  constructor(detail: string, context: Record<string, unknown> = {}) {
    super(
      "GOODWILL_ANNUAL_TEST_STATE_INVALID",
      `The annual-test act refuses: ${detail} / رفض فعل الاختبار السنوي: ${detail}`,
      context,
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-066 (W-292 — T-07, CR-42, L2-11/IAS 37): the provisions +
// contingencies family's typed refusals (the register + the BR-110
// recognition gate + the append-only movements + the disclosure-only
// contingency register + the D-14 warranty derivation; every failure a
// typed DomainError, never a string).
// ---------------------------------------------------------------------------

/**
 * The provisions register's code-shape floor (0249 §3's varchar(40) + the
 * uq pair's own tenant-unique reading — the related-party/grants/CGU code
 * class; 422).
 */
export class ProvisionCodeInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PROVISION_CODE_INVALID",
      `The provisions register code is invalid: ${detail} (the shape is ^[A-Z0-9._-]{2,40}$, unique per tenant) / رمز سجل المخصصات غير صالح`,
      { detail },
    );
  }
}

/** The register's own tenant-unique conflict (the honest conflict typed
 * at the service, never the 23505 surfaced raw; 409). */
export class ProvisionCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "PROVISION_CODE_CONFLICT",
      `A provision already carries the code '${code}' in this tenant / يوجد مخصص بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/**
 * **THE CLOSED IAS 37 TAXONOMY** guard (0249 §3's CHECK mirrored at the
 * service BEFORE the insert: warranty/litigation/onerous-contract/
 * restructuring/other — the standard's own five families; the typed
 * refusal at the seam, the constraint as the final belt; 422).
 */
export class ProvisionTypeInvalidError extends DomainError {
  constructor(type: string) {
    super(
      "PROVISION_TYPE_INVALID",
      `The provision type '${type}' is not a member of the closed IAS 37 vocabulary (WARRANTY · LITIGATION · ONEROUS_CONTRACT · RESTRUCTURING · OTHER) / نوع المخصص خارج التصنيف المعتمد`,
      { type },
    );
  }
}

/** The measured-amount floor (a real provision carries a real measured
 * amount: money at most 4dp, strictly POSITIVE — a zero provision has
 * no posting leg to stand on; 422). */
export class ProvisionAmountInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PROVISION_AMOUNT_INVALID",
      `The provision amount is invalid: ${detail} (a positive decimal with at most four decimals — the measured obligation, never a fabricated figure) / مبلغ المخصص غير صالح`,
      { detail },
    );
  }
}

/** The measurement-basis law (IAS 37's own letter: the amount is a
 * MEASUREMENT — the basis documents how the entity arrived at it; a
 * blank basis is the typed refusal, zero writes; 422). */
export class ProvisionMeasurementBasisRequiredError extends DomainError {
  constructor(code: string) {
    super(
      "PROVISION_MEASUREMENT_BASIS_REQUIRED",
      `Provision ${code} carries no measurement basis — the amount is a measurement, and the basis documents how it was arrived at (IAS 37's own letter; the typed refusal, zero writes) / يجب توثيق أساس القياس للمخصص`,
      { code },
    );
  }
}

/** The recognition-checklist shape floor (the trio is a boolean object
 * — a malformed shape refuses typed, never a silent best-effort parse;
 * 422). */
export class ProvisionChecklistInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PROVISION_CHECKLIST_INVALID",
      `The recognition checklist is invalid: ${detail} (the shape is {presentObligation, probableOutflow, reliableEstimate} — each a recorded boolean) / قائمة شروط الاعتراف غير صالحة`,
      { detail },
    );
  }
}

/**
 * **THE BR-110 PRESENT-OBLIGATION CHECKLIST GATE** — the recognition
 * act's own law (IAS 37.14's own trio): the act REFUSES typed unless the
 * checklist [present obligation / probable outflow / reliable estimate]
 * is COMPLETE — zero journals, zero writes, the row stays DRAFT (the
 * provision never lands on the GL unaudited; the phase doc §6.6's own
 * criterion, the master plan D-09's BR-110 claim; 409).
 */
export class ProvisionChecklistIncompleteError extends DomainError {
  constructor(details: { code: string; missing: string[] }) {
    super(
      "PROVISION_CHECKLIST_INCOMPLETE",
      `The recognition act refuses for ${details.code}: the IAS 37 recognition trio is incomplete (missing: ${details.missing.join(", ")}) — a provision is recognized only when the present obligation, the probable outflow, and the reliable estimate are ALL recorded / قائمة شروط الاعتراف ناقصة — الاعتراف مرفوض`,
      details,
    );
  }
}

/**
 * **THE D-05 REQUIRES_VERIFICATION LAW** at the IAS 37 plane: no
 * provision without its cited source evidence (the legal counsel's
 * letter, the restructuring plan, the warranty register's own history —
 * the documented citation of the measured obligation); absent/blank is
 * the typed refusal, zero writes (422).
 */
export class ProvisionEvidenceRequiredError extends DomainError {
  constructor(code: string) {
    super(
      "PROVISION_EVIDENCE_REQUIRED",
      `Provision ${code} carries no cited source evidence — no fabricated provisions, every measured obligation carries its documented citation (the typed refusal, zero writes) / يجب توثيق الدليل المصدر للمخصص`,
      { code },
    );
  }
}

/** The register's status ladder guard (DRAFT → ACTIVE → RELEASED |
 * RETIRED; the terminals are UPDATEs, never deletes — a terminal never
 * re-enters, the D-03 register law; 409). */
export class ProvisionStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "PROVISION_STATUS_INVALID",
      `A ${from} provision cannot move to ${to} (the ladder: DRAFT → ACTIVE → RELEASED | RETIRED; the terminals never re-enter — the recognized provision's exit is its movements, never a silent status move) / لا يمكن للمخصص بهذه الحالة الانتقال لتلك الحالة`,
      { from, to },
    );
  }
}

/** The movement plane's state floors (movements ride the RECOGNIZED
 * register; the RELEASED/RETIRED terminals never re-enter the movement
 * plane; the REVERSAL requires its reversed row; 409). */
export class ProvisionMovementStateError extends DomainError {
  constructor(detail: string, context?: Record<string, unknown>) {
    super(
      "PROVISION_MOVEMENT_STATE_INVALID",
      `The provision movement refuses: ${detail} / رفض حركة المخصص: ${detail}`,
      context,
    );
  }
}

/**
 * **THE KIND↔SIGN LAW** (0249 §4's CHECK mirrored at the service BEFORE
 * the insert): ADDITION carries a POSITIVE amount; USE + RELEASE carry
 * NEGATIVE amounts (the liability falls); REVERSAL carries the negation
 * of the reversed row (sign free) — the four row kinds are structurally
 * disjoint (422).
 */
export class ProvisionMovementKindInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PROVISION_MOVEMENT_KIND_INVALID",
      `The provision movement is invalid: ${detail} (ADDITION > 0 · USE < 0 · RELEASE < 0 · REVERSAL the negation of its reversed row — the append-only ledger's own sign law) / حركة المخصص غير صالحة`,
      { detail },
    );
  }
}

/**
 * **THE BALANCE FLOOR** — a use/release (or a reversal that restores a
 * debit) never drives the folded provision balance below zero: a
 * negative provision is a contradiction (the liability is extinguished
 * at zero, never over-drawn) — the typed refusal with ZERO writes,
 * never a silent clamp (409).
 */
export class ProvisionBalanceInvalidError extends DomainError {
  constructor(details: { code: string; balance: string; movement: string }) {
    super(
      "PROVISION_BALANCE_INVALID",
      `The movement refuses for ${details.code}: the folded balance ${details.balance} cannot take the movement ${details.movement} (a provision never goes below zero — the liability is extinguished at zero; move the remainder first, never an over-draw) / لا يمكن لحركة المخصص أن تجعل رصيده سالبًا`,
      details,
    );
  }
}

/** **THE HONEST COMPLETION LAW** at the RELEASED terminal: the terminal
 * requires the folded balance EXACTLY zero — an outstanding balance
 * refuses typed, never a silent truncation (409). */
export class ProvisionReleaseIncompleteError extends DomainError {
  constructor(details: { code: string; balance: string }) {
    super(
      "PROVISION_RELEASE_INCOMPLETE",
      `The RELEASED terminal refuses for ${details.code}: the folded balance is ${details.balance}, not zero — post the outstanding movements first (the terminal is the honest completion, never a silent truncation) / لا يمكن إغلاق المخصص قبل تصفية رصيده بالكامل`,
      details,
    );
  }
}

/** The D-06 schedule's own floors (the release span + the seq band; the
 * same contract the grants wave's ladder carries; 422). */
export class ProvisionScheduleInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PROVISION_SCHEDULE_INVALID",
      `The provision release schedule is invalid: ${detail} (the D-06 schedule contract — the same straight-line monthly shape the grants ladder carries) / جدول تحرير المخصص غير صالح`,
      { detail },
    );
  }
}

/** The provisions id does not resolve on the tenant's own register (A7
 * parity: unknown and foreign render identically under RLS — no
 * existence oracle; 404). */
export class ProvisionNotFoundError extends DomainError {
  constructor(provisionId: string) {
    super(
      "PROVISION_NOT_FOUND",
      `No provision resolves for '${provisionId}' / لا يوجد مخصص بهذا المعرف`,
      { provisionId },
    );
  }
}

/** The movement row's honest not-found (the A7 parity class; 404). */
export class ProvisionMovementNotFoundError extends DomainError {
  constructor(movementId: string) {
    super(
      "PROVISION_MOVEMENT_NOT_FOUND",
      `No provision movement resolves for '${movementId}' / لا توجد حركة مخصص بهذا المعرف`,
      { movementId },
    );
  }
}

// -- the contingencies register (the disclosure-only family) ------------------

/** The contingencies register's code-shape floor (0249 §5's own
 * varchar(40) + the uq pair; 422). */
export class ContingencyCodeInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "CONTINGENCY_CODE_INVALID",
      `The contingencies register code is invalid: ${detail} (the shape is ^[A-Z0-9._-]{2,40}$, unique per tenant) / رمز سجل الأحداث الطارئة غير صالح`,
      { detail },
    );
  }
}

/** The register's own tenant-unique conflict (409). */
export class ContingencyCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "CONTINGENCY_CODE_CONFLICT",
      `A contingency already carries the code '${code}' in this tenant / يوجد حدث طارئ بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/**
 * **THE POSSIBLE-OUTFLOW LADDER** guard (0249 §5's CHECK mirrored at
 * the service: REMOTE · POSSIBLE · PROBABLE — IAS 37's own disclosure
 * ladder; the typed refusal at the seam; 422).
 */
export class ContingencyOutflowInvalidError extends DomainError {
  constructor(possibleOutflow: string) {
    super(
      "CONTINGENCY_OUTFLOW_INVALID",
      `The possible-outflow class '${possibleOutflow}' is not a member of the IAS 37 ladder (REMOTE · POSSIBLE · PROBABLE) / درجة احتمالية التدفق غير صالحة`,
      { possibleOutflow },
    );
  }
}

/** The nature band (0249 §5's varchar(120) — the obligation's own
 * nature, never a blank; 422). */
export class ContingencyNatureInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "CONTINGENCY_NATURE_INVALID",
      `The contingency nature is invalid: ${detail} (1…120 characters — the possible obligation's own nature) / طبيعة الحدث الطارئ غير صالحة`,
      { detail },
    );
  }
}

/** **THE D-05 LAW** at the contingencies plane: no disclosed
 * contingency without its cited source (the claim's letter, the
 * counsel's assessment — the documented citation; the typed refusal,
 * zero writes; 422). */
export class ContingencyEvidenceRequiredError extends DomainError {
  constructor(code: string) {
    super(
      "CONTINGENCY_EVIDENCE_REQUIRED",
      `Contingency ${code} carries no cited source evidence — every disclosed possible obligation carries its documented citation / يجب توثيق الدليل المصدر للحدث الطارئ`,
      { code },
    );
  }
}

/** The contingencies register's status ladder guard (DRAFT → ACTIVE →
 * RESOLVED | RETIRED; 409). */
export class ContingencyStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "CONTINGENCY_STATUS_INVALID",
      `A ${from} contingency cannot move to ${to} (the ladder: DRAFT → ACTIVE → RESOLVED | RETIRED — the disclosure register's own terminals; a contingency is NEVER recognized, whatever its state) / لا يمكن للحدث الطارئ الانتقال بين هذه الحالات`,
      { from, to },
    );
  }
}

/** The contingencies id does not resolve on the tenant's own register
 * (A7 parity; 404). */
export class ContingencyNotFoundError extends DomainError {
  constructor(contingencyId: string) {
    super(
      "CONTINGENCY_NOT_FOUND",
      `No contingency resolves for '${contingencyId}' / لا يوجد حدث طارئ بهذا المعرف`,
      { contingencyId },
    );
  }
}

/**
 * **THE D-14 WARRANTY-LINK LAW**: a warranty-type provision formalizes
 * a REAL PHASE-039 warranty registration (the derivation link resolves
 * on the 039 register at the authoring act — never a dangling link by
 * construction); a non-warranty provision carries NO link at all (never
 * a silently-ignored field; 422).
 */
export class ProvisionWarrantyLinkInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PROVISION_WARRANTY_LINK_INVALID",
      `The warranty derivation link is invalid: ${detail} (a WARRANTY-type provision formalizes a real 039 warranty registration — the D-14 tie; a non-warranty provision carries no link at all) / رابط الضمان غير صالح`,
      { detail },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-066 (W-293 — T-08, CR-42, L2-19/IAS 1, dated 2026-12-19): THE
// GOING-CONCERN ASSESSMENT family's typed set (the master plan's W-293
// row; the disclosure-input register — NO posting path exists on this
// register anywhere by construction [0251's own header law: the
// conclusion is a disclosure input, never a posting]). The W-287
// same-increment law: every typed refusal registers in the filter at
// THIS wave.
// ---------------------------------------------------------------------------

/** The register code's shape floor (0251's varchar(40) + the uq
 * pair's own tenant-unique reading — the family's code class; 422). */
export class GoingConcernCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "GOING_CONCERN_CODE_INVALID",
      `The assessment code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز تقييم الاستمرارية لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The create act's explicit code is already taken on the tenant's own
 * register (the uq_going_concern_assessments_tenant_code floor — the
 * honest conflict, never the raw 23505; 409). */
export class GoingConcernCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "GOING_CONCERN_CODE_CONFLICT",
      `The assessment code '${code}' is already taken on this tenant's going-concern register / رمز تقييم الاستمرارية مستخدم مسبقًا`,
      { code },
    );
  }
}

/** ONE assessment per (tenant, fiscal period) — the IAS 1 assessment
 * is the period's own single management evaluation (0251's
 * uq_going_concern_assessments_tenant_period floor — the honest
 * conflict typed at the service; 409). */
export class GoingConcernPeriodConflictError extends DomainError {
  constructor(periodId: string, code: string) {
    super(
      "GOING_CONCERN_PERIOD_CONFLICT",
      `A going-concern assessment already exists for this fiscal period (${code}) — ONE assessment per period, the management evaluation is the period's own single record / يوجد تقييم استمرارية واحد لكل فترة`,
      { periodId },
    );
  }
}

/** The assessment's fiscal-period link MUST resolve on the tenant's
 * own calendar at authoring — never a dangling period by construction
 * (the D-14 warranty-link law's own class at the IAS 1 plane; 422). */
export class GoingConcernPeriodInvalidError extends DomainError {
  constructor(periodId: string) {
    super(
      "GOING_CONCERN_PERIOD_INVALID",
      `The fiscal period '${periodId}' does not resolve on this tenant's fiscal calendar — the assessment rides a real period at close / الفترة المالية غير موجودة في تقويم المستأجر`,
      { periodId },
    );
  }
}

/** The indicator checklist's shape floor ({items: [{code, present,
 * note?, riskRegisterId?}]} over the closed IAS 1 vocabulary —
 * unknown codes, duplicates, or a malformed shape refuse typed, never
 * a silent best-effort parse; 422). */
export class GoingConcernChecklistInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GOING_CONCERN_CHECKLIST_INVALID",
      `The going-concern indicator checklist is invalid: ${detail} (the closed IAS 1 vocabulary — every indicator exactly once with its present/absent flag) / قائمة مؤشرات الاستمرارية غير صالحة`,
      { detail },
    );
  }
}

/** The conclusion ladder floor (0251's CHECK mirrored at the service
 * BEFORE the write: GOING_CONCERN · MATERIAL_UNCERTAINTY — the
 * standard's own two-value assessment vocabulary; 422). */
export class GoingConcernConclusionInvalidError extends DomainError {
  constructor(conclusion: string) {
    super(
      "GOING_CONCERN_CONCLUSION_INVALID",
      `The conclusion '${conclusion}' is not a member of the closed IAS 1 assessment ladder (GOING_CONCERN · MATERIAL_UNCERTAINTY) / الخلاصة ليست من التصنيف المعتمد`,
      { conclusion },
    );
  }
}

/** The management evaluation record's own law (the D-05 class at the
 * IAS 1 plane): the completion act refuses typed when the evaluation
 * is blank — the assessment is MANAGEMENT'S OWN DOCUMENTED WORD, never
 * a bare conclusion; zero writes (422). */
export class GoingConcernEvaluationRequiredError extends DomainError {
  constructor(detail: string) {
    super(
      "GOING_CONCERN_EVALUATION_REQUIRED",
      `The management evaluation is required: ${detail} (the IAS 1 assessment is management's own documented evaluation — never a bare conclusion, never a fabricated record) / تقييم الإدارة شرط مكتوب موثق`,
      { detail },
    );
  }
}

/** The evidence attachments' shape floor (the typed sources: every
 * attachment a member of the closed evidence-kind vocabulary with its
 * own citation — the D-05 law; the cash-flow-forecast link's shape
 * rides the 053 link law below; 422). */
export class GoingConcernEvidenceInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GOING_CONCERN_EVIDENCE_INVALID",
      `The evidence attachment is invalid: ${detail} (the closed source-kind vocabulary — CASH_FLOW_FORECAST · BOARD_MINUTE · MANAGEMENT_REPORT · EXTERNAL_DOCUMENT · OTHER — every attachment carrying its own citation or its 053 forecast link) / المرفق غير صالح`,
      { detail },
    );
  }
}

/** **THE D-16 CASH-FLOW-FORECAST LINK LAW**: a CASH_FLOW_FORECAST
 * attachment MUST resolve on the PHASE-053 forecast register at the
 * act (the typed reference, validated to exist — never a dangling
 * link by construction; the D-14 warranty-link law's own class at
 * the IAS 1 plane; 422). */
export class GoingConcernForecastLinkInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GOING_CONCERN_FORECAST_LINK_INVALID",
      `The cash-flow-forecast link is invalid: ${detail} (the evidence cites a real PHASE-053 forecast document on this tenant's register — the D-16 tie) / رابط التنبؤ بالتدفقات النقدية غير صالح`,
      { detail },
    );
  }
}

/** **THE D-16 RISK-REGISTER LINK LAW**: the assessment's 058
 * risk-register references (the assessment-level link + the
 * per-indicator citations) MUST resolve on the PHASE-058 risk register
 * at the act (the typed reference, validated to exist — the
 * assessment result links to the register, never a dangling row;
 * 422). */
export class GoingConcernRiskLinkInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GOING_CONCERN_RISK_LINK_INVALID",
      `The risk-register link is invalid: ${detail} (the assessment links real PHASE-058 risk-register rows — the D-16 tie; a dangling reference refuses typed with zero writes) / رابط سجل المخاطر غير صالح`,
      { detail },
    );
  }
}

/** **THE COMPLETION GATE** (the BR-110 class at the IAS 1 plane): the
 * completion act refuses typed when the indicator checklist is not
 * COMPLETE (every indicator of the closed IAS 1 vocabulary recorded
 * present/absent — the framework is the standard's own, the
 * assessment the tenant's) — the row stays DRAFT, the assessment
 * never completes over an unrecorded indicator (409). */
export class GoingConcernChecklistIncompleteError extends DomainError {
  constructor(detail: string) {
    super(
      "GOING_CONCERN_CHECKLIST_INCOMPLETE",
      `The assessment refuses to complete: ${detail} (every going-concern indicator recorded present or absent — IAS 1's own framework, the management evaluation's own basis) / لا يكتمل التقييم قبل تسجيل كل المؤشرات`,
      { detail },
    );
  }
}

/** **THE MATERIAL-UNCERTAINTY DISCLOSURE DRAFT LAW (D-16)**: a
 * MATERIAL_UNCERTAINTY conclusion carries its disclosure draft — the
 * drafting surface's own bilingual content, authored by management,
 * never an auto-generated number (the D-05 law; 0251's
 * ck_going_concern_assessments_disclosure_shape is the final belt);
 * 409 at the completion gate. */
export class GoingConcernDisclosureDraftRequiredError extends DomainError {
  constructor(code: string) {
    super(
      "GOING_CONCERN_DISCLOSURE_DRAFT_REQUIRED",
      `The assessment ${code} concludes MATERIAL_UNCERTAINTY without its disclosure draft — the material-uncertainty verdict surfaces the bilingual draft in the disclosure pack (management's own authored content, never an auto-generated number) / خلاصة الشك الجوهري تستلزم مسودة الإفصاح`,
      { code },
    );
  }
}

/** The register's status ladder (DRAFT → COMPLETED; RETIRED the
 * terminal — the D-03 register law: the terminals are UPDATEs never
 * deletes, a COMPLETED row never re-enters, the DRAFT-only floors
 * refuse typed; 409). */
export class GoingConcernStatusInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "GOING_CONCERN_STATUS_INVALID",
      `The going-concern assessment refuses: ${detail} / رفض تقييم الاستمرارية`,
      { detail },
    );
  }
}

/** The register's honest not-found (A7 parity — unknown and foreign
 * ids render identically under RLS; 404). */
export class GoingConcernNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "GOING_CONCERN_NOT_FOUND",
      `The going-concern assessment '${id}' does not exist on this tenant's register / تقييم الاستمرارية غير موجود`,
      { id },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-066 (W-294 — T-13, CR-42/R-01, dated 2026-12-19) — the IFRS 9 ECL
// family's typed errors (the plan-own wave, D-00's own disclosure: the
// provisions + going-concern precedents' shape verbatim — every failure a
// typed DomainError, never a string):
//
// - the closed bucket vocabulary guard (0252 §1's CHECK mirrored at the
//   service BEFORE the insert — the ar.aging machinery's OWN five
//   buckets, the D-13 DATA-SLOT law: never a second aging derivation);
// - the loss-rate band + scale floor (0..100 at most six decimals —
//   0252 §1's ck_ecl_rates_loss_rate_band);
// - **THE D-05/BR-113 WORKSHEET LAW at the rate plane** — no rate
//   without its cited source evidence (the schema's NOT NULL the final
//   belt, the service floor the seam; the no-fabricated-rates CLI's own
//   class);
// - **THE BR-113 RUN REFUSAL** — the run REFUSES to post when a bucket
//   carrying aging exposure has NO evidenced rate (the typed refusal,
//   the REFUSED row on the append-only run ledger, ZERO journals);
// - the run floors (the code shape, the uq conflict, the as-of date,
//   the zero-delta no-op — the honest refusal, never a zero journal);
// - the honest not-found (A7 parity — unknown and foreign ids render
//   identically under RLS).
// ---------------------------------------------------------------------------

/** The closed bucket vocabulary's guard (0252 §1's CHECK mirrored at
 * the service: the ar.aging machinery's OWN five buckets VERBATIM —
 * the D-13 DATA-SLOT law; 422). */
export class EclRateBucketInvalidError extends DomainError {
  constructor(bucket: string) {
    super(
      "ECL_RATE_BUCKET_INVALID",
      `The aging bucket '${bucket}' is not a member of the closed ar.aging vocabulary (not_due · 1_30 · 31_60 · 61_90 · 90_plus — the aging machinery's own five, never a second derivation) / عمر الدين ليس من التصنيف المعتمد`,
      { bucket },
    );
  }
}

/** The loss-rate band + scale floor (0..100 with at most six decimals —
 * 0252 §1's ck_ecl_rates_loss_rate_band mirrored at the service; a
 * missed band, a >6dp scale, or a non-numeric shape refuses typed,
 * never a guessed default; 422). */
export class EclRateLossRateInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "ECL_RATE_LOSS_RATE_INVALID",
      `The loss rate is invalid: ${detail} (the band is 0..100 percent with at most six decimals — a rate outside the band never posts) / معدل الخسارة غير صالح: النطاق من ٠ إلى ١٠٠ بست منازل عشرية على الأكثر`,
      { detail },
    );
  }
}

/** **THE D-05/BR-113 WORKSHEET LAW at the rate plane** — no rate
 * without its cited source evidence (the authoring act refuses typed
 * when the evidence citation is absent or blank; 0252 §1's NOT NULL
 * the final belt; no fabricated rates, ever; 422). */
export class EclRateEvidenceRequiredError extends DomainError {
  constructor(bucket: string) {
    super(
      "ECL_RATE_EVIDENCE_REQUIRED",
      `The evidenced rate for the bucket '${bucket}' requires its source evidence — no rate without its cited source (the BR-113 worksheet law: cite the historical loss study, the register, or the document that evidences the rate) / يتطلب معدل الخسارة دليلًا مصدريًا موثقًا — لا معدل بلا دليل`,
      { bucket },
    );
  }
}

/** The effective-from date floor (a real ISO calendar date — the
 * round-trip proof, never a guessed parse; 422). */
export class EclRateEffectiveInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "ECL_RATE_EFFECTIVE_INVALID",
      `The effective-from date is invalid: ${detail} (a real ISO calendar date YYYY-MM-DD — the rate's own effectivity window) / تاريخ السريان غير صالح`,
      { detail },
    );
  }
}

/** The register's uq (tenant, bucket, effective_from) conflict — a
 * rate already stands for this bucket at this effective date (the
 * honest conflict, never a silent overwrite; 409). */
export class EclRateConflictError extends DomainError {
  constructor(bucket: string, effectiveFrom: string) {
    super(
      "ECL_RATE_CONFLICT",
      `An evidenced rate already exists for the bucket '${bucket}' effective ${effectiveFrom} (the rate register's own uniqueness — a new effective date carries the revised rate, never an overwrite) / يوجد معدل موثق لهذا العمر بهذا التاريخ`,
      { bucket, effectiveFrom },
    );
  }
}

/** The register's honest not-found (A7 parity; 404). */
export class EclRateNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "ECL_RATE_NOT_FOUND",
      `The evidenced rate '${id}' does not exist on this tenant's register / المعدل الموثق غير موجود`,
      { id },
    );
  }
}

/** The run code's shape floor (0252 §2's varchar(40) + the
 * uq_ecl_runs_tenant_code conflict guard's own spelling class; 422). */
export class EclRunCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "ECL_RUN_CODE_INVALID",
      `The ECL run code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز التشغيل لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The run register's uq (tenant, code) conflict — a run row is a
 * fact once written, its code its own forever (the D-03 append-only
 * law; re-runs are NEW rows with NEW codes; 409). */
export class EclRunCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "ECL_RUN_CODE_CONFLICT",
      `An ECL run already exists with the code '${code}' (a run row is a fact once written — re-runs are new rows with new codes) / يوجد تشغيل بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/** The as-of date floor (a real ISO calendar date; 422). */
export class EclRunAsOfInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "ECL_RUN_AS_OF_INVALID",
      `The run's as-of date is invalid: ${detail} (a real ISO calendar date YYYY-MM-DD — the aging folds' own anchor) / تاريخ التشغيل غير صالح`,
      { detail },
    );
  }
}

/** **THE BR-113 RUN REFUSAL** — the run REFUSES to post without its
 * evidenced rates: a bucket carrying aging exposure has no effective
 * evidenced rate at the as-of date (the typed refusal, the REFUSED
 * row on the append-only run ledger, ZERO journals — the D-05 law at
 * its strongest: no fabricated rate ever posts; 422). */
export class EclRunEvidenceMissingError extends DomainError {
  constructor(detail: string) {
    super(
      "ECL_RUN_EVIDENCE_MISSING",
      `The ECL run refuses to post: ${detail} (the BR-113 worksheet law — every bucket carrying aging exposure must have its evidenced rate; the REFUSED row stands on the run ledger with zero journals) / يرفض التشغيل بدفتر عمل بلا معدلات موثقة`,
      { detail },
    );
  }
}

/** **THE ZERO-DELTA NO-OP** — the computed allowance equals the
 * standing allowance exactly (nothing to charge, nothing to release;
 * the direction law: ONE journal per run, the charge OR the release
 * — a zero journal is never posted; the honest refusal with zero
 * writes; 422 — the HfsRemeasureNoOpError precedent class). */
export class EclRunNoOpError extends DomainError {
  constructor(total: string, standing: string) {
    super(
      "ECL_RUN_NO_OP",
      `The ECL run computes the allowance ${total} — exactly the standing allowance ${standing} (nothing to charge, nothing to release; the run posts no journal; the matrix snapshot surfaces the fold honestly) / التشغيل يحسب المخصص مساويًا للقائم — لا قيد`,
      { total, standing },
    );
  }
}

/** The run register's honest not-found (A7 parity; 404). */
export class EclRunNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "ECL_RUN_NOT_FOUND",
      `The ECL run '${id}' does not exist on this tenant's register / التشغيل غير موجود`,
      { id },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-303 — T-02, CR-43, dated 2026-12-19) — THE IFRS 3 BUSINESS-
// COMBINATION FAMILY's typed errors (the combination header register + the
// PPA allocation worksheet + the SoD approval floor; the related-party +
// CGU-gate precedents' shape verbatim — every failure a typed DomainError,
// never a string):
//
// - the header's input floors (the code shape, the acquirer ≠ acquiree
//   parties law, the ISO acquisition date, the consideration amounts'
//   nonnegative ≤4dp canonical shape, the IFRS 3.32 contingent shape
//   [a nonzero contingent fair value carries its liability/equity class
//   + its evidence], the NCI band 0..100 ≤2dp with the goodwill-method
//   election required when an NCI is present);
// - **THE D-05 REQUIRES_VERIFICATION LAW at the acquisition plane** — no
//   combination without its cited acquisition agreement (the NOT NULL's
//   service seam; zero writes) and no PPA line without its cited
//   source (the ecl_rates class verbatim — the strongest form, at the
//   worksheet's own floor);
// - **THE SoD REFUSAL** — the author of a combination never approves it
//   (the 0265 ifrs.combinations.approve authority's own law: arbitrary
//   allocations distort goodwill, so the approver ≠ the author; the
//   typed rejection with ZERO residue — the row stays DRAFT, the
//   guarded UPDATE never fires);
// - the register's honest floors (the code conflict, the status ladder
//   — COMPLETED/RETIRED never re-enter, the worksheet freezes at
//   COMPLETED [posted facts], the not-found — A7 parity).
// ---------------------------------------------------------------------------

/** The register code's shape floor (0260 §1's varchar(40) + the uq
 * (tenant, code) pair's own tenant-unique reading — the
 * RelatedPartyCodeInvalidError class; 422). */
export class CombinationCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "COMBINATION_CODE_INVALID",
      `The combination code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز الاندماج لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The register's uq (tenant, code) conflict — a combination code is
 * its own forever (corrections are new combinations; the honest
 * conflict, never a silent overwrite; 409). */
export class CombinationCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "COMBINATION_CODE_CONFLICT",
      `A business combination with the code '${code}' already exists on this tenant's register (the acquisition register's own uniqueness — a new code carries the new acquisition, never an overwrite) / يوجد اندماج بهذا الرمز`,
      { code },
    );
  }
}

/** The parties' floors (0260 §1's own laws mirrored at the service):
 * the acquirer ≠ the acquiree (ck_business_combinations_distinct_parties)
 * and both parties are group entities of THIS tenant (the composite FK's
 * own reading — a foreign/unknown entity renders identically under RLS,
 * the A7 class; 422). */
export class CombinationPartiesInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "COMBINATION_PARTIES_INVALID",
      `The combination parties are invalid: ${detail} (the acquirer and the acquiree are two DISTINCT group entities of this tenant — the consolidation machinery's own members, never the same entity twice and never a party that is not a member) / طرفا الاندماج غير صالحين: كيانان مختلفان من كيانات المجموعة`,
      { detail },
    );
  }
}

/** The acquisition date's shape floor (a real ISO calendar date — the
 * round-trip proof, never a guessed parse; 422). */
export class CombinationDateInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "COMBINATION_DATE_INVALID",
      `The acquisition date is invalid: ${detail} (a real ISO calendar date YYYY-MM-DD — the IFRS 3 acquisition date) / تاريخ الاستحواذ غير صالح`,
      { detail },
    );
  }
}

/** The consideration amounts' floor (0260 §1's
 * ck_business_combinations_amounts_nonnegative mirrored at the service:
 * a canonical decimal string with at most four decimals, never negative
 * — numeric(19,4), never a JS float; 422). */
export class CombinationAmountInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "COMBINATION_AMOUNT_INVALID",
      `The consideration amount is invalid: ${detail} (a nonnegative amount with at most four decimals — the consideration breakdown cash + equity + other + the contingent fair value; numeric(19,4), never a guessed default) / مبلغ المقابل غير صالح: غير سالب بأربع منازل عشرية على الأكثر`,
      { detail },
    );
  }
}

/** **THE IFRS 3.32 CONTINGENT SHAPE** (0260 §1's
 * ck_business_combinations_contingent_shape mirrored at the service): a
 * nonzero contingent consideration carries its liability/equity
 * classification + its evidence (the equity class NEVER remeasured
 * after acquisition; the remeasurement arm is W-305's); 422. */
export class CombinationContingentInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "COMBINATION_CONTINGENT_INVALID",
      `The contingent consideration is invalid: ${detail} (a nonzero contingent fair value carries its IFRS 3.32 class — LIABILITY or EQUITY — and its cited evidence; the equity class is never remeasured after acquisition) / البدل المشروط غير صالح: قيمة غير صفرية تستلزم التصنيف والدليل`,
      { detail },
    );
  }
}

/** The NCI band + the goodwill-method election floor (0260 §1's
 * ck_business_combinations_nci_band +
 * ck_business_combinations_method_required_with_nci mirrored at the
 * service: 0..100 with at most two decimals, and a present NCI carries
 * its PARTIAL/FULL goodwill-method election; 422). */
export class CombinationNciInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "COMBINATION_NCI_INVALID",
      `The NCI at acquisition is invalid: ${detail} (the percentage band is 0..100 with at most two decimals, and a present NCI carries its PARTIAL/FULL goodwill-method election — never a guessed method) / نسبة الحصص غير المسيطرة غير صالحة`,
      { detail },
    );
  }
}

/** **THE D-05 EVIDENCE LAW at the acquisition plane** — no combination
 * without its cited acquisition agreement (0260 §1's source_evidence
 * NOT NULL the final belt, the service floor the seam; the
 * no-fabricated-fair-value law; 422). */
export class CombinationEvidenceRequiredError extends DomainError {
  constructor(code: string) {
    super(
      "COMBINATION_EVIDENCE_REQUIRED",
      `The combination '${code}' requires its source evidence — no acquisition without its cited agreement (the D-05 worksheet law: cite the purchase agreement, the SPA, or the board resolution that evidences the acquisition) / يستوجب الاندماج دليلًا مصدريًا موثقًا — لا استحواذ بلا اتفاق موثق`,
      { code },
    );
  }
}

/** **THE SoD REFUSAL** — the author of a combination can never be its
 * approver (the 0265 ifrs.combinations.approve authority's own law —
 * arbitrary allocations distort goodwill, so the approval is a
 * DIFFERENT person's act; the ISLAMIC_FINANCE_SOD_REFUSED /
 * CGU_SOD_REFUSED register-floor precedent verbatim: the typed
 * rejection with ZERO residue, the row stays DRAFT, the guarded
 * UPDATE never fires; 409). */
export class CombinationSodRefusedError extends DomainError {
  constructor(details: { combinationId: string; createdBy: string; actorId: string }) {
    super(
      "COMBINATION_SOD_REFUSED",
      `Business-combination approval refused (separation of duties): combination ${details.combinationId} was authored by ${details.createdBy} — the author never approves what they authored (a different approver holding ifrs.combinations.approve must approve the acquisition) / رفض اعتماد اندماج الأعمال (فصل المهام): المُعِدّ لا يعتمد ما أعدّه`,
      details,
    );
  }
}

/** The register's status ladder guard (DRAFT → APPROVED → COMPLETED →
 * RETIRED; COMPLETED is the W-304 posting engine's own flip and RETIRED
 * is terminal — a retired/completed combination never re-enters the
 * ladder; the D-03 register law: terminals are UPDATEs, never deletes;
 * every illegal move refuses typed, never a silent no-op; 409). */
export class CombinationStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "COMBINATION_STATUS_INVALID",
      `The combination status move '${from}' → '${to}' is not on the register's ladder (DRAFT → APPROVED → COMPLETED → RETIRED: the approval is a different approver's act, COMPLETED is the posting engine's own flip, RETIRED never re-enters) / حركة الحالة غير جائزة في سلّم السجل`,
      { from, to },
    );
  }
}

/** The register's honest not-found (A7 parity — unknown and foreign
 * ids render identically under RLS; 404). */
export class CombinationNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "COMBINATION_NOT_FOUND",
      `The business combination '${id}' does not exist on this tenant's register / الاندماج غير موجود`,
      { id },
    );
  }
}

/** The PPA worksheet line's type/amount floors (0260 §2's CHECKs
 * mirrored at the service: the closed ASSET/LIABILITY vocabulary, the
 * nonnegative ≤4dp amounts — carrying vs fair value; 422). */
export class PpaAllocationInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PPA_ALLOCATION_INVALID",
      `The PPA allocation line is invalid: ${detail} (the line is an identifiable ASSET or LIABILITY at a nonnegative fair value with at most four decimals, vs the acquiree's carrying amount — numeric(19,4), never a JS float) / بند التوزيع غير صالح: أصل أو التزام بقيمة عادلة غير سالبة`,
      { detail },
    );
  }
}

/** **THE D-05 WORKSHEET LAW at the line plane** (the ecl_rates class
 * verbatim — the strongest form, at the schema floor 0260 §2's
 * source_evidence NOT NULL): no fair value without its cited source —
 * absent/blank is the typed refusal, zero writes; no fabricated fair
 * value ever posts; 422). */
export class PpaAllocationEvidenceRequiredError extends DomainError {
  constructor(combinationId: string) {
    super(
      "PPA_ALLOCATION_EVIDENCE_REQUIRED",
      `The PPA allocation line requires its source evidence — no fair value without its cited source (the D-05 REQUIRES_VERIFICATION worksheet law: cite the valuation study, the appraisal, or the agreement schedule that evidences the fair value) / تتطلب قيمة التوزيع العادلة دليلًا مصدريًا موثقًا — لا قيمة بلا دليل`,
      { combinationId },
    );
  }
}

/** The worksheet's state floor (the D-03 append-only ledger's own
 * window): lines append while the combination is DRAFT or APPROVED
 * (the IFRS 3 measurement-period posture); a COMPLETED combination's
 * worksheet is FROZEN (posted facts — the engine's own journals consumed
 * the fold; corrections ride the engine's reversal class) and a RETIRED
 * combination appends nothing; 409). */
export class PpaAllocationStatusError extends DomainError {
  constructor(status: string) {
    super(
      "PPA_ALLOCATION_STATUS_INVALID",
      `The combination's worksheet is closed to new lines (status '${status}' — the PPA ledger appends only while DRAFT or APPROVED; a posted combination's worksheet is frozen, its corrections the engine's own reversal class) / جدول التوزيع مغلق أمام البنود الجديدة`,
      { status },
    );
  }
}

/** The correction model's own shape floor (0260 §2's
 * ck_ppa_allocations_reversal_shape at the service seam): a REVERSAL
 * row references an ORIGINAL line of the SAME combination that is not
 * already reversed — never a reversal of a reversal, never a reversal
 * across combinations (A7 parity renders a foreign line identically);
 * 409). */
export class PpaReversalInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PPA_REVERSAL_INVALID",
      `The PPA correction is invalid: ${detail} (a correction is a REVERSAL row referencing an ORIGINAL line of the same combination that is not already reversed — corrections are reversing movements, never edits) / التصحيح غير صالح: صف عكسي يحيل إلى بند أصلي غير معكوس`,
      { detail },
    );
  }
}

/** The PPA line's honest not-found (A7 parity; 404). */
export class PpaAllocationNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "PPA_ALLOCATION_NOT_FOUND",
      `The PPA allocation line '${id}' does not exist on this tenant's register / بند التوزيع غير موجود`,
      { id },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-304 — T-03, CR-43, L2-06/IFRS 3) — THE COMBINATION POSTING
// ENGINE's typed errors (the 0260 §1 header's own promise landing with its
// writer wave):
//
// - **THE BR-114 COMPLETENESS GATE** — the combination journal balances
//   only against a COMPLETE allocation: no live worksheet lines (the
//   originalCount − reversedCount fold mismatch — every ORIGINAL negated,
//   or the ledger empty) or any live ORIGINAL line still floating on the
//   D-05 REQUIRES_VERIFICATION posture (a fair value the approver never
//   saw) REFUSES the posting typed with ZERO residue — no partial
//   combinations, no goodwill from an incomplete allocation;
// - **THE IDEMPOTENCE REFUSAL** — a COMPLETED combination never
//   re-posts: the re-post attempt is the typed refusal naming the
//   standing journal link (ZERO residue — the 066 engine idempotence
//   laws, the one-journal-per-run class);
// - the posting act's input floors (the acquiring CGU the D-07 goodwill
//   landing requires, the derived goodwill-code shape);
// - the base-currency law (a non-base acquisition currency refuses
//   typed — never a guessed exchange rate; the grants-wave class);
// - the consolidation-entry preconditions (the parties share ONE
//   consolidation group, the acquisition date sits in an OPEN
//   bookkeeping period — the 034 machinery's own register shape).
// ---------------------------------------------------------------------------

/** **THE BR-114 COMPLETENESS REFUSAL** — the PPA fold is incomplete: the
 * combination journal balances only against a COMPLETE allocation (no
 * live ORIGINAL lines — the originalCount − reversedCount mismatch — or
 * any live line still REQUIRES_VERIFICATION: the approver never saw its
 * fair value); the typed refusal with ZERO residue — no journal, no
 * goodwill record, no consolidation entry, the row stays APPROVED; 422). */
export class PpaAllocationIncompleteError extends DomainError {
  constructor(detail: string) {
    super(
      "PPA_ALLOCATION_INCOMPLETE",
      `The purchase-price allocation is incomplete: ${detail} (the combination journal balances only against a COMPLETE allocation — every fair value approved, at least one live line; no partial combinations) / توزيع ثمن الشراء غير مكتمل: لا يُقيَّد الدمج إلا على توزيع مكتمل معتمد بالكامل`,
      { detail },
    );
  }
}

/** **THE IDEMPOTENCE REFUSAL** — a COMPLETED combination never re-posts:
 * the posting act is once-per-combination (the INV-013 single-use source
 * key + the status ladder's own belt); the typed refusal names the
 * standing journal link, ZERO residue; 409). */
export class CombinationAlreadyPostedError extends DomainError {
  constructor(code: string, journalId: string | null) {
    super(
      "COMBINATION_ALREADY_POSTED",
      `The combination '${code}' is already COMPLETED${journalId === null ? "" : ` — its acquisition journal is '${journalId}'`} (a combination posts exactly once; the measurement-period corrections ride a new combination) / تم إقفال الدمج بقيد واحد لا يتكرر`,
      { code, journalId },
    );
  }
}

/** The posting act's own input floor (the acquiring CGU the D-07 goodwill
 * landing requires on the goodwill arm, the derived goodwill-code shape
 * when the caller supplies none); 422. */
export class CombinationPostingInputError extends DomainError {
  constructor(detail: string) {
    super(
      "COMBINATION_POSTING_INPUT_INVALID",
      `The combination posting act's input is invalid: ${detail} / مدخلات ترحيل الدمج غير صالحة`,
      { detail },
    );
  }
}

/** **THE BASE-CURRENCY LAW** (the grants-wave class verbatim): the
 * acquisition journal posts at the tenant's base currency — a
 * combination denominated in another currency refuses typed (never a
 * guessed exchange rate; the FX translation rides the 034 machinery's
 * own dated-rate substrate); 422). */
export class CombinationCurrencyUnsupportedError extends DomainError {
  constructor(currencyCode: string, baseCurrency: string) {
    super(
      "COMBINATION_CURRENCY_UNSUPPORTED",
      `The acquisition currency '${currencyCode}' is not the tenant's base currency '${baseCurrency}' (the combination journal posts at base — restate the consideration in base or ride the consolidation machinery's dated rates; never a guessed rate) / عملة الاستحواذ ليست العملة الأساسية للمستأجر`,
      { currencyCode, baseCurrency },
    );
  }
}

/** The consolidation-entry preconditions (the 034 machinery's own
 * register shape, D-10 additive): the acquirer and the acquiree must
 * share ONE ACTIVE consolidation group (the acquisition-time entry pairs
 * them) and the acquisition date must sit in an OPEN bookkeeping period
 * (the entry's own fiscal anchor); 409. */
export class CombinationConsolidationStateError extends DomainError {
  constructor(detail: string) {
    super(
      "COMBINATION_CONSOLIDATION_STATE_INVALID",
      `The acquisition-time consolidation entry cannot land: ${detail} (the parties must share one ACTIVE consolidation group and the acquisition date must sit in an OPEN period — the 034 machinery's own register shape) / لا يمكن إقفال قيد التوحيد: يجب وحدة المجموعة وفتح الفترة المحاسبية`,
      { detail },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-305 — T-04, CR-43, L2-06/IFRS 3) — THE CONTINGENT
// CONSIDERATION's typed errors (the 0260 §1 contingent fields' own writer
// wave — the IFRS 3.32 instrument-class law):
//
// - **THE IFRS 3.32 LAW** — an equity-classified contingent consideration
//   is NEVER remeasured after acquisition: the acquisition-date
//   classification is FINAL (its subsequent settlement stays in equity,
//   never a P&L remeasurement); the attempted remeasurement is the typed
//   refusal with ZERO residue;
// - the liability-class remeasurement floors: **THE D-05 EVIDENCE LAW at
//   the remeasurement plane** (no new fair value without its cited
//   source — the same law as the PPA worksheet's line floor), the
//   canonical amount + ISO measurement-date shapes, the honest
//   absent-instrument refusal, and the zero-delta no-op refusal (a zero
//   journal never posts — the EclRunNoOpError class).
// ---------------------------------------------------------------------------

/** **THE IFRS 3.32 LAW** — the equity-classified contingent consideration is
 * NEVER remeasured after acquisition (the classification at the
 * acquisition date is final: an equity-class instrument's subsequent
 * settlement stays in equity — the P&L remeasurement class is the
 * LIABILITY arm ONLY); the attempted remeasurement refuses typed with
 * ZERO residue — no journal, no run, the carrying fold untouched; 409). */
export class ContingentConsiderationEquityClassError extends DomainError {
  constructor(details: { combinationId: string; code: string }) {
    super(
      "CONTINGENT_CONSIDERATION_EQUITY_CLASS",
      `The contingent consideration of the combination '${details.code}' is classified EQUITY at the acquisition date — an equity-classified contingent consideration is NEVER remeasured after acquisition (IFRS 3.32: the acquisition-date classification is final, its settlement stays in equity; only the liability class remeasures through profit or loss) / البدل المشروط المصنف أداة حقوق ملكية لا يُعاد قياسه بعد الاستحواذ — التصنيف بتاريخ الاستحواذ نهائي`,
      details,
    );
  }
}

/** The honest absent-instrument refusal — the combination carries no
 * contingent consideration (the acquisition-date fair value is zero, so
 * the 0260 §1 shape law holds class + evidence NULL): there is no
 * instrument to remeasure; 409). */
export class ContingentConsiderationAbsentError extends DomainError {
  constructor(code: string) {
    super(
      "CONTINGENT_CONSIDERATION_ABSENT",
      `The combination '${code}' carries no contingent consideration (the acquisition-date fair value is zero — there is no instrument to remeasure) / لا يوجد بدل مشروط على هذا الاندماج`,
      { code },
    );
  }
}

/** The new fair value's shape floor (the canonical money shape at the
 * remeasurement plane — nonnegative, at most four decimals, never a JS
 * float; numeric(19,4), never a guessed default); 422). */
export class ContingentConsiderationAmountInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "CONTINGENT_CONSIDERATION_AMOUNT_INVALID",
      `The contingent-consideration fair value is invalid: ${detail} (a nonnegative amount with at most four decimals — the instrument's new fair value at the measurement date, numeric(19,4)) / القيمة العادلة الجديدة غير صالحة: غير سالبة بأربع منازل عشرية على الأكثر`,
      { detail },
    );
  }
}

/** The measurement date's shape floor (a real ISO calendar date — the
 * round-trip proof, never a guessed parse; the remeasurement journal's
 * own entry date); 422). */
export class ContingentConsiderationDateInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "CONTINGENT_CONSIDERATION_DATE_INVALID",
      `The contingent-consideration measurement date is invalid: ${detail} (a real ISO calendar date YYYY-MM-DD — the remeasurement's own reporting date, the journal's entry date) / تاريخ القياس غير صالح`,
      { detail },
    );
  }
}

/** **THE D-05 EVIDENCE LAW at the remeasurement plane** — no new fair
 * value without its cited source (the same law as the PPA worksheet's
 * line floor: cite the valuation study, the earn-out schedule, or the
 * agreement amendment that evidences the remeasured fair value; the
 * typed refusal, zero journals — no fabricated fair value ever posts);
 * 422). */
export class ContingentConsiderationEvidenceRequiredError extends DomainError {
  constructor(combinationId: string) {
    super(
      "CONTINGENT_CONSIDERATION_EVIDENCE_REQUIRED",
      `The contingent-consideration remeasurement requires its source evidence — no new fair value without its cited source (the D-05 law: cite the valuation study, the earn-out schedule, or the agreement amendment that evidences the remeasured fair value) / تتطلب إعادة القياس دليلًا مصدريًا موثقًا — لا قيمة جديدة بلا دليل`,
      { combinationId },
    );
  }
}

/** The zero-delta no-op refusal (the EclRunNoOpError class verbatim — the
 * new fair value equals the current carrying: nothing to remeasure, a
 * zero journal never posts; the typed refusal with ZERO residue); 422). */
export class ContingentConsiderationNoOpError extends DomainError {
  constructor(code: string, carrying: string) {
    super(
      "CONTINGENT_CONSIDERATION_NO_OP",
      `The contingent-consideration remeasurement of the combination '${code}' is a no-op (the new fair value equals the current carrying ${carrying} — nothing to remeasure, a zero journal never posts) / لا تغيير في القيمة العادلة — لا يُقيَّد قيد صفري`,
      { code, carrying },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-306 — T-05, CR-43, L2-07/IFRS 2) — THE SHARE-BASED-PAYMENTS
// family's typed errors (the 0261 sbp_plans/sbp_grants registers' own
// writer wave — the plans/grants + the vesting ladder + the forfeiture
// reversal + the cash-settled remeasurement):
//
// - **THE D-05 MODEL-INPUTS LAW at the grant plane** — no grant-date fair
//   value without its sourced model inputs: every valuation input
//   (the share price, the volatility, the expected life…) carries its
//   cited evidence; an un-evidenced input is the typed refusal with
//   ZERO writes (no fabricated prices, ever — the PPA worksheet's
//   line-floor class + the grant's own source-evidence floor);
// - **THE IFRS 2.13 LAW** — an equity-settled grant is NEVER remeasured
//   after the grant date (the grant-date fair value is final; only the
//   cash-settled class remeasures through P&L per period): the
//   attempted remeasurement is the typed refusal with ZERO residue —
//   the W-305 ContingentConsiderationEquityClassError's own shape;
// - the vesting state machine's honest floors (the status ladder — a
//   VESTED grant never forfeits, a FORFEITED grant never re-enters;
//   the schedule-complete refusal; the unknown/already-met conditions);
// - the forfeiture law (the DRAFT arm refuses — nothing posted to
//   reverse; the vested slices NEVER reverse);
// - the cash-settled remeasurement floors (the canonical amount + the
//   ISO measurement date + **THE D-05 EVIDENCE LAW at the remeasurement
//   plane** + the zero-delta no-op — the W-305 contingent class verbatim).
// ---------------------------------------------------------------------------

/** The plan register's code shape floor (the uq pair's own tenant-unique
 * reading — the RelatedPartyCodeShape class; 422). */
export class SbpPlanCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "SBP_PLAN_CODE_INVALID",
      `The SBP plan code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز خطة المدفوعات على أساس الأسهم لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The create act's explicit code is already taken on the tenant's own
 * plan register (the uq floor — the honest conflict, never a silent
 * overwrite; 409). */
export class SbpPlanCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "SBP_PLAN_CODE_CONFLICT",
      `A share-based-payment plan already exists with the code '${code}' / توجد خطة مدفوعات على أساس الأسهم بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/** The plan authoring act's own input floor (the name/description/
 * vesting-months band + the settlement-class vocabulary is its own typed
 * error below; 422). */
export class SbpPlanInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "SBP_PLAN_INPUT_INVALID",
      `The SBP plan input is invalid: ${detail} / مدخلات خطة المدفوعات على أساس الأسهم غير صالحة`,
      { detail },
    );
  }
}

/** The settlement-class guard (0261 §1's CHECK vocabulary mirrored at the
 * service BEFORE the insert — the typed refusal at the seam, the
 * constraint as the final belt: the journal discipline is decided by the
 * class — the equity class freezes the grant-date fair value, the cash
 * class remeasures through the engine; 422). */
export class SbpSettlementInvalidError extends DomainError {
  constructor(settlementType: string) {
    super(
      "SBP_SETTLEMENT_TYPE_INVALID",
      `The settlement type '${settlementType}' is not a member of the closed IFRS 2 vocabulary (EQUITY_SETTLED · CASH_SETTLED — the class decides the journal discipline: the equity class freezes the grant-date fair value, the cash class remeasures each period through the engine) / أسلوب التسوية ليس من التصنيف المعتمد وفق المعيار الدولي ٢`,
      { settlementType },
    );
  }
}

/** The vesting-conditions ladder floor (0261 §1's jsonb — a non-empty
 * array of typed conditions {SERVICE · PERFORMANCE · MARKET} each with
 * its own non-blank description; the service condition rides the
 * vesting period, the performance/market conditions ride the grant's
 * conditions_met tracking; 422). */
export class SbpVestingConditionsInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "SBP_VESTING_CONDITIONS_INVALID",
      `The vesting-conditions ladder is invalid: ${detail} (a non-empty array of typed conditions — SERVICE · PERFORMANCE · MARKET — each with its own non-blank description; the service condition rides the vesting period, the performance/market conditions ride the grant's conditions_met tracking) / شروط الاستحقاق غير صالحة: قائمة غير فارغة من الشروط المصنفة مع وصف واضح لكل شرط`,
      { detail },
    );
  }
}

/** The plan register's honest not-found (A7 parity: unknown and foreign
 * render identically under RLS; 404). */
export class SbpPlanNotFoundError extends DomainError {
  constructor(planId: string) {
    super(
      "SBP_PLAN_NOT_FOUND",
      `No share-based-payment plan resolves for '${planId}' / لا توجد خطة مدفوعات على أساس الأسهم بهذا المعرف`,
      { planId },
    );
  }
}

/** The plan register's status ladder (DRAFT → ACTIVE → RETIRED — the
 * terminal UPDATE, never a delete; the honest refusal names the act;
 * 409). */
export class SbpPlanStatusInvalidError extends DomainError {
  constructor(status: string, expected: string) {
    super(
      "SBP_PLAN_STATUS_INVALID",
      `The SBP plan is '${status}' — the act requires ${expected} (the register's status ladder: DRAFT → ACTIVE → RETIRED, the terminals are UPDATEs never deletes) / حالة الخطة لا تسمح بهذا الإجراء`,
      { status, expected },
    );
  }
}

/** The retire act's in-flight floor — a plan with grants still
 * DRAFT/ACTIVE never retires (the register would strand live grants on
 * a retired plan — the typed refusal with ZERO residue; 409). */
export class SbpPlanRetiresInFlightError extends DomainError {
  constructor(details: { planId: string; inFlight: number }) {
    super(
      "SBP_PLAN_RETIRES_IN_FLIGHT_GRANTS",
      `The SBP plan still carries ${String(details.inFlight)} in-flight grant(s) (DRAFT/ACTIVE) — retire or forfeit them first (a retired plan never strands live grants) / لا يمكن إيقاف الخطة وتبقى عليها منح قيد الاستحقاق`,
      details,
    );
  }
}

/** The grant register's code shape floor (0261 §2's varchar(40) + the
 * uq pair's own tenant-unique reading; 422). */
export class SbpGrantCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "SBP_GRANT_CODE_INVALID",
      `The SBP grant code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز المنحة لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The create act's explicit code is already taken on the tenant's own
 * grant register (the uq floor; 409). */
export class SbpGrantCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "SBP_GRANT_CODE_CONFLICT",
      `A share-based-payment grant already exists with the code '${code}' / توجد منحة بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/** The grant issuance act's own input floor (the ISO grant date, the
 * positive units, the non-negative fair value per unit — the canonical
 * shapes at 4dp/6dp, never a JS float; 422). */
export class SbpGrantInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "SBP_GRANT_INPUT_INVALID",
      `The SBP grant input is invalid: ${detail} / مدخلات المنحة غير صالحة`,
      { detail },
    );
  }
}

/** **THE D-05 MODEL-INPUTS LAW at the grant plane** — the grant-date
 * fair value's model inputs are the sourced worksheet: every input
 * carries its own name, its value, and its cited evidence; an
 * un-shaped/un-sourced input set is the typed refusal with ZERO writes
 * (no fabricated prices, ever — the PPA worksheet's line-floor class);
 * 422). */
export class SbpModelInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "SBP_MODEL_INPUT_INVALID",
      `The grant-date fair value's model inputs are invalid: ${detail} (the D-05 worksheet law: a non-empty array of {name, value, evidence} — every valuation input carries its cited source; no fabricated prices ever post) / مدخلات التقييم غير صالحة: كل مدخل يحتاج اسمًا وقيمة ودليلًا موثقًا`,
      { detail },
    );
  }
}

/** **THE D-05 EVIDENCE LAW at the grant plane** — no grant without its
 * cited source (the grant's own act — the board resolution, the
 * employment agreement, the valuation report; the typed refusal, zero
 * writes); 422). */
export class SbpGrantEvidenceRequiredError extends DomainError {
  constructor(planCode: string) {
    super(
      "SBP_GRANT_EVIDENCE_REQUIRED",
      `The share-based-payment grant on the plan '${planCode}' requires its source evidence — no grant without its cited source (the D-05 law: cite the board resolution, the employment agreement, or the valuation report that evidences the grant) / تتطلب المنحة دليلًا مصدريًا موثقًا — لا منحة بلا دليل`,
      { planCode },
    );
  }
}

/** The employee link's honest not-found (the 029/046 payroll register's
 * own row — the cross-module read-only probe; A7 parity: unknown and
 * foreign ids render identically under RLS; 404). */
export class SbpEmployeeNotFoundError extends DomainError {
  constructor(employeeId: string) {
    super(
      "SBP_EMPLOYEE_NOT_FOUND",
      `No employee resolves for '${employeeId}' (the grant's employee link — the payroll register's own row, read-only) / لا يوجد موظف بهذا المعرف`,
      { employeeId },
    );
  }
}

/** The grant register's honest not-found (A7 parity; 404). */
export class SbpGrantNotFoundError extends DomainError {
  constructor(grantId: string) {
    super(
      "SBP_GRANT_NOT_FOUND",
      `No share-based-payment grant resolves for '${grantId}' / لا توجد منحة بهذا المعرف`,
      { grantId },
    );
  }
}

/** The grant's vesting state machine (DRAFT → ACTIVE → VESTED/FORFEITED
 * — the per-grant unvested → vested/forfeited machine across the
 * schedule; the honest refusal names the act; 409). */
export class SbpGrantStatusInvalidError extends DomainError {
  constructor(status: string, expected: string) {
    super(
      "SBP_GRANT_STATUS_INVALID",
      `The SBP grant is '${status}' — the act requires ${expected} (the vesting state machine: DRAFT → ACTIVE → VESTED/FORFEITED, the terminals are UPDATEs never deletes; the vested slices never reverse) / حالة المنحة لا تسمح بهذا الإجراء`,
      { status, expected },
    );
  }
}

/** **THE FORFEITURE LAW's DRAFT floor** — the forfeiture reverses the
 * posted pattern; a grant with NO posted vesting slice refuses typed
 * with ZERO residue (the DRAFT close-out is the retire act, never a
 * forfeiture); 409). */
export class SbpForfeitureFlipsRecognitionError extends DomainError {
  constructor(details: { grantId: string; status: string }) {
    super(
      "SBP_FORFEITURE_FLIPS_RECOGNITION",
      `The SBP grant's forfeiture reverses the posted pattern — a '${details.status}' grant carries no posted vesting slice to reverse (the DRAFT close-out is the retire act; the green flip ALWAYS posts the reversal of the unvested posted slices, the vested slices NEVER reverse) / المصادرة تعكس النمط المرحّل — لا مصادرة قبل الاعتراف`,
      details,
    );
  }
}

/** The recognition ladder's own completion refusal — every schedule row
 * is posted (the manual ladder is complete; the zero-residue typed
 * refusal, never a second journal on a posted seq); 409). */
export class SbpScheduleCompleteError extends DomainError {
  constructor(code: string, rows: number) {
    super(
      "SBP_SCHEDULE_COMPLETE",
      `The SBP grant '${code}' has posted all ${String(rows)} vesting-slice row(s) — the recognition schedule is complete (the ladder is closed; the vesting act or the forfeiture act are the next moves) / اكتمل جدول الاعتراف — كل الدفعات مرحّلة`,
      { code, rows },
    );
  }
}

/** The explicit seq's own floor (the manual ladder's row index — an
 * integer 1…N over the grant's own schedule; 422). */
export class SbpScheduleSeqInvalidError extends DomainError {
  constructor(seq: number, rows: number) {
    super(
      "SBP_SCHEDULE_SEQ_INVALID",
      `The vesting-slice seq ${String(seq)} is not an integer 1…${String(rows)} (the grant's own schedule rows) / رقم الدفعة خارج نطاق الجدول`,
      { seq, rows },
    );
  }
}

/** The vesting-condition tracking's unknown-condition floor (the
 * recorded condition must sit on the PLAN's own conditions ladder —
 * never a free-text condition; 422). */
export class SbpConditionUnknownError extends DomainError {
  constructor(details: { condition: string; planCode: string }) {
    super(
      "SBP_CONDITION_UNKNOWN",
      `The condition '${details.condition}' is not on the plan '${details.planCode}' vesting-conditions ladder (the tracking records the plan's own conditions — SERVICE · PERFORMANCE · MARKET — never a free-text condition) / الشرط ليس من شروط الخطة المعتمدة`,
      details,
    );
  }
}

/** The vesting-condition tracking's already-met floor (a condition met
 * is a fact once recorded — the append-only discipline; 409). */
export class SbpConditionAlreadyMetError extends DomainError {
  constructor(details: { condition: string; metAt: string }) {
    super(
      "SBP_CONDITION_ALREADY_MET",
      `The condition '${details.condition}' is already met (recorded ${details.metAt} — the conditions_met tracking is append-only) / الشرط مسجل مستوفى بالفعل`,
      details,
    );
  }
}

/** The VESTED flip's own floors — the vesting act requires the COMPLETE
 * schedule (every row posted) + EVERY plan condition met (the SERVICE
 * condition is satisfied by the completed vesting period; the
 * performance/market conditions are recorded facts); 409). */
export class SbpVestingIncompleteError extends DomainError {
  constructor(details: { code: string; posted: number; rows: number; unmet: string[] }) {
    super(
      "SBP_VESTING_INCOMPLETE",
      `The SBP grant '${details.code}' is not yet vested: ${String(details.posted)}/${String(details.rows)} vesting-slice row(s) posted${details.unmet.length === 0 ? "" : `; the unmet condition(s): ${details.unmet.join(" · ")}`} (the SERVICE condition is satisfied by the completed vesting period; the performance/market conditions are recorded facts) / المنحة لم تكتمل شروط استحقاقها بعد`,
      details,
    );
  }
}

/** **THE IFRS 2.13 LAW** — an equity-settled grant is NEVER remeasured
 * after the grant date (the grant-date fair value is final; the
 * subsequent settlement stays in equity): the attempted remeasurement
 * is the typed refusal with ZERO residue — no journal, no run, the
 * carrying untouched; only the CASH-settled class remeasures through
 * P&L per period (the W-305 ContingentConsiderationEquityClassError's
 * own shape); 409). */
export class SbpEquitySettledRemeasureError extends DomainError {
  constructor(details: { grantId: string; code: string }) {
    super(
      "SBP_EQUITY_SETTLED_REMEASURE",
      `The SBP grant '${details.code}' is EQUITY_SETTLED — an equity-settled grant is NEVER remeasured after the grant date (IFRS 2.13: the grant-date fair value is final, its settlement stays in equity; only the cash-settled class remeasures through profit or loss each period) / المنحة المسواة بأسهم لا تُعاد قياسها بعد تاريخ المنح — القيمة العادلة بتاريخ المنح نهائية وفق المعيار الدولي ٢`,
      details,
    );
  }
}

/** The cash-settled remeasurement's canonical amount floor (a
 * non-negative amount at most four decimals — the liability's new fair
 * value at the measurement date, numeric(19,4), never a JS float; 422). */
export class SbpRemeasurementAmountInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "SBP_REMEASUREMENT_AMOUNT_INVALID",
      `The cash-settled remeasurement's new fair value is invalid: ${detail} (a nonnegative amount with at most four decimals — the liability's new fair value at the measurement date) / القيمة العادلة الجديدة غير صالحة: غير سالبة بأربع منازل عشرية على الأكثر`,
      { detail },
    );
  }
}

/** The cash-settled remeasurement's ISO date floor (a real calendar date
 * — the remeasurement's own reporting date, the journal's entry date;
 * 422). */
export class SbpRemeasurementDateInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "SBP_REMEASUREMENT_DATE_INVALID",
      `The cash-settled remeasurement's measurement date is invalid: ${detail} (a real ISO calendar date YYYY-MM-DD — the remeasurement's own reporting date) / تاريخ القياس غير صالح`,
      { detail },
    );
  }
}

/** **THE D-05 EVIDENCE LAW at the remeasurement plane** — no new fair
 * value without its cited source (cite the revaluation study or the
 * agreement amendment that evidences the remeasured liability; the
 * typed refusal, zero journals — the W-305 contingent class verbatim);
 * 422). */
export class SbpRemeasurementEvidenceRequiredError extends DomainError {
  constructor(grantId: string) {
    super(
      "SBP_REMEASUREMENT_EVIDENCE_REQUIRED",
      `The cash-settled remeasurement requires its source evidence — no new fair value without its cited source (the D-05 law: cite the revaluation study or the agreement amendment that evidences the remeasured liability) / تتطلب إعادة القياس دليلًا مصدريًا موثقًا — لا قيمة جديدة بلا دليل`,
      { grantId },
    );
  }
}

/** The cash-settled remeasurement's zero-delta no-op refusal (the new
 * fair value equals the current liability carrying — a zero journal
 * never posts; the EclRunNoOpError class verbatim); 422). */
export class SbpRemeasurementNoOpError extends DomainError {
  constructor(code: string, carrying: string) {
    super(
      "SBP_REMEASUREMENT_NO_OP",
      `The cash-settled remeasurement of the grant '${code}' is a no-op (the new fair value equals the current liability carrying ${carrying} — nothing to remeasure, a zero journal never posts) / لا تغيير في القيمة العادلة — لا يُقيَّد قيد صفري`,
      { code, carrying },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-307 — T-06, CR-43, L2-08/IAS 19) — THE DB-PLANS FAMILY's
// typed errors (the W-306 section's own class, appended at this writer
// wave):
// - the plan register's own floors (the code shape, the input band, the
//   3-letter presentation-currency shape, the code conflict, the status
//   wind-down ladder DRAFT → ACTIVE → CLOSED → RETIRED — the terminals
//   are UPDATEs, never deletes, the D-03 register law);
// - **THE SINGLE-CURRENCY LAW at the run plane** — the plan's
//   presentation currency must be the tenant's base currency (the G-87
//   journals post through the engine at base; never a guessed FX rate —
//   the grants-wave class);
// - the valuation run's own floors (the run code, the ISO as-of date,
//   the canonical service-cost/closing-DBO amounts, the code conflict);
// - **THE D-05 EVIDENCE LAW at the valuation plane** — no run without
//   its cited valuation report (the actuary's sourced figures, never a
//   fabricated number);
// - **THE ASSUMPTION-REGISTER SEAM** (the W-307/W-308 division): a run
//   on a plan with no ACTIVE assumption version yet is the typed refusal
//   (the versioned register's authoring act lands at the W-308 writer —
//   the honest seam state, never a guessed rate);
// - the zero-movement no-op refusal (a zero journal never posts — the
//   EclRunNoOpError class verbatim).
// ---------------------------------------------------------------------------

/** The plan register's code shape floor (0262 §1's varchar(40) + the uq
 * pair's own tenant-unique reading — the RelatedPartyCodeShape class;
 * 422). */
export class DbPlanCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "DB_PLAN_CODE_INVALID",
      `The DB plan code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز خطة المزايا المحددة لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The plan authoring act's explicit code is already taken on the
 * tenant's own plan register (the uq floor — the honest conflict, never
 * a silent overwrite; 409). */
export class DbPlanCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "DB_PLAN_CODE_CONFLICT",
      `A defined-benefit plan already exists with the code '${code}' / توجد خطة مزايا محددة بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/** The plan authoring act's own input floor (the name/description/
 * benefit-formula band — the register computes the formula, it never
 * advises; 422). */
export class DbPlanInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "DB_PLAN_INPUT_INVALID",
      `The DB plan input is invalid: ${detail} / مدخلات خطة المزايا المحددة غير صالحة`,
      { detail },
    );
  }
}

/** The plan's presentation-currency shape floor (0262 §1's varchar(3) —
 * a 3-letter ISO code, never a free-text currency; 422). */
export class DbPlanCurrencyInvalidError extends DomainError {
  constructor(currencyCode: string) {
    super(
      "DB_PLAN_CURRENCY_INVALID",
      `The DB plan's presentation currency '${currencyCode}' is not a 3-letter ISO currency code / عملة الخطة ليست رمز عملة من ثلاثة أحرف`,
      { currencyCode },
    );
  }
}

/** The plan register's honest not-found (A7 parity: unknown and foreign
 * render identically under RLS; 404). */
export class DbPlanNotFoundError extends DomainError {
  constructor(planId: string) {
    super(
      "DB_PLAN_NOT_FOUND",
      `No defined-benefit plan resolves for '${planId}' / لا توجد خطة مزايا محددة بهذا المعرف`,
      { planId },
    );
  }
}

/** The plan register's wind-down ladder (DRAFT → ACTIVE → CLOSED →
 * RETIRED — the terminals are UPDATEs, never deletes; the honest
 * refusal names the act's required state: the valuation runs compute
 * only on the ACTIVE register, an ACTIVE plan closes before it retires;
 * 409). */
export class DbPlanStatusInvalidError extends DomainError {
  constructor(status: string, expected: string) {
    super(
      "DB_PLAN_STATUS_INVALID",
      `The DB plan is '${status}' — the act requires ${expected} (the register's wind-down ladder: DRAFT → ACTIVE → CLOSED → RETIRED, the terminals are UPDATEs never deletes) / حالة الخطة لا تسمح بهذا الإجراء`,
      { status, expected },
    );
  }
}

/** **THE SINGLE-CURRENCY LAW at the run plane** — the plan's
 * presentation currency must be the tenant's base currency (the G-87
 * journals post through the engine at base; the FX-plane DB-liability
 * restatement is a later phase's own act, never a guessed rate — the
 * grants-wave class verbatim; 422). */
export class DbPlanCurrencyUnsupportedError extends DomainError {
  constructor(planCurrency: string, baseCurrency: string) {
    super(
      "DB_PLAN_CURRENCY_UNSUPPORTED",
      `The DB plan's presentation currency '${planCurrency}' is not the tenant's base currency '${baseCurrency}' — the G-87 journals post through the engine at base (the FX-plane DB-liability restatement is a later phase's own act, never a guessed rate) / عملة الخطة ليست العملة الأساسية للمستأجر — ترحيل مراكز المزايا بالعملة الأساسية فقط`,
      { planCurrency, baseCurrency },
    );
  }
}

/** The valuation run's code shape floor (0262 §3's varchar(40) + the uq
 * pair's own tenant-unique reading; 422). */
export class DbRunCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "DB_RUN_CODE_INVALID",
      `The valuation run code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز تشغيل التقييم لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The valuation run's explicit code is already taken on the tenant's
 * own run-history ledger (the uq floor; 409). */
export class DbRunCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "DB_RUN_CODE_CONFLICT",
      `A valuation run already exists with the code '${code}' (the run history is append-only — re-runs are new rows under a new code) / يوجد تشغيل تقييم بهذا الرمز بالفعل — سجل التشغيلات ملحق فقط`,
      { code },
    );
  }
}

/** The valuation run's own input floor (the ISO as-of date + the
 * canonical nonnegative service-cost/closing-DBO amounts — 0262 §3's
 * numeric(19,4), never a JS float; 422). */
export class DbRunInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "DB_RUN_INPUT_INVALID",
      `The DB valuation run input is invalid: ${detail} / مدخلات تشغيل التقييم غير صالحة`,
      { detail },
    );
  }
}

/** **THE D-05 EVIDENCE LAW at the valuation plane** — no valuation run
 * without its cited source (cite the actuary's valuation report that
 * evidences the service cost and the measured closing DBO; the typed
 * refusal, zero journals — the PPA/SBP worksheet class); 422). */
export class DbRunEvidenceRequiredError extends DomainError {
  constructor(planId: string) {
    super(
      "DB_RUN_EVIDENCE_REQUIRED",
      `The DB valuation run requires its source evidence — no run without its cited actuarial valuation report (the D-05 law: the service cost and the closing DBO are the actuary's sourced figures, never fabricated numbers) / يتطلب تشغيل التقييم دليلًا مصدريًا موثقًا — تقرير التقييم الاكتواري`,
      { planId },
    );
  }
}

/** **THE ASSUMPTION-REGISTER SEAM** (the W-307/W-308 division): the
 * plan carries no ACTIVE actuarial-assumption version yet — the
 * versioned register's authoring act lands at the W-308 writer
 * (ifrs.actuarial.manage); this wave's computation consumes the register
 * read-only and refuses typed rather than guessing a rate (the honest
 * seam state; 409). */
export class DbPlanAssumptionsMissingError extends DomainError {
  constructor(details: { planId: string; planCode: string }) {
    super(
      "DB_PLAN_ASSUMPTIONS_MISSING",
      `The DB plan '${details.planCode}' carries no ACTIVE actuarial-assumption version yet — author the discount-rate/salary-growth/mortality/turnover set first (the versioned assumption register's authoring act; never a guessed rate) / لا توجد نسخة افتراضات اكتوارية نشطة للخطة — أسجل الافتراضات أولًا ولا تخمين أبدًا`,
      details,
    );
  }
}

/** The valuation run's zero-movement no-op refusal (the service cost +
 * the net interest + the remeasurement all zero — a zero journal never
 * posts; the EclRunNoOpError class verbatim); 422). */
export class DbRunNoOpError extends DomainError {
  constructor(planCode: string) {
    super(
      "DB_RUN_NO_OP",
      `The DB valuation run of the plan '${planCode}' is a no-op (the service cost, the net interest, and the remeasurement are all zero — nothing to post, a zero journal never posts) / لا حركة في التقييم — لا يُقيَّد قيد صفري`,
      { planCode },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-308 — T-07, CR-43, L2-09/IAS 19) — THE ACTUARIAL-ASSUMPTIONS
// FAMILY's typed errors (the W-307 section's own class, appended at this
// writer wave — the master plan's W-308 row: the versioned register + the
// run-history board + the ±reasonable-shift sensitivity disclosure):
// - the versioned register's own floors (the code shape, the canonical
//   rate shapes + the 0262 §2's 0…100 band, the mortality-table citation
//   band, the ISO effective-from date, the code conflict);
// - **THE D-05 SOURCED-RATE LAW at the assumption plane** — no version
//   without its cited source (EVERY rate — the discount rate, the salary
//   growth, the mortality table, the turnover — carries its evidence; the
//   ecl_rates/BR-113 class verbatim: no fabricated rates, ever);
// - **THE ONE-ACTIVE SUPERSEDE LADDER** — the DRAFT → ACTIVE flip via the
//   superseding act (a superseding version is a NEW row with a strictly
//   later effective_from; the prior ACTIVE version RETIRES as an UPDATE,
//   never a delete) + the RETIRED terminal's honest refusals;
// - the run-history board's honest not-found (A7 parity: unknown and
//   foreign render identically under RLS);
// - **THE ±SENSITIVITY DISCLOSURE FLOORS** — the arm vocabulary (the four
//   assumption kinds × the UP/DOWN directions), the canonical shapes, the
//   symmetric ±pair law (every assumption present carries BOTH its
//   directions — a lone direction is an incomplete disclosure), the
//   direction-consistency law (an UP shift is numerically above the
//   baseline) + **THE D-05 EVIDENCE LAW at the sensitivity plane** (the
//   measured DBO under each shift is the actuary's sourced figure, never
//   a fabricated number).
// ---------------------------------------------------------------------------

/** The assumption register's code shape floor (0262 §2's varchar(40) + the
 * uq pair's own tenant-unique reading — the RelatedPartyCodeShape class;
 * 422). */
export class ActuarialAssumptionCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "ACTUARIAL_ASSUMPTION_CODE_INVALID",
      `The actuarial-assumption code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز الافتراضات الاكتوارية لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The authoring act's explicit code is already taken on the tenant's own
 * assumption register (the uq floor — the honest conflict; versions are
 * NEW rows: the superseding version lands under a new code; 409). */
export class ActuarialAssumptionCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "ACTUARIAL_ASSUMPTION_CODE_CONFLICT",
      `An actuarial-assumption version already exists with the code '${code}' (versions are NEW rows — author the superseding version under a new code) / يوجد إصدار افتراضات بهذا الرمز — الإصدارات صفوف جديدة برمز جديد`,
      { code },
    );
  }
}

/** The authoring act's own input floor (the canonical rate shapes + the
 * 0262 §2's 0…100 band · the mortality-table citation band · the ISO
 * effective-from date; 422). */
export class ActuarialAssumptionInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "ACTUARIAL_ASSUMPTION_INPUT_INVALID",
      `The actuarial-assumption input is invalid: ${detail} / مدخلات الافتراضات الاكتوارية غير صالحة`,
      { detail },
    );
  }
}

/** **THE D-05 SOURCED-RATE LAW at the assumption plane** — no version
 * without its cited source: every rate (the discount rate, the salary
 * growth, the mortality table citation, the turnover) carries its
 * evidence reference (the migration's own letter — the ecl_rates/BR-113
 * class verbatim; no fabricated rates, ever); 422). */
export class ActuarialAssumptionEvidenceRequiredError extends DomainError {
  constructor(planId: string) {
    super(
      "ACTUARIAL_ASSUMPTION_EVIDENCE_REQUIRED",
      `The actuarial-assumption version requires its source evidence — every rate (the discount rate, the salary growth, the mortality table, the turnover) carries its cited source (the D-05 law: no fabricated rates, ever) / كل معدل اكتواري بدليل مصدره الموثق — لا معدل بلا دليل`,
      { planId },
    );
  }
}

/** The assumption register's honest not-found (A7 parity: unknown and
 * foreign render identically under RLS; 404). */
export class ActuarialAssumptionNotFoundError extends DomainError {
  constructor(assumptionId: string) {
    super(
      "ACTUARIAL_ASSUMPTION_NOT_FOUND",
      `No actuarial-assumption version resolves for '${assumptionId}' / لا يوجد إصدار افتراضات اكتوارية بهذا المعرف`,
      { assumptionId },
    );
  }
}

/** The versioned ladder's honest refusal (DRAFT → ACTIVE via the
 * superseding act → RETIRED — the terminals are UPDATEs, never deletes;
 * the honest refusal names the act's required state; 409). */
export class ActuarialAssumptionStatusInvalidError extends DomainError {
  constructor(status: string, expected: string) {
    super(
      "ACTUARIAL_ASSUMPTION_STATUS_INVALID",
      `The actuarial-assumption version is '${status}' — the act requires ${expected} (the versioned ladder: DRAFT → ACTIVE via the superseding act → RETIRED, the terminals are UPDATEs never deletes; ONE active version per plan) / حالة الإصدار لا تسمح بهذا الإجراء — إصدار واحد نشط لكل خطة`,
      { status, expected },
    );
  }
}

/** **THE SUPERSEDE ORDER LAW** — a superseding version is a NEW row with a
 * strictly later effective_from than the ACTIVE version it supersedes
 * (the migration's own letter; the honest version walk stays
 * time-ordered; 409). */
export class ActuarialAssumptionVersionOrderError extends DomainError {
  constructor(details: {
    code: string;
    effectiveFrom: string;
    activeFrom: string;
    activeCode: string;
  }) {
    super(
      "ACTUARIAL_ASSUMPTION_VERSION_ORDER",
      `The superseding version '${details.code}' carries the effective-from '${details.effectiveFrom}' — not strictly later than the ACTIVE version's '${details.activeFrom}' (a superseding version is a NEW row with a later effective_from; the version walk stays time-ordered) / تاريخ سريان الإصدار المُحلِل يجب أن يكون أحدث من الإصدار النشط`,
      details,
    );
  }
}

/** The run-history board's honest not-found (A7 parity: the append-only
 * ledger's own row — unknown and foreign render identically under RLS;
 * re-runs are new rows, never edits; 404). */
export class ActuarialRunNotFoundError extends DomainError {
  constructor(runId: string) {
    super(
      "ACTUARIAL_RUN_NOT_FOUND",
      `No actuarial valuation run resolves for '${runId}' (the run history is append-only — re-runs are new rows) / لا يوجد تشغيل تقييم اكتواري بهذا المعرف`,
      { runId },
    );
  }
}

/** **THE ±SENSITIVITY DISCLOSURE FLOORS** — the arm vocabulary (the four
 * assumption kinds × the UP/DOWN directions), the canonical shapes, the
 * symmetric ±pair law (every assumption present carries BOTH its
 * directions), the direction-consistency law (an UP shift is numerically
 * above the consumed baseline); 422). */
export class ActuarialSensitivityInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "ACTUARIAL_SENSITIVITY_INPUT_INVALID",
      `The actuarial sensitivity disclosure is invalid: ${detail} / إفصاح تحليل الحساسية الاكتوارية غير صالح`,
      { detail },
    );
  }
}

/** **THE D-05 EVIDENCE LAW at the sensitivity plane** — no ±shift
 * disclosure without its cited source (cite the actuary's
 * valuation-report sensitivity table: the measured DBO under each shift
 * is the actuary's sourced figure, never a fabricated number); 422). */
export class ActuarialSensitivityEvidenceRequiredError extends DomainError {
  constructor(planId: string) {
    super(
      "ACTUARIAL_SENSITIVITY_EVIDENCE_REQUIRED",
      `The sensitivity disclosure requires its source evidence — cite the actuary's valuation-report sensitivity table (the D-05 law: the measured DBO under each shift is the actuary's sourced figure, never a fabricated number) / يتطلب إفصاح الحساسية دليلًا موثقًا — جدول الحساسية في تقرير التقييم`,
      { planId },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-309 — T-08, CR-43, L2-10/IAS 29) — THE HYPERINFLATION FAMILY's
// typed errors (the W-307/W-308 sections' own class, appended at this writer
// wave — the master plan's W-309 row: the index series register + **THE
// VERIFIED-DESIGNATION GATE (D-08/BR-115)** + the restatement run mode + the
// net-monetary-position gain/loss posting [the G-88 shape]):
// - the index-series register's own floors (the code shape, the
//   3-letter currency shape, the name/basis band, the observation map's
//   own law: ≥2 strictly time-ordered ISO observations each a positive
//   canonical index value, the code conflict);
// - **THE D-08 DESIGNATION LAW at the register plane** — no series without
//   its cited OFFICIAL designation of the hyperinflationary economy (the
//   NOT-NULL designation_evidence's own service floor — no tenant flagged
//   by guesswork, IAS 29's own precondition);
// - **THE D-05 SOURCE LAW at the register plane** — no observations
//   without their cited official-statistics source (the migration's own
//   letter — the ecl_rates/BR-113 class verbatim);
// - **THE DESIGNATION GATE at the run plane (D-08/BR-115)** — a
//   restatement run on an entity whose functional-currency economy
//   carries NO verified designation (no ACTIVE index series) REFUSES
//   typed with ZERO residue (the DbPlanAssumptionsMissing class — the
//   state refusal; the typed refusal named in the master plan's own
//   W-309 row);
// - the bounded-run law (the run's dates must sit within the index
//   series' observed band — the migration's own "bounded runs" letter);
// - the run's own floors (the code shape, the ISO as-of date, **THE D-05
//   EVIDENCE LAW at the run plane**, the single-currency law, the
//   zero-gain/loss no-op refusal — a zero journal never posts) + the
//   run-history board's honest not-found (A7 parity).
// ---------------------------------------------------------------------------

/** The index-series register's code shape floor (0263 §1's varchar(40) +
 * the uq pair's own tenant-unique reading — the RelatedPartyCodeShape
 * class; 422). */
export class HyperinflationIndexCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "HYPERINFLATION_INDEX_CODE_INVALID",
      `The inflation-index code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز سلسلة مؤشر التضخم لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The authoring act's explicit code is already taken on the tenant's own
 * index-series register (the uq floor — the honest conflict; 409). */
export class HyperinflationIndexCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "HYPERINFLATION_INDEX_CODE_CONFLICT",
      `An inflation-index series already exists with the code '${code}' / يوجد سلسلة مؤشرات بهذا الرمز`,
      { code },
    );
  }
}

/** The index-series register's own input floor (the name/basis band, the
 * 3-letter currency shape, the observation map's own law: ≥2 strictly
 * time-ordered ISO observations each a positive canonical index value;
 * 422). */
export class HyperinflationIndexInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "HYPERINFLATION_INDEX_INPUT_INVALID",
      `The inflation-index series is invalid: ${detail} / سلسلة مؤشر التضخم غير صالحة`,
      { detail },
    );
  }
}

/** **THE D-08 DESIGNATION LAW at the register plane** — no series without
 * its cited OFFICIAL designation of the hyperinflationary economy (IAS
 * 29's own precondition: the economy is designated hyperinflationary by
 * its own official body — the NOT-NULL designation_evidence's own service
 * floor; no tenant flagged by guesswork, ever; 422). */
export class HyperinflationIndexDesignationEvidenceRequiredError extends DomainError {
  constructor() {
    super(
      "HYPERINFLATION_INDEX_DESIGNATION_EVIDENCE_REQUIRED",
      `The inflation-index series requires its official designation evidence — IAS 29's own precondition (cite the official body's designation of the economy as hyperinflationary; no tenant is flagged by guesswork) / يشترط دليل التصنيف الرسمي للاقتصاد التضخمي — لا تصنيف بالتخمين`,
      {},
    );
  }
}

/** **THE D-05 SOURCE LAW at the register plane** — no observations
 * without their cited official-statistics source (the migration's own
 * letter — the ecl_rates/BR-113 class verbatim: no fabricated index
 * values, ever; 422). */
export class HyperinflationIndexSourceEvidenceRequiredError extends DomainError {
  constructor() {
    super(
      "HYPERINFLATION_INDEX_SOURCE_EVIDENCE_REQUIRED",
      `The inflation-index series requires its official-statistics source evidence — every observation carries its cited source (the D-05 law: no fabricated index values, ever) / يشترط دليل المصدر الإحصائي الرسمي لكل قيمة في السلسلة`,
      {},
    );
  }
}

/** The index-series register's honest not-found (A7 parity: unknown and
 * foreign render identically under RLS; 404). */
export class HyperinflationIndexNotFoundError extends DomainError {
  constructor(indexId: string) {
    super(
      "HYPERINFLATION_INDEX_NOT_FOUND",
      `No inflation-index series resolves for '${indexId}' / لا توجد سلسلة مؤشرات بهذا المعرف`,
      { indexId },
    );
  }
}

/** The index-series register's honest status ladder (DRAFT → ACTIVE via
 * the designation act → RETIRED, the terminals UPDATEs never deletes;
 * 409). */
export class HyperinflationIndexStatusInvalidError extends DomainError {
  constructor(status: string, expected: string) {
    super(
      "HYPERINFLATION_INDEX_STATUS_INVALID",
      `The inflation-index series is '${status}' — the act requires ${expected} (the register's ladder: DRAFT → ACTIVE via the designation act → RETIRED, the terminals are UPDATEs never deletes; ONE active series per currency) / حالة السلسلة لا تسمح بهذا الإجراء — سلسلة نشطة واحدة لكل عملة`,
      { status, expected },
    );
  }
}

/** The entity plane's honest not-found (the 034 machinery's OWN
 * group_entities register — the sanctioned read-only probe; A7 parity:
 * unknown and foreign render identically under RLS; 404). */
export class HyperinflationEntityNotFoundError extends DomainError {
  constructor(entityId: string) {
    super(
      "HYPERINFLATION_ENTITY_NOT_FOUND",
      `No group entity resolves for '${entityId}' (the restatement run's designated entity — the 034 machinery's own register) / لا يوجد كيان مجموعة بهذا المعرف`,
      { entityId },
    );
  }
}

/** **THE DESIGNATION GATE (D-08/BR-115)** — the restatement mode REFUSES
 * typed unless the entity's functional-currency economy carries a
 * VERIFIED OFFICIAL designation (an ACTIVE index series with its cited
 * designation evidence — REQUIRES_VERIFICATION, no tenant flagged by
 * guesswork; the master plan's own letter + the spec §2.5's own
 * precondition; the DbPlanAssumptionsMissing state class; 409). */
export class HyperinflationNotDesignatedError extends DomainError {
  constructor(details: { entityId: string; currencyCode: string }) {
    super(
      "HYPERINFLATION_NOT_DESIGNATED",
      `The restatement mode refuses for the entity '${details.entityId}' — its functional-currency economy '${details.currencyCode}' carries NO verified official designation of hyperinflation (no ACTIVE index series with its cited designation evidence — IAS 29's own precondition; the typed refusal, never a guesswork flag) / يُرفض وضع إعادة العرض: لا تصنيف رسمي موثق لاقتصاد عملة الكيان — لا تضخم مفرط بالتخمين`,
      details,
    );
  }
}

/** The restatement run's code shape floor (0263 §2's varchar(40) + the uq
 * pair's own tenant-unique reading; 422). */
export class HyperinflationRunCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "HYPERINFLATION_RUN_CODE_INVALID",
      `The hyperinflation run code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز تشغيل إعادة العرض لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The run register's honest code conflict (the append-only ledger —
 * re-runs are NEW rows under NEW codes; 409). */
export class HyperinflationRunCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "HYPERINFLATION_RUN_CODE_CONFLICT",
      `A hyperinflation run already exists with the code '${code}' (the run ledger is append-only — re-runs are NEW rows under new codes) / يوجد تشغيل إعادة عرض بهذا الرمز — التشغيلات صفوف جديدة`,
      { code },
    );
  }
}

/** The restatement run's own input floor (the ISO as-of date + the
 * resolved-series seam's honest shapes; 422). */
export class HyperinflationRunInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "HYPERINFLATION_RUN_INPUT_INVALID",
      `The hyperinflation restatement run is invalid: ${detail} / مدخلات تشغيل إعادة العرض غير صالحة`,
      { detail },
    );
  }
}

/** **THE D-05 EVIDENCE LAW at the run plane** — no run without its cited
 * restatement analysis (the monetary-position classification + the
 * consumed series are the run's own sourced figures; 422). */
export class HyperinflationRunEvidenceRequiredError extends DomainError {
  constructor(entityId: string) {
    super(
      "HYPERINFLATION_RUN_EVIDENCE_REQUIRED",
      `The restatement run requires its source evidence — cite the restatement analysis (the D-05 law: the monetary-position classification is the run's own sourced figure, never a fabricated number) / يشترط دليل المصدر لتحليل إعادة العرض والمركز النقدي`,
      { entityId },
    );
  }
}

/** **THE BOUNDED-RUN LAW** — the run's dates must sit within the index
 * series' own observed band (every monetary line's transaction date AND
 * the reporting date covered by the frozen series' observations — the
 * migration's own "bounded runs" letter; a run outside the observed band
 * is the typed refusal, never an extrapolated index value; 422). */
export class HyperinflationRunNotBoundedError extends DomainError {
  constructor(details: { code: string; asOf: string; earliest: string; latest: string }) {
    super(
      "HYPERINFLATION_RUN_NOT_BOUNDED",
      `The restatement run '${details.code}' is not bounded by the index series' observed band (${details.earliest} … ${details.latest}) — every monetary line's transaction date and the reporting date '${details.asOf}' must sit within the series' own observations (never an extrapolated index value) / يجب أن يقع تاريخ التشغيل وكل بند نقدي داخل نطاق السلسلة الملاحظ — لا استقراء`,
      details,
    );
  }
}

/** **THE SINGLE-CURRENCY LAW** — the G-88 journal posts through the
 * engine at the tenant's base; the resolved series must be the base
 * currency's own (never a guessed rate — the grants/DB-plan class;
 * 422). */
export class HyperinflationIndexCurrencyUnsupportedError extends DomainError {
  constructor(currencyCode: string, baseCurrency: string) {
    super(
      "HYPERINFLATION_INDEX_CURRENCY_UNSUPPORTED",
      `The index series' currency '${currencyCode}' is not the tenant's base '${baseCurrency}' (the G-88 journal posts through the engine at the base — never a guessed rate) / عملة السلسلة ليست عملة المستأجر الأساسية`,
      { currencyCode, baseCurrency },
    );
  }
}

/** The restatement run's zero-gain/loss no-op refusal (the restated net
 * monetary position equals the historical — nothing to post, a zero
 * journal never posts; the DbRunNoOpError class verbatim; 422). */
export class HyperinflationRunNoOpError extends DomainError {
  constructor(details: { entityRef: string; asOf: string }) {
    super(
      "HYPERINFLATION_RUN_NO_OP",
      `The restatement run of the entity '${details.entityRef}' as at ${details.asOf} is a no-op (the restated net monetary position equals the historical — no gain or loss on the net monetary position, a zero journal never posts) / لا فرق بين المركز النقدي المعاد عرضه والتاريخي — لا يُقيَّد قيد صفري`,
      details,
    );
  }
}

/** The run-history board's honest not-found (A7 parity: the append-only
 * ledger's own row — unknown and foreign render identically under RLS;
 * re-runs are new rows, never edits; 404). */
export class HyperinflationRunNotFoundError extends DomainError {
  constructor(runId: string) {
    super(
      "HYPERINFLATION_RUN_NOT_FOUND",
      `No hyperinflation restatement run resolves for '${runId}' (the run ledger is append-only — re-runs are new rows) / لا يوجد تشغيل إعادة عرض بهذا المعرف`,
      { runId },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-310 — T-09, CR-43, L2-16/IFRS 10/IFRS 3) — THE NCI FAMILY
// (the ownership register over the 0264 §3 group_entities ADDITIVE
// COLUMNS, D-10): the ownership formalization act's own floors (the
// percentage band + **the D-05 OWNERSHIP EVIDENCE LAW** + **the DR-006
// COMPLEMENT LAW** — ownership_percent stays the single ownership
// source, the NCI is its exact complement) + **THE PARTIAL-GOODWILL
// CONSISTENCY GATE** (the acquiree of a COMPLETED PARTIAL-arm
// combination cannot formalize a drifted NCI — the 066-anchored
// acquisition fact) + the revoke no-op + the honest not-founds (the
// group-entity register plane + the 034 snapshot plane, A7 parity).
// ---------------------------------------------------------------------------

/** The ownership formalization act's own input floor (the NCI
 * percentage's canonical shape + the 0..100 band — strictly BETWEEN 0
 * and 100: a 0% NCI is no formalization at all, a 100% NCI is not a
 * group member; 422). */
export class NciOwnershipInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "NCI_OWNERSHIP_INPUT_INVALID",
      `The ownership formalization is invalid: ${detail} / إدخال توثيق الملكية غير صالح`,
      { detail },
    );
  }
}

/** **THE D-05 OWNERSHIP EVIDENCE LAW** — no formalized NCI without its
 * cited ownership evidence (the shareholders'/register agreement, the
 * share register extract, the SPA schedule — the 0264 §3 NOT-NULL
 * ownership_evidence's own service floor; no ownership formalized by
 * guesswork, ever; 422). */
export class NciOwnershipEvidenceRequiredError extends DomainError {
  constructor() {
    super(
      "NCI_OWNERSHIP_EVIDENCE_REQUIRED",
      `The ownership formalization requires its source evidence — cite the ownership agreement / the share register extract (the D-05 law: the ownership register never formalizes an unsourced percentage) / يشترط دليل مصدر توثيق الملكية — لا توثيق لنسبة بلا مستند`,
      {},
    );
  }
}

/** The ownership register's honest not-found (A7 parity: the 034
 * machinery's OWN group_entities register, the sanctioned read-only
 * probe — unknown and foreign render identically under RLS; 404). */
export class NciGroupEntityNotFoundError extends DomainError {
  constructor(entityId: string) {
    super(
      "NCI_GROUP_ENTITY_NOT_FOUND",
      `No group entity resolves for '${entityId}' / لا يوجد كيان مجموعي بهذا المعرف`,
      { entityId },
    );
  }
}

/** The ownership register's status floor (the 034 machinery's own
 * membership ladder: only an ACTIVE member formalizes ownership — a
 * retired membership never carries an NCI presentation; 409). */
export class NciGroupEntityStatusInvalidError extends DomainError {
  constructor(details: { entityId: string; status: string }) {
    super(
      "NCI_GROUP_ENTITY_STATUS_INVALID",
      `The group entity '${details.entityId}' is ${details.status} — only an ACTIVE membership formalizes ownership / لا يوثَّق الملكية إلا لعضوية فعّالة في المجموعة`,
      details,
    );
  }
}

/** **THE DR-006 COMPLEMENT LAW** — ownership_percent stays the single
 * ownership source (the 0041 comment's own scope); the formalized NCI
 * percentage must be its EXACT complement (nci + ownership_percent ==
 * 100 at the register's own 4dp): the NCI register FORMALIZES the
 * ownership presentation, it never re-states a different ownership
 * fact; 422). */
export class NciOwnershipComplementError extends DomainError {
  constructor(details: {
    entityId: string;
    ownershipPercent: string;
    nciPercentage: string;
  }) {
    super(
      "NCI_OWNERSHIP_COMPLEMENT",
      `The NCI percentage '${details.nciPercentage}' is not the exact complement of the register's ownership '${details.ownershipPercent}' (nci + ownership == 100 — the ownership register formalizes the presentation, it never re-states the ownership fact) / نسبة الحصص غير المسيطرة يجب أن تكمل نسبة الملكية إلى ١٠٠ بالضبط`,
      details,
    );
  }
}

/** **THE PARTIAL-GOODWILL CONSISTENCY GATE** — the acquiree of a
 * COMPLETED PARTIAL-arm combination (the goodwill sitting in the 066
 * register at the parent's share) cannot formalize a DRIFTED NCI: the
 * formalized ownership must reconcile with the combination's own
 * acquisition-time NCI (the 066-anchored fact) + the group_entities
 * ownership — a read-only probe refusing typed with ZERO residue (the
 * W-304 landing zone's own consistency law, D-07/D-10; 409). */
export class NciGoodwillInconsistentError extends DomainError {
  constructor(details: {
    entityId: string;
    combinationId: string;
    combinationCode: string;
    nciAtAcquisition: string;
    nciPercentage: string;
  }) {
    super(
      "NCI_GOODWILL_INCONSISTENT",
      `The ownership formalization for '${details.entityId}' is inconsistent with the PARTIAL-goodwill combination '${details.combinationCode}' (its NCI at acquisition '${details.nciAtAcquisition}' ≠ the formalized '${details.nciPercentage}' — the partial goodwill sits in the 066 register at the acquisition-time ownership split; the register never drifts from it) / تعارض توثيق الملكية مع دمج الشهرة الجزئية — السجل يوثّق ما أرسته عملية الدمج`,
      details,
    );
  }
}

/** The revoke act's honest no-op (nothing formalized to revoke — the
 * NULL state is the register's own honest not-yet-formalized posture,
 * never a fabricated zero; 422). */
export class NciOwnershipNotFormalizedError extends DomainError {
  constructor(entityId: string) {
    super(
      "NCI_OWNERSHIP_NOT_FORMALIZED",
      `The group entity '${entityId}' carries no formalized ownership to revoke (NULL is the honest not-yet-formalized state — nothing to revoke, never a fabricated zero) / لا ملكية موثقة لهذا الكيان — الحالة الفارغة هي الأمانة نفسها`,
      { entityId },
    );
  }
}

/** The NCI split presentation's honest not-found (the 034 machinery's
 * own verdict — no COMPLETED consolidation run for the group + period
 * means no fold to split; the presentation reads snapshots, never live
 * member books; the standing RUN_NOT_COMPLETE class's NCI presentation
 * spelling, cited never re-invented; 404). */
export class NciConsolidationRunNotFoundError extends DomainError {
  constructor(details: { groupId: string; fiscalPeriodId: string }) {
    super(
      "NCI_CONSOLIDATION_RUN_NOT_FOUND",
      `No COMPLETED consolidation run resolves for the group '${details.groupId}' at the period '${details.fiscalPeriodId}' (the NCI split reads the 034 machinery's own completed snapshots — never live member books) / لا يوجد تشغيل توحيد مكتمل لهذه المجموعة والفترة`,
      details,
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-311 — T-10, CR-43, L2-18 — dated 2026-12-20): THE XBRL
// FAMILY'S OWN TYPED ERRORS — the taxonomy mapping register + the
// tagged-fact generation + the validation report + **THE D-09/BR-116
// EXPORT LAW** (the unmapped/failing fact blocks the export — the
// typed refusal carrying the report's own counts, ZERO residue). The
// hyperinflation family's own classes verbatim as the pattern.
// ---------------------------------------------------------------------------

/** The mapping + run register code's shape floor (the 0264 §1/§2
 * varchar(40) columns + the two uq_tenant_code guards; the house
 * ^[A-Z0-9._-]{2,40}$ shape — the RelatedPartyCodeInvalidError class
 * verbatim; 422). */
export class XbrlCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "XBRL_CODE_INVALID",
      `The XBRL register code '${code}' does not match the ^[A-Z0-9._-]{2,40}$ shape / رمز سجل XBRL لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The create act's explicit code is already taken on the tenant's own
 * register (the uq_xbrl_mappings_tenant_code /
 * uq_xbrl_tagged_facts_tenant_code floors — the honest conflict, never
 * a silent overwrite; 409). */
export class XbrlCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "XBRL_CODE_CONFLICT",
      `An XBRL register row already exists with the code '${code}' / يوجد صف بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/** **THE ONE-CONCEPT-PER-STATEMENT-LINE LAW** (0264 §1's own
 * uq_xbrl_mappings_tenant_statement_line — ONE mapping per (tenant,
 * statement, line): the duplicate authoring act refuses typed, never a
 * silent second concept on the same line; 409). */
export class XbrlMappingLineConflictError extends DomainError {
  constructor(details: { statementKey: string; lineKey: string }) {
    super(
      "XBRL_MAPPING_LINE_CONFLICT",
      `The statement line '${details.statementKey}' / '${details.lineKey}' already carries its one taxonomy mapping (ONE concept per statement line — the register's own law; retire or correct the existing mapping, never a second row) / بند القائمة مربوط بمفهوم واحد بالفعل — لا ربط ثانٍ لنفس البند`,
      details,
    );
  }
}

/** The authoring input floors (the statement key outside the closed
 * XBRL statement set · the line key's shape band · the taxonomy +
 * concept shapes · the bilingual label bands — the 0264 §1 columns'
 * own service floors; 422). */
export class XbrlMappingInputInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "XBRL_MAPPING_INPUT_INVALID",
      `The XBRL taxonomy mapping input is invalid: ${detail} / مدخلات ربط XBRL غير صالحة`,
      { detail },
    );
  }
}

/** The register's honest not-found (A7 parity: unknown and foreign
 * render identically under RLS; 404). */
export class XbrlMappingNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "XBRL_MAPPING_NOT_FOUND",
      `The XBRL taxonomy mapping '${id}' does not resolve on this tenant / لا يوجد ربط XBRL بهذا المعرف`,
      { id },
    );
  }
}

/** The mapping register's status ladder floor (a DRAFT activates · a
 * DRAFT/ACTIVE retires to the terminal · a RETIRED row never re-enters
 * — the terminals are UPDATEs never deletes; 409). */
export class XbrlMappingStatusInvalidError extends DomainError {
  constructor(details: { id: string; status: string }) {
    super(
      "XBRL_MAPPING_STATUS_INVALID",
      `The XBRL mapping '${details.id}' sits at status '${details.status}' — the register's own ladder refuses this act / حالة الربط لا تسمح بهذا الإجراء`,
      details,
    );
  }
}

/** The fiscal period plane's honest not-found (the tagging run's own
 * anchor — the 0264 §2 composite FK party; A7 parity; 404). */
export class XbrlPeriodNotFoundError extends DomainError {
  constructor(periodId: string) {
    super(
      "XBRL_PERIOD_NOT_FOUND",
      `The fiscal period '${periodId}' does not resolve on this tenant / لا توجد فترة مالية بهذا المعرف`,
      { periodId },
    );
  }
}

/** The append-only tagged-fact run ledger's honest not-found (A7
 * parity — the run-history board's own row; 404). */
export class XbrlRunNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "XBRL_RUN_NOT_FOUND",
      `The XBRL tagged-fact run '${id}' does not resolve on this tenant / لا يوجد تشغيل موسمة بهذا المعرف`,
      { id },
    );
  }
}

/** The generation act's honest param refusal (the statement engine's
 * own params window — the zod seam's typed verdict at the tagging run;
 * 422). */
export class XbrlRunParamsInvalidError extends DomainError {
  constructor(details: { statementKey: string; issues: string[] }) {
    super(
      "XBRL_RUN_PARAMS_INVALID",
      `The statement engine refused the tagging run's window for '${details.statementKey}': ${details.issues.join("; ")} / رفض محرك القوائم نافذة التشغيل`,
      details,
    );
  }
}

/** **THE D-09/BR-116 EXPORT LAW** — the XBRL export act REFUSES with
 * typed errors when ANY unmapped/failing fact sits in its scope (the
 * validation report's own counts ride the refusal — every in-scope
 * statement must carry a COMPLETED run: zero unmapped + zero failing,
 * the 0264 §2 CHECK's own shape; never a silent partial export; ZERO
 * residue — no file, no audit row; 409). */
export class XbrlExportBlockedError extends DomainError {
  constructor(details: {
    periodId: string;
    totalUnmapped: number;
    totalFailed: number;
    statements: ReadonlyArray<{
      statementKey: string;
      taxonomy: string;
      runCode: string;
      status: string;
      unmappedCount: number;
      failedCount: number;
    }>;
  }) {
    super(
      "XBRL_EXPORT_BLOCKED",
      `The XBRL export is blocked (D-09/BR-116): ${details.totalUnmapped} unmapped + ${details.totalFailed} failing fact(s) across ${details.statements.length} in-scope statement run(s) — every statement must carry a COMPLETED tagged-fact run (zero unmapped + zero failing) before the export; the export never ships a partial instance / التصدير محجوب: توجد حقائق غير مربوطة أو فاشلة — لا تصدير جزئي`,
      details,
    );
  }
}
