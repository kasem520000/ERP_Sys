"use client";

/**
 * PHASE-054 (W-79 — T-15, D-16) THE SAF-T-STYLE AUDIT-FILE EXPORT
 * WIZARD over the tax/audit-file/exports route (the 0152-seeded
 * tax.audit_file.export key): the window step (from/to) + the export
 * act + the result card (the file face: the schema version · the
 * signed URL · the sha256 digest · the byte size · the expiry) + the
 * download link. The intro sentence states the honesty: a
 * SAF-T-STYLE map per the documented schema, never a
 * national-conformance claim (the GATE discipline).
 *
 * THE DATA-SLOT SHAPE: the wizard is a pure act surface (no initial
 * server read — the export runs on demand); the result's figures
 * render the engine's own values VERBATIM — zero client-side
 * recomputation.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, DatePicker, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { SaftExportResultRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedTaxError } from "../lib/messages";
import { Card } from "./card";
import { DefList } from "./def-list";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";

export function TaxAuditFileWizard({
  locale,
  canExport,
}: {
  locale: Locale;
  canExport: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SaftExportResultRow | null>(null);

  // The window step (defaults to the current calendar year).
  const currentYear = new Date().getFullYear();
  const [fromDate, setFromDate] = useState(`${currentYear}-01-01`);
  const [toDate, setToDate] = useState(`${currentYear}-12-31`);

  const exportReady = fromDate.trim() !== "" && toDate.trim() !== "";

  async function runExport(): Promise<void> {
    setError(null);
    setNotice(null);
    if (!exportReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy(true);
    const exported = await bffFetch<SaftExportResultRow>("tax/audit-file/exports", {
      method: "POST",
      body: { fromDate: fromDate.trim(), toDate: toDate.trim() },
    });
    setBusy(false);
    if (!exported.ok) {
      setError(localizedTaxError(d, exported.error, exported.retryAfterSeconds));
      return;
    }
    setResult(exported.data);
    setNotice(d.taxAuditFileExportedToast);
    toast({ tone: "success", title: d.taxAuditFileExportedToast });
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}

      <Card title={d.taxAuditFileTitle}>
        <div className="flex flex-col gap-3">
          <InfoNotice>{d.taxAuditFileIntro}</InfoNotice>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <DatePicker
              locale={locale}
              label={d.accountingFromDate}
              value={fromDate}
              onSelect={setFromDate}
              required
            />
            <DatePicker
              locale={locale}
              label={d.accountingToDate}
              value={toDate}
              onSelect={setToDate}
              required
            />
            {canExport ? (
              <Button
                variant="primary"
                loading={busy}
                disabled={!exportReady}
                onClick={() => void runExport()}
                className="self-end"
              >
                {d.taxAuditFileExport}
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      {result !== null ? (
        <Card title={d.taxAuditFileResultTitle}>
          <div className="flex flex-col gap-3">
            <DefList
              items={[
                {
                  term: d.taxAuditFileSchemaVersion,
                  children: (
                    <span className="font-mono text-sm" dir="ltr">
                      {result.schemaVersion}
                    </span>
                  ),
                },
                {
                  term: d.taxAuditFileSha256,
                  children: (
                    <span className="font-mono text-xs break-all" dir="ltr">
                      {result.sha256}
                    </span>
                  ),
                },
                {
                  term: d.taxAuditFileBytes,
                  children: (
                    <span className="font-mono tabular-nums" dir="ltr">
                      {result.bytes}
                    </span>
                  ),
                },
                {
                  term: d.taxAuditFileExpiresIn,
                  children: (
                    <span className="font-mono tabular-nums" dir="ltr">
                      {result.expiresInSeconds}
                    </span>
                  ),
                },
              ]}
            />
            <a
              href={result.url}
              target="_blank"
              rel="noopener noreferrer"
              className="self-start text-sm font-medium underline"
              dir="ltr"
            >
              {d.taxAuditFileDownload}
            </a>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
