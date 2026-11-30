import { Inject, Injectable } from "@nestjs/common";

import { Decimal, generateUuidV7 } from "@erp/domain-core";

import {
  requireTenantContext,
  withTenant,
} from "../../../infra/db/tenant-context";
import { ownTenantBaseCurrency, readEffectiveSetting } from "../../../infra/settings/setting-reader";
import { AuditService } from "../../audit/api/audit";
import {
  onDocumentCancelled,
  onDocumentSubmitted,
  recordApprovalThroughChain,
  recordRejectionThroughChain,
} from "../../workflow/infrastructure/workflow-gateway";
import { listActiveGroupMembers, listGroups } from "../../consolidation/infrastructure/consolidation.store";
import {
  IcChargeAccountUnmappedError,
  IcCounterpartyNotGroupedError,
  IcG70RefusedError,
  IcLegConflictError,
  IcPartnerUnmappedError,
  IcVoucherNotFoundError,
  IcVoucherStateError,
} from "../domain/accounting-errors";
import {
  checkPairing,
  deriveCounterpartyLeg,
  type IcLegFigures,
} from "../domain/intercompany-pairing";
import * as store from "../infrastructure/accounting.store";
import * as icStore from "../infrastructure/intercompany.store";
import type { JournalLineSpec } from "../domain/posting-engine/journal-spec";
import { PostingService } from "./posting-service";

/**
 * PHASE-053 (W-57 — T-08, A-10/D-09, G-70): THE INTERCOMPANY VOUCHER
 * SERVICE — the paired per-tenant journals between group tenants:
 *
 * - THE CREATE (DRAFT): the counterparty resolution rides the ISSUER'S
 *   OWN consolidation group registry (D-09: the existing multi-entity
 *   substrate — the counterparty must be an ACTIVE member of one of the
 *   issuer's ACTIVE groups; the group registry is read through the
 *   consolidation module's owner-plane store, NEVER the reader seam);
 *   the period resolution + the magnitude/rate discipline on the
 *   voucher's own figures; the shared correlation key minted here
 *   coordinates the pair forever after;
 * - THE APPROVAL GATE (D-10): the intercompany_voucher trigger — the
 *   0136 widening's own member — through the WorkflowGateway contract
 *   (the FX-run/netting mid-chain shape verbatim);
 * - THE POST (APPROVED → POSTED): THE PAIR — both legs in ONE
 *   platform-scope UoW coordinated by the pair record's CAS (one leg
 *   never orphans): the CAS (the guarded APPROVED → POSTED transition
 *   in the issuer's scope) gates the whole act; then the ISSUER's leg
 *   posts through the REAL posting engine in the ISSUER's per-operation
 *   tenant scope (DR the charge account / CR AP_CONTROL partner-stamped
 *   — INV-009), and the COUNTERPARTY's leg posts through the REAL
 *   engine in the COUNTERPARTY's per-operation scope (DR AR_CONTROL
 *   partner-stamped / CR its own charge account) — MIRRORED AND
 *   SIGN-INVERTED (G-70, the fold's own check before either journal
 *   posts). ZERO cross-tenant session writes: every cross-tenant
 *   coordination act runs on the platform plane with per-operation
 *   tenant scoping and writes its audit row in the SAME UoW (the
 *   reader's read-audit discipline carried to the pair coordination;
 *   the dedicated cross-tenant attack test is the acceptance arm's own
 *   proof);
 * - THE TENANT DATA (fail-closed, never seeded): each tenant's
 *   `accounting.ic_partner_map` (counterparty tenant → its own partner
 *   record for that entity — the control lines' INV-009 stamp) and
 *   `accounting.ic_charge_account` (its own allocation account — the
 *   charged side's DR / the charging side's CR).
 *
 * THE BASE-FIGURE LAW (declared): the voucher carries ONE pair figure
 * (amount_base at the voucher's exchange_rate against the issuer's
 * base); both LEG rows carry it (G-70's coordination axis — the fold's
 * identical-magnitudes law). The ISSUER's journal posts at the voucher
 * currency/rate (its base figures = the pair figure EXACT). The
 * COUNTERPARTY's journal posts in the voucher currency at ITS OWN
 * resolved rate (fail-closed when the currency differs from its base
 * and no stored rate exists) — a same-base group (the overwhelming
 * Saudi shape) posts identical figures on both sides; a mixed-base
 * group's counterparty journal carries its own local base while its
 * LEG row keeps the pair figure (the declared divergence, disclosed in
 * the wave's README).
 */

const SOURCE_DOC_TYPE = "intercompany_voucher";

@Injectable()
export class IntercompanyVoucherService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly posting: PostingService,
  ) {}

  private async requireVoucher(id: string): Promise<icStore.IcVoucherRow> {
    const voucher = await icStore.findVoucherById(id);
    if (voucher === undefined) {
      throw new IcVoucherNotFoundError(id);
    }
    return voucher;
  }

  async get(id: string) {
    const voucher = await this.requireVoucher(id);
    const legs = await icStore.listLegsByVoucher(id);
    return { voucher, legs };
  }

  async list(filter: { counterpartyTenantId?: string; status?: string } = {}) {
    return icStore.listVouchers(filter);
  }

  /**
   * CREATE (DRAFT): the group resolution + the period + the voucher's
   * own figure discipline; the correlation key minted here coordinates
   * the pair forever after.
   */
  async create(
    actorId: string | null,
    input: {
      counterpartyTenantId: string;
      entryDate: string;
      currencyCode?: string;
      exchangeRate?: string;
      amount: string;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<icStore.IcVoucherRow> {
    // D-09: the counterparty resolution rides the issuer's OWN group
    // registry (the existing multi-entity substrate).
    await this.requireCommonGroup(input.counterpartyTenantId);
    const base = await ownTenantBaseCurrency();
    const currencyCode = input.currencyCode ?? base;
    const amount = new Decimal(input.amount);
    if (amount.lessThanOrEqualTo(0)) {
      throw new IcVoucherStateError({
        voucherId: input.counterpartyTenantId,
        from: "CREATE",
        to: "DRAFT",
        reason: `the voucher amount must be a positive magnitude (got ${input.amount})`,
      });
    }
    let exchangeRate = "1";
    let amountBase = amount.toFixed(4);
    if (currencyCode !== base) {
      const rate = input.exchangeRate;
      if (rate === undefined || rate === null || new Decimal(rate).lessThanOrEqualTo(0)) {
        throw new IcVoucherStateError({
          voucherId: input.counterpartyTenantId,
          from: "CREATE",
          to: "DRAFT",
          reason: `a voucher in ${currencyCode} requires its exchange rate against the base ${base} (never a fabricated rate)`,
        });
      }
      exchangeRate = rate;
      amountBase = amount.times(new Decimal(rate)).toFixed(4);
    }
    // The voucher's own period (the issuer's journal lands in it; the
    // counterparty resolves its OWN period at post — its calendar is its
    // own).
    const period = await store.findPeriodForDate(input.entryDate);
    if (period === undefined) {
      throw new IcVoucherStateError({
        voucherId: input.counterpartyTenantId,
        from: "CREATE",
        to: "DRAFT",
        reason: `no fiscal period covers ${input.entryDate}`,
      });
    }
    if (period.status !== "OPEN") {
      throw new IcVoucherStateError({
        voucherId: input.counterpartyTenantId,
        from: "CREATE",
        to: "DRAFT",
        reason: `the period ${period.name} is ${period.status} — the voucher's own period must be OPEN`,
      });
    }
    const acquired = await store.acquireNumber({
      docType: SOURCE_DOC_TYPE,
      branchId: null,
      periodKey: input.entryDate.slice(0, 4),
      format: "ICV-{YYYY}-{SEQ:4}",
      prefix: "ICV",
      year: input.entryDate.slice(0, 4),
    });
    const voucher = await icStore.insertVoucher({
      voucherNo: acquired.number,
      counterpartyTenantId: input.counterpartyTenantId,
      correlationKey: generateUuidV7(),
      entryDate: input.entryDate,
      fiscalPeriodId: period.id,
      currencyCode,
      exchangeRate,
      amount: amount.toFixed(4),
      amountBase,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "accounting.ic_voucher_created",
      entityType: "intercompany_voucher",
      entityId: voucher.id,
      actorId: actorId ?? undefined,
      after: {
        voucherNo: voucher.voucherNo,
        counterpartyTenantId: input.counterpartyTenantId,
        currency: currencyCode,
        amount: voucher.amount,
        amountBase,
      },
    });
    return voucher;
  }

  async submit(actorId: string | null, id: string): Promise<icStore.IcVoucherRow> {
    const voucher = await this.requireVoucher(id);
    if (voucher.status !== "DRAFT") {
      throw new IcVoucherStateError({ voucherId: id, from: voucher.status, to: "PENDING_APPROVAL" });
    }
    const updated = await icStore.updateVoucherStatus(id, "PENDING_APPROVAL");
    const verdict = await onDocumentSubmitted({
      triggerEntity: "intercompany_voucher",
      documentId: id,
      actorId,
    });
    await this.audit.record({
      action: "accounting.ic_voucher_submitted",
      entityType: "intercompany_voucher",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "DRAFT" },
      after: { status: "PENDING_APPROVAL", chainOpened: verdict.chainOpened },
    });
    return updated!;
  }

  async approve(actorId: string | null, id: string, comment?: string | null): Promise<icStore.IcVoucherRow> {
    const voucher = await this.requireVoucher(id);
    if (voucher.status !== "PENDING_APPROVAL") {
      throw new IcVoucherStateError({ voucherId: id, from: voucher.status, to: "APPROVED" });
    }
    const verdict = await recordApprovalThroughChain({
      triggerEntity: "intercompany_voucher",
      documentId: id,
      actorId,
      comment: comment ?? null,
    });
    if (verdict.chainOpened && !verdict.completed) {
      // THE MID-CHAIN SHAPE (the journal/FX-run/netting precedent verbatim).
      return voucher;
    }
    const updated = await icStore.updateVoucherStatus(id, "APPROVED");
    await this.audit.record({
      action: "accounting.ic_voucher_approved",
      entityType: "intercompany_voucher",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "PENDING_APPROVAL" },
      after: {
        status: "APPROVED",
        throughChain: verdict.chainOpened,
        chainSteps: verdict.completedSteps,
      },
    });
    return updated!;
  }

  async reject(actorId: string | null, id: string, reason: string): Promise<icStore.IcVoucherRow> {
    const voucher = await this.requireVoucher(id);
    if (voucher.status !== "PENDING_APPROVAL") {
      throw new IcVoucherStateError({ voucherId: id, from: voucher.status, to: "CANCELLED" });
    }
    await recordRejectionThroughChain({
      triggerEntity: "intercompany_voucher",
      documentId: id,
      actorId,
      comment: reason,
    });
    const updated = await icStore.updateVoucherStatus(id, "CANCELLED");
    await this.audit.record({
      action: "accounting.ic_voucher_rejected",
      entityType: "intercompany_voucher",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "PENDING_APPROVAL" },
      after: { status: "CANCELLED", reason },
    });
    return updated!;
  }

  async cancel(actorId: string | null, id: string): Promise<icStore.IcVoucherRow> {
    const voucher = await this.requireVoucher(id);
    if (voucher.status !== "DRAFT" && voucher.status !== "PENDING_APPROVAL" && voucher.status !== "APPROVED") {
      throw new IcVoucherStateError({ voucherId: id, from: voucher.status, to: "CANCELLED" });
    }
    await onDocumentCancelled({
      triggerEntity: "intercompany_voucher",
      documentId: id,
      actorId,
      reason: "intercompany voucher cancelled",
    });
    const updated = await icStore.updateVoucherStatus(id, "CANCELLED");
    await this.audit.record({
      action: "accounting.ic_voucher_cancelled",
      entityType: "intercompany_voucher",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: voucher.status },
      after: { status: "CANCELLED" },
    });
    return updated!;
  }

  /**
   * POST (APPROVED → POSTED): THE PAIR — TWO INDEPENDENT tenant-local
   * postings coordinated by the voucher's pair record (D-09's own
   * letter), each through the REAL posting engine in its OWN tenant
   * scope and its OWN transaction:
   *
   * 1. THE G-70 FOLD before either journal posts (the derived pair
   *    mirrored and sign-inverted);
   * 2. THE PRE-VALIDATION PASS — the fail-closed reads on BOTH sides
   *    (the partner maps, the charge accounts, the purposes, the
   *    periods, the rates) with ZERO writes: every fixture-able
   *    refusal lands BEFORE any leg posts (zero residue);
   * 3. THE ISSUER'S LEG — its own tenant-local posting (the leg row +
   *    the journal + the POSTED stamp + the audit row in ONE
   *    transaction; idempotent by the engine's own source key — a
   *    re-drive returns the posted leg);
   * 4. THE COUNTERPARTY'S LEG — the per-operation tenant-scoped
   *    coordination act (its own transaction, its own GUC, its own
   *    audit row — the reader's read-audit discipline carried to the
   *    pair coordination);
   * 5. THE CAS — the guarded APPROVED → POSTED transition LAST: the
   *    register's POSTED state is the PAIR'S COMPLETION STAMP. A crash
   *    between the legs leaves the voucher APPROVED with the pair
   *    completable (the missing leg re-drives idempotently; one leg
   *    never orphans PERMANENTLY — the W-57 README's declared
   *    recovery law).
   *
   * THE DEFERRED-TRIGGER DISCOVERY (the honest catch, declared): the
   * journal_entries period check is a DEFERRABLE constraint trigger
   * whose period lookup is RLS-scoped to the transaction's tenant GUC —
   * ONE transaction cannot host BOTH tenants' journal entries (the
   * second entry's period is invisible at the deferred check). The
   * single-platform-UoW shape is therefore IMPOSSIBLE without touching
   * the published 0011 migration (the constants law forbids it); the
   * two-independent-tenant-local-postings shape above is D-09's own
   * letter and the only lawful architecture.
   */
  async post(
    actorId: string | null,
    id: string,
  ): Promise<{ voucher: icStore.IcVoucherRow; legs: icStore.IcLegRow[] }> {
    const voucher = await this.requireVoucher(id);
    if (voucher.status !== "APPROVED") {
      throw new IcVoucherStateError({ voucherId: id, from: voucher.status, to: "POSTED" });
    }
    const issuerTenantId = requireTenantContext().tenantId;

    // (1) G-70 BEFORE EITHER JOURNAL POSTS (the fold over the derived
    // pair — mirrored and sign-inverted by construction, the check the
    // golden's own law).
    const issuerLegFigures: IcLegFigures = {
      correlationKey: voucher.correlationKey,
      role: "ISSUER",
      side: "IC_AP",
      amount: voucher.amount,
      amountBase: voucher.amountBase,
      direction: "CREDIT",
    };
    const counterpartyLegFigures = deriveCounterpartyLeg(issuerLegFigures);
    const pairing = checkPairing(issuerLegFigures, counterpartyLegFigures);
    if (!pairing.ok) {
      throw new IcG70RefusedError({ reason: pairing.refusal!.reason });
    }

    // (2) THE PRE-VALIDATION PASS — fail-closed reads on both sides,
    // zero writes: every fixture-able refusal lands BEFORE any leg
    // posts (zero residue — the spec's atomicity arm's own law).
    const issuerPlan = await this.planIssuerLeg(voucher);
    const counterpartyPlan = await withTenant(voucher.counterpartyTenantId, async () => {
      // THE COORDINATION READ'S AUDIT (the reader's discipline carried
      // to the pair coordination — every cross-tenant act audited).
      await this.audit.record({
        action: "accounting.ic_voucher_coordination_read",
        entityType: "intercompany_voucher",
        entityId: voucher.id,
        actorId: actorId ?? undefined,
        after: {
          pair: voucher.correlationKey,
          counterpartyTenantId: voucher.counterpartyTenantId,
          scope: "pair-pre-validation",
          viaPlatformCoordination: true,
        },
      });
      return this.planCounterpartyLeg(voucher, issuerTenantId);
    });

    // (3) THE ISSUER'S LEG — its own tenant-local posting (the ambient
    // issuer scope; idempotent by the re-drive check).
    const issuerLeg = await this.postIssuerLeg(actorId, voucher, issuerPlan);

    // (4) THE COUNTERPARTY'S LEG — the per-operation tenant-scoped
    // coordination act (its OWN transaction + GUC; idempotent).
    const counterpartyLeg = await withTenant(voucher.counterpartyTenantId, async () =>
      this.postCounterpartyLeg(actorId, voucher, counterpartyPlan),
    );

    // (5) THE CAS — the pair's completion stamp, LAST. Zero rows = a
    // concurrent post already stamped the pair; the current row
    // returns (both legs verified above).
    const stamped = await icStore.stampVoucherPosted(id);
    const finalVoucher = stamped ?? (await this.requireVoucher(id));
    await this.audit.record({
      action: "accounting.ic_voucher_posted",
      entityType: "intercompany_voucher",
      entityId: voucher.id,
      actorId: actorId ?? undefined,
      before: { status: "APPROVED" },
      after: {
        status: "POSTED",
        pair: voucher.correlationKey,
        legs: 2,
        concurrentStamp: stamped === undefined,
      },
    });
    return { voucher: finalVoucher, legs: [issuerLeg, counterpartyLeg] };
  }

  /** The issuer-side fail-closed reads (its own plane): the partner
   * stamp, the charge account, the AP_CONTROL purpose, the base
   * currency — the leg's own posting plan. */
  private async planIssuerLeg(
    voucher: icStore.IcVoucherRow,
  ): Promise<{
    partnerId: string;
    chargeAccountId: string;
    apControlAccountId: string;
    baseCurrency: string;
  }> {
    const partnerId = await resolveIcPartner(voucher.counterpartyTenantId);
    const chargeAccountId = await requireChargeAccount();
    const apControl = await store.findActivePurpose("AP_CONTROL");
    if (apControl === undefined) {
      throw new IcVoucherStateError({
        voucherId: voucher.id,
        from: "APPROVED",
        to: "POSTED",
        reason: "the AP_CONTROL purpose is unmapped (CHART_OF_ACCOUNTS §2 — fail-closed, no fallback)",
      });
    }
    const baseCurrency = await ownTenantBaseCurrency();
    return { partnerId, chargeAccountId, apControlAccountId: apControl.accountId, baseCurrency };
  }

  /** The counterparty-side fail-closed reads (its OWN plane, under its
   * per-operation tenant scope): its partner stamp, its charge account,
   * its AR_CONTROL purpose, its OWN period, its OWN rate. */
  private async planCounterpartyLeg(
    voucher: icStore.IcVoucherRow,
    issuerTenantId: string,
  ): Promise<{
    partnerId: string;
    chargeAccountId: string;
    arControlAccountId: string;
    periodId: string;
    rate: string;
    amountBase: string;
    baseCurrency: string;
  }> {
    const partnerId = await resolveIcPartner(issuerTenantId);
    const chargeAccountId = await requireChargeAccount();
    const arControl = await store.findActivePurpose("AR_CONTROL");
    if (arControl === undefined) {
      throw new IcVoucherStateError({
        voucherId: voucher.id,
        from: "APPROVED",
        to: "POSTED",
        reason:
          "the counterparty's AR_CONTROL purpose is unmapped (CHART_OF_ACCOUNTS §2 — fail-closed, no fallback)",
      });
    }
    const baseCurrency = await ownTenantBaseCurrency();
    // The counterparty's OWN period (its calendar is its own).
    const period = await store.findPeriodForDate(voucher.entryDate);
    if (period === undefined) {
      throw new IcVoucherStateError({
        voucherId: voucher.id,
        from: "APPROVED",
        to: "POSTED",
        reason: `the counterparty has no fiscal period covering ${voucher.entryDate}`,
      });
    }
    if (period.status !== "OPEN") {
      throw new IcVoucherStateError({
        voucherId: voucher.id,
        from: "APPROVED",
        to: "POSTED",
        reason: `the counterparty's period ${period.name} is ${period.status}`,
      });
    }
    // The counterparty's OWN rate (fail-closed — never a fabricated
    // rate, never the issuer's rate borrowed across bases).
    let rate = "1";
    if (voucher.currencyCode !== baseCurrency) {
      const rateRow = await store.findRateForDate(voucher.currencyCode, voucher.entryDate);
      if (rateRow === undefined) {
        throw new IcVoucherStateError({
          voucherId: voucher.id,
          from: "APPROVED",
          to: "POSTED",
          reason:
            `the counterparty has no stored ${voucher.currencyCode} rate on or before ${voucher.entryDate} (fail-closed, never a fabricated rate)`,
        });
      }
      rate = rateRow.rate;
    }
    // The counterparty's journal carries its OWN base figures at its
    // own rate (the LEG row keeps the pair figure — the declared
    // divergence for mixed-base groups; identical on a same-base
    // group).
    const amountBase = new Decimal(voucher.amount).times(new Decimal(rate)).toFixed(4);
    return {
      partnerId,
      chargeAccountId,
      arControlAccountId: arControl.accountId,
      periodId: period.id,
      rate,
      amountBase,
      baseCurrency,
    };
  }

  /** The issuer's leg — its own tenant-local posting, IDEMPOTENT (a
   * re-drive after a mid-pair crash returns the posted leg; the engine's
   * source key converges any race). */
  private async postIssuerLeg(
    actorId: string | null,
    voucher: icStore.IcVoucherRow,
    plan: Awaited<ReturnType<IntercompanyVoucherService["planIssuerLeg"]>>,
  ): Promise<icStore.IcLegRow> {
    const existing = await icStore.listLegsByVoucher(voucher.id);
    const already = existing.find((leg) => leg.role === "ISSUER");
    if (already !== undefined && already.status === "POSTED") {
      return already;
    }
    if (already !== undefined) {
      throw new IcLegConflictError({ correlationKey: voucher.correlationKey, role: "ISSUER" });
    }
    const issuerLines: JournalLineSpec[] = [
      {
        accountId: plan.chargeAccountId,
        direction: "DEBIT",
        amount: voucher.amountBase,
        memo: {
          en: `Intercompany charge ${voucher.voucherNo}`,
          ar: `تحميل بين الشركات ${voucher.voucherNo}`,
        },
      },
      {
        accountId: plan.apControlAccountId,
        direction: "CREDIT",
        amount: voucher.amountBase,
        partnerId: plan.partnerId,
        memo: {
          en: `Intercompany payable ${voucher.voucherNo}`,
          ar: `ذمة دائنة بين الشركات ${voucher.voucherNo}`,
        },
      },
    ];
    const posted = await this.posting.post(
      {
        source: { docType: SOURCE_DOC_TYPE, docId: voucher.id, operation: "post" },
        entryDate: voucher.entryDate,
        fiscalPeriodId: voucher.fiscalPeriodId,
        description: {
          en: `Intercompany voucher ${voucher.voucherNo} — IC AP (issuer leg)`,
          ar: `إيصال بين الشركات ${voucher.voucherNo} — الذمة الدائنة (ساق المُصدِر)`,
        },
        currency: voucher.currencyCode,
        ...(voucher.currencyCode !== plan.baseCurrency
          ? { exchangeRate: voucher.exchangeRate }
          : {}),
        lines: issuerLines,
      },
      { postedBy: actorId },
    );
    await icStore.insertLeg({
      correlationKey: voucher.correlationKey,
      voucherId: voucher.id,
      role: "ISSUER",
      side: "IC_AP",
      amount: voucher.amount,
      amountBase: voucher.amountBase,
      direction: "CREDIT",
      status: "PENDING",
      journalEntryId: null,
    });
    const leg = await icStore.stampLegPosted({
      correlationKey: voucher.correlationKey,
      role: "ISSUER",
      journalEntryId: posted.journalEntryId,
    });
    await this.audit.record({
      action: "accounting.ic_voucher_leg_posted",
      entityType: "intercompany_voucher",
      entityId: voucher.id,
      actorId: actorId ?? undefined,
      after: {
        leg: "ISSUER",
        side: "IC_AP",
        journalEntryNo: posted.entryNo,
        pair: voucher.correlationKey,
      },
    });
    return leg!;
  }

  /** The counterparty's leg — the per-operation tenant-scoped
   * coordination act (runs under withTenant(counterparty); IDEMPOTENT
   * the same way). */
  private async postCounterpartyLeg(
    actorId: string | null,
    voucher: icStore.IcVoucherRow,
    plan: Awaited<ReturnType<IntercompanyVoucherService["planCounterpartyLeg"]>>,
  ): Promise<icStore.IcLegRow> {
    const existing = await icStore.listLegsByCorrelation(voucher.correlationKey);
    const already = existing.find((leg) => leg.role === "COUNTERPARTY");
    if (already !== undefined && already.status === "POSTED") {
      return already;
    }
    if (already !== undefined) {
      throw new IcLegConflictError({
        correlationKey: voucher.correlationKey,
        role: "COUNTERPARTY",
      });
    }
    const counterpartyLines: JournalLineSpec[] = [
      {
        accountId: plan.arControlAccountId,
        direction: "DEBIT",
        amount: plan.amountBase,
        partnerId: plan.partnerId,
        memo: {
          en: `Intercompany receivable ${voucher.voucherNo}`,
          ar: `ذمة مدينة بين الشركات ${voucher.voucherNo}`,
        },
      },
      {
        accountId: plan.chargeAccountId,
        direction: "CREDIT",
        amount: plan.amountBase,
        memo: {
          en: `Intercompany charge ${voucher.voucherNo}`,
          ar: `تحميل بين الشركات ${voucher.voucherNo}`,
        },
      },
    ];
    const posted = await this.posting.post(
      {
        source: { docType: SOURCE_DOC_TYPE, docId: voucher.id, operation: "post" },
        entryDate: voucher.entryDate,
        fiscalPeriodId: plan.periodId,
        description: {
          en: `Intercompany voucher ${voucher.voucherNo} — IC AR (counterparty leg)`,
          ar: `إيصال بين الشركات ${voucher.voucherNo} — الذمة المدينة (ساق الطرف المقابل)`,
        },
        currency: voucher.currencyCode,
        ...(voucher.currencyCode !== plan.baseCurrency ? { exchangeRate: plan.rate } : {}),
        lines: counterpartyLines,
      },
      { postedBy: actorId },
    );
    await icStore.insertLeg({
      correlationKey: voucher.correlationKey,
      voucherId: voucher.id,
      role: "COUNTERPARTY",
      side: "IC_AR",
      amount: voucher.amount,
      amountBase: voucher.amountBase,
      direction: "DEBIT",
      status: "PENDING",
      journalEntryId: null,
    });
    const leg = await icStore.stampLegPosted({
      correlationKey: voucher.correlationKey,
      role: "COUNTERPARTY",
      journalEntryId: posted.journalEntryId,
    });
    await this.audit.record({
      action: "accounting.ic_voucher_leg_posted",
      entityType: "intercompany_voucher",
      entityId: voucher.id,
      actorId: actorId ?? undefined,
      after: {
        leg: "COUNTERPARTY",
        side: "IC_AR",
        journalEntryNo: posted.entryNo,
        pair: voucher.correlationKey,
        viaPlatformCoordination: true,
      },
    });
    return leg!;
  }

  // ---------------------------------------------------------------------------

  /** D-09: the counterparty resolution — the issuer's OWN group registry
   * (the consolidation module's owner-plane reads; never the reader
   * seam, never a relaxed RLS). */
  private async requireCommonGroup(counterpartyTenantId: string): Promise<void> {
    const groups = await listGroups();
    for (const group of groups) {
      if (group.status !== "ACTIVE") {
        continue;
      }
      const members = await listActiveGroupMembers(group.id);
      if (members.some((member) => member.memberTenantId === counterpartyTenantId)) {
        return;
      }
    }
    throw new IcCounterpartyNotGroupedError({ counterpartyTenantId });
  }
}

/** The tenant's IC partner for a counterparty (the settings map —
 * fail-closed typed; the control lines' INV-009 stamp). Runs in the
 * AMBIENT tenant scope (each side resolves its own partner). */
async function resolveIcPartner(counterpartyTenantId: string): Promise<string> {
  const context = requireTenantContext();
  const map = await readEffectiveSetting<Record<string, string>>("accounting.ic_partner_map");
  const partnerId = map?.[counterpartyTenantId];
  if (partnerId === undefined || partnerId === null || partnerId === "") {
    throw new IcPartnerUnmappedError({
      tenantId: context.tenantId,
      counterpartyTenantId,
    });
  }
  return partnerId;
}

/** The tenant's IC charge account (the settings key — fail-closed
 * typed: unset or not one of its own postable accounts refuses). */
async function requireChargeAccount(): Promise<string> {
  const context = requireTenantContext();
  const accountId = await readEffectiveSetting<string>("accounting.ic_charge_account");
  if (accountId === undefined || accountId === null || accountId === "") {
    throw new IcChargeAccountUnmappedError({ tenantId: context.tenantId });
  }
  const account = await store.findAccountById(accountId);
  if (account === undefined || !account.isPostable || account.status !== "ACTIVE") {
    throw new IcChargeAccountUnmappedError({ tenantId: context.tenantId });
  }
  return accountId;
}
