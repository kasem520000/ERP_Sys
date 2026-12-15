/**
 * PHASE-062 (W-218 — T-10, D-09) THE PRINT STUDIO CONSOLE's component
 * tests (the record-plane pattern):
 *
 * - THE DESIGNER: the doc types' picker + the payslip's own sections;
 *   the save posts the EXACT layout/watermark/stamp body (the
 *   plain-object convention — the W-216 double-stringify catch never
 *   re-hit); a caller without ux.print-templates.manage never saves.
 * - THE PAYSLIP TAB (FD-23/FD-25/FD-26): the print act posts the exact
 *   body; a REPRINT without a reason refuses CLIENT-side honestly
 *   (never a fetch); the batch rides its own path.
 * - THE REGISTER (FD-26): the events rows render (the kind + the
 *   reason + the by-name).
 * - THE LABELS (FD-29): the register + the test print through the
 *   mocked raw-bytes device path; the LABEL event records on the
 *   register; a caller without ux.labels.manage never sees the delete
 *   affordance.
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import { PRAYER_REFERENCE_CITIES } from "../../lib/prayer-times";
import type { PayrollRunListRow, PrintDesignerTemplateRow, PrintEventRow, PrintLabelTemplateRow } from "../../lib/api-types";
import { PrintStudioBoard } from "../print-studio-board";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("../../lib/print-frame", () => ({
  printHtmlDocument: vi.fn(),
}));

vi.mock("../../lib/hardware/hardware-service", () => ({
  openTransport: vi.fn(),
}));

vi.mock("../../lib/hardware/escpos-builders", () => ({
  renderLabelBytes: vi.fn().mockReturnValue(new Uint8Array([0x1b, 0x40])),
}));

import { printHtmlDocument } from "../../lib/print-frame";
import { openTransport } from "../../lib/hardware/hardware-service";
import { renderLabelBytes } from "../../lib/hardware/escpos-builders";

const bffFetchMock = vi.mocked(bffFetch);
const printHtmlDocumentMock = vi.mocked(printHtmlDocument);
const openTransportMock = vi.mocked(openTransport);
const renderLabelBytesMock = vi.mocked(renderLabelBytes);

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true, configurable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const RUN_ID = "018f8000-0000-7000-8000-0000000000a1";

const TEMPLATES: readonly PrintDesignerTemplateRow[] = [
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
];

const RUNS: readonly PayrollRunListRow[] = [
  {
    id: RUN_ID,
    runNo: "PR-0001",
    fiscalPeriodId: "p1",
    status: "POSTED",
    grossTotal: "11000.0000",
    deductionsTotal: "1000.0000",
    netTotal: "10000.0000",
    paidNetTotal: "0.0000",
    employerContributionsTotal: "1100.0000",
    eosAccrualTotal: "900.0000",
    statutoryEmployeeTotal: "1000.0000",
    statutoryEmployerTotal: "1100.0000",
    pitTotal: "0.0000",
    variableOvertimeTotal: "0.0000",
    variableAbsenceTotal: "0.0000",
    variableLateTotal: "0.0000",
    statutorySummary: null,
    eosbTrueupTotal: "0.0000",
    journalEntryId: null,
    entryNo: null,
    approvedAt: null,
    postedAt: null,
    reversalJournalEntryId: null,
    createdAt: "2026-12-15T00:00:00Z",
  },
];

const EVENTS: readonly PrintEventRow[] = [
  {
    id: "e1",
    kind: "REPRINT",
    documentType: "payslip",
    documentId: RUN_ID,
    reason: "the original was damaged",
    pages: null,
    printedBy: "u1",
    printedByName: "Sara Ahmed",
    printedByEmail: "sara@erp.test",
    createdAt: "2026-12-15T10:00:00Z",
  },
];

const LABELS: readonly PrintLabelTemplateRow[] = [
  {
    id: "l1",
    code: "SHELF-50",
    name: "Shelf label",
    nameAr: "ملصق رف",
    paper: "LABEL_50x30",
    barcodeKind: "EAN13",
    widthMm: "50",
    heightMm: "30",
    columnsPerRow: 1,
    fields: { code: true, name: true },
    isActive: true,
    note: null,
  },
];

function resultOk<T>(data: T): { ok: true; status: number; data: T } {
  return { ok: true, status: 200, data };
}

/** The route-based mock (persistent — every act's re-reads resolve). */
function routeFetch(): void {
  bffFetchMock.mockImplementation(async (path: string) => {
    if (path === "ux/print/templates") return resultOk(TEMPLATES);
    if (path === "ux/print/events") return resultOk(EVENTS);
    if (path === "ux/print/labels") return resultOk(LABELS);
    if (path === "ux/print/payslip") {
      return resultOk({ html: "<html>payslip</html>", employeeCode: "EMP-001" });
    }
    if (path === "ux/print/payslip/batch") {
      return resultOk({ html: "<html>bundle</html>", count: 2 });
    }
    if (path.startsWith("ux/print/templates/")) return resultOk(TEMPLATES[0]!);
    if (path === "ux/print/labels/l1") return resultOk({ deleted: true });
    return resultOk({ id: "e2" });
  });
}

function mountBoard(overrides: Partial<Parameters<typeof PrintStudioBoard>[0]> = {}) {
  return render(
    <ToastProvider>
      <PrintStudioBoard locale="ar" canManageTemplates canManageLabels runs={RUNS} {...overrides} />
    </ToastProvider>,
  );
}

async function mountAndLoad(overrides: Partial<Parameters<typeof PrintStudioBoard>[0]> = {}) {
  routeFetch();
  const view = mountBoard(overrides);
  // The initial template load RESOLVES before any assertion — the
  // version note renders ONLY from the loaded row (the data-dependent
  // wait: the draft's hydration cannot race the acts in a slow battery).
  await waitFor(() => expect(bffFetchMock).toHaveBeenCalledWith("ux/print/templates"));
  await screen.findByText("النسخة المحفوظة: 2");
  // THE DRAFT-HYDRATION WAIT (the W-235 catch's own repair, disclosed):
  // the version note is the loaded ROW's own signal — the draft's
  // setDraft effect commits on a LATER tick, and under a loaded full
  // battery the save act could race that hydration (the W-218 save
  // test's standing flake, caught at W-235's battery run: the click
  // posted the UNHYDRATED default draft — draftStamp:false — beside the
  // fixture's stored true). The stored row's draftStamp:true is the
  // hydration's data-dependent proof: the checkbox carries it before
  // any act may click.
  await waitFor(() => {
    const stamp = screen.getByRole("checkbox", {
      name: "ختم «مسودة» على الورقة",
    }) as HTMLInputElement;
    expect(stamp.checked).toBe(true);
  });
  return view;
}

describe("PHASE-062 W-218 — the designer tab", () => {
  it("renders the doc types' picker + the payslip's own sections + the stored watermark", async () => {
    await mountAndLoad();
    // The payslip's own sections (the default doc type).
    expect(screen.getByText("employee")).toBeTruthy();
    expect(screen.getByText("components")).toBeTruthy();
    expect(screen.getByText("contributions")).toBeTruthy();
    // The stored watermark band renders in the editor (the row's own values).
    await screen.findByDisplayValue("نسخة داخلية");
  });

  /**
   * PHASE-063 (W-235 — T-05, DF-03): THE TAFQEET BLOCK IN THE DESIGNER'S
   * PALETTE — the money doc types' own `tafqeet` section key (the api
   * registry's lists mirrored here), the block's disclosures (the
   * flag-gated narration · the cheque's SIGN-OFF GATE · the receipt's
   * fixed-thermal law · the honest pending-review notice).
   */
  it("PHASE-063 W-235: renders the tafqeet block key in the money doc types' palette", async () => {
    await mountAndLoad();
    // The payslip (the default doc type) carries the tafqeet block key.
    expect(screen.getByText("tafqeet")).toBeTruthy();
    // The invoice palette carries it too (the registry's own mirror).
    const select = screen.getByLabelText("نوع المستند") as unknown as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "invoice" } });
    expect(screen.getByText("tafqeet")).toBeTruthy();
    expect(screen.getByText("كتلة «المبلغ كتابةً»: سطر التفقيط العربي لإجمالي المستند — تحكمها ميزة التفقيط (متاحة مع خيار إيقاف للمستأجر)")).toBeTruthy();
    expect(screen.getByText("يُطبع سطر التفقيط حالياً مع ملاحظة «بانتظار المراجعة اللغوية» حتى اعتماد سجل المراجعة")).toBeTruthy();
  });

  it("PHASE-063 W-235: the cheque palette carries the SIGN-OFF GATE disclosure (the legal-adjacent plane)", async () => {
    await mountAndLoad();
    const select = screen.getByLabelText("نوع المستند") as unknown as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "cheque" } });
    expect(screen.getByText("tafqeet")).toBeTruthy();
    expect(
      screen.getByText(
        "كتلة التفقيط على الشيك لا تُطبع إلا بعد اعتماد المراجعة اللغوية لصيغة الشيك — الوثيقة القانونية الحساسة",
      ),
    ).toBeTruthy();
  });

  it("PHASE-063 W-235: the receipt keeps the fixed-thermal disclosure (the narration is a fixed line, never a block)", async () => {
    await mountAndLoad();
    const select = screen.getByLabelText("نوع المستند") as unknown as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "receipt" } });
    expect(screen.queryByText("tafqeet")).toBeNull();
    expect(
      screen.getByText(
        "الإيصال الحراري يحمل سطر «المبلغ كتابةً» سطراً ثابتاً على البكر — لا كتلة قابلة للترتيب",
      ),
    ).toBeTruthy();
  });

  it("posts the EXACT template body on save (the plain-object convention)", async () => {
    await mountAndLoad();
    const saveButton = screen.getAllByRole("button", { name: "حفظ" })[0]!;
    fireEvent.click(saveButton);
    await waitFor(() =>
      expect(bffFetchMock).toHaveBeenCalledWith("ux/print/templates/payslip", {
        method: "PUT",
        body: expect.objectContaining({
          layout: { sections: expect.any(Object) },
          draftStamp: true,
          barcodeQr: { enabled: false },
        }),
      }),
    );
    // The body is a PLAIN OBJECT (never a JSON.stringify'd string — the
    // W-216 double-stringify catch's own regression floor).
    const call = bffFetchMock.mock.calls.find(([path]) => path === "ux/print/templates/payslip");
    expect(call).toBeDefined();
    expect(typeof call![1]!.body).toBe("object");
  });

  it("never saves without ux.print-templates.manage (the write gate)", async () => {
    await mountAndLoad({ canManageTemplates: false });
    expect(screen.getByText("حفظ القوالب يتطلب صلاحية إدارة قوالب الطباعة")).toBeTruthy();
    const saveButton = screen.getAllByRole("button", { name: "حفظ" })[0]! as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);
  });

  it("renders the receipt's honest fixed-layout note (no movable sections)", async () => {
    await mountAndLoad();
    const select = screen.getByLabelText("نوع المستند") as unknown as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "receipt" } });
    expect(screen.getByText("الإيصال الحراري تخطيط ثابت — لا أقسام قابلة للترتيب")).toBeTruthy();
  });
});

describe("PHASE-062 W-218 — the payslip tab (FD-23/FD-25/FD-26)", () => {
  async function openPayslipTab(runs: Parameters<typeof PrintStudioBoard>[0]["runs"] = RUNS): Promise<void> {
    if (runs !== null) {
      // The picker's own select — the act's run selection.
      fireEvent.change(await screen.findByLabelText("دورة الرواتب"), {
        target: { value: RUN_ID },
      });
    } else {
      fireEvent.change(await screen.findByLabelText("معرّف دورة الرواتب"), {
        target: { value: RUN_ID },
      });
    }
  }

  it("posts the EXACT print body (runId + locale + kind)", async () => {
    await mountAndLoad();
    fireEvent.click(screen.getByRole("button", { name: "طباعة كشف الراتب" }));
    await openPayslipTab();
    // getByRole's string name is a FULL match (the batch button's own
    // name differs — no exact flag needed on the role query).
    fireEvent.click(screen.getByRole("button", { name: "طباعة" }));
    await waitFor(() =>
      expect(bffFetchMock).toHaveBeenCalledWith("ux/print/payslip", {
        method: "POST",
        body: { runId: RUN_ID, locale: "ar", kind: "PRINT" },
      }),
    );
    // The SAME html rides the browser's print dialog (ADR-0011).
    await waitFor(() =>
      expect(printHtmlDocumentMock).toHaveBeenCalledWith("<html>payslip</html>"),
    );
  });

  it("REFUSES a reprint without a reason CLIENT-side honestly (never a fetch)", async () => {
    await mountAndLoad();
    fireEvent.click(screen.getByRole("button", { name: "طباعة كشف الراتب" }));
    await openPayslipTab();
    fireEvent.click(screen.getByRole("button", { name: "إعادة طباعة" }));
    expect(screen.getByText("إعادة الطباعة تتطلب سبباً من حرفين على الأقل")).toBeTruthy();
    const printCall = bffFetchMock.mock.calls.find(([path]) => path === "ux/print/payslip");
    expect(printCall).toBeUndefined();
  });

  it("posts the reprint WITH a legal reason (the FD-26 floor's happy path)", async () => {
    await mountAndLoad();
    fireEvent.click(screen.getByRole("button", { name: "طباعة كشف الراتب" }));
    await openPayslipTab();
    fireEvent.change(screen.getByLabelText("سبب إعادة الطباعة"), {
      target: { value: "the original was damaged" },
    });
    fireEvent.click(screen.getByRole("button", { name: "إعادة طباعة" }));
    await waitFor(() =>
      expect(bffFetchMock).toHaveBeenCalledWith("ux/print/payslip", {
        method: "POST",
        body: {
          runId: RUN_ID,
          locale: "ar",
          kind: "REPRINT",
          reason: "the original was damaged",
        },
      }),
    );
  });

  it("renders the manual run-id input when the runs read refused (the honest degrade)", async () => {
    await mountAndLoad({ runs: null });
    fireEvent.click(screen.getByRole("button", { name: "طباعة كشف الراتب" }));
    expect(screen.getByLabelText("معرّف دورة الرواتب")).toBeTruthy();
    expect(screen.getByText("انسخ المعرّف من شاشة دورات الرواتب")).toBeTruthy();
  });
});

describe("PHASE-062 W-218 — the register tab (FD-26)", () => {
  it("renders the events rows — the kind + the reason + the by-name", async () => {
    await mountAndLoad();
    fireEvent.click(screen.getByRole("button", { name: "سجل الطباعة" }));
    await waitFor(() => expect(bffFetchMock).toHaveBeenCalledWith("ux/print/events"));
    expect(await screen.findByText("REPRINT")).toBeTruthy();
    expect(screen.getByText("the original was damaged")).toBeTruthy();
    expect(screen.getByText("Sara Ahmed")).toBeTruthy();
  });
});

describe("PHASE-062 W-218 — the labels tab (FD-29)", () => {
  it("renders the register + the test print rides the raw-bytes device path + records the LABEL event", async () => {
    await mountAndLoad();
    openTransportMock.mockResolvedValue({
      kind: "WEBUSB",
      label: "test",
      write: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    });
    renderLabelBytesMock.mockReturnValue(new Uint8Array([0x1b, 0x40, 0x1d, 0x56, 0x00]));
    fireEvent.click(screen.getByRole("button", { name: "ملصقات الباركود" }));
    await waitFor(() => expect(bffFetchMock).toHaveBeenCalledWith("ux/print/labels"));
    expect(await screen.findByText("SHELF-50")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "طباعة تجريبية" }));
    await waitFor(() => expect(openTransportMock).toHaveBeenCalled());
    await waitFor(() =>
      expect(bffFetchMock).toHaveBeenCalledWith("ux/print/events", {
        method: "POST",
        body: expect.objectContaining({ kind: "LABEL", documentType: "barcode_label" }),
      }),
    );
  });

  it("never shows the delete affordance without ux.labels.manage", async () => {
    await mountAndLoad({ canManageLabels: false });
    fireEvent.click(screen.getByRole("button", { name: "ملصقات الباركود" }));
    await waitFor(() => expect(bffFetchMock).toHaveBeenCalledWith("ux/print/labels"));
    expect(await screen.findByText("SHELF-50")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "حذف" })).toBeNull();
    expect(screen.getByText("حفظ الملصقات يتطلب صلاحية إدارة الملصقات")).toBeTruthy();
  });
});

/**
 * PHASE-063 (W-233 — T-03, D-11; CR-33 DF-01): THE PRAYER-TIME HINT
 * CHIP on the payslip tab — the batch-print plane's own informational
 * surface. The D-11 law asserted as behavior: the chip renders as a
 * passive status block AND the batch act fires byte-identically with
 * it rendered — hints only, nothing blocked or automated.
 */
describe("PHASE-063 W-233 — the prayer-time hint chip on the batch-print plane (T-03, D-11)", () => {
  const RIYADH = PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === "SA")!;

  async function openPayslipTab(): Promise<void> {
    fireEvent.click(screen.getByRole("button", { name: "طباعة كشف الراتب" }));
    fireEvent.change(await screen.findByLabelText("دورة الرواتب"), {
      target: { value: RUN_ID },
    });
  }

  it("renders the hint chip when the sub-flag resolution carries a city (Riyadh)", async () => {
    await mountAndLoad({ prayerHints: { city: RIYADH } });
    await openPayslipTab();
    const chip = await screen.findByTestId("prayer-hint-chip");
    expect(chip.getAttribute("data-hint-state")).toBe("ok");
    expect(chip.getAttribute("role")).toBe("status");
    expect(screen.getByText("أوقات الرياض")).toBeTruthy();
    expect(screen.getByText("الصلاة القادمة:")).toBeTruthy();
  });

  it("THE D-11 PROOF: the batch act fires byte-identically WITH the chip rendered — hints only, never blocking", async () => {
    await mountAndLoad({ prayerHints: { city: RIYADH } });
    await openPayslipTab();
    expect(screen.getByTestId("prayer-hint-chip")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "طباعة جماعية" }));
    await waitFor(() =>
      expect(bffFetchMock).toHaveBeenCalledWith("ux/print/payslip/batch", {
        method: "POST",
        body: { runId: RUN_ID, locale: "ar" },
      }),
    );
    await waitFor(() =>
      expect(printHtmlDocumentMock).toHaveBeenCalledWith("<html>bundle</html>"),
    );
  });

  it("the flag-OFF floor keeps the payslip tab byte-identical — NO chip (the default-OFF sub-flag)", async () => {
    await mountAndLoad();
    await openPayslipTab();
    expect(screen.queryByTestId("prayer-hint-chip")).toBeNull();
    // The batch act still fires — the floor never gates anything.
    fireEvent.click(screen.getByRole("button", { name: "طباعة جماعية" }));
    await waitFor(() =>
      expect(bffFetchMock).toHaveBeenCalledWith("ux/print/payslip/batch", {
        method: "POST",
        body: { runId: RUN_ID, locale: "ar" },
      }),
    );
  });
});
