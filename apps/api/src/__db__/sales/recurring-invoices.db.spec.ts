import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import {
  S_ACTOR,
  S_SALES,
  TENANT_S,
  setupSalesFixture,
  salesInvoices,
  su,
  type SalesFixture,
} from "./fixtures";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
// PHASE-068 (W-325 — T-07, CR-44): the generic recurring sales-invoice
// engine's own service — the generated invoices ride the REAL
// SalesInvoiceService from the fixtures (the STANDARD authoring path,
// never a forked creation).
import { RecurringInvoiceService } from "../../modules/sales/application/recurring-invoice-service";
import {
  RecurringTemplateInputInvalidError,
  RecurringTemplateStatusInvalidError,
} from "../../modules/sales/domain/recurring-invoice/recurring-invoice-errors";
import type { RecurringTemplateLine } from "../../modules/sales/domain/recurring-invoice/recurring-cycle";

/**
 * PHASE-068 (W-325 — T-07, CR-44) — THE GENERIC RECURRING SALES-INVOICE
 * ENGINE'S DB SPEC (§6.6's own acceptance over real PostgreSQL 16:
 * «templates generate invoices idempotently per period key (concurrent
 * double-fire is a graceful skip — the `contract_invoices` precedent
 * test generalized)»):
 *
 * - **THE FLOW** — author → activate → the single-template run: the
 *   invoice lands THROUGH THE STANDARD AUTHORING SERVICE (the real
 *   SalesInvoiceService — a DRAFT with the SAL number, the customer's
 *   own terms [BR-026], the template's lines verbatim), the run row
 *   lands GENERATED with the invoice link, the guarded cursor advances
 *   through the house clipped-calendar law; the tenant sweep's
 *   catch-up fires every missed period in order, each exactly once;
 *   the runs board walks the ledger;
 * - **THE REPLAY + THE DOUBLE-FIRE (§6.6 — the precedent test
 *   generalized)** — the replayed sweep surfaces the standing ledger
 *   row as the graceful SKIPPED verdict naming its invoice (NEVER a
 *   second document, never the silent empty sweep); the runs table's
 *   unique floor `uq_recurring_invoice_runs_tenant_period` is proven
 *   RAW (a second row for the same (template, period) is the 23505
 *   violation); the loser's view (the cursor rewound onto a period
 *   whose row stands — exactly the racing sibling's committed shape)
 *   skips gracefully naming the invoice;
 * - **THE FAILED RECORD + THE LADDER** — a template whose line the
 *   standard path refuses records the FAILED row with the typed error
 *   (zero invoice residue: no sales_invoices row for the period), the
 *   cursor advances past the failed period, and the register's
 *   DRAFT/ACTIVE/PAUSED/RETIRED ladder gates the sweep's scan plane
 *   (the terminals UPDATEs, never deletes).
 */

let suClient: Client;
let service: RecurringInvoiceService;
let fx: SalesFixture;

/** The durable charge (the invoice authoring's own line shape minus
 * the one-shot links — a service line against 5210, NS tax). */
function serviceLine(unitPrice: string): RecurringTemplateLine {
  return {
    itemId: null,
    accountId: fx.gl.serviceAccount,
    description: "the monthly support retainer",
    descriptionAr: null,
    qty: "1",
    unitPrice,
    discountAmount: null,
    taxCodeId: fx.taxCodeIds.notSubject,
    note: null,
  };
}

/** Author + activate one monthly template inside the sales tenant. */
async function authorActiveTemplate(
  code: string,
  lines: readonly RecurringTemplateLine[],
  nextRunDate = "2026-01-15",
): Promise<string> {
  return withTenant(TENANT_S, async () => {
    const created = await service.author(S_ACTOR, {
      code,
      name: `the ${code} retainer`,
      nameAr: null,
      customerId: fx.customerId,
      cycle: "MONTHLY",
      startDate: nextRunDate,
      endDate: null,
      nextRunDate,
      lines,
      currencyCode: "SAR",
    });
    await service.activate(S_ACTOR, created.id);
    return created.id;
  });
}

/** The customer's invoice count (the duplicate-invariant probe). */
async function customerInvoiceCount(): Promise<number> {
  const listed = await withTenant(TENANT_S, () =>
    salesInvoices.list({ customerId: fx.customerId, limit: 500 }),
  );
  return listed.length;
}

/** A 23505-shaped failure (the guard's constraint class — the pg error
 * rides the drizzle wrapper's cause chain; the billing.spec pattern). */
async function expectUniqueViolation(violating: () => Promise<unknown>): Promise<void> {
  const error: unknown = await violating().then(
    () => undefined,
    (cause: unknown) => cause,
  );
  let matched = false;
  let candidate: unknown = error;
  for (let depth = 0; depth < 5 && candidate !== null && candidate !== undefined; depth += 1) {
    const asError = candidate as { code?: string; message?: string; cause?: unknown };
    if (asError.code === "23505" || /duplicate key value/i.test(String(asError.message ?? ""))) {
      matched = true;
      break;
    }
    candidate = asError.cause;
  }
  expect(matched).toBe(true);
}

beforeAll(async () => {
  fx = await setupSalesFixture();
  suClient = await su();
  service = new RecurringInvoiceService(
    new AuditService(new DrizzleAuditStore()),
    salesInvoices,
  );
});

describe("PHASE-068 W-325 — the generic recurring sales-invoice engine over real PostgreSQL", () => {
  it("THE FLOW — template → run → invoice through the STANDARD authoring path (the DRAFT + the customer's terms) + the ledger row + the cursor + the catch-up sweep", async () => {
    const templateId = await authorActiveTemplate("RIT-W325-A", [serviceLine("1000.000000")]);

    // THE SINGLE-TEMPLATE RUN — the January period.
    const january = await withTenant(TENANT_S, () =>
      service.runTemplate(S_ACTOR, templateId, "2026-01-31"),
    );
    expect(january.generated).toHaveLength(1);
    expect(january.generated[0]!.periodKey).toBe("2026-01");
    // A DRAFT carries no number yet — the SAL number mints at the
    // standard chain's own submit (proven below).
    expect(january.generated[0]!.invoiceNo).toBeNull();
    expect(january.generated[0]!.totalNet).toBe("1000.0000");
    const invoiceId = january.generated[0]!.invoiceId;

    // THE INVOICE THROUGH THE STANDARD PATH — a real sales invoice: a
    // DRAFT (the normal posting/approval chain is the tenant's own
    // acts — the engine monopoly untouched), the branch, the currency,
    // the customer's OWN terms (BR-026: NET-30 from the invoice date),
    // the template's line verbatim (the standard create's own floors +
    // tax snapshot).
    const invoice = await withTenant(TENANT_S, () => salesInvoices.findWithLines(invoiceId));
    expect(invoice.status).toBe("DRAFT");
    expect(invoice.kind).toBe("CREDIT");
    expect(invoice.branchId).toBe(fx.branchId);
    expect(invoice.currencyCode).toBe("SAR");
    expect(invoice.dueDate).toBe("2026-02-14");
    expect(invoice.note).toContain("Recurring invoice RIT-W325-A");
    expect(invoice.note).toContain("period 2026-01");
    expect(invoice.lines).toHaveLength(1);
    expect(invoice.lines[0]!.accountId).toBe(fx.gl.serviceAccount);
    expect(invoice.lines[0]!.description).toBe("the monthly support retainer");
    expect(invoice.lines[0]!.netAmount).toBe("1000.0000");
    expect(invoice.lines[0]!.taxSnapshot).not.toBeNull();

    // THE NORMAL CHAIN — the generated DRAFT rides the standing
    // lifecycle acts to POSTED (submit → approve → post through the
    // real engine: the SAL number mints at post — the standard
    // numbering; the engine monopoly untouched, the SoD floors intact).
    const submitted = await withTenant(TENANT_S, () => salesInvoices.submit(invoiceId, S_SALES));
    expect(submitted.status).toBe("PENDING_APPROVAL");
    await withTenant(TENANT_S, () => salesInvoices.approve(invoiceId, S_ACTOR, false));
    const posted = await withTenant(TENANT_S, () => salesInvoices.post(invoiceId, S_ACTOR));
    expect(posted.invoice.status).toBe("POSTED");
    expect(posted.invoice.invoiceNo).toMatch(/^SAL-/);

    // THE LEDGER ROW — GENERATED, the invoice link.
    const template = await withTenant(TENANT_S, () => service.findWithRuns(templateId, 10));
    expect(template.runs).toHaveLength(1);
    expect(template.runs[0]!.periodKey).toBe("2026-01");
    expect(template.runs[0]!.invoiceId).toBe(invoiceId);
    expect(template.runs[0]!.outcome).toBe("GENERATED");

    // THE CURSOR — the house clipped-calendar advance (2026-01-15 →
    // 2026-02-15) + the last_run stamp.
    expect(template.template.nextRunDate).toBe("2026-02-15");
    expect(template.template.lastRunAt).not.toBeNull();

    // THE TENANT SWEEP'S CATCH-UP — two missed periods fire in order,
    // each exactly once (February + March).
    const sweep = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-03-20", actorId: S_ACTOR }),
    );
    expect(sweep.templatesScanned).toBeGreaterThanOrEqual(1);
    const mine = sweep.templates.find((row) => row.templateId === templateId)!;
    expect(mine.generated.map((row) => row.periodKey)).toEqual(["2026-02", "2026-03"]);
    expect(await customerInvoiceCount()).toBe(3);

    // THE RUNS BOARD — the ledger walk, newest first.
    const board = await withTenant(TENANT_S, () => service.runsBoard({ templateId, limit: 10 }));
    expect(board).toHaveLength(3);
    expect(board.every((row) => row.outcome === "GENERATED")).toBe(true);
  });

  it("THE REPLAY + THE DOUBLE-FIRE (§6.6 — the contract_invoices precedent generalized): the standing ledger row is the graceful SKIPPED, never a second invoice; the unique floor proven raw (23505)", async () => {
    const templateId = (await authorActiveTemplate("RIT-W325-B", [serviceLine("250.000000")], "2026-02-01"))!;
    const before = await customerInvoiceCount();

    // The period's own run — the standing ledger row (GENERATED, the
    // invoice link) + the cursor advance.
    const first = await withTenant(TENANT_S, () =>
      service.runTemplate(S_ACTOR, templateId, "2026-02-28"),
    );
    expect(first.generated).toHaveLength(1);
    const standingInvoice = first.generated[0]!.invoiceId;

    // THE PARTIAL-UNIQUE PROOF (the precedent test generalized): one
    // run row per (template, period) EVER — a second row for the same
    // pair is the 23505 violation, whatever its outcome shape.
    await expectUniqueViolation(() =>
      suClient.query(
        `INSERT INTO recurring_invoice_runs (id, tenant_id, created_by, template_id, period_key,
                                              invoice_id, outcome, error)
         VALUES (gen_random_uuid(), $1, NULL, $2, '2026-02', NULL, 'FAILED', 'the concurrent double-fire probe')`,
        [TENANT_S, templateId],
      ),
    );

    // THE CONCURRENT DOUBLE-FIRE SHAPE — the loser's view: a period
    // whose ledger row stands while the cursor still points at it
    // (exactly the racing sibling's committed shape mid-preview — the
    // rewind simulates the loser's earlier read). The sweep fires the
    // standing-row arm: the graceful skip naming the invoice — the
    // loser never generates twice.
    await suClient.query(
      `UPDATE recurring_invoice_templates SET next_run_date = '2026-02-01' WHERE id = $1`,
      [templateId],
    );

    const loserSweep = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-02-28", actorId: S_ACTOR }),
    );
    const loser = loserSweep.templates.find((row) => row.templateId === templateId)!;
    expect(loser.generated).toEqual([]);
    expect(loser.skippedDuplicate).toHaveLength(1);
    expect(loser.skippedDuplicate[0]!.periodKey).toBe("2026-02");
    expect(loser.skippedDuplicate[0]!.invoiceId).toBe(standingInvoice);
    expect(loser.skippedDuplicate[0]!.reason).toContain("never a duplicate invoice");
    // ZERO residue: the customer's invoice count is unchanged.
    expect(await customerInvoiceCount()).toBe(before + 1);

    // THE SEQUENTIAL REPLAY — the cursor advanced past the fired
    // period; the replayed sweep surfaces the standing row (the
    // asOf-period arm — never the silent empty sweep, the W-324
    // already-generated lesson), never a second document.
    const replay = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-02-28", actorId: S_ACTOR }),
    );
    const replayed = replay.templates.find((row) => row.templateId === templateId)!;
    expect(replayed.generated).toEqual([]);
    expect(replayed.skippedDuplicate).toHaveLength(1);
    expect(replayed.skippedDuplicate[0]!.invoiceId).toBe(standingInvoice);
    expect(await customerInvoiceCount()).toBe(before + 1);

    // THE CURSOR — the loser's standing-row arm advanced it past the
    // covered period (the catch-up tail resumes cleanly).
    const after = await withTenant(TENANT_S, () => service.findWithRuns(templateId, 10));
    expect(after.template.nextRunDate).toBe("2026-03-01");
  });

  it("THE FAILED RECORD + THE LADDER — the typed error on the ledger (zero invoice residue), the cursor past the failed period, and the register's ladder gating the sweep", async () => {
    // A broken line — the xor holds at authoring, but the standard
    // path's own item floor refuses at generation (the typed
    // ORDER_LINE_INVALID: the fresh document re-runs every authoring
    // floor).
    const brokenLine: RecurringTemplateLine = {
      itemId: "68000000-0000-4000-8000-000000dead01",
      accountId: null,
      description: "the broken charge",
      descriptionAr: null,
      qty: "1",
      unitPrice: "100.000000",
      discountAmount: null,
      taxCodeId: null,
      note: null,
    };
    const templateId = await authorActiveTemplate("RIT-W325-C", [brokenLine], "2026-01-15");
    const before = await customerInvoiceCount();

    const failed = await withTenant(TENANT_S, () =>
      service.runTemplate(S_ACTOR, templateId, "2026-01-31"),
    );
    expect(failed.generated).toEqual([]);
    expect(failed.failed).toHaveLength(1);
    expect(failed.failed[0]!.periodKey).toBe("2026-01");
    expect(failed.failed[0]!.error).toContain("ORDER_LINE_INVALID");

    // ZERO INVOICE RESIDUE — the savepoint discarded the partial draft;
    // the FAILED row is the period's own record (the failure watch).
    expect(await customerInvoiceCount()).toBe(before);
    const failedBoard = await withTenant(TENANT_S, () =>
      service.runsBoard({ templateId, outcome: "FAILED", limit: 10 }),
    );
    expect(failedBoard).toHaveLength(1);
    expect(failedBoard[0]!.invoiceId).toBeNull();
    expect(failedBoard[0]!.error).toContain("ORDER_LINE_INVALID");

    // THE CURSOR ADVANCED past the failed period — the next period is
    // the clean retry (the sweep machinery retriable: the failed row
    // consumed the period's single ledger slot, honestly).
    const after = await withTenant(TENANT_S, () => service.findWithRuns(templateId, 10));
    expect(after.template.nextRunDate).toBe("2026-02-15");

    // THE LADDER — pause gates the sweep's scan plane (the paused
    // template is not listed); resume re-enters it; retire is the
    // terminal (an UPDATE, never a delete).
    await withTenant(TENANT_S, () => service.pause(S_ACTOR, templateId));
    const pausedSweep = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-02-28", actorId: S_ACTOR }),
    );
    expect(pausedSweep.templates.find((row) => row.templateId === templateId)).toBeUndefined();
    expect(pausedSweep.templates.every((row) => row.templateId !== templateId)).toBe(true);

    // The typed status refusals (the ladder guard).
    await expect(
      withTenant(TENANT_S, () => service.activate(S_ACTOR, templateId)),
    ).rejects.toThrow(RecurringTemplateStatusInvalidError);
    await expect(
      withTenant(TENANT_S, () => service.runTemplate(S_ACTOR, templateId, "2026-02-28")),
    ).rejects.toThrow(RecurringTemplateStatusInvalidError);

    await withTenant(TENANT_S, () => service.resume(S_ACTOR, templateId));
    const resumed = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-02-28", actorId: S_ACTOR }),
    );
    const resumedRow = resumed.templates.find((row) => row.templateId === templateId)!;
    expect(resumedRow.generated).toEqual([]);
    expect(resumedRow.failed).toHaveLength(1); // the broken line fails honestly again
    expect(resumedRow.failed[0]!.periodKey).toBe("2026-02");

    await withTenant(TENANT_S, () => service.retire(S_ACTOR, templateId));
    const retiredSweep = await withTenant(TENANT_S, () =>
      service.runSweep({ asOf: "2026-03-20", actorId: S_ACTOR }),
    );
    expect(retiredSweep.templates.find((row) => row.templateId === templateId)).toBeUndefined();
    // The terminal is an UPDATE — the row stands, never deleted.
    const retired = await withTenant(TENANT_S, () => service.findWithRuns(templateId, 10));
    expect(retired.template.status).toBe("RETIRED");
    expect(retired.runs.length).toBeGreaterThanOrEqual(2);

    // The authoring floors re-proven at the real floor (the asOf shape).
    await expect(
      withTenant(TENANT_S, () => service.runTemplate(S_ACTOR, templateId, "2026-13-01")),
    ).rejects.toThrow(RecurringTemplateInputInvalidError);
  });
});
