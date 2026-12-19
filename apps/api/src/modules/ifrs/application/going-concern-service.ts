/**
 * PHASE-066 (W-293 — T-08, CR-42, L2-19/IAS 1) — THE GOING-CONCERN
 * ASSESSMENT SERVICE: the IAS 1 register's own application service (the
 * master plan's W-293 row; the phase doc §2.8's own letter — the
 * structured assessment template at period close: the indicator
 * checklist + the management evaluation record + the evidence
 * attachments [the cash-flow-forecast link] + the material-uncertainty
 * disclosure drafting surface D-16 + the risk-register linkage [the
 * 058 rows] + the close integration). **THE DISCLOSURE-INPUT LAW
 * (0251's own header, by construction): the going-concern conclusion
 * is a disclosure input, NEVER a posting — NO posting function exists
 * on this service anywhere; no journal column exists on the register
 * at all** (the IAS 1 assessment informs the statements' basis of
 * preparation; the W-295 disclosure contract renders it, the W-297
 * workspace surfaces it).
 *
 * - THE CLOSED IAS 1 INDICATOR VOCABULARY — the standard's own
 *   financial + operational examples (IAS 1.25/1.26's own list): the
 *   framework is the standard's, the recorded assessment the
 *   tenant's own (the D-05 law: never a fabricated scenario, never
 *   an auto-scored number — the checklist records present/absent
 *   booleans + the tenant's own notes).
 * - `createAssessment` — **THE AUTHORING ACT**: the code shape + the
 *   fiscal-period link (MUST resolve on the tenant's own calendar —
 *   the assessment rides a real period at close) + **THE ONE-PER-
 *   PERIOD FLOOR** (0251's uq pair — the management evaluation is
 *   the period's own single record) + the checklist shape + **THE
 *   D-16 RISK-REGISTER LINK LAW** (the assessment-level link + every
 *   per-indicator citation MUST resolve on the PHASE-058 risk
 *   register — the typed reference, validated to exist, never a
 *   dangling row) + **THE D-16 EVIDENCE LAW** (the typed source
 *   vocabulary; a CASH_FLOW_FORECAST attachment MUST resolve on the
 *   PHASE-053 forecast register — the cash-flow-forecast link; every
 *   other kind carries its own cited source — the D-05
 *   REQUIRES_VERIFICATION class) + the conclusion ladder + **THE
 *   MATERIAL-UNCERTAINTY DRAFT LAW** (a MATERIAL_UNCERTAINTY
 *   conclusion carries its bilingual disclosure draft — 0251's CHECK
 *   the final belt). The row lands DRAFT — the assessment template
 *   under construction; ZERO journals exist on this register ever.
 * - `updateAssessment` — **THE DRAFT-PLANE EDIT**: the checklist may
 *   be completed here (every indicator recorded present/absent), the
 *   evaluation recorded, the evidence attached, the draft authored —
 *   the completion gate fires at the completion act, never here.
 * - `completeAssessment` — **THE COMPLETION GATE (DRAFT → COMPLETED)**:
 *   the act refuses typed unless (1) the indicator checklist is
 *   COMPLETE (every indicator of the closed vocabulary recorded —
 *   IAS 1's own framework, the evaluation's own basis), (2) the
 *   management evaluation record is present (management's own
 *   documented word — never a bare conclusion), (3) the evidence law
 *   holds at the act's own moment (the typed links re-resolved — the
 *   053 forecast + the 058 risk rows), and (4) the material-
 *   uncertainty conclusion carries its bilingual draft. The act
 *   posts NOTHING — the terminal lands as a guarded UPDATE, the
 *   record stands forever.
 * - `retireAssessment` — the DRAFT-only close-out terminal (the D-03
 *   register law: an UPDATE never a delete).
 * - `listAssessments` + `getAssessment` + `periodAssessment` — the
 *   reads: the board + the row + **THE CLOSE BOARD PROBE** (the
 *   period's own assessment — 0251's own index comment: the
 *   period-close checklist's own surface; the W-293 close-integration
 *   read).
 * - `disclosureView` — **THE D-16 DRAFTING SURFACE READ**: the
 *   conclusion + the bilingual disclosure draft + the fired
 *   indicator codes + the evidence citations — the W-295 disclosure
 *   contract's own feed (bilingual authored content, never an
 *   auto-generated number — the D-05 law).
 *
 * THE CLOSE INTEGRATION (the phase doc §2.8's own letter): the
 * assessment rides the period-close checklist surface — the
 * CLOSE_PLAN_TEMPLATE's going-concern REVIEW item (the G-78 precedent
 * verbatim, W-197) + this service's period probe (the close console's
 * own chip); the assessment NEVER blocks the close by construction
 * (the checklist item carries the actor's verify-or-waive path —
 * management's own act, never a hidden engine gate; additive only,
 * the standing close machinery untouched).
 */
import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { findPeriodById } from "../../accounting/infrastructure/accounting.store";
import { findEntryById as findRiskEntryById } from "../../governance/infrastructure/risk.store";
import { findForecastById } from "../../treasury/infrastructure/forecast.store";
import {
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
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/going-concern.store";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The register code's shape floor (0251's varchar(40) + the uq pair's
 * own tenant-unique reading — the family's code class). */
export const GOING_CONCERN_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/**
 * **THE CLOSED IAS 1 INDICATOR VOCABULARY** — the standard's own
 * financial + operational examples (IAS 1.25/1.26): the framework is
 * the standard's, the recorded present/absent assessment the
 * tenant's own (the D-05 law — never an auto-scored number).
 */
export const GOING_CONCERN_INDICATOR_CODES = [
  // — the financial indicators (IAS 1.25's own financial examples) —
  "NET_LIABILITY_POSITION",
  "NEGATIVE_OPERATING_CASH_FLOWS",
  "ADVERSE_KEY_FINANCIAL_RATIOS",
  "SUBSTANTIAL_OPERATING_LOSSES",
  "CREDITOR_ARREARS",
  "BORROWING_RENEWAL_DOUBT",
  // — the operational indicators (IAS 1.25's own operational examples) —
  "INTANGIBLE_RECOVERABILITY_DOUBT",
  "KEY_MARKET_OR_SUPPLIER_LOSS",
  "LABOR_OR_SUPPLY_SHORTAGE",
  "PENDING_LEGAL_PROCEEDINGS",
] as const;

export type GoingConcernIndicatorCode = (typeof GOING_CONCERN_INDICATOR_CODES)[number];

/** The conclusion ladder (0251's CHECK vocabulary — the wire's own
 * uppercase spelling). */
export const GOING_CONCERN_CONCLUSIONS = ["GOING_CONCERN", "MATERIAL_UNCERTAINTY"] as const;

/** The evidence attachments' typed source vocabulary (the D-16 law:
 * the cash-flow-forecast link is its OWN kind — the PHASE-053
 * register's document is the link, never a free-text claim). */
export const GOING_CONCERN_EVIDENCE_KINDS = [
  "CASH_FLOW_FORECAST",
  "BOARD_MINUTE",
  "MANAGEMENT_REPORT",
  "EXTERNAL_DOCUMENT",
  "OTHER",
] as const;

export type GoingConcernEvidenceKind = (typeof GOING_CONCERN_EVIDENCE_KINDS)[number];

/** The management evaluation band (the documented evaluation record —
 * the house's own documentation ceilings). */
export const GOING_CONCERN_EVALUATION_MAX = 8_000;

/** The disclosure draft band (the bilingual drafting surface —
 * management's own authored content). */
export const GOING_CONCERN_DRAFT_MAX = 8_000;

/** The register code's shape floor. */
export function goingConcernCodeFloor(code: string): string {
  const trimmed = code.trim();
  if (!GOING_CONCERN_CODE_SHAPE.test(trimmed)) {
    throw new GoingConcernCodeInvalidError(code);
  }
  return trimmed;
}

/** The conclusion ladder guard (0251's CHECK mirrored at the service
 * BEFORE the write — the typed refusal at the seam, the constraint
 * the final belt). */
export function goingConcernConclusionFloor(conclusion: string): store.GoingConcernConclusion {
  if (!(GOING_CONCERN_CONCLUSIONS as readonly string[]).includes(conclusion)) {
    throw new GoingConcernConclusionInvalidError(conclusion);
  }
  return conclusion as store.GoingConcernConclusion;
}

/**
 * The indicator checklist's own shape floor: {items: [{code, present,
 * note?, riskRegisterId?}]} over the closed IAS 1 vocabulary —
 * unknown codes, duplicates, or a malformed shape refuse typed, never
 * a silent best-effort parse (the HfsCriteriaFloor/impairment
 * checklist pattern verbatim). The optional per-indicator
 * riskRegisterId is the D-16 058 citation (resolved at the act —
 * never here: the pure floor holds the shape only).
 */
export function goingConcernChecklistFloor(value: unknown): store.GoingConcernChecklist {
  if (value === null || value === undefined) {
    return { items: [] };
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new GoingConcernChecklistInvalidError(
      "the checklist object is {items: […]} (the jsonb column's own shape)",
    );
  }
  const items = (value as { items?: unknown }).items;
  if (items === undefined) {
    return { items: [] };
  }
  if (!Array.isArray(items)) {
    throw new GoingConcernChecklistInvalidError("items is an array of indicator rows");
  }
  const seen = new Set<string>();
  const rows: store.GoingConcernIndicatorItem[] = [];
  for (const item of items) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new GoingConcernChecklistInvalidError("every indicator row is an object");
    }
    const row = item as { code?: unknown; present?: unknown; note?: unknown; riskRegisterId?: unknown };
    if (
      typeof row.code !== "string" ||
      !(GOING_CONCERN_INDICATOR_CODES as readonly string[]).includes(row.code)
    ) {
      throw new GoingConcernChecklistInvalidError(
        `the indicator code '${String(row.code)}' is not a member of the closed IAS 1 vocabulary (${GOING_CONCERN_INDICATOR_CODES.join(" · ")})`,
      );
    }
    if (typeof row.present !== "boolean") {
      throw new GoingConcernChecklistInvalidError(
        `the indicator ${row.code} carries its present/absent flag (a boolean)`,
      );
    }
    if (seen.has(row.code)) {
      throw new GoingConcernChecklistInvalidError(
        `the indicator ${row.code} appears twice — every indicator exactly once`,
      );
    }
    seen.add(row.code);
    const note =
      row.note === undefined || row.note === null
        ? null
        : (() => {
            if (typeof row.note !== "string" || row.note.trim().length === 0 || row.note.length > 2_000) {
              throw new GoingConcernChecklistInvalidError(
                `the indicator ${row.code}'s note is 1..2000 characters (the tenant's own documented observation)`,
              );
            }
            return row.note;
          })();
    const riskRegisterId =
      row.riskRegisterId === undefined || row.riskRegisterId === null
        ? null
        : (() => {
            if (typeof row.riskRegisterId !== "string" || !/^[0-9a-fA-F-]{36}$/.test(row.riskRegisterId)) {
              throw new GoingConcernChecklistInvalidError(
                `the indicator ${row.code}'s riskRegisterId is a PHASE-058 risk-register row id (the D-16 citation)`,
              );
            }
            return row.riskRegisterId;
          })();
    rows.push({ code: row.code, present: row.present, note, riskRegisterId });
  }
  return { items: rows };
}

/**
 * **THE COMPLETENESS DERIVATION** — the completion gate's own fold:
 * every indicator of the closed IAS 1 vocabulary recorded (present or
 * absent — the framework is the standard's own, the assessment the
 * tenant's). The missing list feeds the typed refusal (never a silent
 * partial pass); the fired list feeds the disclosure view's own
 * whole-truth read.
 */
export function goingConcernChecklistGap(checklist: store.GoingConcernChecklist): {
  missing: string[];
  fired: string[];
  complete: boolean;
} {
  const byCode = new Map(checklist.items.map((item) => [item.code, item.present] as const));
  const missing: string[] = [];
  const fired: string[] = [];
  for (const code of GOING_CONCERN_INDICATOR_CODES) {
    if (!byCode.has(code)) {
      missing.push(code);
    } else if (byCode.get(code) === true) {
      fired.push(code);
    }
  }
  return { missing, fired, complete: missing.length === 0 };
}

/**
 * The evidence jsonb's own shape floor (the typed source vocabulary —
 * the pure shape only; the 053/058 link resolutions ride the acts'
 * own live probes).
 */
export function goingConcernEvidenceFloor(
  value: unknown,
): store.GoingConcernEvidence {
  if (value === null || value === undefined) {
    return { attachments: [] };
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new GoingConcernEvidenceInvalidError(
      "the evidence object is {attachments: […]} (the jsonb column's own shape)",
    );
  }
  const attachments = (value as { attachments?: unknown }).attachments;
  if (attachments === undefined) {
    return { attachments: [] };
  }
  if (!Array.isArray(attachments)) {
    throw new GoingConcernEvidenceInvalidError("attachments is an array of typed source rows");
  }
  const rows: store.GoingConcernEvidenceAttachment[] = [];
  for (const attachment of attachments) {
    if (attachment === null || typeof attachment !== "object" || Array.isArray(attachment)) {
      throw new GoingConcernEvidenceInvalidError("every attachment is an object");
    }
    const row = attachment as { kind?: unknown; ref?: unknown; forecastId?: unknown; note?: unknown };
    if (
      typeof row.kind !== "string" ||
      !(GOING_CONCERN_EVIDENCE_KINDS as readonly string[]).includes(row.kind)
    ) {
      throw new GoingConcernEvidenceInvalidError(
        `the source kind '${String(row.kind)}' is not a member of the closed evidence vocabulary (${GOING_CONCERN_EVIDENCE_KINDS.join(" · ")})`,
      );
    }
    if (row.kind === "CASH_FLOW_FORECAST") {
      if (typeof row.forecastId !== "string" || !/^[0-9a-fA-F-]{36}$/.test(row.forecastId)) {
        throw new GoingConcernEvidenceInvalidError(
          "a CASH_FLOW_FORECAST attachment carries its PHASE-053 forecast document id (the D-16 link)",
        );
      }
    } else {
      const ref = typeof row.ref === "string" ? row.ref.trim() : "";
      if (ref.length === 0 || ref.length > 2_000) {
        throw new GoingConcernEvidenceInvalidError(
          `a ${row.kind} attachment carries its own cited source (1..2000 characters — the D-05 law)`,
        );
      }
    }
    const note =
      row.note === undefined || row.note === null
        ? null
        : (() => {
            if (typeof row.note !== "string" || row.note.trim().length === 0 || row.note.length > 2_000) {
              throw new GoingConcernEvidenceInvalidError(
                "the attachment note is 1..2000 characters (the tenant's own annotation)",
              );
            }
            return row.note;
          })();
    rows.push({
      kind: row.kind as GoingConcernEvidenceKind,
      ref: typeof row.ref === "string" && row.ref.trim().length > 0 ? row.ref : null,
      forecastId: typeof row.forecastId === "string" && row.forecastId.length > 0 ? row.forecastId : null,
      note,
    });
  }
  return { attachments: rows };
}

/** The DRAFT-plane free-text band (the evaluation + the draft). */
function textBand(value: string | null | undefined, max: number, label: string): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (value.trim().length > 0 && value.length <= max) {
    return value;
  }
  throw new GoingConcernEvidenceInvalidError(`${label} is 1..${max} characters`);
}

/** The assessment's own code/type alias (the store row the service
 * projects). */
export type GoingConcernAssessmentRow = store.GoingConcernRow;

/** The disclosure view's own row (the D-16 drafting surface read —
 * the W-295 contract's own feed). */
export interface GoingConcernDisclosureView {
  id: string;
  code: string;
  periodId: string;
  status: store.GoingConcernStatus;
  conclusion: store.GoingConcernConclusion;
  /** The management evaluation record (the bilingual authored
   * content). */
  managementEvaluation: string;
  /** The bilingual disclosure draft (present by law at
   * MATERIAL_UNCERTAINTY). */
  disclosureDraft: string | null;
  /** The fired indicator codes (the whole-truth read — a derived
   * list, never a gate on the conclusion: management may conclude
   * going concern over firing indicators with its mitigating
   * evidence, the standard's own letter). */
  firedIndicators: string[];
  /** The evidence citations (the typed sources as authored). */
  evidence: store.GoingConcernEvidence | null;
  /** The assessment-level 058 risk-register link. */
  riskRegisterLink: string | null;
  /** The per-indicator 058 citations (the D-16 linkage's own
   * whole-truth read). */
  riskCitations: Array<{ indicator: string; riskRegisterId: string }>;
}

@Injectable()
export class GoingConcernService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  private async requireAssessment(id: string): Promise<store.GoingConcernRow> {
    const row = await store.findById(id);
    if (row === undefined) {
      throw new GoingConcernNotFoundError(id);
    }
    return row;
  }

  /** The D-16 058 link probe (the typed reference, validated to exist
   * — the D-14 warranty-link law's own class at the IAS 1 plane). */
  private async requireRiskRow(riskRegisterId: string, label: string): Promise<void> {
    const risk = await findRiskEntryById(riskRegisterId);
    if (risk === undefined) {
      throw new GoingConcernRiskLinkInvalidError(
        `the ${label} '${riskRegisterId}' does not resolve on this tenant's PHASE-058 risk register`,
      );
    }
  }

  /** The D-16 053 forecast probe (the cash-flow-forecast link,
   * validated to exist — never a dangling link by construction). */
  private async requireForecast(forecastId: string, label: string): Promise<void> {
    const forecast = await findForecastById(forecastId);
    if (forecast === undefined) {
      throw new GoingConcernForecastLinkInvalidError(
        `the ${label} '${forecastId}' does not resolve on this tenant's PHASE-053 forecast register`,
      );
    }
  }

  /** The evidence law at the act's own moment (the D-05/D-16 law —
   * the typed links re-resolved live, never trusted from the stored
   * draft). */
  private async assertEvidenceLinks(evidence: store.GoingConcernEvidence): Promise<void> {
    for (const attachment of evidence.attachments) {
      if (attachment.kind === "CASH_FLOW_FORECAST" && typeof attachment.forecastId === "string") {
        await this.requireForecast(
          attachment.forecastId,
          "cash-flow-forecast evidence link",
        );
      }
    }
  }

  /** The D-16 risk citations at the act's own moment (the
   * assessment-level link + every per-indicator citation). */
  private async assertRiskLinks(
    riskRegisterLink: string | null | undefined,
    checklist: store.GoingConcernChecklist | null | undefined,
  ): Promise<void> {
    if (riskRegisterLink !== undefined && riskRegisterLink !== null && riskRegisterLink.trim() !== "") {
      await this.requireRiskRow(riskRegisterLink.trim(), "risk-register link");
    }
    if (checklist !== undefined && checklist !== null) {
      for (const item of checklist.items) {
        if (item.riskRegisterId !== null && item.riskRegisterId !== undefined) {
          await this.requireRiskRow(
            item.riskRegisterId,
            `indicator ${item.code}'s risk citation`,
          );
        }
      }
    }
  }

  /**
   * **THE AUTHORING ACT** — the assessment template at period close:
   * the code + the period link (a real period on the tenant's own
   * calendar) + the ONE-per-period floor + the checklist shape (the
   * DRAFT row may carry a partial checklist — the completion gate
   * fires at the completion act) + the evidence shape + the D-16
   * link laws + the conclusion ladder + the material-uncertainty
   * draft law. The row lands DRAFT; ZERO journals exist on this
   * register ever (a disclosure input, never a posting).
   */
  async createAssessment(
    actorId: string | null,
    input: {
      code: string;
      periodId: string;
      indicatorChecklist?: unknown;
      managementEvaluation?: string | null;
      evidence?: unknown;
      conclusion: string;
      disclosureDraft?: string | null;
      riskRegisterLink?: string | null;
    },
  ): Promise<store.GoingConcernRow> {
    const code = goingConcernCodeFloor(input.code);
    const conclusion = goingConcernConclusionFloor(input.conclusion);
    const checklist = goingConcernChecklistFloor(input.indicatorChecklist);
    const evidence = goingConcernEvidenceFloor(input.evidence);
    const managementEvaluation = textBand(
      input.managementEvaluation,
      GOING_CONCERN_EVALUATION_MAX,
      "the management evaluation",
    );
    const disclosureDraft = textBand(
      input.disclosureDraft,
      GOING_CONCERN_DRAFT_MAX,
      "the disclosure draft",
    );
    // THE PERIOD LINK: the assessment rides a real period at close.
    const period = await findPeriodById(input.periodId);
    if (period === undefined) {
      throw new GoingConcernPeriodInvalidError(input.periodId);
    }
    // THE ONE-PER-PERIOD FLOOR (the honest conflicts typed, never the
    // raw 23505).
    const codeConflict = await store.findByCode(code);
    if (codeConflict !== undefined) {
      throw new GoingConcernCodeConflictError(code);
    }
    const periodConflict = await store.findByPeriod(input.periodId);
    if (periodConflict !== undefined) {
      throw new GoingConcernPeriodConflictError(input.periodId, periodConflict.code);
    }
    // THE D-16 LINK LAWS (the typed references, validated to exist at
    // the act's own moment).
    const riskRegisterLink =
      input.riskRegisterLink === undefined || input.riskRegisterLink === null
        ? null
        : input.riskRegisterLink.trim();
    await this.assertEvidenceLinks(evidence);
    await this.assertRiskLinks(riskRegisterLink, checklist);
    // THE MATERIAL-UNCERTAINTY DRAFT LAW (0251's CHECK the final belt).
    if (conclusion === "MATERIAL_UNCERTAINTY" && (disclosureDraft ?? "").trim().length === 0) {
      throw new GoingConcernDisclosureDraftRequiredError(code);
    }
    const row = await store.insertAssessment({
      code,
      periodId: input.periodId,
      indicatorChecklist: checklist,
      managementEvaluation: managementEvaluation ?? "",
      evidence,
      conclusion,
      disclosureDraft,
      riskRegisterLink: riskRegisterLink !== null && riskRegisterLink.length > 0 ? riskRegisterLink : null,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.going_concern_assessment_created",
      entityType: "going_concern_assessment",
      entityId: row.id,
      actorId: actorId ?? undefined,
      after: {
        code,
        periodId: input.periodId,
        conclusion,
        indicatorsRecorded: checklist.items.length,
        evidenceAttachments: evidence.attachments.length,
        riskRegisterLink: row.riskRegisterLink,
      },
    });
    return row;
  }

  /**
   * **THE DRAFT-PLANE EDIT** — the template under construction: the
   * checklist may be completed here (every indicator recorded), the
   * evaluation recorded, the evidence attached, the draft authored;
   * the completion gate fires at the completion act, never here. The
   * D-16 link laws re-fire at every edit's own moment.
   */
  async updateAssessment(
    actorId: string | null,
    id: string,
    input: {
      indicatorChecklist?: unknown;
      managementEvaluation?: string | null;
      evidence?: unknown;
      conclusion?: string;
      disclosureDraft?: string | null;
      riskRegisterLink?: string | null;
    },
  ): Promise<store.GoingConcernRow> {
    const row = await this.requireAssessment(id);
    if (row.status !== "DRAFT") {
      throw new GoingConcernStatusInvalidError(
        `the assessment ${row.code} is ${row.status} — the template edits ride the DRAFT plane only (a completed assessment's record stands)`,
      );
    }
    const checklist =
      input.indicatorChecklist === undefined ? undefined : goingConcernChecklistFloor(input.indicatorChecklist);
    const evidence =
      input.evidence === undefined ? undefined : goingConcernEvidenceFloor(input.evidence);
    const conclusion =
      input.conclusion === undefined ? undefined : goingConcernConclusionFloor(input.conclusion);
    const managementEvaluation = textBand(
      input.managementEvaluation,
      GOING_CONCERN_EVALUATION_MAX,
      "the management evaluation",
    );
    const disclosureDraft = textBand(
      input.disclosureDraft,
      GOING_CONCERN_DRAFT_MAX,
      "the disclosure draft",
    );
    const riskRegisterLink =
      input.riskRegisterLink === undefined
        ? undefined
        : input.riskRegisterLink === null
          ? null
          : input.riskRegisterLink.trim();
    // THE D-16 LINK LAWS at the edit's own moment (the new plane
    // merged over the standing row — every standing citation keeps
    // resolving too).
    const mergedChecklist = checklist ?? row.indicatorChecklist ?? undefined;
    const mergedEvidence = evidence ?? row.evidence ?? undefined;
    const mergedRiskLink = riskRegisterLink === undefined ? row.riskRegisterLink : riskRegisterLink;
    if (mergedEvidence !== undefined) {
      await this.assertEvidenceLinks(mergedEvidence);
    }
    await this.assertRiskLinks(mergedRiskLink, mergedChecklist);
    // The material-uncertainty draft law over the merged plane (the
    // 0251 CHECK the final belt — the service floor first).
    const mergedConclusion = conclusion ?? row.conclusion;
    const mergedDraft = disclosureDraft === undefined ? row.disclosureDraft : disclosureDraft;
    if (mergedConclusion === "MATERIAL_UNCERTAINTY" && (mergedDraft ?? "").trim().length === 0) {
      throw new GoingConcernDisclosureDraftRequiredError(row.code);
    }
    const updated = await store.updateAssessment(id, {
      indicatorChecklist: checklist,
      managementEvaluation: managementEvaluation ?? undefined,
      evidence,
      conclusion,
      disclosureDraft: disclosureDraft === null ? null : (disclosureDraft ?? undefined),
      riskRegisterLink,
    });
    if (updated === undefined) {
      throw new GoingConcernNotFoundError(id);
    }
    await this.audit.record({
      action: "ifrs.going_concern_assessment_updated",
      entityType: "going_concern_assessment",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { conclusion: row.conclusion, indicatorsRecorded: row.indicatorChecklist?.items.length ?? 0 },
      after: { conclusion: updated.conclusion, indicatorsRecorded: updated.indicatorChecklist?.items.length ?? 0 },
    });
    return updated;
  }

  /**
   * **THE COMPLETION GATE** (DRAFT → COMPLETED): every indicator
   * recorded + the management evaluation present + the evidence law
   * holding at the act's own moment + the material-uncertainty draft
   * law. The act posts NOTHING (a disclosure input, never a posting)
   * — the terminal lands as a guarded UPDATE, the record stands
   * forever.
   */
  async completeAssessment(actorId: string | null, id: string): Promise<store.GoingConcernRow> {
    const row = await this.requireAssessment(id);
    if (row.status !== "DRAFT") {
      throw new GoingConcernStatusInvalidError(
        `the assessment ${row.code} is ${row.status} — only a DRAFT template completes (the record stands once completed)`,
      );
    }
    // (1) THE CHECKLIST GATE — every indicator of the closed IAS 1
    // vocabulary recorded present/absent.
    const checklist = row.indicatorChecklist ?? { items: [] };
    const gap = goingConcernChecklistGap(checklist);
    if (!gap.complete) {
      throw new GoingConcernChecklistIncompleteError(
        `the indicator checklist is missing ${gap.missing.length} of the closed IAS 1 vocabulary (${gap.missing.join(" · ")}) — record every indicator present or absent before completing the assessment`,
      );
    }
    // (2) THE EVALUATION RECORD — management's own documented word.
    if (row.managementEvaluation.trim().length === 0) {
      throw new GoingConcernEvaluationRequiredError(
        `the assessment ${row.code} carries no management evaluation — the IAS 1 assessment is management's own documented evaluation, never a bare conclusion`,
      );
    }
    // (3) THE EVIDENCE LAW at the act's own moment — the typed links
    // re-resolved live (a standing draft may have outlived its
    // forecast document).
    const evidence = row.evidence ?? { attachments: [] };
    if (evidence.attachments.length === 0) {
      throw new GoingConcernEvidenceInvalidError(
        `the assessment ${row.code} carries no evidence attachment — the IAS 1 evaluation cites its sources (the D-05 law: the cash-flow forecast link, the board minute, the management report)`,
      );
    }
    await this.assertEvidenceLinks(evidence);
    await this.assertRiskLinks(row.riskRegisterLink, checklist);
    // (4) THE MATERIAL-UNCERTAINTY DRAFT LAW (the 0251 CHECK the
    // final belt).
    if (row.conclusion === "MATERIAL_UNCERTAINTY" && (row.disclosureDraft ?? "").trim().length === 0) {
      throw new GoingConcernDisclosureDraftRequiredError(row.code);
    }
    const completed = await store.completeAssessment(id);
    if (completed === undefined) {
      throw new GoingConcernNotFoundError(id);
    }
    await this.audit.record({
      action: "ifrs.going_concern_assessment_completed",
      entityType: "going_concern_assessment",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "DRAFT" },
      after: {
        status: "COMPLETED",
        conclusion: completed.conclusion,
        firedIndicators: goingConcernChecklistGap(checklist).fired.length,
        evidenceAttachments: evidence.attachments.length,
      },
    });
    return completed;
  }

  /** The DRAFT-only close-out terminal (the D-03 register law: an
   * UPDATE never a delete — the record stands). */
  async retireAssessment(actorId: string | null, id: string): Promise<store.GoingConcernRow> {
    const row = await this.requireAssessment(id);
    if (row.status !== "DRAFT") {
      throw new GoingConcernStatusInvalidError(
        `the assessment ${row.code} is ${row.status} — only a never-completed DRAFT template retires (a completed assessment's record stands)`,
      );
    }
    const retired = await store.retireAssessment(id);
    if (retired === undefined) {
      throw new GoingConcernNotFoundError(id);
    }
    await this.audit.record({
      action: "ifrs.going_concern_assessment_retired",
      entityType: "going_concern_assessment",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "DRAFT" },
      after: { status: "RETIRED", code: retired.code },
    });
    return retired;
  }

  /** The register board (the status filter carries the caller's own
   * vocabulary floor). */
  async listAssessments(filter: {
    status?: string;
  }): Promise<readonly store.GoingConcernRow[]> {
    const status =
      filter.status === undefined
        ? undefined
        : (() => {
            if (
              filter.status !== "DRAFT" &&
              filter.status !== "COMPLETED" &&
              filter.status !== "RETIRED"
            ) {
              throw new GoingConcernStatusInvalidError(
                `the status filter '${filter.status}' is not a member of the register ladder (DRAFT · COMPLETED · RETIRED)`,
              );
            }
            return filter.status;
          })();
    return store.listAssessments({ status });
  }

  /** The register row. */
  async getAssessment(id: string): Promise<store.GoingConcernRow> {
    return this.requireAssessment(id);
  }

  /**
   * **THE CLOSE BOARD PROBE** — the period's own assessment (0251's
   * own index comment: the period-close checklist's own surface; the
   * W-293 close-integration read): the standing assessment for the
   * period + the derived state (the row's own status verbatim — the
   * whole-truth read: DRAFT under construction, COMPLETED landed,
   * RETIRED closed out, NONE absent) — a READ, never a gate by
   * construction (the checklist item's verify-or-waive path is the
   * actor's own act).
   */
  async periodAssessment(periodId: string): Promise<{
    periodId: string;
    assessment: store.GoingConcernRow | null;
    state: "COMPLETED" | "DRAFT" | "RETIRED" | "NONE";
    firedIndicators: string[];
    conclusion: store.GoingConcernConclusion | null;
  }> {
    const period = await findPeriodById(periodId);
    if (period === undefined) {
      throw new GoingConcernPeriodInvalidError(periodId);
    }
    const row = await store.findByPeriod(periodId);
    if (row === undefined) {
      return {
        periodId,
        assessment: null,
        state: "NONE",
        firedIndicators: [],
        conclusion: null,
      };
    }
    const fired =
      row.status === "COMPLETED"
        ? goingConcernChecklistGap(row.indicatorChecklist ?? { items: [] }).fired
        : [];
    return {
      periodId,
      assessment: row,
      state: row.status,
      firedIndicators: fired,
      conclusion: row.conclusion,
    };
  }

  /**
   * **THE D-16 DRAFTING SURFACE READ** — the disclosure pack's own
   * feed (the W-295 contract renders it): the conclusion + the
   * bilingual draft + the fired indicator codes + the evidence
   * citations + the risk citations — bilingual AUTHORED content,
   * never an auto-generated number (the D-05 law).
   */
  async disclosureView(id: string): Promise<GoingConcernDisclosureView> {
    const row = await this.requireAssessment(id);
    const checklist = row.indicatorChecklist ?? { items: [] };
    const gap = goingConcernChecklistGap(checklist);
    return {
      id: row.id,
      code: row.code,
      periodId: row.periodId,
      status: row.status,
      conclusion: row.conclusion,
      managementEvaluation: row.managementEvaluation,
      disclosureDraft: row.disclosureDraft,
      firedIndicators: gap.fired,
      evidence: row.evidence,
      riskRegisterLink: row.riskRegisterLink,
      riskCitations: checklist.items
        .filter((item) => item.riskRegisterId !== null && item.riskRegisterId !== undefined)
        .map((item) => ({ indicator: item.code, riskRegisterId: item.riskRegisterId! })),
    };
  }
}
