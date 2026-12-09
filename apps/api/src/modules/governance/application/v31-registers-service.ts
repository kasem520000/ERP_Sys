import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  AuthorityCeilingInvalidError,
  AuthorityDelegationInvalidError,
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
} from "../domain/v31-errors";
import * as store from "../infrastructure/v31.store";

/**
 * PHASE-058 (W-146 — T-13b, CR-46 L1-13/L1-17/L1-19, dated 2026-12-09):
 * THE V3.1 REGISTERS SERVICE — the three consolidated registers (D-18,
 * the master plan's settled reading, binding):
 *
 * - THE SIGNING-AUTHORITY MATRIX (L1-13): the consolidated role ×
 *   document type × amount ceiling × currency surface, effective-dated
 *   (effective_from/effective_to), generalizing the shipped BR-034
 *   per-doc-type approval_policies into ONE QUERYABLE surface ("who may
 *   sign what up to how much") with the source_policy_ref link; THE
 *   TIME-BOXED DELEGATION of authority (delegator, delegatee, scope,
 *   expiry — STRICTLY future-dated at set time, auto-expiring at
 *   evaluation: the effective-resolution read drops the expired entries
 *   at the SQL seam); **THE EVALUATION** — resolveAuthority(roleKey,
 *   documentType, amount?) → the effective rule (PASS with the rule's
 *   own number + the ceiling) or the typed rejection — THE BINDING AT
 *   E-SIGNATURE TIME (D-17's seam: the USER signer's role × the
 *   document axis; a matrix-covered document type with no active rule
 *   for the signer's role refuses the signature typed — the acceptance
 *   #8 law; an uncovered document type records the honest
 *   NOT_APPLICABLE — the matrix governs where it exists, never a blanket
 *   block) + the workflow amount-branching's queryable read (the amount
 *   vs the ceiling at the branch seam — no engine rewrite).
 *
 * - THE BOARD RESOLUTIONS (L1-17): the register (the meeting date, the
 *   bilingual resolution text, the effective date >= the meeting date,
 *   the attachments + the authorized-transaction links as recorded
 *   evidence) with THE APPEND-ONLY AMENDMENT HISTORY (an amendment ADDS
 *   its {at, by, text} entry — never a rewrite) and the ladder
 *   DRAFT → ADOPTED | RESIDED (the rescission terminal).
 *
 * - THE CONTRACT OBLIGATIONS (L1-19): the obligation-level register
 *   across the SERVICE/PURCHASING/SUBCONTRACTOR families (the duty, the
 *   due/recurrence closed shape, the penalty pair, the evidence link,
 *   the status ladder) with THE RENEWAL/EXPIRY ALERTS feeding the
 *   notification center (the 'governance' category the 0191 widening
 *   added; the daily sweep records the due-soon obligations' alerts).
 *
 * This service NEVER posts (ledger-free by design — the registers gate
 * and record governance evidence, they never journal; the red line
 * §6.3).
 */

const ROLE_SHAPE = /^[a-z][a-z0-9_]{1,63}$/;
const CURRENCY_SHAPE = /^[A-Z]{3}$/;
const MONEY_SHAPE = /^\d+(\.\d{1,4})?$/;

// -- the signing-authority matrix (L1-13) ---------------------------------

export interface CreateAuthorityRuleInput {
  readonly roleKey: string;
  readonly documentType: string;
  readonly amountCeiling: string | null;
  readonly currency: string;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly delegation: Record<string, unknown> | null;
  readonly sourcePolicyRef: string | null;
  readonly notes: string | null;
}

export interface SetDelegationInput {
  readonly delegatorRole: string;
  readonly delegateeRole: string;
  readonly scope: string;
  readonly expiresAt: string;
}

/** The authority evaluation's own verdict (the readable carrier). */
export interface AuthorityVerdict {
  readonly outcome: "PASS" | "REJECTED" | "NOT_APPLICABLE";
  readonly ruleNo: string | null;
  readonly ceiling: string | null;
  readonly currency: string | null;
  readonly throughDelegation: boolean;
}

@Injectable()
export class V31RegistersService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -- the authority matrix ------------------------------------------------

  async listAuthorityRules(
    tenantId: string,
    filter?: { readonly activeOnly?: boolean },
  ): Promise<readonly store.AuthorityRuleRow[]> {
    return withTenant(tenantId, () => store.listAuthorityRules(filter));
  }

  async createAuthorityRule(
    actorId: string,
    tenantId: string,
    input: CreateAuthorityRuleInput,
  ): Promise<store.AuthorityRuleRow> {
    if (!ROLE_SHAPE.test(input.roleKey)) {
      throw new AuthorityShapeInvalidError("roleKey", input.roleKey);
    }
    if (!ROLE_SHAPE.test(input.documentType)) {
      throw new AuthorityShapeInvalidError("documentType", input.documentType);
    }
    if (!CURRENCY_SHAPE.test(input.currency)) {
      throw new AuthorityShapeInvalidError("currency", input.currency);
    }
    if (input.amountCeiling !== null && (!MONEY_SHAPE.test(input.amountCeiling) || Number(input.amountCeiling) < 0)) {
      throw new AuthorityCeilingInvalidError(input.amountCeiling);
    }
    if (input.effectiveTo !== null && input.effectiveTo < input.effectiveFrom) {
      throw new AuthorityWindowInvalidError();
    }
    if (input.delegation !== null) {
      validateDelegation(input.delegation);
    }
    return withTenant(tenantId, async (tx) => {
      const id = await store.insertAuthorityRule(tx, {
        roleKey: input.roleKey,
        documentType: input.documentType,
        amountCeiling: input.amountCeiling,
        currency: input.currency,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo,
        delegation: input.delegation,
        sourcePolicyRef: input.sourcePolicyRef,
        notes: input.notes,
        createdBy: actorId,
      });
      const row = await store.findAuthorityRuleById(id);
      if (row === undefined) {
        throw new AuthorityRuleNotFoundError(id);
      }
      await this.audit.record({
        action: "governance_authority.created",
        entityType: "signing_authority_rule",
        entityId: id,
        actorId,
        after: {
          ruleNo: row.ruleNo,
          roleKey: row.roleKey,
          documentType: row.documentType,
          amountCeiling: row.amountCeiling,
        },
      });
      return row;
    });
  }

  async setDelegation(
    actorId: string,
    tenantId: string,
    ruleId: string,
    delegation: SetDelegationInput | null,
  ): Promise<store.AuthorityRuleRow> {
    if (delegation !== null) {
      validateDelegation(delegation as unknown as Record<string, unknown>);
    }
    return withTenant(tenantId, async () => {
      const current = await store.findAuthorityRuleById(ruleId);
      if (current === undefined) {
        throw new AuthorityRuleNotFoundError(ruleId);
      }
      await store.updateAuthorityRule(ruleId, {
        delegation: delegation as unknown as Record<string, unknown> | null,
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "governance_authority.delegation",
        entityType: "signing_authority_rule",
        entityId: ruleId,
        actorId,
        before: { delegation: current.delegation },
        after: { delegation },
      });
      const row = await store.findAuthorityRuleById(ruleId);
      if (row === undefined) {
        throw new AuthorityRuleNotFoundError(ruleId);
      }
      return row;
    });
  }

  /**
   * THE EVALUATION ("who may sign what up to how much"): the effective
   * rule for the (role, document type) pair TODAY — the delegation-aware
   * read (an expired delegation never matches, the SQL seam's own law) —
   * with the amount-vs-ceiling check. NO active rule on a matrix-COVERED
   * document type → REJECTED; an UNCOVERED document type →
   * NOT_APPLICABLE (the matrix governs where it exists).
   */
  async resolveAuthority(
    tenantId: string,
    roleKey: string,
    documentType: string,
    amount: string | null,
  ): Promise<AuthorityVerdict> {
    if (!ROLE_SHAPE.test(roleKey)) {
      throw new AuthorityShapeInvalidError("roleKey", roleKey);
    }
    if (!ROLE_SHAPE.test(documentType)) {
      throw new AuthorityShapeInvalidError("documentType", documentType);
    }
    if (amount !== null && (!MONEY_SHAPE.test(amount) || Number(amount) < 0)) {
      throw new AuthorityCeilingInvalidError(amount);
    }
    return withTenant(tenantId, async () => {
      const rules = await store.findEffectiveRules(roleKey, documentType);
      if (rules.length === 0) {
        // The coverage probe: an uncovered document type is honest
        // NOT_APPLICABLE; a covered type with no rule for the role is
        // REJECTED (the acceptance #8 law).
        const covered = await store.documentTypeCovered(documentType);
        return {
          outcome: covered ? "REJECTED" : "NOT_APPLICABLE",
          ruleNo: null,
          ceiling: null,
          currency: null,
          throughDelegation: false,
        };
      }
      const rule = rules[0]!;
      if (
        rule.amountCeiling !== null &&
        amount !== null &&
        Number(amount) > Number(rule.amountCeiling)
      ) {
        return {
          outcome: "REJECTED",
          ruleNo: rule.ruleNo,
          ceiling: rule.amountCeiling,
          currency: rule.currency,
          throughDelegation: rule.roleKey !== roleKey,
        };
      }
      return {
        outcome: "PASS",
        ruleNo: rule.ruleNo,
        ceiling: rule.amountCeiling,
        currency: rule.currency,
        throughDelegation: rule.roleKey !== roleKey,
      };
    });
  }

  // -- the board resolutions (L1-17) ----------------------------------------

  async listResolutions(
    tenantId: string,
    filter?: { readonly status?: store.ResolutionStatus },
  ): Promise<readonly store.ResolutionRow[]> {
    return withTenant(tenantId, () => store.listResolutions(filter));
  }

  async createResolution(
    actorId: string,
    tenantId: string,
    input: {
      readonly meetingDate: string;
      readonly title: string;
      readonly titleAr: string | null;
      readonly resolutionText: string;
      readonly resolutionTextAr: string | null;
      readonly effectiveDate: string;
      readonly notes: string | null;
    },
  ): Promise<store.ResolutionRow> {
    if (input.effectiveDate < input.meetingDate) {
      throw new ResolutionDatesInvalidError();
    }
    return withTenant(tenantId, async (tx) => {
      const id = await store.insertResolution(tx, {
        meetingDate: input.meetingDate,
        title: input.title,
        titleAr: input.titleAr,
        resolutionText: input.resolutionText,
        resolutionTextAr: input.resolutionTextAr,
        effectiveDate: input.effectiveDate,
        status: "DRAFT",
        notes: input.notes,
        createdBy: actorId,
      });
      const row = await store.findResolutionById(id);
      if (row === undefined) {
        throw new ResolutionNotFoundError(id);
      }
      await this.audit.record({
        action: "governance_resolution.created",
        entityType: "board_resolution",
        entityId: id,
        actorId,
        after: { resolutionNo: row.resolutionNo, title: row.title, meetingDate: row.meetingDate },
      });
      return row;
    });
  }

  /** THE APPEND-ONLY AMENDMENT ACT: an amendment ADDS its {at, by, text}
   * entry — never a rewrite (the store exposes no rewrite path). */
  async amendResolution(
    actorId: string,
    tenantId: string,
    id: string,
    text: string,
  ): Promise<store.ResolutionRow> {
    if (text.trim().length === 0) {
      throw new ResolutionAmendmentRequiredError();
    }
    return withTenant(tenantId, async () => {
      const current = await store.findResolutionById(id);
      if (current === undefined) {
        throw new ResolutionNotFoundError(id);
      }
      const amendment: store.ResolutionAmendment = {
        at: new Date().toISOString(),
        by: actorId,
        text: text.trim(),
      };
      await store.updateResolution(id, {
        amendments: [...current.amendments, amendment],
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "governance_resolution.amended",
        entityType: "board_resolution",
        entityId: id,
        actorId,
        after: { resolutionNo: current.resolutionNo, amendment },
      });
      const row = await store.findResolutionById(id);
      if (row === undefined) {
        throw new ResolutionNotFoundError(id);
      }
      return row;
    });
  }

  /** THE LADDER: DRAFT → ADOPTED | RESIDED (the rescission terminal);
   * ADOPTED → RESIDED. */
  async transitionResolution(
    actorId: string,
    tenantId: string,
    id: string,
    to: store.ResolutionStatus,
  ): Promise<store.ResolutionRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findResolutionById(id);
      if (current === undefined) {
        throw new ResolutionNotFoundError(id);
      }
      const legal =
        (current.status === "DRAFT" && (to === "ADOPTED" || to === "RESIDED")) ||
        (current.status === "ADOPTED" && to === "RESIDED");
      if (!legal) {
        throw new ResolutionStatusTransitionError(current.status, to);
      }
      await store.updateResolution(id, { status: to, updatedBy: actorId });
      await this.audit.record({
        action: "governance_resolution.status",
        entityType: "board_resolution",
        entityId: id,
        actorId,
        before: { status: current.status },
        after: { status: to },
      });
      const row = await store.findResolutionById(id);
      if (row === undefined) {
        throw new ResolutionNotFoundError(id);
      }
      return row;
    });
  }

  // -- the contract obligations (L1-19) --------------------------------------

  async listObligations(
    tenantId: string,
    filter?: { readonly status?: store.ObligationStatus; readonly dueWithinDays?: number },
  ): Promise<readonly store.ObligationRow[]> {
    return withTenant(tenantId, () => store.listObligations(filter));
  }

  async createObligation(
    actorId: string,
    tenantId: string,
    input: {
      readonly contractFamily: string;
      readonly contractRef: string;
      readonly counterpartyRef: string;
      readonly duty: string;
      readonly dutyAr: string | null;
      readonly dueRule: Record<string, unknown>;
      readonly penaltyExposure: string | null;
      readonly penaltyCurrency: string | null;
      readonly evidenceRef: string | null;
      readonly notes: string | null;
    },
  ): Promise<store.ObligationRow> {
    if (
      input.contractFamily !== "SERVICE" &&
      input.contractFamily !== "PURCHASING" &&
      input.contractFamily !== "SUBCONTRACTOR"
    ) {
      throw new ObligationFamilyInvalidError(input.contractFamily);
    }
    if (
      (input.penaltyExposure === null) !== (input.penaltyCurrency === null) ||
      (input.penaltyExposure !== null &&
        (!MONEY_SHAPE.test(input.penaltyExposure) || Number(input.penaltyExposure) < 0)) ||
      (input.penaltyCurrency !== null && !CURRENCY_SHAPE.test(input.penaltyCurrency))
    ) {
      throw new ObligationPenaltyInvalidError();
    }
    const nextDueAt = validateDueRule(input.dueRule);
    return withTenant(tenantId, async (tx) => {
      const id = await store.insertObligation(tx, {
        contractFamily: input.contractFamily as "SERVICE" | "PURCHASING" | "SUBCONTRACTOR",
        contractRef: input.contractRef,
        counterpartyRef: input.counterpartyRef,
        duty: input.duty,
        dutyAr: input.dutyAr,
        dueRule: input.dueRule,
        penaltyExposure: input.penaltyExposure,
        penaltyCurrency: input.penaltyCurrency,
        evidenceRef: input.evidenceRef,
        nextDueAt,
        notes: input.notes,
        createdBy: actorId,
      });
      const row = await store.findObligationById(id);
      if (row === undefined) {
        throw new ObligationNotFoundError(id);
      }
      await this.audit.record({
        action: "governance_obligation.created",
        entityType: "contract_obligation",
        entityId: id,
        actorId,
        after: {
          obligationNo: row.obligationNo,
          contractFamily: row.contractFamily,
          duty: row.duty,
          nextDueAt: row.nextDueAt,
        },
      });
      return row;
    });
  }

  /** THE STATUS LADDER: ACTIVE → FULFILLED | BREACHED | TERMINATED |
   * EXPIRED — the honest terminals; the recurring obligation's advance
   * (the next due axis' own move). */
  async transitionObligation(
    actorId: string,
    tenantId: string,
    id: string,
    to: store.ObligationStatus,
  ): Promise<store.ObligationRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findObligationById(id);
      if (current === undefined) {
        throw new ObligationNotFoundError(id);
      }
      const legal =
        current.status === "ACTIVE" &&
        ["FULFILLED", "BREACHED", "TERMINATED", "EXPIRED"].includes(to);
      if (!legal) {
        throw new ObligationStatusTransitionError(current.status, to);
      }
      await store.updateObligation(id, { status: to, updatedBy: actorId });
      await this.audit.record({
        action: "governance_obligation.status",
        entityType: "contract_obligation",
        entityId: id,
        actorId,
        before: { status: current.status },
        after: { status: to },
      });
      const row = await store.findObligationById(id);
      if (row === undefined) {
        throw new ObligationNotFoundError(id);
      }
      return row;
    });
  }
}

/** THE DELEGATION FLOOR (the time-boxed delegation of authority): the
 * delegator + the delegatee are role keys, the scope is a document-type
 * key or '*', and the expiry is STRICTLY in the future (a
 * lapsed-on-arrival delegation is a fabricated authority). */
function validateDelegation(delegation: Record<string, unknown>): void {
  const delegatorRole = delegation.delegatorRole;
  const delegateeRole = delegation.delegateeRole;
  const scope = delegation.scope;
  const expiresAt = delegation.expiresAt;
  if (typeof delegatorRole !== "string" || !ROLE_SHAPE.test(delegatorRole)) {
    throw new AuthorityDelegationInvalidError("the delegator role must be a lowercase role key");
  }
  if (typeof delegateeRole !== "string" || !ROLE_SHAPE.test(delegateeRole)) {
    throw new AuthorityDelegationInvalidError("the delegatee role must be a lowercase role key");
  }
  if (typeof scope !== "string" || (scope !== "*" && !ROLE_SHAPE.test(scope))) {
    throw new AuthorityDelegationInvalidError("the scope must be a document-type key or '*'");
  }
  if (typeof expiresAt !== "string" || Number.isNaN(new Date(expiresAt).getTime())) {
    throw new AuthorityDelegationInvalidError("the expiry must be a valid date");
  }
  if (new Date(expiresAt).getTime() <= Date.now()) {
    throw new AuthorityDelegationInvalidError(
      "the expiry must be strictly in the future (a lapsed-on-arrival delegation is a fabricated authority)",
    );
  }
}

/**
 * THE DUE/RECURRENCE CLOSED SHAPE (the service's typed validation): a
 * ONE_OFF obligation carries `{kind: 'ONE_OFF', due: date}`; a
 * RECURRING obligation carries `{kind: 'RECURRING', everyDays: 7..3650,
 * next: date}`. Returns the next due axis.
 */
function validateDueRule(dueRule: Record<string, unknown>): string {
  const kind = dueRule.kind;
  if (kind === "ONE_OFF") {
    const due = dueRule.due;
    if (typeof due !== "string" || Number.isNaN(new Date(due).getTime())) {
      throw new ObligationDueRuleInvalidError("a ONE_OFF rule carries {kind, due: date}");
    }
    return due;
  }
  if (kind === "RECURRING") {
    const everyDays = dueRule.everyDays;
    const next = dueRule.next;
    if (
      typeof everyDays !== "number" ||
      !Number.isInteger(everyDays) ||
      everyDays < 7 ||
      everyDays > 3650
    ) {
      throw new ObligationDueRuleInvalidError(
        "a RECURRING rule carries {kind, everyDays: 7..3650, next: date}",
      );
    }
    if (typeof next !== "string" || Number.isNaN(new Date(next).getTime())) {
      throw new ObligationDueRuleInvalidError("a RECURRING rule carries {next: date}");
    }
    return next;
  }
  throw new ObligationDueRuleInvalidError("the kind must be ONE_OFF or RECURRING");
}
