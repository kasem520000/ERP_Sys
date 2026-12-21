import { Inject, Injectable } from "@nestjs/common";

import { requireTenantContext, withTenant } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import {
  findGroupById,
  listActiveGroupMembers,
} from "../../consolidation/infrastructure/consolidation.store";
import {
  ChecklistNotSatisfiedError,
  ClosingChecklistItemNotFoundError,
  ClosingChecklistNotFoundError,
  ClosingChecklistStateError,
  ClosingGroupNotFoundError,
  ClosingItemStateError,
  ClosingVerificationRefusedError,
  ClosingWaiveReasonRequiredError,
  PeriodNotFoundError,
} from "../domain/accounting-errors";
import * as store from "../infrastructure/accounting.store";
import * as closingStore from "../infrastructure/closing.store";
import type { ClosingChecklistItemRow, ClosingChecklistRow } from "../infrastructure/closing.store";
import * as icStore from "../infrastructure/intercompany.store";
import { PeriodService } from "./period-service";
import { ReconciliationService } from "./reconciliation-service";

/**
 * PHASE-053 (W-62 — T-12, PP-09/A-04) — THE CLOSING CHECKLIST + THE GROUP
 * CLOSE: the tenant's own persisted close plan per period and the group
 * period-close orchestration read.
 *
 * THE PLAN (PP-09): the ordered checklist items — the reconciliation runs
 * to verify green (the live run read the PC-04 lock gate itself uses —
 * zero parallel computation), the reports to freeze, the accruals to
 * review — each item VERIFIED with its evidence or WAIVED with its
 * mandatory reason; the checklist's own ladder refuses to close a period
 * over an unverified blocking item. THE CLOSE ACT consumes the standing
 * period machinery VERBATIM: the live PC-04 gate
 * (ReconciliationService.assertCoreChecksGreen) then the fiscal ladder
 * (PeriodService.softClose + lock) — the checklist RECORDS and GATES;
 * the standing engine closes.
 *
 * THE GROUP CLOSE (A-04): a READ, zero cross-tenant writes — every
 * member's state (its window periods + its own close plan) rides the
 * W-57 per-member coordination scope with an audit row per read (the
 * reader's own read-audit discipline carried to the group-close plane;
 * the reader seam itself stays consolidation-internal per RISK-016);
 * the G-70 pairing plane's own voucher reads feed the elimination
 * readiness — the subsidiaries close before the parent's eliminations.
 */

/** The seeded plan item (the template the create act stamps when the
 * caller carries no items of their own): the LIVE close checklist's own
 * family (PERIOD_CLOSING §2) — the reconciliation checks (the PC-04
 * core members + the BANK_REC completion check + the two later core
 * kinds the live read predates: FIXED_ASSETS RC-10 · NOTES RC-11) with
 * the labels carried verbatim, then the process reviews (the drafts
 * disposition · the recurring generation · the FX revaluation
 * run-or-waive). All blocking by default — the actor's waive carries
 * the not-applicable path with its documented reason. */
const CLOSE_PLAN_TEMPLATE: ReadonlyArray<{
  itemKind: closingStore.ClosingItemKind;
  reconKind?: closingStore.ReconKind;
  title: string;
  titleAr: string;
  detail?: string | null;
  isBlocking: boolean;
}> = [
  { itemKind: "RECONCILIATION", reconKind: "AR", title: "AR subledger reconciled to control", titleAr: "مطابقة حسابات العملاء مع الأستاذ", isBlocking: true },
  { itemKind: "RECONCILIATION", reconKind: "AP", title: "AP subledger reconciled to control", titleAr: "مطابقة حسابات الموردين مع الأستاذ", isBlocking: true },
  { itemKind: "RECONCILIATION", reconKind: "CASH", title: "Cash/bank reconciliations complete (INV-019)", titleAr: "مطابقة النقدية والبنوك (INV-019)", isBlocking: true },
  { itemKind: "RECONCILIATION", reconKind: "BANK_REC", title: "Bank statements reconciled (BR-022)", titleAr: "تسوية كشوف البنك (BR-022)", isBlocking: true },
  { itemKind: "RECONCILIATION", reconKind: "VAT", title: "VAT summary verified vs GL (INV-012)", titleAr: "مطابقة ملخص الضريبة مع الأستاذ (INV-012)", isBlocking: true },
  { itemKind: "RECONCILIATION", reconKind: "INVENTORY", title: "Inventory reconciled to control (INV-010)", titleAr: "مطابقة المخزون مع الأستاذ (INV-010)", isBlocking: true },
  { itemKind: "RECONCILIATION", reconKind: "GRNI", title: "GRNI register reconciled", titleAr: "مطابقة البضاعة المستلمة غير المفوترة", isBlocking: true },
  { itemKind: "RECONCILIATION", reconKind: "WIP", title: "WIP reconciled", titleAr: "مطابقة تحت التشغيل", isBlocking: true },
  { itemKind: "RECONCILIATION", reconKind: "FIXED_ASSETS", title: "Fixed assets reconciled to control (RC-10)", titleAr: "مطابقة الأصول الثابتة مع الأستاذ (RC-10)", isBlocking: true },
  { itemKind: "RECONCILIATION", reconKind: "NOTES", title: "Notes register reconciled (RC-11)", titleAr: "مطابقة سجل الكمبيالات (RC-11)", isBlocking: true },
  { itemKind: "REVIEW", title: "Unposted drafts dispositioned", titleAr: "معالجة المسودات غير المرحّلة", isBlocking: true },
  { itemKind: "REVIEW", title: "Recurring journals generated or skipped", titleAr: "القيود الدورية مولّدة أو مُتجاوزة", isBlocking: true },
  { itemKind: "REVIEW", title: "FX revaluation run or waived", titleAr: "إعادة تقييم العملات منفّذة أو مُتنازل عنها", isBlocking: true },
  // PHASE-061 (W-197 — T-05, dated 2026-12-13): G-78's own close-checklist
  // review item — the gift-card liability reconciled to Σ the ACTIVE
  // cards' outstanding balances, verified against the
  // `pos.gift-card-liability` report (whose block-on-fail
  // `pos-gift-card-g78` tie reads the SAME equation; JOURNAL_RULES G-78 +
  // note 30). A REVIEW item by honest design — the pos retail plane owns
  // the live derivation, the checklist records the actor's verification
  // with its evidence or its waived-with-reason path (a new RECON kind
  // would need a migration slot this phase does not carry — the four
  // slots 0212–0215 are fixed; disclosed).
  {
    itemKind: "REVIEW",
    title: "Gift card liability reconciled to outstanding card balances (G-78)",
    titleAr: "مطابقة التزامات بطاقات الهدايا مع أرصدة البطاقات النشطة (G-78)",
    detail: "Verify the pos.gift-card-liability report's GL-vs-register tie (G-78) before locking the period",
    isBlocking: true,
  },
  // PHASE-066 (W-293 — T-08, dated 2026-12-19): the IAS 1
  // going-concern assessment's own close-checklist review item —
  // THE CLOSE INTEGRATION (the phase doc §2.8's own letter: the
  // assessment template at period close rides the checklist surface;
  // 0251's own header reserved this wave). A REVIEW item by the same
  // honest design as the G-78 row: the going-concern plane (the
  // /api/v1/ifrs/going-concern register) owns the assessment itself
  // — the checklist records the actor's verification with its
  // evidence (the completed assessment's id + its evidence
  // attachments) or its waived-with-reason path; the assessment
  // NEVER blocks the close by construction (no hidden engine gate —
  // management's own act, the D-16 law at the close surface).
  {
    itemKind: "REVIEW",
    title: "Going-concern assessment completed with evidence (IAS 1)",
    titleAr: "تقييم افتراض الاستمرارية مكتمل بالأدلة (IAS 1)",
    detail:
      "Complete the period's going-concern assessment (indicator checklist + management evaluation + evidence incl. the cash-flow forecast link) before locking the period — the conclusion feeds the statements' basis of preparation",
    isBlocking: true,
  },
  // PHASE-068 (W-324 — T-06, dated 2026-12-21): THE MONTHLY-ACCRUAL
  // AUTO-REVERSAL REVIEW ITEM — the accrual/deferral close section's
  // own checklist arm (the master plan's §2.9 close integration: «what
  // released, what remains, what reverses tomorrow»). A REVIEW item by
  // the same honest design as the standing rows: the accrual engine
  // owns the generation + the pair discipline (the accrue-at-close
  // DRAFT → the standing approval path → the first-day-next-period
  // mirror reversal, BR-119); the checklist records the actor's
  // verification with its evidence (the
  // /api/v1/accounting/accruals/close-checklist section read — the
  // pending templates · the generated accruals [DRAFT · awaiting
  // approval · posted] · the reversals scheduled for tomorrow's
  // period) or its waived-with-reason path. The accrual section NEVER
  // blocks the close by a hidden engine gate — the blocking law rides
  // the actor's own verification, exactly the standing REVIEW shape.
  {
    itemKind: "REVIEW",
    title: "Monthly accruals generated and the auto-reversal pairs verified (BR-119)",
    titleAr: "الاستحقاقات الشهرية مولّدة وأزواج العكس التلقائي مدققة (BR-119)",
    detail:
      "Run the period's accrual close (the accrue-at-close DRAFTs through the recurring machinery) + review the auto-reversal section (the pending templates · the generated accruals awaiting approval · the reversals scheduled for the first day of the next period) before locking the period",
    isBlocking: true,
  },
];

export interface ClosingChecklistItemView extends ClosingChecklistItemRow {
  /** The live reconciliation state at the read (RECONCILIATION items
   * only): OK | BROKEN | NOT_RUN — the same latest-run read the PC-04
   * lock gate uses, surfaced beside the persisted stamp. */
  liveState?: "OK" | "BROKEN" | "NOT_RUN";
}

@Injectable()
export class ClosingChecklistService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly periodService: PeriodService,
    private readonly reconciliation: ReconciliationService,
  ) {}

  /** The plan's create act: ONE close plan per period (the 0146 UNIQUE
   * floor's service-side twin), seeded from the template (or the
   * caller's own items), refused over a LOCKED period — the plan
   * PRECEDES the lock. */
  async createChecklist(
    actorId: string,
    input: {
      periodId: string;
      description?: string | null;
      descriptionAr?: string | null;
      items?: Array<{
        itemKind: closingStore.ClosingItemKind;
        reconKind?: closingStore.ReconKind | null;
        title: string;
        titleAr?: string | null;
        detail?: string | null;
        isBlocking?: boolean;
      }>;
    },
  ): Promise<{ checklist: ClosingChecklistRow; items: ClosingChecklistItemRow[] }> {
    const period = await store.findPeriodById(input.periodId);
    if (period === undefined) throw new PeriodNotFoundError(input.periodId);
    if (period.status === "LOCKED") {
      throw new ClosingChecklistStateError(
        `period ${period.name} is LOCKED — the close plan precedes the lock, it never follows it`,
      );
    }
    const existing = await closingStore.findChecklistByPeriod(input.periodId);
    if (existing !== undefined) {
      throw new ClosingChecklistStateError(
        `a close plan already exists for period ${period.name} (status ${existing.status}) — one plan per period, the 0146 UNIQUE floor`,
      );
    }
    const checklist = await closingStore.insertChecklist({
      fiscalPeriodId: input.periodId,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    const seed = input.items ?? CLOSE_PLAN_TEMPLATE;
    const items: ClosingChecklistItemRow[] = [];
    for (const item of seed) {
      items.push(
        await closingStore.insertItem({
          checklistId: checklist.id,
          itemKind: item.itemKind,
          reconKind: item.reconKind ?? null,
          title: item.title,
          titleAr: item.titleAr ?? null,
          detail: item.detail ?? null,
          isBlocking: item.isBlocking ?? true,
          createdBy: actorId,
        }),
      );
    }
    await this.audit.record({
      action: "accounting.closing_checklist_created",
      entityType: "closing_checklist",
      entityId: checklist.id,
      actorId,
      after: {
        periodId: input.periodId,
        periodName: period.name,
        itemCount: items.length,
        seeded: input.items === undefined,
      },
    });
    return { checklist, items };
  }

  /** The plan's console read: the persisted plan + the LIVE overlay (the
   * same latest-run read the PC-04 lock gate uses — the stamp and the
   * living state side by side, zero parallel computation). */
  async getChecklist(periodId: string): Promise<{
    period: store.FiscalPeriodRow;
    checklist: ClosingChecklistRow;
    items: ClosingChecklistItemView[];
  }> {
    const period = await store.findPeriodById(periodId);
    if (period === undefined) throw new PeriodNotFoundError(periodId);
    const checklist = await closingStore.findChecklistByPeriod(periodId);
    if (checklist === undefined) throw new ClosingChecklistNotFoundError(periodId);
    const rows = await closingStore.listItems(checklist.id);
    const runs = await this.reconciliation.latestRuns(period.endDate);
    const items: ClosingChecklistItemView[] = rows.map((row) => {
      if (row.itemKind !== "RECONCILIATION" || row.reconKind === null) return row;
      const run = runs.find((candidate) => candidate.kind === row.reconKind);
      return {
        ...row,
        liveState: run === undefined ? "NOT_RUN" : run.status === "OK" ? "OK" : "BROKEN",
      };
    });
    return { period, checklist, items };
  }

  /** The plan's own task append (the reports to freeze, the accruals to
   * review, the custom tasks) — only while the plan is OPEN. */
  async addItem(
    actorId: string,
    input: {
      checklistId: string;
      itemKind: closingStore.ClosingItemKind;
      reconKind?: closingStore.ReconKind | null;
      title: string;
      titleAr?: string | null;
      detail?: string | null;
      isBlocking?: boolean;
    },
  ): Promise<ClosingChecklistItemRow> {
    const checklist = await closingStore.findChecklistById(input.checklistId);
    if (checklist === undefined) throw new ClosingChecklistNotFoundError(input.checklistId);
    if (checklist.status !== "OPEN") {
      throw new ClosingChecklistStateError(
        `the close plan is ${checklist.status} — items join an OPEN plan only`,
      );
    }
    const item = await closingStore.insertItem({
      checklistId: checklist.id,
      itemKind: input.itemKind,
      reconKind: input.reconKind ?? null,
      title: input.title,
      titleAr: input.titleAr ?? null,
      detail: input.detail ?? null,
      isBlocking: input.isBlocking ?? true,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "accounting.closing_item_added",
      entityType: "closing_checklist_item",
      entityId: item.id,
      actorId,
      after: { checklistId: checklist.id, itemKind: item.itemKind, title: item.title },
    });
    return item;
  }

  /** The verify act: a RECONCILIATION item stamps ONLY over a green live
   * run (the same latest-run read the lock gate uses — NOT_RUN and
   * BROKEN refuse typed; the actor's path is to fix the diff and
   * re-attempt, or to waive with the documented reason); the other kinds
   * stamp the actor's attestation. */
  async verifyItem(
    actorId: string,
    input: { itemId: string; note?: string | null },
  ): Promise<ClosingChecklistItemRow> {
    const item = await closingStore.findItemById(input.itemId);
    if (item === undefined) throw new ClosingChecklistItemNotFoundError(input.itemId);
    const checklist = await closingStore.findChecklistById(item.checklistId);
    if (checklist === undefined) throw new ClosingChecklistNotFoundError(item.checklistId);
    if (checklist.status !== "OPEN") {
      throw new ClosingChecklistStateError(
        `the close plan is ${checklist.status} — only an OPEN plan's items verify`,
      );
    }
    if (item.status !== "PENDING") {
      throw new ClosingItemStateError(
        `the item "${item.title}" is already ${item.status} — the stamps are terminal (a changed world re-closes through a fresh plan)`,
      );
    }
    let evidence: unknown;
    if (item.itemKind === "RECONCILIATION" && item.reconKind !== null) {
      const period = await store.findPeriodById(checklist.fiscalPeriodId);
      if (period === undefined) throw new PeriodNotFoundError(checklist.fiscalPeriodId);
      const runs = await this.reconciliation.latestRuns(period.endDate);
      const run = runs.find((candidate) => candidate.kind === item.reconKind);
      if (run === undefined) {
        throw new ClosingVerificationRefusedError({
          reconKind: item.reconKind,
          runState: "NOT_RUN",
        });
      }
      if (run.status === "BROKEN") {
        throw new ClosingVerificationRefusedError({
          reconKind: item.reconKind,
          runState: "BROKEN",
          diffCount: run.diffCount,
        });
      }
      evidence = {
        kind: "reconciliation-run",
        runId: run.id,
        asOf: run.asOf,
        controlBalance: run.controlBalance,
        subledgerBalance: run.subledgerBalance,
        diffCount: run.diffCount,
        runMode: run.runMode,
      };
    } else {
      evidence = { kind: "attestation", note: input.note ?? null };
    }
    const stamped = await closingStore.stampItemVerified({
      id: item.id,
      verifiedBy: actorId,
      evidence,
    });
    await this.audit.record({
      action: "accounting.closing_item_verified",
      entityType: "closing_checklist_item",
      entityId: item.id,
      actorId,
      after: { checklistId: checklist.id, title: item.title, evidence },
    });
    return stamped;
  }

  /** The waive act: the reason is MANDATORY — never a silent pass (the
   * 0146 CHECK floor's service-side twin). */
  async waiveItem(
    actorId: string,
    input: { itemId: string; reason: string },
  ): Promise<ClosingChecklistItemRow> {
    if (input.reason === undefined || input.reason.trim() === "") {
      throw new ClosingWaiveReasonRequiredError();
    }
    const reason = input.reason.trim();
    const item = await closingStore.findItemById(input.itemId);
    if (item === undefined) throw new ClosingChecklistItemNotFoundError(input.itemId);
    const checklist = await closingStore.findChecklistById(item.checklistId);
    if (checklist === undefined) throw new ClosingChecklistNotFoundError(item.checklistId);
    if (checklist.status !== "OPEN") {
      throw new ClosingChecklistStateError(
        `the close plan is ${checklist.status} — only an OPEN plan's items waive`,
      );
    }
    if (item.status !== "PENDING") {
      throw new ClosingItemStateError(
        `the item "${item.title}" is already ${item.status} — the stamps are terminal`,
      );
    }
    const stamped = await closingStore.stampItemWaived({
      id: item.id,
      waivedBy: actorId,
      waiveReason: reason,
    });
    await this.audit.record({
      action: "accounting.closing_item_waived",
      entityType: "closing_checklist_item",
      entityId: item.id,
      actorId,
      after: { checklistId: checklist.id, title: item.title, reason },
    });
    return stamped;
  }

  /** THE CLOSE ACT (PP-09): the ladder refuses over an unverified
   * blocking item; the LIVE PC-04 gate re-verifies the core checks
   * (assertCoreChecksGreen consumed VERBATIM); the drive runs through
   * the STANDING fiscal ladder (soft-close then lock — PeriodService's
   * own acts, the frozen machinery); the plan lands COMPLETED with its
   * stamps. A COMPLETED plan over a LOCKED period never re-arms; over a
   * REOPENED period it re-arms first (the re-arm law — the plan follows
   * the period's own lifecycle). */
  async closePeriod(
    actorId: string,
    input: { checklistId: string },
  ): Promise<{ checklist: ClosingChecklistRow; period: store.FiscalPeriodRow }> {
    let checklist = await closingStore.findChecklistById(input.checklistId);
    if (checklist === undefined) throw new ClosingChecklistNotFoundError(input.checklistId);
    const period = await store.findPeriodById(checklist.fiscalPeriodId);
    if (period === undefined) throw new PeriodNotFoundError(checklist.fiscalPeriodId);
    if (checklist.status === "CANCELLED") {
      throw new ClosingChecklistStateError("the close plan is CANCELLED — it never closes");
    }
    if (checklist.status === "COMPLETED") {
      if (period.status === "LOCKED") {
        throw new ClosingChecklistStateError(
          `the plan is COMPLETED and period ${period.name} is LOCKED — the close already landed`,
        );
      }
      // THE RE-ARM LAW: the period was reopened after the plan completed —
      // the plan re-arms and the ladder re-runs (the stamps keep their
      // evidence; the live gate re-verifies the world as it stands).
      checklist = await closingStore.reopenChecklist({ id: checklist.id, updatedBy: actorId });
      await this.audit.record({
        action: "accounting.closing_checklist_rearmed",
        entityType: "closing_checklist",
        entityId: checklist.id,
        actorId,
        before: { status: "COMPLETED" },
        after: { status: "OPEN", periodName: period.name },
      });
    }
    // THE LADDER: every blocking item VERIFIED or WAIVED — the first
    // offender named (PP-09's own refusal).
    const items = await closingStore.listItems(checklist.id);
    const offender = items.find((item) => item.isBlocking && item.status === "PENDING");
    if (offender !== undefined) {
      throw new ChecklistNotSatisfiedError(
        `the blocking item "${offender.title}" (position ${offender.position}) is not verified or waived — period ${period.name} cannot close over it`,
      );
    }
    // THE LIVE PC-04 GATE (consumed VERBATIM): a BROKEN core check
    // refuses the close even over stamped items — the engine's own
    // word is the gate, never the plan's stamps alone.
    await this.reconciliation.assertCoreChecksGreen(period.endDate);
    // THE DRIVE: the standing fiscal ladder, exactly as the console
    // drives it by hand (soft-close from OPEN, then the lock).
    let current = period;
    if (current.status === "OPEN") {
      current = await this.periodService.softClose(actorId, current.id);
    }
    if (current.status !== "LOCKED") {
      current = await this.periodService.lock(actorId, current.id);
    }
    const completed = await closingStore.completeChecklist({
      id: checklist.id,
      completedBy: actorId,
    });
    await this.audit.record({
      action: "accounting.closing_period_closed",
      entityType: "closing_checklist",
      entityId: checklist.id,
      actorId,
      before: { status: "OPEN" },
      after: {
        status: "COMPLETED",
        periodName: current.name,
        periodStatus: current.status,
        items: items.length,
        verified: items.filter((item) => item.status === "VERIFIED").length,
        waived: items.filter((item) => item.status === "WAIVED").length,
      },
    });
    return { checklist: completed, period: current };
  }

  /** THE GROUP PERIOD-CLOSE ORCHESTRATION (A-04) — a READ, zero
   * cross-tenant writes: every member's own close state (its window
   * periods + its own close plan) rides the W-57 per-member
   * coordination scope with an audit row per read (the reader's
   * read-audit discipline carried to the group-close plane; the reader
   * seam itself stays consolidation-internal per RISK-016); the G-70
   * pairing plane's own voucher reads feed the elimination readiness;
   * the subsidiaries close before the parent's eliminations, the
   * parent's own close last. */
  async groupCloseStatus(
    actorId: string | null,
    input: { groupId: string; windowStart: string; windowEnd: string },
  ): Promise<{
    group: { id: string; name: string; status: string; baseCurrency: string };
    window: { start: string; end: string };
    members: Array<{
      memberTenantId: string;
      ready: boolean;
      periods: Array<{ name: string; status: string }>;
      checklists: Array<{ periodName: string; status: string }>;
      blockers: string[];
    }>;
    eliminations: {
      ready: boolean;
      openVouchers: Array<{
        voucherNo: string;
        status: string;
        counterpartyTenantId: string;
        holderTenantId: string;
      }>;
    };
    parent: {
      ready: boolean;
      periods: Array<{ name: string; status: string }>;
      checklists: Array<{ periodName: string; status: string }>;
      blockers: string[];
    };
    orchestration: Array<{
      step: "MEMBER_CLOSE" | "PARENT_ELIMINATIONS" | "PARENT_CLOSE";
      memberTenantId?: string;
      ready: boolean;
      detail: string;
    }>;
  }> {
    const group = await findGroupById(input.groupId);
    if (group === undefined) throw new ClosingGroupNotFoundError(input.groupId);
    const members = await listActiveGroupMembers(input.groupId);
    const ownerTenantId = requireTenantContext().tenantId;

    // Every member's own close state — the per-member coordination
    // reads (audited per read), the W-57 clearance precedent's own
    // discipline; the member's periods + the member's own close plans
    // + the member's voucher register (the G-70 pairing plane's own
    // read, in the member's books).
    interface MemberState {
      periods: Array<{ name: string; status: string }>;
      checklists: Array<{ periodName: string; status: string }>;
      openVouchers: Array<{
        voucherNo: string;
        status: string;
        counterpartyTenantId: string;
        holderTenantId: string;
      }>;
    }
    const memberIds = members.map((member) => member.memberTenantId);
    const states = new Map<string, MemberState>();
    for (const memberId of memberIds) {
      const state = await withTenant(memberId, async () => {
        await this.audit.record({
          action: "accounting.closing_group_member_read",
          entityType: "tenant",
          entityId: memberId,
          actorId: actorId ?? undefined,
          after: {
            groupId: input.groupId,
            window: `${input.windowStart}..${input.windowEnd}`,
            scope: "group-close",
            viaPlatformCoordination: memberId !== ownerTenantId,
          },
        });
        const periods = (await store.listPeriods()).filter(
          (period) =>
            period.startDate <= input.windowEnd && period.endDate >= input.windowStart,
        );
        const checklists: Array<{ periodName: string; status: string }> = [];
        for (const period of periods) {
          const plan = await closingStore.findChecklistByPeriod(period.id);
          checklists.push({
            periodName: period.name,
            status: plan === undefined ? "NONE" : plan.status,
          });
        }
        const openVouchers = (await icStore.listVouchers())
          .filter((voucher) => voucher.status !== "POSTED" && voucher.status !== "CANCELLED")
          .map((voucher) => ({
            voucherNo: voucher.voucherNo,
            status: voucher.status,
            counterpartyTenantId: voucher.counterpartyTenantId,
            holderTenantId: memberId,
          }));
        return { periods: periods.map((p) => ({ name: p.name, status: p.status })), checklists, openVouchers };
      });
      states.set(memberId, state);
    }

    // The owner's own plane (the ambient scope — the parent's own
    // periods, plans, and voucher register).
    const ownerPeriods = (await store.listPeriods()).filter(
      (period) => period.startDate <= input.windowEnd && period.endDate >= input.windowStart,
    );
    const ownerChecklists: Array<{ periodName: string; status: string }> = [];
    for (const period of ownerPeriods) {
      const plan = await closingStore.findChecklistByPeriod(period.id);
      ownerChecklists.push({
        periodName: period.name,
        status: plan === undefined ? "NONE" : plan.status,
      });
    }
    const ownerOpenVouchers = (await icStore.listVouchers())
      .filter((voucher) => voucher.status !== "POSTED" && voucher.status !== "CANCELLED")
      .map((voucher) => ({
        voucherNo: voucher.voucherNo,
        status: voucher.status,
        counterpartyTenantId: voucher.counterpartyTenantId,
        holderTenantId: ownerTenantId,
      }));

    // THE MEMBER STEPS: a member is close-ready when its window has
    // periods AND every one of them is closed (SOFT_CLOSED or LOCKED —
    // BR-056's own closed-period vocabulary).
    const memberReadiness = memberIds.map((memberId) => {
      const state = states.get(memberId)!;
      const openPeriods = state.periods.filter(
        (period) => period.status !== "SOFT_CLOSED" && period.status !== "LOCKED",
      );
      const ready = state.periods.length > 0 && openPeriods.length === 0;
      return { memberId, state, openPeriods, ready };
    });
    const membersView = memberReadiness.map((entry) => ({
      memberTenantId: entry.memberId,
      ready: entry.ready,
      periods: entry.state.periods,
      checklists: entry.state.checklists,
      blockers: [
        ...entry.openPeriods.map((period) => `period ${period.name} is ${period.status}`),
        ...(entry.state.periods.length === 0 ? ["no fiscal periods intersect the window"] : []),
      ],
    }));

    // THE ELIMINATION STEP: the G-70 pairing plane's own reads — every
    // open voucher (DRAFT/PENDING_APPROVAL/APPROVED-not-POSTED) in any
    // member's or the parent's books blocks the eliminations (the
    // pairs must be POSTED before the parent eliminates).
    const openVouchers = [
      ...memberReadiness.flatMap((entry) => entry.state.openVouchers),
      ...ownerOpenVouchers,
    ];
    const membersAllReady = memberReadiness.every((entry) => entry.ready);
    const eliminationsReady = membersAllReady && openVouchers.length === 0;

    // THE PARENT'S OWN CLOSE STEP: the eliminations first, then the
    // parent's own window periods closed.
    const ownerOpenPeriods = ownerPeriods.filter(
      (period) => period.status !== "SOFT_CLOSED" && period.status !== "LOCKED",
    );
    const parentReady = eliminationsReady && ownerOpenPeriods.length === 0;
    const parentBlockers: string[] = [];
    if (!membersAllReady) parentBlockers.push("one or more members are not closed yet");
    for (const voucher of openVouchers) {
      parentBlockers.push(
        `IC voucher ${voucher.voucherNo} (${voucher.status}) between ${voucher.holderTenantId} and ${voucher.counterpartyTenantId}`,
      );
    }
    for (const period of ownerOpenPeriods) {
      parentBlockers.push(`parent period ${period.name} is ${period.status}`);
    }

    const orchestration: Array<{
      step: "MEMBER_CLOSE" | "PARENT_ELIMINATIONS" | "PARENT_CLOSE";
      memberTenantId?: string;
      ready: boolean;
      detail: string;
    }> = [];
    for (const view of membersView) {
      orchestration.push({
        step: "MEMBER_CLOSE",
        memberTenantId: view.memberTenantId,
        ready: view.ready,
        detail: view.ready
          ? "all window periods closed"
          : view.blockers.join("; "),
      });
    }
    orchestration.push({
      step: "PARENT_ELIMINATIONS",
      ready: eliminationsReady,
      detail: eliminationsReady
        ? "every member closed and every IC pair POSTED"
        : `${memberReadiness.filter((entry) => !entry.ready).length} member(s) not closed; ${openVouchers.length} open IC voucher(s)`,
    });
    orchestration.push({
      step: "PARENT_CLOSE",
      ready: parentReady,
      detail: parentReady
        ? "eliminations ready and the parent's window periods closed"
        : parentBlockers.join("; "),
    });

    return {
      group: {
        id: group.id,
        name: group.name,
        status: group.status,
        baseCurrency: group.baseCurrency,
      },
      window: { start: input.windowStart, end: input.windowEnd },
      members: membersView,
      eliminations: { ready: eliminationsReady, openVouchers },
      parent: {
        ready: parentReady,
        periods: ownerPeriods.map((period) => ({ name: period.name, status: period.status })),
        checklists: ownerChecklists,
        blockers: parentBlockers,
      },
      orchestration,
    };
  }
}
