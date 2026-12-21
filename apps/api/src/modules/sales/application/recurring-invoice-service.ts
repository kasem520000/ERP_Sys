import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import {
  RecurringTemplateInputInvalidError,
  RecurringTemplateNotFoundError,
  RecurringTemplateStatusInvalidError,
} from "../domain/recurring-invoice/recurring-invoice-errors";
import {
  periodKeyOfCycle,
  nextRunOfCycle,
  recurringIsoDateFloor,
  requireCycle,
  requireTemplateLines,
  type RecurringCycle,
  type RecurringTemplateLine,
} from "../domain/recurring-invoice/recurring-cycle";
import * as store from "../infrastructure/recurring-invoice.store";
import * as accountingStore from "../../accounting/infrastructure/accounting.store";
// **THE STANDARD AUTHORING PATH** — the generated invoice rides the
// ordinary `SalesInvoiceService.create` (the same create the UI/API
// rides: every validation, every policy, every custom-field floor
// re-runs — the D-04-adjacent law: NO forked invoice creation, the
// generated document is a FRESH document, never a clone of state).
import { SalesInvoiceService, POLICY_ACTOR_ID } from "./invoices";
import { requireCustomer } from "./quotations";

/**
 * PHASE-068 (W-325 — T-07, CR-44) · **THE GENERIC RECURRING SALES-INVOICE
 * ENGINE (D-06/§6.6 — the `contract_invoices` precedent GENERALIZED,
 * never duplicated)** — the billing-run precedent's idempotency law on
 * the W-319 0268 registers:
 *
 * **THE REGISTER (the spec §2.6's own letter)**: a recurring invoice
 * template is customer + lines + cycle + validity + currency — **NOT
 * tied to a service contract** (the contract-bound recurring billing
 * stays the shipped 012/019 `contract_invoices` machinery). The lines
 * payload is THE SAME LINE SHAPE THE INVOICE AUTHORING CONSUMES (minus
 * the one-shot links — the copy-document floor's own law); the next_run
 * cursor is computed from the cycle through THE HOUSE CALENDAR LAW
 * (the clipped-cadence advance — exactly one run per period, never a
 * skipped month: 2026-01-31 MONTHLY → 2026-02-28, never the JS
 * month-end overflow).
 *
 * **THE GENERATION RUN (the double-fire discipline)**: the due sweep
 * selects the ACTIVE templates due at `asOf` (within their validity
 * window) and, per template, fires EVERY due period in order (the
 * catch-up — each missed period gets its invoice, each exactly once):
 * the invoice lands through the STANDARD authoring service (a DRAFT —
 * it then follows the normal posting/approval chain; the engine
 * monopoly untouched), the run row lands GENERATED with the invoice
 * link, and the guarded next_run claim advances the cursor.
 *
 * **THE EXACTLY-ONCE LAW (one row per (template, period_key) EVER)**
 * — the runs ledger's unique floor `uq_recurring_invoice_runs_
 * tenant_period` is the gate:
 * - the SEQUENTIAL REPLAY finds the standing row and is the graceful
 *   SKIPPED (the ledger row is the period's record — the verdict names
 *   its invoice; the due-scan's standing-row arm keeps the replayed
 *   sweep surfacing it, never the silent empty sweep — the W-324
 *   already-generated lesson);
 * - the CONCURRENT DOUBLE-FIRE violates the partial unique on the run
 *   row insert (23505) → the per-period SAVEPOINT rolls back exactly
 *   that draft → the graceful skip, recorded in the run result (the
 *   `contract_invoices` precedent verbatim, generalized);
 * - a FAILED run row records the typed error (the standard path's own
 *   refusal — zero invoice residue: the SAVEPOINT discarded the
 *   partial draft) and the cursor advances past the failed period —
 *   the NEXT period is the clean retry (the sweep machinery is
 *   retriable: a failure never aborts the run, never corrupts the
 *   register, never strands the tail).
 *
 * **THE PERIOD-LOCK FLOOR (INV-011 — the billing-run's own law)**: a
 * due period whose run date sits in a LOCKED fiscal period (or in no
 * period at all) is skipped and listed — the run refuses to create
 * dead drafts; NO row, NO cursor advance: the period retries on the
 * next sweep once unlocked.
 */

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** A 23505-shaped failure (the runs ledger's unique floor — the pg
 * error rides the drizzle wrapper's cause chain; the billing-run's
 * own helper shape). */
function isUniqueViolation(error: unknown): boolean {
  let candidate: unknown = error;
  for (let depth = 0; depth < 4 && candidate !== null && candidate !== undefined; depth += 1) {
    if (typeof candidate === "object" && (candidate as { code?: string }).code === "23505") {
      return true;
    }
    candidate = (candidate as { cause?: unknown }).cause;
  }
  return false;
}

/** One period's generated verdict — the ledger row + the invoice
 * through the standard path. */
export interface RecurringGeneratedVerdict {
  periodKey: string;
  runId: string;
  invoiceId: string;
  invoiceNo: string | null;
  entryDate: string;
  totalNet: string;
  totalGross: string;
}

/** One period's graceful skip — the standing ledger row named (the
 * replay + the concurrent double-fire; never a duplicate invoice). */
export interface RecurringSkippedVerdict {
  periodKey: string;
  runId: string | null;
  invoiceId: string | null;
  reason: string;
}

/** One period's failed run — the typed error recorded on the ledger
 * row (the standard path's own refusal; zero invoice residue). */
export interface RecurringFailedVerdict {
  periodKey: string;
  runId: string;
  error: string;
}

/** One period's policy skip — the LOCKED fiscal period (no row, no
 * cursor advance: the period retries once unlocked). */
export interface RecurringLockedVerdict {
  periodKey: string;
  reason: string;
}

/** One template's run result — the verdict board (the register's own
 * fold: what generated, what skipped, what failed, what waits for the
 * period to unlock). */
export interface RecurringTemplateRunResult {
  templateId: string;
  templateCode: string;
  templateName: string;
  generated: RecurringGeneratedVerdict[];
  skippedDuplicate: RecurringSkippedVerdict[];
  failed: RecurringFailedVerdict[];
  skippedLocked: RecurringLockedVerdict[];
}

/** The tenant sweep result — the per-template verdict board + the
 * totals fold. */
export interface RecurringSweepResult {
  asOf: string;
  templatesScanned: number;
  templates: RecurringTemplateRunResult[];
  totals: {
    templates: number;
    generated: number;
    skippedDuplicate: number;
    failed: number;
    skippedLocked: number;
  };
}

/** The run payload's period labels (the note the generated invoice
 * carries — the register's own naming, bilingual floor at the
 * document's own fields). */
function invoiceNote(template: store.RecurringTemplateRow, periodKey: string): string {
  return `Recurring invoice ${template.code} — ${template.name} (period ${periodKey})`;
}

@Injectable()
export class RecurringInvoiceService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    /** **THE STANDARD AUTHORING SERVICE** — every generated invoice
     * rides the ordinary create (never a forked path). */
    @Inject(SalesInvoiceService) private readonly invoices: SalesInvoiceService,
  ) {}

  // -- the template register ---------------------------------------------------

  /** **THE AUTHORING ACT** — the register lands DRAFT (customer, lines,
   * cycle, validity, currency; the next_run cursor from the house
   * calendar law; the customer through the standing authoring
   * validation — `requireCustomer`, re-used never re-implemented). */
  async author(
    actorId: string | null,
    input: {
      code: string;
      name: string;
      nameAr?: string | null;
      customerId: string;
      cycle: string;
      startDate: string;
      endDate?: string | null;
      nextRunDate?: string | null;
      lines: readonly RecurringTemplateLine[];
      currencyCode: string;
    },
  ): Promise<store.RecurringTemplateRow> {
    if (typeof input.code !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(input.code)) {
      throw new RecurringTemplateInputInvalidError(
        `the code must be 1…40 characters [A-Za-z0-9._-], starting alphanumeric — received ${String(input.code)}`,
        { code: String(input.code) },
      );
    }
    if (typeof input.name !== "string" || input.name.trim().length === 0 || input.name.length > 160) {
      throw new RecurringTemplateInputInvalidError("the name must be a 1…160 character string");
    }
    if (input.nameAr !== undefined && input.nameAr !== null && input.nameAr.length > 160) {
      throw new RecurringTemplateInputInvalidError("the nameAr must be at most 160 characters");
    }
    const cycle = requireCycle(input.cycle);
    if (typeof input.currencyCode !== "string" || !/^[A-Z]{3}$/.test(input.currencyCode)) {
      throw new RecurringTemplateInputInvalidError(
        `the currencyCode must be a 3-letter ISO code — received ${String(input.currencyCode)}`,
        { currencyCode: String(input.currencyCode) },
      );
    }
    recurringIsoDateFloor(input.startDate, "startDate");
    if (input.endDate !== undefined && input.endDate !== null) {
      recurringIsoDateFloor(input.endDate, "endDate");
      if (input.endDate < input.startDate) {
        throw new RecurringTemplateInputInvalidError(
          `the validity window is inverted — endDate ${input.endDate} precedes startDate ${input.startDate}`,
          { startDate: input.startDate, endDate: input.endDate },
        );
      }
    }
    // The due cursor defaults to the window's start (the first period).
    const nextRunDate = input.nextRunDate ?? input.startDate;
    recurringIsoDateFloor(nextRunDate, "nextRunDate");
    if (nextRunDate < input.startDate) {
      throw new RecurringTemplateInputInvalidError(
        `the nextRunDate ${nextRunDate} precedes the startDate ${input.startDate}`,
        { nextRunDate, startDate: input.startDate },
      );
    }
    if (input.endDate !== undefined && input.endDate !== null && nextRunDate > input.endDate) {
      throw new RecurringTemplateInputInvalidError(
        `the nextRunDate ${nextRunDate} sits beyond the validity window's endDate ${input.endDate}`,
        { nextRunDate, endDate: input.endDate },
      );
    }
    // The line payload floor — the same shape the invoice authoring
    // consumes (every authoring floor re-runs at generation).
    requireTemplateLines(input.lines);
    // The customer through the STANDING authoring validation (the
    // standard create's own gate — a template for an inactive/foreign
    // customer refuses early, exactly as a direct draft would).
    await requireCustomer(input.customerId);
    const created = await store.insertTemplate({
      actorId,
      code: input.code,
      name: input.name,
      nameAr: input.nameAr ?? null,
      customerId: input.customerId,
      cycle,
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      nextRunDate,
      lines: input.lines,
      currencyCode: input.currencyCode,
    });
    await this.audit.record({
      action: "sales.recurring_invoice_template_created",
      entityType: "recurring_invoice_template",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: {
        code: created.code,
        name: created.name,
        customerId: created.customerId,
        cycle: created.cycle,
        startDate: created.startDate,
        endDate: created.endDate,
        nextRunDate: created.nextRunDate,
        currencyCode: created.currencyCode,
      },
    });
    return created;
  }

  /** The register board (the console walk — the status + customer
   * filters). */
  async board(filter: { status?: string; customerId?: string }): Promise<store.RecurringTemplateRow[]> {
    if (
      filter.status !== undefined &&
      filter.status !== "" &&
      !["DRAFT", "ACTIVE", "PAUSED", "RETIRED"].includes(filter.status)
    ) {
      throw new RecurringTemplateInputInvalidError(
        `the status filter must be one of DRAFT / ACTIVE / PAUSED / RETIRED — received ${filter.status}`,
        { status: filter.status },
      );
    }
    return store.listTemplates({
      ...(filter.status === undefined || filter.status === "" ? {} : { status: filter.status }),
      ...(filter.customerId === undefined || filter.customerId === "" ? {} : { customerId: filter.customerId }),
    });
  }

  /** The template read + its own run history (the register row's
   * board). */
  async findWithRuns(
    id: string,
    limit = 50,
  ): Promise<{ template: store.RecurringTemplateRow; runs: store.RecurringRunRow[] }> {
    const template = await store.findTemplateById(id);
    if (template === undefined) {
      throw new RecurringTemplateNotFoundError(id);
    }
    return { template, runs: await store.listRunsByTemplate(id, limit) };
  }

  /** The guarded ladder transitions (the terminals are UPDATEs, never
   * deletes — D-03; a raced sibling's flip surfaces as the typed
   * status refusal, never a double move). */
  private async moveStatus(
    actorId: string | null,
    id: string,
    from: readonly string[],
    to: string,
    act: string,
  ): Promise<store.RecurringTemplateRow> {
    const template = await store.findTemplateById(id);
    if (template === undefined) {
      throw new RecurringTemplateNotFoundError(id);
    }
    if (!from.includes(template.status)) {
      throw new RecurringTemplateStatusInvalidError(template.status, act);
    }
    const moved = await store.patchTemplateStatus(id, template.status, to);
    if (moved === undefined) {
      throw new RecurringTemplateStatusInvalidError(template.status, act);
    }
    await this.audit.record({
      action: "sales.recurring_invoice_template_status_changed",
      entityType: "recurring_invoice_template",
      entityId: moved.id,
      actorId: actorId ?? undefined,
      after: { from: template.status, to: moved.status, act },
    });
    return moved;
  }

  /** **THE DRAFT → ACTIVE GATE** — the sweep's scan plane opens. */
  async activate(actorId: string | null, id: string): Promise<store.RecurringTemplateRow> {
    return this.moveStatus(actorId, id, ["DRAFT"], "ACTIVE", "ACTIVATE");
  }

  /** **THE PAUSE** — stops FUTURE generations (never the standing
   * ledger; the due cursor keeps its place). */
  async pause(actorId: string | null, id: string): Promise<store.RecurringTemplateRow> {
    return this.moveStatus(actorId, id, ["ACTIVE"], "PAUSED", "PAUSE");
  }

  /** **THE RESUME** — the paused template's due cursor re-enters the
   * scan plane (the missed periods catch up on the next sweep). */
  async resume(actorId: string | null, id: string): Promise<store.RecurringTemplateRow> {
    return this.moveStatus(actorId, id, ["PAUSED"], "ACTIVE", "RESUME");
  }

  /** **THE RETIRED TERMINAL** — an UPDATE, never a delete (D-03). */
  async retire(actorId: string | null, id: string): Promise<store.RecurringTemplateRow> {
    return this.moveStatus(actorId, id, ["DRAFT", "ACTIVE", "PAUSED"], "RETIRED", "RETIRE");
  }

  // -- the generation runs --------------------------------------------------

  /** **THE GENERATION CORE (the shared heart)** — one template's due
   * periods fired in order (the catch-up), each exactly once:
   *
   * 1. the standing-row scan: the period's permanent ledger row (from
   *    a prior committed run — the sequential replay, or a racing
   *    sibling's committed row) is the graceful SKIPPED verdict naming
   *    its invoice;
   * 2. the period-lock floor (INV-011 — the run refuses dead drafts);
   * 3. the invoice through the STANDARD authoring path + the run row
   *    GENERATED + the guarded cursor claim — all inside the
   *    per-period SAVEPOINT: a concurrent double-fire's loser rolls
   *    back exactly its own draft and records the graceful skip; a
   *    typed failure rolls back the partial draft and records the
   *    FAILED row (the error text) + advances the cursor — the next
   *    period is the clean retry.
   */
  private async runDuePeriods(
    actorId: string | null,
    template: store.RecurringTemplateRow,
    asOf: string,
    branch: { id: string; code: string },
  ): Promise<Omit<RecurringTemplateRunResult, "templateId" | "templateCode" | "templateName">> {
    const ctx = requireTenantContext();
    const tx = ctx.tx;
    if (tx === undefined) {
      throw new Error("recurring invoice run requires an ambient tenant transaction");
    }
    const cycle = template.cycle as RecurringCycle;
    const lines = (Array.isArray(template.lines) ? template.lines : []) as RecurringTemplateLine[];
    const generated: RecurringGeneratedVerdict[] = [];
    const skippedDuplicate: RecurringSkippedVerdict[] = [];
    const failed: RecurringFailedVerdict[] = [];
    const skippedLocked: RecurringLockedVerdict[] = [];

    let runDate = template.nextRunDate;
    while (runDate <= asOf && (template.endDate === null || runDate <= template.endDate)) {
      const periodKey = periodKeyOfCycle(cycle, runDate);
      const advanced = nextRunOfCycle(cycle, runDate);

      // (1) THE STANDING-ROW SCAN — the period's permanent record: the
      // replay is the graceful SKIPPED naming the standing invoice
      // (never a duplicate document), the failed record names its own
      // error.
      const standing = await store.findRunByPeriod(template.id, periodKey);
      if (standing !== undefined) {
        if (standing.outcome === "FAILED") {
          failed.push({ periodKey, runId: standing.id, error: standing.error ?? "the prior run failed" });
        } else {
          skippedDuplicate.push({
            periodKey,
            runId: standing.id,
            invoiceId: standing.invoiceId,
            reason:
              standing.outcome === "GENERATED"
                ? `the period ${periodKey} already carries its generated invoice ${standing.invoiceId} (the runs ledger's standing row — the replay is the graceful skip, never a duplicate invoice)`
                : `the period ${periodKey} already carries its ${standing.outcome} ledger row`,
          });
        }
        await store.claimNextRun(template.id, runDate, advanced);
        runDate = advanced;
        continue;
      }

      // (2) THE PERIOD-LOCK FLOOR (INV-011 — the billing-run's own
      // law): a LOCKED (or uncovered) run date never drafts; NO row,
      // NO cursor advance — the period retries on the next sweep once
      // unlocked (the template's catch-up pauses at the lock).
      const fiscal = await accountingStore.findPeriodForDate(runDate);
      if (fiscal === undefined || fiscal.status === "LOCKED") {
        skippedLocked.push({
          periodKey,
          reason:
            fiscal === undefined
              ? `the run date ${runDate} sits in no fiscal period — the run refuses to create a dead draft`
              : `the fiscal period ${fiscal.name} covering ${runDate} is LOCKED — the run refuses to create a dead draft`,
        });
        break;
      }

      // (3) THE INVOICE THROUGH THE STANDARD PATH + THE RUN ROW — the
      // per-period SAVEPOINT isolates the double-fire: a concurrent
      // sibling's committed row makes this insert the 23505 violation
      // → exactly this draft rolls back → the graceful skip (the
      // `contract_invoices` precedent generalized).
      await tx.execute(sql`SAVEPOINT recurring_invoice_period`);
      try {
        const invoice = await this.invoices.create({
          branchId: branch.id,
          customerId: template.customerId,
          salesRepId: null,
          kind: "CREDIT",
          invoiceDate: runDate,
          dueDate: null, // BR-026: the customer's terms from the invoice date
          currencyCode: template.currencyCode,
          exchangeRate: null,
          orderId: null,
          deliveryId: null,
          warehouseId: null,
          cashAccountId: null,
          note: invoiceNote(template, periodKey),
          noteAr: null,
          actorId: POLICY_ACTOR_ID,
          // The template's lines carried verbatim — minus the one-shot
          // links (the copy-document floor's own law: a recurring line
          // is the durable charge; the fresh document re-runs every
          // authoring floor).
          lines: lines.map((line) => ({
            itemId: line.itemId,
            accountId: line.accountId,
            deliveryLineId: null,
            description: line.description,
            descriptionAr: line.descriptionAr,
            qty: line.qty,
            unitPrice: line.unitPrice,
            discountAmount: line.discountAmount,
            taxCodeId: line.taxCodeId,
            batchId: null,
            serialIds: null,
            note: line.note,
          })),
        });
        const row = await store.insertRunRow({
          actorId,
          templateId: template.id,
          periodKey,
          invoiceId: invoice.id,
          outcome: "GENERATED",
        });
        await store.claimNextRun(template.id, runDate, advanced);
        await this.audit.record({
          action: "sales.recurring_invoice_generated",
          entityType: "sales_invoice",
          entityId: invoice.id,
          actorId: actorId ?? undefined,
          after: {
            templateId: template.id,
            templateCode: template.code,
            periodKey,
            runId: row.id,
            invoiceNo: invoice.invoiceNo,
            status: invoice.status,
            totalNet: invoice.totalNet,
            totalGross: invoice.totalGross,
          },
        });
        generated.push({
          periodKey,
          runId: row.id,
          invoiceId: invoice.id,
          invoiceNo: invoice.invoiceNo,
          entryDate: runDate,
          totalNet: invoice.totalNet,
          totalGross: invoice.totalGross,
        });
      } catch (error) {
        await tx.execute(sql`ROLLBACK TO SAVEPOINT recurring_invoice_period`);
        if (isUniqueViolation(error)) {
          // **THE CONCURRENT DOUBLE-FIRE** — the sibling's run row stands
          // for the period; this draft rolled back with the savepoint:
          // the graceful skip, zero residue (the loser never generates
          // twice; the sibling owns the catch-up tail).
          skippedDuplicate.push({
            periodKey,
            runId: null,
            invoiceId: null,
            reason: `a concurrent run holds the period ${periodKey} (the runs ledger's unique floor — this draft rolled back, the graceful skip)`,
          });
          break;
        }
        // **THE FAILED ROW** — the standard path's own typed refusal
        // recorded on the ledger (zero invoice residue: the savepoint
        // discarded the partial draft); the cursor advances past the
        // failed period — the NEXT period is the clean retry.
        const described = `${(error as { code?: string }).code ?? "GENERATION_FAILED"}: ${
          (error as { message?: string }).message ?? String(error)
        }`;
        try {
          const row = await store.insertRunRow({
            actorId,
            templateId: template.id,
            periodKey,
            invoiceId: null,
            outcome: "FAILED",
            error: described,
          });
          await store.claimNextRun(template.id, runDate, advanced);
          failed.push({ periodKey, runId: row.id, error: described });
        } catch (failedRowError) {
          if (isUniqueViolation(failedRowError)) {
            skippedDuplicate.push({
              periodKey,
              runId: null,
              invoiceId: null,
              reason: `a concurrent run holds the period ${periodKey} (the runs ledger's unique floor — the graceful skip)`,
            });
            break;
          }
          throw failedRowError;
        }
      }
      await tx.execute(sql`RELEASE SAVEPOINT recurring_invoice_period`);
      runDate = advanced;
    }

    return { generated, skippedDuplicate, failed, skippedLocked };
  }

  /** The branch resolution (the billing-run's own law — the generated
   * invoice needs the document's branch; the typed refusal otherwise). */
  private async requireBranch(): Promise<{ id: string; code: string }> {
    const branch = await store.findMainBranch();
    if (branch === undefined) {
      throw new RecurringTemplateInputInvalidError(
        "the tenant has no active branch — the recurring run cannot draft invoices (resolve a MAIN branch first)",
      );
    }
    return branch;
  }

  /** **THE SINGLE-TEMPLATE RUN** — the template's due periods fired
   * through the generation core (the catch-up; the replay's standing
   * rows surface as the graceful SKIPPED verdicts naming their
   * invoices — never a duplicate document). */
  async runTemplate(
    actorId: string | null,
    templateId: string,
    asOf?: string,
  ): Promise<RecurringTemplateRunResult> {
    const date = recurringIsoDateFloor(asOf ?? today(), "asOf");
    const template = await store.findTemplateById(templateId);
    if (template === undefined) {
      throw new RecurringTemplateNotFoundError(templateId);
    }
    if (template.status !== "ACTIVE") {
      throw new RecurringTemplateStatusInvalidError(template.status, "THE GENERATION RUN (the run scans ACTIVE templates)");
    }
    const branch = await this.requireBranch();
    const verdicts = await this.runDuePeriods(actorId, template, date, branch);
    return {
      templateId: template.id,
      templateCode: template.code,
      templateName: template.name,
      ...verdicts,
    };
  }

  /** **THE TENANT SWEEP** — every ACTIVE template due at `asOf` (plus
   * the standing-row arm: a template with a ledger row for the asOf's
   * own cycle period stays listed so the replayed sweep surfaces the
   * graceful duplicate skip, never the silent empty sweep — the W-324
   * already-generated lesson). */
  async runSweep(input: { asOf?: string; actorId: string | null }): Promise<RecurringSweepResult> {
    const asOf = recurringIsoDateFloor(input.asOf ?? today(), "asOf");
    const branch = await this.requireBranch();
    const due = await store.listDueTemplates(asOf);
    const templates: RecurringTemplateRunResult[] = [];
    for (const template of due) {
      const verdicts = await this.runDuePeriods(input.actorId, template, asOf, branch);
      // **THE REPLAY SURFACE** — a template whose catch-up found
      // nothing fresh still reports its standing ledger row for the
      // asOf's own cycle period (the graceful SKIPPED naming the
      // invoice; the ledger row IS the record — never a second
      // document, never a silent empty sweep).
      if (
        verdicts.generated.length === 0 &&
        verdicts.skippedDuplicate.length === 0 &&
        verdicts.failed.length === 0 &&
        verdicts.skippedLocked.length === 0
      ) {
        const cycle = template.cycle as RecurringCycle;
        const standing = await store.findRunByPeriod(template.id, periodKeyOfCycle(cycle, asOf));
        if (standing !== undefined) {
          if (standing.outcome === "FAILED") {
            verdicts.failed.push({
              periodKey: standing.periodKey,
              runId: standing.id,
              error: standing.error ?? "the prior run failed",
            });
          } else {
            verdicts.skippedDuplicate.push({
              periodKey: standing.periodKey,
              runId: standing.id,
              invoiceId: standing.invoiceId,
              reason:
                standing.outcome === "GENERATED"
                  ? `the period ${standing.periodKey} already carries its generated invoice ${standing.invoiceId} (the runs ledger's standing row — the replay is the graceful skip, never a duplicate invoice)`
                  : `the period ${standing.periodKey} already carries its ${standing.outcome} ledger row`,
            });
          }
        }
      }
      templates.push({
        templateId: template.id,
        templateCode: template.code,
        templateName: template.name,
        ...verdicts,
      });
    }
    const totals = {
      templates: templates.length,
      generated: templates.reduce((sum, row) => sum + row.generated.length, 0),
      skippedDuplicate: templates.reduce((sum, row) => sum + row.skippedDuplicate.length, 0),
      failed: templates.reduce((sum, row) => sum + row.failed.length, 0),
      skippedLocked: templates.reduce((sum, row) => sum + row.skippedLocked.length, 0),
    };
    const firstInvoice = templates.flatMap((row) => row.generated)[0]?.invoiceId;
    await this.audit.record({
      action: "sales.recurring_invoice_run",
      entityType: "recurring_invoice_template",
      entityId: firstInvoice ?? due[0]?.id ?? generateUuidV7(),
      actorId: input.actorId ?? undefined,
      after: {
        asOf,
        templatesScanned: due.length,
        generatedCount: totals.generated,
        skippedDuplicateCount: totals.skippedDuplicate,
        failedCount: totals.failed,
        skippedLockedCount: totals.skippedLocked,
        invoices: templates.flatMap((row) => row.generated.map((verdict) => verdict.invoiceId)),
      },
    });
    return { asOf, templatesScanned: due.length, templates, totals };
  }

  /** **THE RUNS BOARD** — the tenant's ledger walk (the failure watch +
   * the generation history; the outcome + template filters riding the
   * 0268 CHECK vocabulary). */
  async runsBoard(filter: {
    templateId?: string;
    outcome?: string;
    limit?: number;
  }): Promise<store.RecurringRunRow[]> {
    if (
      filter.outcome !== undefined &&
      filter.outcome !== "" &&
      !["GENERATED", "SKIPPED", "FAILED"].includes(filter.outcome)
    ) {
      throw new RecurringTemplateInputInvalidError(
        `the outcome filter must be GENERATED / SKIPPED / FAILED — received ${filter.outcome}`,
        { outcome: filter.outcome },
      );
    }
    const limit = Math.min(Math.max(filter.limit ?? 100, 1), 500);
    return store.listRuns({
      ...(filter.templateId === undefined || filter.templateId === ""
        ? {}
        : { templateId: filter.templateId }),
      ...(filter.outcome === undefined || filter.outcome === "" ? {} : { outcome: filter.outcome }),
      limit,
    });
  }
}
