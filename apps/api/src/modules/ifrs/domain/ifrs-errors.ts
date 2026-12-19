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
 * waves — never here pre-built.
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
