import { Inject, Injectable } from "@nestjs/common";

import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { InboxService } from "../../notifications/application/inbox-service";
import {
  GuaranteeInputInvalidError,
  GuaranteeNotFoundError,
  GuaranteeStateError,
} from "../domain/treasury-errors";
import * as guarantees from "../infrastructure/guarantees.store";

/**
 * PHASE-053 (W-60 — T-10, D-12): THE BANK GUARANTEES SERVICE — the
 * register (issue / release / cancel with the margin tracking) + THE
 * EXPIRY SWEEP (the EIGHTH standing isolate — the 051/049 ladder
 * pattern verbatim):
 *
 * - THE REGISTER: the bilingual kind vocabulary (BID · PERFORMANCE ·
 *   ADVANCE_PAYMENT · CUSTOMS · WARRANTY · OTHER), the beneficiary +
 *   the issuer bank, the issue/expiry window (the window law typed
 *   before the 0137 CHECK), the amount + currency + the never-
 *   fabricated rate (a foreign-currency guarantee REQUIRES its rate
 *   against the base), the margin held (non-negative — a marginless
 *   guarantee is legal). ACTIVE → RELEASED (the stamp law: only a
 *   RELEASED row carries its release stamp — the store lands both
 *   together) / CANCELLED. Ledger-free by design: the register GATES
 *   and RECORDS (the margin's GL treatment is the payment/receipt
 *   plane's own concern — never a parallel posting path here).
 *
 * - THE EXPIRY SWEEP (BR-105's shape, the 30/14/7/1 ladder): the
 *   disjoint bands over the ACTIVE guarantees — the DB's OWN clock
 *   (every date derives from CURRENT_DATE inside the probes' SQL —
 *   NO Date.now()+delta anywhere in the sweep's path), the
 *   STRUCTURAL dedupe (uq_notifications_dedupe — the key
 *   `treasury:{guaranteeId}:{threshold}`, so re-runs and the raced
 *   nightly cron all CONVERGE — nothing fires twice), severity info
 *   at the 30/14 bands / warning at 7/0 (the S-15 ladder), category
 *   'treasury' (the 0143 widening's own member — this wave's writer),
 *   and THE TERMINUS: the expired ACTIVE rows are stamped EXPIRED +
 *   alerted once. The run's seal (the audit record
 *   `treasury.guarantees_sweep_run` carrying {windows, flagged,
 *   notified, expired}) lands after the whole pass succeeded, in the
 *   same ambient transaction — the audit plane IS the job log.
 */

const GUARANTEE_KINDS = ["BID", "PERFORMANCE", "ADVANCE_PAYMENT", "CUSTOMS", "WARRANTY", "OTHER"] as const;

/** The ladder's DISJOINT bands (the 049/051 precedent verbatim): each
 * band is the half-open expiry window (floor, ceiling] in days out —
 * (14, 30] · (7, 14] · (0, 7] · the day-band {today} — a row never
 * lands in two bands; the terminus (already expired) is its own pass. */
const LADDER: readonly {
  readonly days: number;
  readonly floor: number;
  readonly severity: "info" | "warning";
}[] = [
  { days: 30, floor: 14, severity: "info" },
  { days: 14, floor: 7, severity: "info" },
  { days: 7, floor: 0, severity: "warning" },
  { days: 0, floor: 0, severity: "warning" },
];

const KIND_LABELS: Record<(typeof GUARANTEE_KINDS)[number], { en: string; ar: string }> = Object.freeze({
  BID: { en: "Bid bond", ar: "ضمان ابتدائي" },
  PERFORMANCE: { en: "Performance guarantee", ar: "ضمان حسن تنفيذ" },
  ADVANCE_PAYMENT: { en: "Advance payment guarantee", ar: "ضمان دفعة مقدمة" },
  CUSTOMS: { en: "Customs guarantee", ar: "ضمان جمركي" },
  WARRANTY: { en: "Warranty guarantee", ar: "ضمان محتجز" },
  OTHER: { en: "Other guarantee", ar: "ضمان آخر" },
});

export interface SweepRunOutcome {
  windows: number[];
  flagged: number;
  notified: number;
  expired: number;
}

@Injectable()
export class GuaranteesService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(InboxService) private readonly inbox: InboxService,
  ) {}

  // -- the register ----------------------------------------------------------

  async list(filter: { status?: string; kind?: string } = {}) {
    return guarantees.listGuarantees(filter);
  }

  async get(id: string): Promise<guarantees.GuaranteeRow> {
    const row = await guarantees.findGuaranteeById(id);
    if (row === undefined) {
      throw new GuaranteeNotFoundError(id);
    }
    return row;
  }

  async issue(
    actorId: string | null,
    input: {
      guaranteeNo: string;
      kind: string;
      beneficiary: string;
      issuerBank: string;
      issueDate: string;
      expiryDate: string;
      currencyCode?: string;
      exchangeRate?: string;
      amount: string;
      marginAmount?: string;
      note?: string | null;
      noteAr?: string | null;
    },
  ): Promise<guarantees.GuaranteeRow> {
    if (!GUARANTEE_KINDS.includes(input.kind as (typeof GUARANTEE_KINDS)[number])) {
      throw new GuaranteeInputInvalidError(
        `kind must be one of ${GUARANTEE_KINDS.join("|")} (got ${input.kind})`,
      );
    }
    for (const [field, value] of [["issueDate", input.issueDate], ["expiryDate", input.expiryDate]] as const) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new GuaranteeInputInvalidError(`${field} must be an ISO date: ${value}`);
      }
    }
    if (input.expiryDate < input.issueDate) {
      throw new GuaranteeInputInvalidError(
        `expiryDate ${input.expiryDate} precedes issueDate ${input.issueDate} (the window law — the 0137 CHECK is the backstop)`,
      );
    }
    if (!Number.isFinite(Number(input.amount)) || Number(input.amount) <= 0) {
      throw new GuaranteeInputInvalidError(`amount must be positive (got ${input.amount})`);
    }
    const marginAmount = input.marginAmount ?? "0";
    if (!Number.isFinite(Number(marginAmount)) || Number(marginAmount) < 0) {
      throw new GuaranteeInputInvalidError(`marginAmount must be non-negative (got ${marginAmount})`);
    }
    const base = await ownTenantBaseCurrency();
    const currencyCode = input.currencyCode ?? base;
    if (!/^[A-Z]{3}$/.test(currencyCode)) {
      throw new GuaranteeInputInvalidError(`currencyCode must be an ISO-4217 code: ${currencyCode}`);
    }
    let exchangeRate = "1";
    if (currencyCode !== base) {
      if (
        input.exchangeRate === undefined ||
        input.exchangeRate === null ||
        Number(input.exchangeRate) <= 0
      ) {
        throw new GuaranteeInputInvalidError(
          `a guarantee in ${currencyCode} requires its exchange rate against the base ${base} (never a fabricated rate)`,
        );
      }
      exchangeRate = input.exchangeRate;
    }
    if (input.beneficiary.trim().length < 1 || input.issuerBank.trim().length < 1) {
      throw new GuaranteeInputInvalidError("beneficiary and issuerBank are required");
    }
    const created = await guarantees.insertGuarantee({
      guaranteeNo: input.guaranteeNo,
      kind: input.kind,
      beneficiary: input.beneficiary,
      issuerBank: input.issuerBank,
      issueDate: input.issueDate,
      expiryDate: input.expiryDate,
      currencyCode,
      exchangeRate,
      amount: input.amount,
      marginAmount,
      note: input.note ?? null,
      noteAr: input.noteAr ?? null,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "treasury.guarantee_issued",
      entityType: "bank_guarantee",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: { guaranteeNo: created.guaranteeNo, kind: created.kind, expiryDate: created.expiryDate },
    });
    return created;
  }

  async release(actorId: string | null, id: string): Promise<guarantees.GuaranteeRow> {
    const row = await this.get(id);
    if (row.status !== "ACTIVE") {
      throw new GuaranteeStateError({
        guaranteeId: id,
        reason: `guarantee ${row.guaranteeNo} is ${row.status} — only an ACTIVE guarantee releases (the stamp law)`,
      });
    }
    const updated = await guarantees.updateGuaranteeStatus(id, "RELEASED", actorId);
    await this.audit.record({
      action: "treasury.guarantee_released",
      entityType: "bank_guarantee",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { status: "RELEASED" },
    });
    return updated!;
  }

  async cancel(actorId: string | null, id: string): Promise<guarantees.GuaranteeRow> {
    const row = await this.get(id);
    if (row.status !== "ACTIVE") {
      throw new GuaranteeStateError({
        guaranteeId: id,
        reason: `guarantee ${row.guaranteeNo} is ${row.status} — only an ACTIVE guarantee cancels`,
      });
    }
    const updated = await guarantees.updateGuaranteeStatus(id, "CANCELLED", actorId);
    await this.audit.record({
      action: "treasury.guarantee_cancelled",
      entityType: "bank_guarantee",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { status: "CANCELLED" },
    });
    return updated!;
  }

  // -- THE EXPIRY SWEEP (the EIGHTH standing isolate) -------------------------

  /**
   * One per-tenant pass: the disjoint bands walked widest-first (a
   * guarantee alerts at ITS OWN band — the tightest window it has
   * entered, exactly one notification per (guarantee, threshold)),
   * then the terminus (the expired rows stamped + alerted once). The
   * seal lands only after the whole pass succeeded.
   */
  async runSweep(): Promise<SweepRunOutcome> {
    const outcome: SweepRunOutcome = { windows: [], flagged: 0, notified: 0, expired: 0 };
    const seen = new Set<string>();
    for (const band of LADDER) {
      outcome.windows.push(band.days);
      const hits = await guarantees.activeGuaranteesWithinDays(band.days, band.floor);
      for (const hit of hits) {
        // THE DISJOINT BANDS: a row already claimed by a wider window's
        // notification at the SAME threshold is structurally deduped;
        // a row inside multiple windows alerts at its tightest band
        // only (the seen set — the per-pass in-memory guard ahead of
        // the structural uq_notifications_dedupe).
        const dedupeKey = `treasury:${hit.id}:${band.days}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        outcome.flagged += 1;
        const kindLabel = KIND_LABELS[hit.kind as (typeof GUARANTEE_KINDS)[number]] ?? KIND_LABELS.OTHER;
        const notified = await this.inbox.record({
          category: "treasury",
          severity: band.severity,
          title: {
            en: `Guarantee ${hit.guaranteeNo} expiring in ${Math.max(hit.daysToExpiry, 0)} day(s)`,
            ar: `الضمان ${hit.guaranteeNo} تنتهي صلاحيته خلال ${Math.max(hit.daysToExpiry, 0)} يوم`,
          },
          body: {
            en: `The ${kindLabel.en} for ${hit.beneficiary} (${hit.amount} ${hit.currencyCode}) expires on ${hit.expiryDate}.`,
            ar: `${kindLabel.ar} لصالح ${hit.beneficiary} (${hit.amount} ${hit.currencyCode}) تنتهي صلاحيته في ${hit.expiryDate}.`,
          },
          actionUrl: "/treasury/guarantees",
          dedupeKey,
        });
        if (notified.inserted) {
          outcome.notified += 1;
        }
      }
    }
    // THE TERMINUS: the expiry-dated rows stamp EXPIRED + alert once.
    for (const hit of await guarantees.activeGuaranteesExpired()) {
      const stamped = await guarantees.stampGuaranteeExpired(hit.id);
      if (!stamped) continue;
      outcome.expired += 1;
      const kindLabel = KIND_LABELS[hit.kind as (typeof GUARANTEE_KINDS)[number]] ?? KIND_LABELS.OTHER;
      const notified = await this.inbox.record({
        category: "treasury",
        severity: "critical",
        title: {
          en: `Guarantee ${hit.guaranteeNo} EXPIRED`,
          ar: `الضمان ${hit.guaranteeNo} انتهت صلاحيته`,
        },
        body: {
          en: `The ${kindLabel.en} for ${hit.beneficiary} (${hit.amount} ${hit.currencyCode}) expired on ${hit.expiryDate} — the register stamped it EXPIRED.`,
          ar: `${kindLabel.ar} لصالح ${hit.beneficiary} (${hit.amount} ${hit.currencyCode}) انتهت صلاحيته في ${hit.expiryDate} — سُجّل في السجل كمنتهي.`,
        },
        actionUrl: "/treasury/guarantees",
        dedupeKey: `treasury:${hit.id}:expired`,
      });
      if (notified.inserted) {
        outcome.notified += 1;
      }
    }
    // THE SEAL — after the whole pass succeeded, in the SAME ambient
    // transaction (a failure rolls everything back together; the audit
    // plane is the job log — stamped even when nothing flagged: the run
    // happened). The entityId is the tenant id (the W-53 uuid law).
    await this.audit.record({
      action: "treasury.guarantees_sweep_run",
      entityType: "guarantees_sweep",
      entityId: requireTenantContext().tenantId,
      after: { ...outcome },
    });
    return outcome;
  }
}
