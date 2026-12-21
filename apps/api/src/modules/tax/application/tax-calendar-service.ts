import { Inject, Injectable } from "@nestjs/common";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { InboxService } from "../../notifications/application/inbox-service";
import * as accounting from "../../accounting/infrastructure/accounting.store";
import {
  TaxCalendarError,
  TaxObligationStateError,
} from "../domain/tax-errors";
import * as store from "../infrastructure/tax-calendar.store";

/**
 * PHASE-054 (W-71 — T-07, X-11/G-08, D-09/D-17): THE TAX CALENDAR + THE
 * OBLIGATIONS TRACKER — the jurisdiction-aware obligation definitions
 * (returns · renewals · instalments) + the materialized obligation
 * events with the completion state per obligation (G-08's own tracking
 * face) + the reminder ladder sweep through the `tax` notifications
 * category (the 22nd member, widened WITH this writer — the 0155
 * same-increment law).
 *
 * - THE DEFINITION REGISTER (tenant-configured, never shipped facts):
 *   the jurisdiction + the tax family + the obligation kind + the
 *   bilingual title + the due rule (the due day 1..28 + the
 *   months-after-period-end anchor) + the reminder lead — ONE LIVE
 *   DEFINITION per (tenant, jurisdiction, tax family, kind) — the 0149
 *   partial unique's own typed twin.
 *
 * - THE MATERIALIZATION (idempotent per definition+period — the 0149
 *   uq_calendar_period): the due date derives from the definition's
 *   rule + the period's OWN calendar at materialization (the engine's
 *   own figure, never recomputed); the period label derives from the
 *   period's own dates (a monthly period "YYYY-MM"; an annual "YYYY").
 *
 * - THE COMPLETION LADDER (G-08): PENDING → COMPLETED (the stamps +
 *   the optional filed-declaration link — the 0149 CHECK floors' own
 *   typed twins) · PENDING → CANCELLED (the terminal). A terminal row
 *   is immutable (the state floor).
 *
 * - THE REMINDER LADDER SWEEP (the W-60 guarantees pattern): the 30/7/1
 *   bands over the PENDING obligations within the definition's own
 *   reminder lead — the deduped inbox records under the `tax` category
 *   (the dedupe axes: obligation + window + due-date — the structural
 *   uq_notifications_dedupe law); the DB-CLOCK law (the window
 *   arithmetic derived from CURRENT_DATE INSIDE the SQL).
 *
 * Ledger-free by design (red line §6.3): the calendar tracks and
 * reminds; it never posts.
 */

const CODE_RE = /^[A-Za-z0-9_.:/-]{1,60}$/;
const TAX_KINDS = ["CIT", "ZAKAT", "WHT", "EXCISE", "STAMP", "VAT"] as const;
const OBLIGATION_KINDS = ["RETURN", "RENEWAL", "INSTALMENT"] as const;

/** The reminder ladder bands (the W-60 30/14/7 precedent's own DISJOINT shape). */
const LADDER: readonly {
  readonly days: number;
  readonly floor: number;
  readonly severity: "info" | "warning" | "critical";
}[] = [
  { days: 30, floor: 8, severity: "info" },
  { days: 7, floor: 2, severity: "warning" },
  { days: 1, floor: 0, severity: "critical" },
];

@Injectable()
export class TaxCalendarService {
  // PHASE-068 (W-331 — dated 2026-12-21, the DI-metadata environmental
  // repair's follow-on): the inbox is CONSTRUCTED, not injected — the
  // module's own sibling precedent (submissions/registry-service — TaxModule
  // deliberately imports accounting/audit/files ONLY, DEPENDENCY_RULES §2,
  // so InboxService was never resolvable here; the plain-type constructor
  // param was a latent DI break surfaced by the restored
  // design:paramtypes — the production dist carries the same metadata and
  // would refuse the boot identically). InboxService is stateless (the
  // ambient tenant context carries the store handle).
  private readonly inbox = new InboxService();

  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async listDefinitions(): Promise<store.TaxCalendarRow[]> {
    return store.listCalendarDefinitions();
  }

  async listObligations(filter?: {
    calendarId?: string;
    status?: string;
  }): Promise<store.TaxObligationRow[]> {
    return store.listObligations(filter);
  }

  /**
   * REGISTER DEFINITION (the shape floors typed ahead of the 0149
   * CHECKs): the jurisdiction (char2 uppercase), the tax family, the
   * obligation kind, the bilingual titles, the due rule (the due day
   * 1..28 — no month-length edge by the 0149 floor's own design), the
   * months-after-period anchor 0..12, the reminder lead 1..120 — ONE
   * LIVE DEFINITION per (jurisdiction, tax family, kind), typed ahead
   * of the partial unique.
   */
  async registerDefinition(
    actorId: string | null,
    input: {
      code: string;
      jurisdiction: string;
      taxKind: string;
      obligationKind: string;
      title: string;
      titleAr: string;
      dueDay: number;
      monthsAfterPeriodEnd?: number | null;
      reminderLeadDays?: number | null;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<store.TaxCalendarRow> {
    const jurisdiction = input.jurisdiction.toUpperCase();
    if (!/^[A-Z]{2}$/.test(jurisdiction)) {
      throw new TaxCalendarError(
        `the jurisdiction must be a 2-letter uppercase code (got ${input.jurisdiction})`,
      );
    }
    if (!CODE_RE.test(input.code)) {
      throw new TaxCalendarError(`the definition code shape is invalid (got ${input.code})`);
    }
    if (!TAX_KINDS.includes(input.taxKind as (typeof TAX_KINDS)[number])) {
      throw new TaxCalendarError(`the tax family must be one of ${TAX_KINDS.join("/")} (got ${input.taxKind})`);
    }
    if (!OBLIGATION_KINDS.includes(input.obligationKind as (typeof OBLIGATION_KINDS)[number])) {
      throw new TaxCalendarError(
        `the obligation kind must be one of ${OBLIGATION_KINDS.join("/")} (got ${input.obligationKind})`,
      );
    }
    if (!Number.isInteger(input.dueDay) || input.dueDay < 1 || input.dueDay > 28) {
      throw new TaxCalendarError(`the due day must be between 1 and 28 (got ${input.dueDay})`);
    }
    const months = input.monthsAfterPeriodEnd ?? 1;
    if (!Number.isInteger(months) || months < 0 || months > 12) {
      throw new TaxCalendarError(`the months-after-period anchor must be between 0 and 12 (got ${months})`);
    }
    const lead = input.reminderLeadDays ?? 30;
    if (!Number.isInteger(lead) || lead < 1 || lead > 120) {
      throw new TaxCalendarError(`the reminder lead must be between 1 and 120 days (got ${lead})`);
    }
    if (input.title.length < 1 || input.title.length > 300 || input.titleAr.length < 1 || input.titleAr.length > 300) {
      throw new TaxCalendarError("the bilingual titles must each be 1..300 chars");
    }
    // THE ONE-LIVE-DEFINITION FLOOR — typed ahead of the 0149 partial unique.
    const live = (await store.listCalendarDefinitions()).find(
      (row) =>
        row.status === "ACTIVE" &&
        row.jurisdiction === jurisdiction &&
        row.taxKind === input.taxKind &&
        row.obligationKind === input.obligationKind,
    );
    if (live !== undefined) {
      throw new TaxCalendarError(
        `a live definition (${live.code}) already stands on (${jurisdiction}, ${input.taxKind}, ${input.obligationKind}) — the one-live floor`,
      );
    }
    const definition = await store.insertCalendarDefinition({
      code: input.code,
      jurisdiction,
      taxKind: input.taxKind,
      obligationKind: input.obligationKind,
      title: input.title,
      titleAr: input.titleAr,
      dueDay: input.dueDay,
      monthsAfterPeriodEnd: months,
      reminderLeadDays: lead,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "tax.calendar_definition_registered",
      entityType: "tax_calendar",
      entityId: definition.id,
      actorId: actorId ?? undefined,
      after: { code: definition.code, jurisdiction, taxKind: definition.taxKind, dueDay: definition.dueDay },
    });
    return definition;
  }

  async deactivateDefinition(actorId: string | null, id: string): Promise<store.TaxCalendarRow> {
    const existing = await store.findCalendarById(id);
    if (existing === undefined || existing.status !== "ACTIVE") {
      throw new TaxCalendarError(`the calendar definition ${id} is not live in this tenant`);
    }
    const deactivated = await store.deactivateCalendarDefinition(id);
    await this.audit.record({
      action: "tax.calendar_definition_deactivated",
      entityType: "tax_calendar",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "ACTIVE", code: existing.code },
      after: { status: deactivated?.status ?? "INACTIVE" },
    });
    return deactivated ?? existing;
  }

  /**
   * THE MATERIALIZATION (idempotent per definition+period — the 0149
   * uq): the due date derives from the definition's rule + the
   * period's OWN calendar (the end date + the months anchor + the due
   * day, capped by the month's own length safety — the due day ≤ 28
   * by the floor); the period label derives from the period's own
   * dates. A second call returns the standing event (the idempotent
   * replay — never a second row).
   */
  async materializeObligation(
    actorId: string | null,
    input: { calendarId: string; fiscalPeriodId: string },
  ): Promise<store.TaxObligationRow> {
    const definition = await store.findCalendarById(input.calendarId);
    if (definition === undefined || definition.status !== "ACTIVE") {
      throw new TaxCalendarError(`the calendar definition ${input.calendarId} is not live`);
    }
    const standing = await store.findObligationByCalendarPeriod({
      calendarId: input.calendarId,
      fiscalPeriodId: input.fiscalPeriodId,
    });
    if (standing !== undefined) {
      return standing; // the idempotent replay — never a second row
    }
    const period = await accounting.findPeriodById(input.fiscalPeriodId);
    if (period === undefined) {
      throw new TaxCalendarError(`the fiscal period ${input.fiscalPeriodId} does not exist`);
    }
    const obligation = await store.insertObligation({
      calendarId: definition.id,
      fiscalPeriodId: period.id,
      periodLabel: periodLabelOf(period.startDate, period.endDate),
      dueDate: dueDateOf(period.endDate, definition.monthsAfterPeriodEnd, definition.dueDay),
      description: `${definition.title} — ${definition.jurisdiction}/${definition.taxKind}`,
      descriptionAr: `${definition.titleAr} — ${definition.jurisdiction}/${definition.taxKind}`,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "tax.obligation_materialized",
      entityType: "tax_obligation",
      entityId: obligation.id,
      actorId: actorId ?? undefined,
      after: {
        calendarCode: definition.code,
        periodLabel: obligation.periodLabel,
        dueDate: obligation.dueDate,
      },
    });
    return obligation;
  }

  /**
   * THE COMPLETION (G-08's own act): PENDING → COMPLETED with the
   * stamps + the optional filed-declaration link (the completion's own
   * evidence — a renewal completes without a filing). The declaration
   * link validates the declaration EXISTS (the FK's own typed twin).
   */
  async completeObligation(
    actorId: string | null,
    id: string,
    input: { declarationId?: string | null; completionNote?: string | null },
  ): Promise<store.TaxObligationRow> {
    const obligation = await this.requireObligation(id);
    if (obligation.status !== "PENDING") {
      throw new TaxObligationStateError({
        obligationId: id,
        from: obligation.status,
        to: "COMPLETED",
        reason: "a terminal obligation is immutable (the state floor)",
      });
    }
    if (input.declarationId !== null && input.declarationId !== undefined) {
      const { findDeclarationById } = await import("../infrastructure/tax-declaration.store");
      const declaration = await findDeclarationById(input.declarationId);
      if (declaration === undefined) {
        throw new TaxCalendarError(
          `the filed declaration ${input.declarationId} does not exist in this tenant (the completion's own evidence link)`,
        );
      }
    }
    const completed = await store.completeObligation({
      id,
      completedBy: actorId,
      declarationId: input.declarationId ?? null,
      completionNote: input.completionNote ?? null,
    });
    await this.audit.record({
      action: "tax.obligation_completed",
      entityType: "tax_obligation",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "PENDING", dueDate: obligation.dueDate },
      after: { status: "COMPLETED", declarationId: input.declarationId ?? null },
    });
    return completed!;
  }

  async cancelObligation(actorId: string | null, id: string): Promise<store.TaxObligationRow> {
    const obligation = await this.requireObligation(id);
    if (obligation.status !== "PENDING") {
      throw new TaxObligationStateError({
        obligationId: id,
        from: obligation.status,
        to: "CANCELLED",
        reason: "a terminal obligation is immutable (the state floor)",
      });
    }
    const cancelled = await store.cancelObligation({ id, cancelledBy: actorId });
    await this.audit.record({
      action: "tax.obligation_cancelled",
      entityType: "tax_obligation",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "PENDING" },
      after: { status: "CANCELLED" },
    });
    return cancelled!;
  }

  private async requireObligation(id: string): Promise<store.TaxObligationRow> {
    const obligation = await store.findObligationById(id);
    if (obligation === undefined) {
      throw new TaxCalendarError(`the obligation ${id} does not exist in this tenant`);
    }
    return obligation;
  }

  /**
   * THE REMINDER LADDER SWEEP (the W-60 guarantees pattern — the
   * candidate NINTH standing isolate): the 30/7/1 bands over the PENDING
   * obligations within the definition's OWN reminder lead — the
   * deduped inbox records under the `tax` category (the 22nd member —
   * the 0155 widening's own writer, the same-increment law). The
   * dedupe axes: obligation + window + due-date (the structural
   * uq_notifications_dedupe law — `tax:{obligation}:{band}`). NO
   * ARMING, NO DOUBLE LAUNCH: the sweep never pre-creates state; the
   * seal (the audit record) lands only after the whole pass
   * succeeded.
   */
  async runReminderSweep(): Promise<{ windows: number[]; flagged: number; notified: number }> {
    const outcome = { windows: [] as number[], flagged: 0, notified: 0 };
    const seen = new Set<string>();
    for (const band of LADDER) {
      outcome.windows.push(band.days);
      const hits = await store.pendingObligationsInBand(band.days, band.floor);
      for (const hit of hits) {
        // THE LEAD GATE: a reminder fires only while daysToDue is
        // inside the definition's own lead (the 0149 config face).
        if (hit.daysToDue > hit.reminderLeadDays) continue;
        const dedupeKey = `tax:${hit.id}:${band.days}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        outcome.flagged += 1;
        const notified = await this.inbox.record({
          category: "tax",
          severity: band.severity,
          title: {
            en: `Tax obligation due in ${hit.daysToDue} day(s) — ${hit.periodLabel}`,
            ar: `التزام ضريبي يستحق خلال ${hit.daysToDue} يوم — ${hit.periodLabel}`,
          },
          body: {
            en: `The obligation for period ${hit.periodLabel} is due on ${hit.dueDate}.`,
            ar: `التزام الفترة ${hit.periodLabel} يستحق في ${hit.dueDate}.`,
          },
          actionUrl: "/tax/calendar",
          dedupeKey,
        });
        if (notified.inserted) {
          outcome.notified += 1;
        }
      }
    }
    // THE SEAL — after the whole pass succeeded (the audit plane is the
    // job log; stamped even when nothing flagged: the run happened).
    await this.audit.record({
      action: "tax.reminder_sweep_run",
      entityType: "tax_reminder_sweep",
      entityId: requireTenantContext().tenantId,
      after: { ...outcome },
    });
    return outcome;
  }
}

/** The due date: the period's end + the months anchor, at the due day. */
function dueDateOf(periodEndDate: string, monthsAfter: number, dueDay: number): string {
  const [year, month] = periodEndDate.split("-");
  const total = Number(month) - 1 + monthsAfter;
  const target = new Date(Date.UTC(Number(year), total, dueDay));
  return target.toISOString().slice(0, 10);
}

/**
 * The period's own label (the 0149 CHECK's own shape): a monthly period
 * (start and end inside one calendar month) → "YYYY-MM"; an annual (or
 * any multi-month) period → "YYYY".
 */
function periodLabelOf(startDate: string, endDate: string): string {
  const [sy, sm] = startDate.split("-");
  const [ey, em] = endDate.split("-");
  if (sy === ey && sm === em) {
    return `${sy}-${sm}`;
  }
  return `${sy}`;
}
