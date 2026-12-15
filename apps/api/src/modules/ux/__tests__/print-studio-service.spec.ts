import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  PrintStudioForbiddenError,
  PrintStudioInvalidError,
  PrintStudioNotFoundError,
  PrintStudioService,
} from "../application/print-studio-service";
import * as store from "../infrastructure/print-studio.store";
import * as tenancyStore from "../../tenancy/infrastructure/tenancy.store";

/**
 * PHASE-062 (W-218 — T-10, D-09): the print-studio service's VALIDATION
 * FLOOR + THE RECORD-READ LAW + THE REPRINT FLOOR + THE RENDER
 * COMPOSITION — the store's rows are the mocked seam's own resolved
 * values (never a DB), the payslips batch a frozen fixture, so every
 * assertion proves the SERVICE's own floors:
 *
 * - THE DESIGNER FLOOR: the doc-type whitelist, the layout's section
 *   whitelist (an unknown key refuses typed), the watermark band
 *   (1..60 · 0.05..0.40), the barcode config.
 * - THE RECORD-READ LAW: the payslip render refuses a caller without
 *   payroll.employees.view (never a blanket key).
 * - THE REPRINT FLOOR (FD-26): a REPRINT without a 2..500 reason
 *   refuses at the service BEFORE the write.
 * - THE RENDER (FD-23): the frozen payslip batch composes through the
 *   designer's template — the watermark text + the DRAFT stamp render
 *   in the html; the batch bundle page-break-joins every slip.
 */
vi.mock("../infrastructure/print-studio.store", () => ({
  listDesignerTemplates: vi.fn().mockResolvedValue([]),
  upsertDesignerTemplate: vi.fn().mockImplementation(async (input: store.UpsertDesignerTemplateInput) => ({
    id: "t1",
    docType: input.docType,
    layout: input.layout,
    watermark: input.watermark,
    draftStamp: input.draftStamp,
    barcodeQr: input.barcodeQr,
    version: 1,
    updatedAt: "2026-12-15T00:00:00Z",
  })),
  listPrintEvents: vi.fn().mockResolvedValue([]),
  insertPrintEvent: vi.fn().mockResolvedValue("e1"),
  listLabelTemplates: vi.fn().mockResolvedValue([]),
  upsertLabelTemplate: vi.fn().mockImplementation(async (input: store.UpsertLabelTemplateInput) => ({
    id: "l1",
    code: input.code,
    name: input.name,
    nameAr: input.nameAr,
    paper: input.paper,
    barcodeKind: input.barcodeKind,
    widthMm: input.widthMm,
    heightMm: input.heightMm,
    columnsPerRow: input.columnsPerRow,
    fields: input.fields,
    isActive: true,
    note: input.note,
  })),
  deleteLabelTemplate: vi.fn().mockResolvedValue(true),
  ownTenantName: vi.fn().mockResolvedValue("شركة الاختبار"),
  // PHASE-063 (W-235 — T-05): the payslip narration's own unit read.
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
  currentTenantId: vi.fn().mockReturnValue("018f8000-0000-7000-8000-0000000000b"),
}));

// PHASE-063 (W-235 — T-05): the localization.tafqeet entitlement read —
// the TENANT off-switch (default-ON; the revocation test flips it OFF).
vi.mock("../../tenancy/infrastructure/tenancy.store", () => ({
  tenantActiveEntitlements: vi.fn().mockResolvedValue([
    { id: "e1", tenantId: "018f8000-0000-7000-8000-0000000000b", featureKey: "localization.tafqeet", source: "plan", expiresAt: null },
  ]),
}));

const storeMock = vi.mocked(store);
const tenancyMock = vi.mocked(tenancyStore);

const RUN_ID = "018f8000-0000-7000-8000-0000000000a1";
const EMPLOYEE_ID = "018f8000-0000-7000-8000-0000000000e1";

const PAYOUTS = {
  payslips: vi.fn(),
};

function makeService(): PrintStudioService {
  return new PrintStudioService(PAYOUTS as never);
}

function gateWith(permissions: readonly string[]) {
  return {
    tenantId: "018f8000-0000-7000-8000-0000000000b",
    actorId: "018f8000-0000-7000-8000-0000000000c1",
    permissions: new Set(permissions),
  };
}

function frozenBatch() {
  const slipOf = (
    id: string,
    code: string,
    name: string,
    nameAr: string,
    net: string,
  ) => ({
    employee: {
      id,
      code,
      name,
      nameAr,
      nationalIdMasked: "****5678",
      hireDate: "2024-01-01",
      terminationDate: null,
      terminationReason: null,
      contractType: "FULL_TIME",
      basicSalary: "10000.0000",
      salaryStructureId: "s1",
      branchId: null,
      costCenterId: null,
      projectId: null,
      bankMasked: { name: null, ibanTail: null, accountTail: null },
      status: "ACTIVE",
      note: null,
      noteAr: null,
      createdAt: "2024-01-01T00:00:00Z",
    },
    gross: "11000.0000",
    deductions: "1000.0000",
    net,
    employerContributions: "1100.0000",
    eosAccrual: "900.0000",
    components: [
      { key: "BASIC", name: "BASIC", nameAr: null, kind: "ALLOWANCE", computed: "10000.0000" },
      { key: "HOUSING", name: "HOUSING", nameAr: null, kind: "ALLOWANCE", computed: "1000.0000" },
      { key: "GOSI", name: "GOSI", nameAr: null, kind: "DEDUCTION", computed: "1000.0000" },
    ],
    loanDeductions: [],
  });
  return {
    run: {
      id: RUN_ID,
      runNo: "PR-0001",
      periodName: "2026-12",
      gross: "11000.0000",
      deductions: "1000.0000",
      net: "10000.0000",
      employerContributions: "1100.0000",
      eosAccrual: "900.0000",
      paid: "0.0000",
    },
    slips: [slipOf(EMPLOYEE_ID, "EMP-001", "Sara One", "سارة", "10000.0000"), slipOf(EMPLOYEE_ID, "EMP-002", "Omar Two", "عمر", "9500.0000")],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  PAYOUTS.payslips.mockResolvedValue(frozenBatch());
  storeMock.listDesignerTemplates.mockResolvedValue([
    {
      id: "t1",
      docType: "payslip",
      layout: { sections: { employee: { visible: true, order: 1 } } },
      watermark: { text: "نسخة داخلية", opacity: 0.15, diagonal: true },
      draftStamp: true,
      barcodeQr: { enabled: false },
      version: 2,
      updatedAt: "2026-12-15T00:00:00Z",
    },
  ]);
  // PHASE-063 (W-235): the tafqeet seam's own defaults — restored per
  // test (the override tests below flip them per-case; clearAllMocks
  // clears the calls but NOT the per-test implementations).
  vi.mocked(store.ownTenantBaseCurrency).mockResolvedValue("SAR");
  tenancyMock.tenantActiveEntitlements.mockResolvedValue([
    { id: "e1", tenantId: "018f8000-0000-7000-8000-0000000000b", featureKey: "localization.tafqeet", source: "plan", expiresAt: null },
  ]);
});

describe("PHASE-062 W-218 — the designer floor (FD-21/FD-22/FD-24)", () => {
  it("REFUSES an unknown doc type", async () => {
    await expect(
      makeService().upsertTemplate("t1", "letter", { draftStamp: false }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });

  it("REFUSES an unknown layout section key (never a silently-dead section)", async () => {
    await expect(
      makeService().upsertTemplate("t1", "payslip", {
        layout: { sections: { parties: { visible: true, order: 1 } } },
      }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });

  it("ACCEPTS the payslip's own section keys", async () => {
    const row = await makeService().upsertTemplate("t1", "payslip", {
      layout: { sections: { employee: { visible: true, order: 1 }, totals: { visible: false, order: 2 } } },
      draftStamp: true,
    });
    expect(row.docType).toBe("payslip");
    expect(row.draftStamp).toBe(true);
    expect(storeMock.upsertDesignerTemplate).toHaveBeenCalledTimes(1);
  });

  it("REFUSES a watermark outside the legibility band (the FD-24 floors)", async () => {
    await expect(
      makeService().upsertTemplate("t1", "payslip", {
        watermark: { text: "x".repeat(61) },
      }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
    await expect(
      makeService().upsertTemplate("t1", "payslip", {
        watermark: { text: "ok", opacity: 0.9 },
      }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
    await expect(
      makeService().upsertTemplate("t1", "payslip", {
        watermark: { text: "ok", opacity: 0.01 },
      }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });

  it("REFUSES a non-boolean draftStamp", async () => {
    await expect(
      makeService().upsertTemplate("t1", "payslip", { draftStamp: "yes" }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });
});

describe("PHASE-062 W-218 — the payslip render (FD-23) — the record-read law", () => {
  it("REFUSES a caller without payroll.employees.view (never a blanket key)", async () => {
    await expect(
      makeService().payslipRender(gateWith(["items.view"]), { runId: RUN_ID }),
    ).rejects.toBeInstanceOf(PrintStudioForbiddenError);
    await expect(
      makeService().payslipBatch(gateWith(["items.view"]), { runId: RUN_ID }),
    ).rejects.toBeInstanceOf(PrintStudioForbiddenError);
    await expect(
      makeService().payslipPdf(gateWith(["items.view"]), { runId: RUN_ID }),
    ).rejects.toBeInstanceOf(PrintStudioForbiddenError);
  });

  it("REFUSES a non-UUID run id before any read", async () => {
    await expect(
      makeService().payslipRender(gateWith(["payroll.employees.view"]), { runId: "not-a-uuid" }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });

  it("REFUSES a locale outside ar|en", async () => {
    await expect(
      makeService().payslipRender(gateWith(["payroll.employees.view"]), {
        runId: RUN_ID,
        locale: "fr",
      }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });

  it("RENDERS the designer's payslip — the watermark + the DRAFT stamp in the html", async () => {
    const result = await makeService().payslipRender(gateWith(["payroll.employees.view"]), {
      runId: RUN_ID,
    });
    expect(result.html).toContain("كشف راتب");
    // The AR locale picks the Arabic name (the employee's own AR side).
    expect(result.html).toContain("سارة");
    expect(result.html).toContain("EMP-001");
    // THE WATERMARK (FD-24): the stored band renders behind the content.
    expect(result.html).toContain("print-watermark");
    expect(result.html).toContain("نسخة داخلية");
    expect(result.html).toContain("opacity: 0.15");
    // THE DRAFT STAMP (FD-24): the bordered stamp renders.
    expect(result.html).toContain("print-draft-stamp");
    // THE FROZEN FIGURES (FD-23): the snapshot strings verbatim.
    expect(result.html).toContain("10000.0000");
    expect(result.html).toContain("1100.0000");
  });

  it("RECORDS the PRINT act when a kind rides the render", async () => {
    await makeService().payslipRender(gateWith(["payroll.employees.view"]), {
      runId: RUN_ID,
      kind: "PRINT",
    });
    expect(storeMock.insertPrintEvent).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "PRINT", documentType: "payslip", documentId: RUN_ID }),
    );
  });

  it("RECORDS the BATCH event and page-break-joins every slip (FD-25)", async () => {
    const result = await makeService().payslipBatch(gateWith(["payroll.employees.view"]), {
      runId: RUN_ID,
    });
    expect(result.count).toBe(2);
    expect(result.html).toContain("page-break-after");
    expect(storeMock.insertPrintEvent).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "BATCH", documentType: "payslip" }),
    );
  });

  it("REFUSES honestly when the run has no slips", async () => {
    PAYOUTS.payslips.mockResolvedValue({ ...frozenBatch(), slips: [] });
    await expect(
      makeService().payslipBatch(gateWith(["payroll.employees.view"]), { runId: RUN_ID }),
    ).rejects.toBeInstanceOf(PrintStudioNotFoundError);
  });
});

/**
 * PHASE-063 (W-235 — T-05, DF-03): THE TAFQEET SEAM — the payslip's
 * NET narration (the plan's own money surface), composed through the
 * designer's payslip doc-type with the `tafqeet` block (the designer's
 * own palette key): the platform service's words + the honest pending
 * notice; flag-gated (localization.tafqeet — the tenant off-switch)
 * and fail-closed (an unflagged tenant or an unmapped base currency
 * renders NO line, the payslip itself never breaks).
 */
describe("PHASE-063 W-235 — the payslip's Tafqeet narration (the money surface)", () => {
  it("RENDERS the NET narration + the pending notice in the payslip html (the designer's block)", async () => {
    const result = await makeService().payslipRender(gateWith(["payroll.employees.view"]), {
      runId: RUN_ID,
    });
    expect(result.html).toContain("المبلغ كتابةً");
    // The frozen snapshot's NET (10000.0000 SAR) narrated by the
    // platform service: «عشرة آلاف ريال».
    expect(result.html).toContain("عشرة آلاف ريال");
    // The honest pending-review notice (the W-234 sign-off record
    // PENDING — the notice dies at the flip).
    expect(result.html).toContain("بانتظار المراجعة اللغوية");
    expect(result.html).toContain('class="tafqeet');
  });

  it("keeps the narration OFF for a tenant without the localization.tafqeet flag (the off-switch)", async () => {
    tenancyMock.tenantActiveEntitlements.mockResolvedValue([
      { id: "e2", tenantId: "018f8000-0000-7000-8000-0000000000b", featureKey: "ux.print_studio", source: "plan", expiresAt: null },
    ]);
    const result = await makeService().payslipRender(gateWith(["payroll.employees.view"]), {
      runId: RUN_ID,
    });
    expect(result.html).not.toContain('class="tafqeet');
    expect(result.html).not.toContain("المبلغ كتابةً");
    // The payslip itself never breaks — the frozen figures still render.
    expect(result.html).toContain("10000.0000");
  });

  it("degrades honestly on an unmapped base currency — NO line, the payslip never breaks", async () => {
    vi.mocked(store.ownTenantBaseCurrency).mockResolvedValue("USD");
    const result = await makeService().payslipRender(gateWith(["payroll.employees.view"]), {
      runId: RUN_ID,
    });
    expect(result.html).not.toContain('class="tafqeet');
    expect(result.html).toContain("كشف راتب");
  });

  it("carries the batch's per-slip narration (each employee's own NET)", async () => {
    const result = await makeService().payslipBatch(gateWith(["payroll.employees.view"]), {
      runId: RUN_ID,
    });
    // EMP-001 net 10000.0000 · EMP-002 net 9500.0000.
    expect(result.html).toContain("عشرة آلاف ريال");
    expect(result.html).toContain("تسعة آلاف وخمسمائة ريال");
  });

  it("ACCEPTS the tafqeet section key on the designer floor (the palette's own key)", async () => {
    const row = await makeService().upsertTemplate("t1", "invoice", {
      layout: { sections: { tafqeet: { visible: true, order: 4 } } },
      draftStamp: false,
    });
    expect(row.docType).toBe("invoice");
  });
});

describe("PHASE-062 W-218 — the register floor (FD-26)", () => {
  it("REFUSES an unknown event kind", async () => {
    await expect(
      makeService().recordEvent("t1", "u1", { kind: "FAX", documentType: "payslip" }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });

  it("REFUSES a REPRINT without a 2..500 reason (the 0223 CHECK's own mirror)", async () => {
    await expect(
      makeService().recordEvent("t1", "u1", { kind: "REPRINT", documentType: "payslip", reason: "x" }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
    await expect(
      makeService().recordEvent("t1", "u1", { kind: "REPRINT", documentType: "payslip", reason: null }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });

  it("RECORDS a REPRINT with a legal reason", async () => {
    const id = await makeService().recordEvent("t1", "u1", {
      kind: "REPRINT",
      documentType: "payslip",
      documentId: RUN_ID,
      reason: "the original was damaged",
    });
    expect(id).toBe("e1");
    expect(storeMock.insertPrintEvent).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "REPRINT", reason: "the original was damaged" }),
    );
  });

  it("REFUSES a non-UUID documentId on the events scan", async () => {
    await expect(makeService().listEvents(undefined, "not-a-uuid")).rejects.toBeInstanceOf(
      PrintStudioInvalidError,
    );
  });
});

describe("PHASE-062 W-218 — the label floor (FD-29)", () => {
  it("REFUSES an unknown paper or barcode kind", async () => {
    await expect(
      makeService().upsertLabel({ code: "L1", name: "Shelf", paper: "A4", barcodeKind: "QR" }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
    await expect(
      makeService().upsertLabel({
        code: "L1",
        name: "Shelf",
        paper: "LABEL_50x30",
        barcodeKind: "DATAMATRIX",
      }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });

  it("REFUSES a CUSTOM paper without explicit dims (the CHECK's own letter)", async () => {
    await expect(
      makeService().upsertLabel({ code: "L1", name: "Shelf", paper: "CUSTOM", barcodeKind: "QR" }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });

  it("REFUSES an unknown fields key (the W-202 overrides law)", async () => {
    await expect(
      makeService().upsertLabel({
        code: "L1",
        name: "Shelf",
        paper: "LABEL_50x30",
        barcodeKind: "QR",
        fields: { weight: true },
      }),
    ).rejects.toBeInstanceOf(PrintStudioInvalidError);
  });

  it("UPSERTS a legal label template", async () => {
    const row = await makeService().upsertLabel({
      code: "SHELF-50",
      name: "Shelf label",
      paper: "LABEL_50x30",
      barcodeKind: "EAN13",
      fields: { code: true, name: true },
    });
    expect(row.code).toBe("SHELF-50");
    expect(row.barcodeKind).toBe("EAN13");
  });
});
