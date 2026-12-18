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
