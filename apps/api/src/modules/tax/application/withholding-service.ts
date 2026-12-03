import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import * as accounting from "../../accounting/infrastructure/accounting.store";
import {
  WhtAlreadyDeductedError,
  WhtJournalLinkInvalidError,
  WithholdingRuleAmbiguousError,
  WithholdingRuleError,
  WithholdingRuleNotFoundError,
} from "../domain/tax-errors";
import {
  resolveWithholdingRule,
  withholdingDeduction,
  type WithholdingRuleCandidate,
} from "../domain/withholding-math";
import * as store from "../infrastructure/withholding.store";

/**
 * PHASE-054 (W-70 — T-05, X-03/G-72, D-08): THE WHT RULES ENGINE — the
 * rule-matched deduction at invoice posting through the posting
 * adapter's own seam (never a parallel hook) + the certificate issuance
 * per deduction + G-72's payable liability:
 *
 * - THE RULE SET (tenant-configured, never shipped facts — D-05): the
 *   rules carry their OWN rates on their own rows; the (jurisdiction,
 *   nature) pair is the rule's classification face (the certificate's
 *   evidence + the WHT declaration feed's own grouping), the optional
 *   partner the override dimension — THE MOST-SPECIFIC-WINS LAW
 *   (partner > jurisdiction+nature, the 0148 §1 letter). The WHT
 *   payable account is the rule's own column (G-72's liability face —
 *   a postable LIABILITY account, typed-validated at registration).
 *
 * - THE DEDUCTION AT POSTING: `resolveForPayment` is the seam's own
 *   resolver — the posting adapter's WHT extension consumes it, the
 *   AP credit reduces by the deduction, the WHT account credits the
 *   deducted amount through the REAL posting engine (the AP open item
 *   carries the NET payable — the partner's subledger face).
 *
 * - THE CERTIFICATE PER DEDUCTION: `issueCertificate` lands the
 *   evidence document with G-72's TWO floors: the ONE-SIDED TAMPER
 *   floor (the linked entry's OWN credit line on the rule's account
 *   validated against the exact deducted figure — a certificate
 *   never stands without its liability face) + the OVER-APPLICATION
 *   floor (one certificate per source+rule — the 0148 unique's own
 *   typed twin). The certificate's figure is the engine's own posted
 *   base-currency amount (the GL frame — G-72's comparison face).
 *
 * - THE AMBIGUITY FLOOR (fail-closed, never a guessed rate): a
 *   partner whose live rules overlap at the document date refuses
 *   typed — the posting refuses too (a silent under-deduction is a
 *   compliance failure).
 */

const RULE_NO_RE = /^[A-Za-z0-9_.:/-]{1,60}$/;
const NATURE_RE = /^[A-Z_]{1,60}$/;
const JURISDICTION_RE = /^[A-Z]{2}$/;

/** The deduction plan the posting seam consumes (the rule + the figure). */
export interface WithholdingDeductionPlan {
  readonly rule: store.WithholdingRuleRow;
  readonly deductionAmount: string;
}

@Injectable()
export class WithholdingService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /**
   * REGISTER RULE (the tenant's own rule set — the shape floors typed
   * ahead of the 0148 CHECKs): the jurisdiction (char2, uppercase),
   * the nature (UPPERCASE_SNAKE), the rate (0..100 — the tax
   * engine's own percentage convention), the effective window, the
   * WHT payable account (a postable LIABILITY account — G-72's own
   * face), the optional per-partner override.
   */
  async registerRule(
    actorId: string | null,
    input: {
      ruleNo: string;
      jurisdiction: string;
      nature: string;
      partnerId?: string | null;
      rate: string;
      accountId: string;
      effectiveFrom: string;
      effectiveTo?: string | null;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<store.WithholdingRuleRow> {
    const jurisdiction = input.jurisdiction.toUpperCase();
    if (!JURISDICTION_RE.test(jurisdiction)) {
      throw new WithholdingRuleError(
        `the jurisdiction must be a 2-letter uppercase code (got ${input.jurisdiction})`,
      );
    }
    if (!RULE_NO_RE.test(input.ruleNo)) {
      throw new WithholdingRuleError(
        `the rule number must match ^[A-Za-z0-9_.:/-]{1,60}$ (got ${input.ruleNo})`,
      );
    }
    if (!NATURE_RE.test(input.nature)) {
      throw new WithholdingRuleError(
        `the nature must be UPPERCASE_SNAKE up to 60 chars (got ${input.nature})`,
      );
    }
    const rate = Number(input.rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      throw new WithholdingRuleError(
        `the rate must be a percentage between 0 and 100 (got ${input.rate}) — the 0148 CHECK's own twin`,
      );
    }
    if (input.effectiveTo !== null && input.effectiveTo !== undefined && input.effectiveTo < input.effectiveFrom) {
      throw new WithholdingRuleError(
        `the effective window is inverted (${input.effectiveFrom} → ${input.effectiveTo})`,
      );
    }
    const account = await accounting.findAccountById(input.accountId);
    if (account === undefined || !account.isPostable) {
      throw new WithholdingRuleError(
        `the WHT payable account ${input.accountId} is not a postable account in this tenant`,
      );
    }
    if (account.type !== "LIABILITY") {
      throw new WithholdingRuleError(
        `the WHT payable account ${account.code} is ${account.type} — G-72's payable liability face requires a LIABILITY account`,
      );
    }
    const rule = await store.insertRule({
      ruleNo: input.ruleNo,
      jurisdiction,
      nature: input.nature,
      partnerId: input.partnerId ?? null,
      rate: new Decimal(input.rate).toFixed(4),
      accountId: input.accountId,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo ?? null,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "tax.withholding_rule_registered",
      entityType: "withholding_tax_rule",
      entityId: rule.id,
      actorId: actorId ?? undefined,
      after: {
        ruleNo: rule.ruleNo,
        jurisdiction: rule.jurisdiction,
        nature: rule.nature,
        partnerId: rule.partnerId,
        rate: rule.rate,
        accountId: rule.accountId,
        effectiveFrom: rule.effectiveFrom,
      },
    });
    return rule;
  }

  /** The deactivation (INACTIVE + the window closed at today — the excise/stamp precedent). */
  async deactivateRule(actorId: string | null, id: string): Promise<store.WithholdingRuleRow> {
    const existing = await store.findRuleById(id);
    if (existing === undefined || existing.status !== "ACTIVE") {
      throw new WithholdingRuleNotFoundError(id);
    }
    const deactivated = await store.deactivateRule(id);
    await this.audit.record({
      action: "tax.withholding_rule_deactivated",
      entityType: "withholding_tax_rule",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "ACTIVE", ruleNo: existing.ruleNo },
      after: { status: deactivated?.status ?? "INACTIVE" },
    });
    return deactivated ?? existing;
  }

  async listRules(): Promise<store.WithholdingRuleRow[]> {
    return store.listRules();
  }

  async listCertificates(filter?: {
    partnerId?: string;
    sourceType?: string;
    sourceId?: string;
  }): Promise<store.WithholdingCertificateRow[]> {
    return store.listCertificates(filter);
  }

  /**
   * THE SEAM'S OWN RESOLVER (the posting adapter's WHT extension
   * consumes this): the most-specific rule for the (partner, date) +
   * the deduction on the payment base (the tax engine's own
   * taxFromNet convention — the rate applies to the NET figure).
   * NO rule matched → null (the honest absence — the posting
   * deducts nothing, the full AP credit stands). The AMBIGUITY floor
   * refuses typed (fail-closed, never a guessed rate).
   */
  async resolveForPayment(input: {
    partnerId: string;
    documentDate: string;
    netAmount: string;
  }): Promise<WithholdingDeductionPlan | null> {
    const rules = (await store.listRules()) as readonly WithholdingRuleCandidate[];
    const resolution = resolveWithholdingRule(rules, {
      partnerId: input.partnerId,
      documentDate: input.documentDate,
    });
    if (resolution.refusal?.kind === "RULE_AMBIGUOUS") {
      throw new WithholdingRuleAmbiguousError({
        partnerId: resolution.refusal.partnerId,
        documentDate: resolution.refusal.documentDate,
        ruleNos: resolution.refusal.ruleNos,
      });
    }
    if (resolution.refusal?.kind === "DEDUCTION_EXCEEDS_BASE" || resolution.rule === null) {
      return null;
    }
    const rule = await store.findRuleById(resolution.rule.id);
    if (rule === undefined || rule.status !== "ACTIVE") {
      return null; // the concurrent deactivation — the honest absence
    }
    const deduction = withholdingDeduction(input.netAmount, rule.rate);
    if (deduction.refusal !== null) {
      throw new WithholdingRuleError(
        `the deduction (${deduction.deductionAmount}) exceeds the payment base (${input.netAmount}) — the over-application floor refuses`,
      );
    }
    if (deduction.deductionAmount === "0.0000") {
      return null; // the honest absence — nothing to deduct
    }
    return { rule, deductionAmount: deduction.deductionAmount };
  }

  /**
   * THE CERTIFICATE PER DEDUCTION (G-72's evidence face): the
   * issuance rides the posting — the linked journal entry's OWN
   * credit line on the rule's WHT account validated against the exact
   * deducted figure (THE ONE-SIDED TAMPER FLOOR: a certificate never
   * stands without its liability face) + the over-application floor
   * (one certificate per source+rule — the 0148 unique's typed twin).
   * The certificate's figure is the linked line's own posted
   * base-currency amount (the engine's own figure — the GL frame).
   */
  async issueCertificate(
    actorId: string | null,
    input: {
      ruleId: string;
      partnerId: string;
      sourceType: string;
      sourceId: string;
      certificateDate: string;
      currencyCode: string;
      journalEntryId: string;
      expectedAmount: string;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<store.WithholdingCertificateRow> {
    const rule = await store.findRuleById(input.ruleId);
    if (rule === undefined) {
      throw new WithholdingRuleNotFoundError(input.ruleId);
    }
    // THE OVER-APPLICATION FLOOR — typed ahead of the 0148 unique.
    const existing = await store.findCertificateBySourceRule({
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      ruleId: input.ruleId,
    });
    if (existing !== undefined) {
      throw new WhtAlreadyDeductedError({
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        ruleId: input.ruleId,
        certificateNo: existing.certificateNo,
      });
    }
    // THE ONE-SIDED TAMPER FLOOR — the linked entry's OWN liability face.
    const creditLines = await store.journalCreditLinesOnAccount({
      journalEntryId: input.journalEntryId,
      accountId: rule.accountId,
    });
    const liability = creditLines.reduce(
      (sum, line) => sum.plus(new Decimal(line.baseAmount)),
      new Decimal(0),
    );
    if (liability.toFixed(4) !== input.expectedAmount) {
      throw new WhtJournalLinkInvalidError({
        journalEntryId: input.journalEntryId,
        ruleId: input.ruleId,
        accountId: rule.accountId,
      });
    }
    const year = input.certificateDate.slice(0, 4);
    const acquired = await accounting.acquireNumber({
      docType: "withholding_certificate",
      branchId: null,
      periodKey: year,
      format: "WHT-{YYYY}-{SEQ:4}",
      prefix: "WHT",
      year,
    });
    const certificate = await store.insertCertificate({
      certificateNo: acquired.number,
      ruleId: input.ruleId,
      partnerId: input.partnerId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      certificateDate: input.certificateDate,
      currencyCode: input.currencyCode,
      amountDeducted: liability.toFixed(4),
      journalEntryId: input.journalEntryId,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    await accounting.bindNumberAssignment(
      "withholding_certificate",
      acquired.number,
      certificate.id,
    );
    await this.audit.record({
      action: "tax.withholding_certificate_issued",
      entityType: "withholding_certificate",
      entityId: certificate.id,
      actorId: actorId ?? undefined,
      after: {
        certificateNo: certificate.certificateNo,
        ruleNo: rule.ruleNo,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        amountDeducted: certificate.amountDeducted,
        journalEntryId: input.journalEntryId,
      },
    });
    return certificate;
  }
}
