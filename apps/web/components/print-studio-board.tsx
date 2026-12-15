"use client";

/**
 * PHASE-062 (W-218 — T-10, D-09): THE PRINT STUDIO CONSOLE — the
 * document-design plane's settings surface (CR-32 — FD-21…FD-29):
 *
 * 1. THE DESIGNER TAB (FD-21/FD-22/FD-24/FD-28): the five doc types'
 * template editor — the layout's section order/visibility (the movable
 * sections per doc type, the doc header pinned first by the template's
 * own law), the watermark config (text/opacity/diagonal — the
 * legibility band the service floor enforces), the DRAFT stamp toggle,
 * the barcode/QR block toggle.
 * 2. THE PAYSLIP TAB (FD-23/FD-25/FD-26/FD-27): the run picker + the
 * locale — the PRINT act (the same HTML the server renders, through the
 * browser's print dialog — ADR-0011), the REPRINT act (the reason
 * REQUIRED — the register's own letter), the BATCH act (the run's every
 * employee in ONE print dialog), and the PDF export (the engine's own
 * render over the same template). PHASE-063 (W-233 — T-03, D-11): the
 * payslip tab carries the flag-gated prayer-time HINT chip (the
 * batch-print plane's own informational surface — hints only: the
 * chip never gates, blocks, or automates any act on this console).
 * 3. THE REGISTER TAB (FD-26): the print_events history — the
 * append-only register the console reads (never edits).
 * 4. THE LABELS TAB (FD-29): the barcode label templates' register +
 * the editor + the TEST PRINT through the W-202 raw-bytes device path
 * (the browser's own device-picker gesture) — the REAL EAN-13/CODE128
 * blocks via GS k (the honest QR boundary carried verbatim).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Input, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  PayrollRunListRow,
  PrintDesignerTemplateRow,
  PrintEventRow,
  PrintLabelTemplateRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { printHtmlDocument } from "../lib/print-frame";
import type { PrayerReferenceCity } from "../lib/prayer-times";
import { PrayerHintChip } from "./prayer-hint-chip";
import {
  renderLabelBytes,
  type LabelDataRow,
} from "../lib/hardware/escpos-builders";
import { openTransport } from "../lib/hardware/hardware-service";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

/** The movable sections per doc type — the console's display map of the
 * API's own print-studio-registry (pinned here: the section keys are
 * the template contracts' own keys; an unknown key refuses at the
 * service floor, so the two lists cannot drift silently).
 * PHASE-063 (W-235 — T-05, DF-03): the TAFQEET block joins every MONEY
 * doc type's palette (the api registry's own lists mirrored — invoice ·
 * cheque · statement · payslip); the receipt keeps the W-200 fixed
 * thermal law (no movable sections — the narration is the payload's
 * own fixed line). */
const DOC_TYPE_SECTIONS: Readonly<Record<string, readonly string[]>> = {
  invoice: ["parties", "lines", "totals", "tafqeet", "qr", "legal"],
  receipt: [],
  cheque: ["parties", "lines", "totals", "tafqeet", "legal"],
  statement: ["parties", "lines", "totals", "tafqeet", "qr", "legal"],
  payslip: ["employee", "components", "totals", "tafqeet", "contributions", "qr", "legal"],
};

/** The designer's five doc types (the API registry's own keys). */
type PrintDocType = "invoice" | "receipt" | "cheque" | "statement" | "payslip";

const LABEL_PAPERS = ["LABEL_50x30", "LABEL_60x40", "LABEL_100x50", "CUSTOM"] as const;
const LABEL_KINDS = ["CODE128", "EAN13", "QR"] as const;

type Tab = "designer" | "payslip" | "events" | "labels";

interface SectionState {
  visible: boolean;
  order: number;
}

interface TemplateDraft {
  sections: Record<string, SectionState>;
  watermarkText: string;
  watermarkOpacity: string;
  watermarkDiagonal: boolean;
  draftStamp: boolean;
  barcodeEnabled: boolean;
}

function draftFromRow(row: PrintDesignerTemplateRow | undefined, docType: string): TemplateDraft {
  const defaults = DOC_TYPE_SECTIONS[docType] ?? [];
  const layout = row?.layout as { sections?: Record<string, { visible: boolean; order: number }> } | null;
  const sections: Record<string, SectionState> = {};
  defaults.forEach((key, index) => {
    const stored = layout?.sections?.[key];
    sections[key] = { visible: stored?.visible ?? true, order: stored?.order ?? index + 1 };
  });
  const watermark = row?.watermark as { text?: unknown; opacity?: unknown; diagonal?: unknown } | null;
  return {
    sections,
    watermarkText: typeof watermark?.text === "string" ? watermark.text : "",
    watermarkOpacity: typeof watermark?.opacity === "number" ? String(watermark.opacity) : "0.12",
    watermarkDiagonal: watermark?.diagonal !== false,
    draftStamp: row?.draftStamp ?? false,
    barcodeEnabled: (row?.barcodeQr as { enabled?: unknown } | null)?.enabled === true,
  };
}

export function PrintStudioBoard({
  locale,
  canManageTemplates,
  canManageLabels,
  runs,
  prayerHints,
}: {
  locale: Locale;
  /** ux.print-templates.manage — the designer's write gate. */
  canManageTemplates: boolean;
  /** ux.labels.manage — the label designer's write gate. */
  canManageLabels: boolean;
  /** The server-fetched payroll runs (the payslip tab's picker); null =
   * the runs read refused — the honest manual-id fallback renders. */
  runs: readonly PayrollRunListRow[] | null;
  /** PHASE-063 (W-233 — T-03, D-11): the flag-gated prayer-hints
   * plane payload (the page's resolvePrayerHintsSurface read — null
   * keeps this console byte-identical to its pre-W-233 form: the
   * default-OFF floor). HINTS ONLY: the chip on the payslip tab
   * never gates, blocks, or automates the batch print or any act on
   * this console. */
  prayerHints?: { city: PrayerReferenceCity } | null;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("designer");
  const [error, setError] = useState<string | null>(null);

  // -- the designer state --------------------------------------------------
  const [templates, setTemplates] = useState<readonly PrintDesignerTemplateRow[]>([]);
  const [docType, setDocType] = useState<PrintDocType>("payslip");
  const [draft, setDraft] = useState<TemplateDraft>(() => draftFromRow(undefined, "payslip"));
  const [saving, setSaving] = useState(false);

  // -- the payslip state ---------------------------------------------------
  const [runId, setRunId] = useState("");
  const [printLocale, setPrintLocale] = useState<"ar" | "en">(locale === "en" ? "en" : "ar");
  const [reprintReason, setReprintReason] = useState("");
  const [acting, setActing] = useState(false);

  // -- the register state --------------------------------------------------
  const [events, setEvents] = useState<readonly PrintEventRow[] | null>(null);

  // -- the labels state ----------------------------------------------------
  const [labels, setLabels] = useState<readonly PrintLabelTemplateRow[]>([]);
  const [labelForm, setLabelForm] = useState({
    code: "",
    name: "",
    paper: "LABEL_50x30" as (typeof LABEL_PAPERS)[number],
    barcodeKind: "CODE128" as (typeof LABEL_KINDS)[number],
    widthMm: "50",
    heightMm: "30",
    barcode: "5901234123457",
    sampleLine: "ITEM-001",
  });
  const [labelBusy, setLabelBusy] = useState(false);

  const loadTemplates = useCallback(async () => {
    const result = await bffFetch<readonly PrintDesignerTemplateRow[]>("ux/print/templates");
    if (result.ok) {
      setTemplates(result.data);
    }
  }, []);

  const loadEvents = useCallback(async () => {
    const result = await bffFetch<readonly PrintEventRow[]>("ux/print/events");
    setEvents(result.ok ? result.data : []);
  }, []);

  const loadLabels = useCallback(async () => {
    const result = await bffFetch<readonly PrintLabelTemplateRow[]>("ux/print/labels");
    if (result.ok) {
      setLabels(result.data);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    if (tab === "events" && events === null) {
      void loadEvents();
    }
    if (tab === "labels" && labels.length === 0) {
      void loadLabels();
    }
  }, [tab, events, labels.length, loadEvents, loadLabels]);

  const currentRow = useMemo(
    () => templates.find((row) => row.docType === docType),
    [templates, docType],
  );

  useEffect(() => {
    setDraft(draftFromRow(currentRow, docType));
  }, [currentRow, docType]);

  async function saveTemplate(): Promise<void> {
    setSaving(true);
    setError(null);
    const layoutSections: Record<string, { visible: boolean; order: number }> = {};
    for (const [key, state] of Object.entries(draft.sections)) {
      layoutSections[key] = { visible: state.visible, order: state.order };
    }
    const opacity = Number(draft.watermarkOpacity);
    const result = await bffFetch<PrintDesignerTemplateRow>(`ux/print/templates/${docType}`, {
      method: "PUT",
      body: {
        layout: { sections: layoutSections },
        watermark: {
          ...(draft.watermarkText.trim() === "" ? {} : { text: draft.watermarkText.trim() }),
          ...(Number.isFinite(opacity) ? { opacity } : {}),
          diagonal: draft.watermarkDiagonal,
        },
        draftStamp: draft.draftStamp,
        barcodeQr: { enabled: draft.barcodeEnabled },
      },
    });
    setSaving(false);
    if (result.ok) {
      toast({ tone: "success", title: d.printNoticeTemplateSaved });
      await loadTemplates();
    } else {
      setError(d.printSaveFailed);
    }
  }

  async function printPayslip(kind: "PRINT" | "REPRINT"): Promise<void> {
    if (runId.trim() === "" || acting) {
      return;
    }
    if (kind === "REPRINT" && reprintReason.trim().length < 2) {
      setError(d.printReprintNeedsReason);
      return;
    }
    setActing(true);
    setError(null);
    const result = await bffFetch<{ html: string; employeeCode: string }>("ux/print/payslip", {
      method: "POST",
      body: {
        runId: runId.trim(),
        locale: printLocale,
        kind,
        ...(kind === "REPRINT" ? { reason: reprintReason.trim() } : {}),
      },
    });
    setActing(false);
    if (result.ok) {
      printHtmlDocument(result.data.html);
      toast({ tone: "success", title: d.printNoticeActRecorded });
      await loadEvents();
    } else {
      setError(d.printActFailed);
    }
  }

  async function batchPayslip(): Promise<void> {
    if (runId.trim() === "" || acting) {
      return;
    }
    setActing(true);
    setError(null);
    const result = await bffFetch<{ html: string; count: number }>("ux/print/payslip/batch", {
      method: "POST",
      body: { runId: runId.trim(), locale: printLocale },
    });
    setActing(false);
    if (result.ok) {
      printHtmlDocument(result.data.html);
      toast({ tone: "success", title: d.printNoticeBatchQueued.replace("{count}", String(result.data.count)) });
      await loadEvents();
    } else {
      setError(d.printActFailed);
    }
  }

  async function exportPdf(): Promise<void> {
    if (runId.trim() === "" || acting) {
      return;
    }
    setActing(true);
    setError(null);
    const response = await fetch(`/api/bff/ux/print/payslip/pdf`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ runId: runId.trim(), locale: printLocale }),
    });
    setActing(false);
    if (!response.ok) {
      setError(d.printActFailed);
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "payslip.pdf";
    anchor.click();
    URL.revokeObjectURL(url);
    toast({ tone: "success", title: d.printNoticePdfExported });
    await loadEvents();
  }

  async function saveLabel(): Promise<void> {
    if (labelForm.code.trim() === "" || labelForm.name.trim() === "") {
      setError(d.printLabelNeedsCodeAndName);
      return;
    }
    setLabelBusy(true);
    setError(null);
    const result = await bffFetch<PrintLabelTemplateRow>("ux/print/labels", {
      method: "PUT",
      body: {
        code: labelForm.code.trim(),
        name: labelForm.name.trim(),
        paper: labelForm.paper,
        barcodeKind: labelForm.barcodeKind,
        ...(labelForm.paper === "CUSTOM"
          ? { widthMm: labelForm.widthMm, heightMm: labelForm.heightMm }
          : {}),
        fields: { code: true, name: true },
      },
    });
    setLabelBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: d.printNoticeLabelSaved });
      await loadLabels();
    } else {
      setError(d.printSaveFailed);
    }
  }

  async function deleteLabel(id: string): Promise<void> {
    const result = await bffFetch(`ux/print/labels/${id}`, { method: "DELETE" });
    if (result.ok) {
      toast({ tone: "success", title: d.printNoticeLabelDeleted });
      await loadLabels();
    } else {
      setError(d.printSaveFailed);
    }
  }

  /** THE TEST PRINT (FD-29): the template + a specimen row through the
   * W-202 raw-bytes device path — the browser's own device-picker
   * gesture (openTransport prompts), the bytes written, the typed ack
   * surfaced; the LABEL event recorded on the register. */
  async function testPrintLabel(row: PrintLabelTemplateRow): Promise<void> {
    setLabelBusy(true);
    setError(null);
    try {
      const spec = {
        barcodeKind: row.barcodeKind as "CODE128" | "EAN13" | "QR",
        widthMm: Number(row.widthMm),
      };
      const specimen: LabelDataRow = {
        barcode: labelForm.barcode,
        lines: [labelForm.sampleLine, row.name],
      };
      const bytes = renderLabelBytes(spec, [specimen], { locale: printLocale });
      const transport = await openTransport({ deviceKind: "LABEL", connection: "WEBUSB" });
      try {
        await transport.write(bytes);
      } finally {
        await transport.close().catch(() => undefined);
      }
      await bffFetch("ux/print/events", {
        method: "POST",
        body: {
          kind: "LABEL",
          documentType: "barcode_label",
          reason: null,
          pages: null,
          metadata: { labelCode: row.code, bytes: bytes.length },
        },
      });
      toast({ tone: "success", title: d.printNoticeLabelPrinted });
      await loadEvents();
    } catch (cause) {
      setError(`${d.printLabelDeviceFailed}: ${String(cause)}`);
    } finally {
      setLabelBusy(false);
    }
  }

  const docTypeOptions: ReadonlyArray<{ value: PrintDocType; label: string }> = [
    { value: "invoice", label: d.printDocTypeInvoice },
    { value: "receipt", label: d.printDocTypeReceipt },
    { value: "cheque", label: d.printDocTypeCheque },
    { value: "statement", label: d.printDocTypeStatement },
    { value: "payslip", label: d.printDocTypePayslip },
  ];

  const sectionKeys = DOC_TYPE_SECTIONS[docType] ?? [];

  return (
    <section aria-labelledby="print-studio-title" className="flex flex-col gap-4">
      <div>
        <h2 id="print-studio-title" className="text-lg font-semibold text-gray-900">
          {d.printStudioTitle}
        </h2>
        <p className="text-sm text-gray-600">{d.printStudioSubtitle}</p>
      </div>
      <div role="tablist" aria-label={d.printStudioTitle} className="flex flex-wrap gap-2">
        {([
          ["designer", d.printTabDesigner],
          ["payslip", d.printTabPayslip],
          ["events", d.printTabEvents],
          ["labels", d.printTabLabels],
        ] as const).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? "primary" : "secondary"}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      {tab === "designer" ? (
        <Card className="flex flex-col gap-4 p-4">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm text-gray-700">
              {d.printDocTypeLabel}
              <select
                className="rounded-md border border-gray-300 bg-white px-2 py-1.5"
                value={docType}
                onChange={(event) => setDocType(event.target.value as PrintDocType)}
              >
                {docTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {currentRow !== undefined ? (
              <p className="self-end text-xs text-gray-500">
                {d.printTemplateVersionNote.replace("{version}", String(currentRow.version))}
              </p>
            ) : null}
          </div>

          {sectionKeys.length > 0 ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium text-gray-700">{d.printSectionsLabel}</legend>
              {sectionKeys.map((key) => (
                <div key={key} className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={draft.sections[key]?.visible ?? true}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          sections: {
                            ...draft.sections,
                            [key]: {
                              ...(draft.sections[key] ?? { visible: true, order: 1 }),
                              visible: event.target.checked,
                            },
                          },
                        })
                      }
                    />
                    {key}
                  </label>
                  <label className="ml-auto flex items-center gap-1 text-xs text-gray-500">
                    {d.printSectionOrder}
                    <input
                      type="number"
                      min={1}
                      max={99}
                      className="w-16 rounded-md border border-gray-300 px-2 py-1"
                      value={draft.sections[key]?.order ?? 1}
                      onChange={(event) => {
                        const order = Number(event.target.value);
                        setDraft({
                          ...draft,
                          sections: {
                            ...draft.sections,
                            [key]: {
                              ...(draft.sections[key] ?? { visible: true, order: 1 }),
                              order: Number.isFinite(order) ? order : 1,
                            },
                          },
                        });
                      }}
                    />
                  </label>
                </div>
              ))}
              <p className="text-xs text-gray-500">{d.printSectionsHint}</p>
            </fieldset>
          ) : (
            <p className="text-xs text-gray-500">{d.printReceiptFixedLayout}</p>
          )}

          {/* PHASE-063 (W-235 — T-05, DF-03): THE TAFQEET BLOCK'S OWN
              DISCLOSURES — the block palette's notes: what the block
              renders (the flag-gated narration), the cheque's sign-off
              gate (the legal-adjacent plane prints no narration while
              the W-234 review record is PENDING), the receipt's
              fixed-thermal law, and the honest pending-review notice
              that rides every narration until the record flips. */}
          <div className="flex flex-col gap-1">
            {docType !== "receipt" ? (
              <p className="text-xs text-gray-500">{d.printTafqeetBlockHint}</p>
            ) : (
              <p className="text-xs text-gray-500">{d.printTafqeetReceiptNote}</p>
            )}
            {docType === "cheque" ? (
              <p className="text-xs text-gray-500">{d.printTafqeetChequeGate}</p>
            ) : null}
            <p className="text-xs text-gray-500">{d.printTafqeetPendingNote}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label={d.printWatermarkText}
              value={draft.watermarkText}
              onValueChange={(value) => setDraft({ ...draft, watermarkText: value })}
              placeholder={d.printWatermarkPlaceholder}
              hint={d.printWatermarkHint}
            />
            <Input
              label={d.printWatermarkOpacity}
              value={draft.watermarkOpacity}
              onValueChange={(value) => setDraft({ ...draft, watermarkOpacity: value })}
              placeholder="0.12"
            />
          </div>
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={draft.watermarkDiagonal}
                onChange={(event) => setDraft({ ...draft, watermarkDiagonal: event.target.checked })}
              />
              {d.printWatermarkDiagonal}
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={draft.draftStamp}
                onChange={(event) => setDraft({ ...draft, draftStamp: event.target.checked })}
              />
              {d.printDraftStamp}
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={draft.barcodeEnabled}
                onChange={(event) => setDraft({ ...draft, barcodeEnabled: event.target.checked })}
              />
              {d.printBarcodeToggle}
            </label>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="primary"
              size="sm"
              disabled={!canManageTemplates}
              loading={saving}
              onClick={() => void saveTemplate()}
            >
              {saving ? d.printSaving : d.printSave}
            </Button>
            {!canManageTemplates ? (
              <span className="text-xs text-gray-500">{d.printNeedsManageKey}</span>
            ) : null}
          </div>
        </Card>
      ) : null}

      {tab === "payslip" ? (
        <Card className="flex flex-col gap-4 p-4">
          <div className="grid gap-4 md:grid-cols-2">
            {runs !== null && runs.length > 0 ? (
              <label className="flex flex-col gap-1 text-sm text-gray-700">
                {d.printRunPicker}
                <select
                  className="rounded-md border border-gray-300 bg-white px-2 py-1.5"
                  value={runId}
                  onChange={(event) => setRunId(event.target.value)}
                >
                  <option value="">{d.printRunPickerEmpty}</option>
                  {runs.map((run) => (
                    <option key={run.id} value={run.id}>
                      {run.runNo ?? run.id.slice(0, 8)} — {run.status}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <Input
                label={d.printRunIdLabel}
                value={runId}
                onValueChange={setRunId}
                hint={runs === null ? d.printRunIdManualHint : undefined}
              />
            )}
            <label className="flex flex-col gap-1 text-sm text-gray-700">
              {d.printLocaleLabel}
              <select
                className="rounded-md border border-gray-300 bg-white px-2 py-1.5"
                value={printLocale}
                onChange={(event) => setPrintLocale(event.target.value as "ar" | "en")}
              >
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </select>
            </label>
          </div>
          <Input
            label={d.printReprintReason}
            value={reprintReason}
            onValueChange={setReprintReason}
            hint={d.printReprintReasonHint}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="sm" loading={acting} onClick={() => void printPayslip("PRINT")}>
              {d.printActPrint}
            </Button>
            <Button variant="secondary" size="sm" disabled={acting} onClick={() => void printPayslip("REPRINT")}>
              {d.printActReprint}
            </Button>
            <Button variant="secondary" size="sm" disabled={acting} onClick={() => void batchPayslip()}>
              {d.printActBatch}
            </Button>
            <Button variant="secondary" size="sm" disabled={acting} onClick={() => void exportPdf()}>
              {d.printActPdf}
            </Button>
          </div>
          {prayerHints != null && (
            <div>
              <PrayerHintChip locale={locale} city={prayerHints.city} />
            </div>
          )}
          <p className="text-xs text-gray-500">{d.printPayslipLaw}</p>
        </Card>
      ) : null}

      {tab === "events" ? (
        <Card className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-700">{d.printRegisterTitle}</h3>
            <Button variant="secondary" size="sm" onClick={() => void loadEvents()}>
              {d.printRegisterRefresh}
            </Button>
          </div>
          {events === null ? (
            <p className="text-sm text-gray-500">{d.printRegisterLoading}</p>
          ) : events.length === 0 ? (
            <p className="text-sm text-gray-500">{d.printRegisterEmpty}</p>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-start text-xs text-gray-500">
                    <th className="p-2 text-start">{d.printRegisterKind}</th>
                    <th className="p-2 text-start">{d.printRegisterDocument}</th>
                    <th className="p-2 text-start">{d.printRegisterBy}</th>
                    <th className="p-2 text-start">{d.printRegisterReason}</th>
                    <th className="p-2 text-start">{d.printRegisterAt}</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id} className="border-t border-gray-100">
                      <td className="p-2">
                        <Badge tone="neutral">{event.kind}</Badge>
                      </td>
                      <td className="p-2">
                        {event.documentType}
                        {event.pages !== null ? (
                          <span className="text-xs text-gray-500"> · {event.pages}p</span>
                        ) : null}
                      </td>
                      <td className="p-2">{event.printedByName ?? event.printedByEmail ?? "—"}</td>
                      <td className="p-2">{event.reason ?? "—"}</td>
                      <td className="p-2 text-xs text-gray-500">{event.createdAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {tab === "labels" ? (
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4 p-4">
            <h3 className="text-sm font-medium text-gray-700">{d.printLabelEditorTitle}</h3>
            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label={d.printLabelCode}
                value={labelForm.code}
                onValueChange={(value) => setLabelForm({ ...labelForm, code: value })}
              />
              <Input
                label={d.printLabelName}
                value={labelForm.name}
                onValueChange={(value) => setLabelForm({ ...labelForm, name: value })}
              />
              <label className="flex flex-col gap-1 text-sm text-gray-700">
                {d.printLabelPaper}
                <select
                  className="rounded-md border border-gray-300 bg-white px-2 py-1.5"
                  value={labelForm.paper}
                  onChange={(event) =>
                    setLabelForm({
                      ...labelForm,
                      paper: event.target.value as (typeof LABEL_PAPERS)[number],
                    })
                  }
                >
                  {LABEL_PAPERS.map((paper) => (
                    <option key={paper} value={paper}>
                      {paper}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm text-gray-700">
                {d.printLabelKind}
                <select
                  className="rounded-md border border-gray-300 bg-white px-2 py-1.5"
                  value={labelForm.barcodeKind}
                  onChange={(event) =>
                    setLabelForm({
                      ...labelForm,
                      barcodeKind: event.target.value as (typeof LABEL_KINDS)[number],
                    })
                  }
                >
                  {LABEL_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind}
                    </option>
                  ))}
                </select>
              </label>
              {labelForm.paper === "CUSTOM" ? (
                <>
                  <Input
                    label={d.printLabelWidth}
                    value={labelForm.widthMm}
                    onValueChange={(value) => setLabelForm({ ...labelForm, widthMm: value })}
                  />
                  <Input
                    label={d.printLabelHeight}
                    value={labelForm.heightMm}
                    onValueChange={(value) => setLabelForm({ ...labelForm, heightMm: value })}
                  />
                </>
              ) : null}
              <Input
                label={d.printLabelSpecimenBarcode}
                value={labelForm.barcode}
                onValueChange={(value) => setLabelForm({ ...labelForm, barcode: value })}
                hint={d.printLabelSpecimenHint}
              />
              <Input
                label={d.printLabelSpecimenLine}
                value={labelForm.sampleLine}
                onValueChange={(value) => setLabelForm({ ...labelForm, sampleLine: value })}
              />
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="primary"
                size="sm"
                disabled={!canManageLabels}
                loading={labelBusy}
                onClick={() => void saveLabel()}
              >
                {d.printSave}
              </Button>
              {!canManageLabels ? (
                <span className="text-xs text-gray-500">{d.printLabelNeedsManageKey}</span>
              ) : null}
            </div>
          </Card>
          <Card className="flex flex-col gap-3 p-4">
            <h3 className="text-sm font-medium text-gray-700">{d.printLabelRegisterTitle}</h3>
            {labels.length === 0 ? (
              <p className="text-sm text-gray-500">{d.printLabelRegisterEmpty}</p>
            ) : (
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-gray-500">
                      <th className="p-2 text-start">{d.printLabelCode}</th>
                      <th className="p-2 text-start">{d.printLabelName}</th>
                      <th className="p-2 text-start">{d.printLabelPaper}</th>
                      <th className="p-2 text-start">{d.printLabelKind}</th>
                      <th className="p-2 text-start">{d.printLabelActs}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {labels.map((row) => (
                      <tr key={row.id} className="border-t border-gray-100">
                        <td className="p-2 font-mono" dir="ltr">
                          {row.code}
                        </td>
                        <td className="p-2">{row.name}</td>
                        <td className="p-2">
                          {row.paper} · {row.widthMm}×{row.heightMm}mm
                        </td>
                        <td className="p-2">{row.barcodeKind}</td>
                        <td className="flex items-center gap-2 p-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={labelBusy}
                            onClick={() => void testPrintLabel(row)}
                          >
                            {d.printLabelTest}
                          </Button>
                          {canManageLabels ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={labelBusy}
                              onClick={() => void deleteLabel(row.id)}
                            >
                              {d.printLabelDelete}
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </section>
  );
}
