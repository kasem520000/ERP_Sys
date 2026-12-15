"use client";

/**
 * PHASE-062 (W-215 — T-07) — the invoice card's lines table: the app-side
 * client bridge (the P5-T12 house rule — server pages reach the @erp/ui
 * barrel's interactive DataTable only through a client component) rendering
 * the invoice's own line draft read-only: line no · description · qty ·
 * unit price · net. The workspace stays the ONLY editing surface; the card
 * is the document's read face.
 *
 * PHASE-063 (W-243 — T-13, OA-01): the numeric cells (line no · qty · unit
 * price · net) render through the per-user numerals preference (the
 * 062-stored user_ui_preferences.numerals flag the page resolves; the
 * DEFAULT 'western' keeps an un-wired embed byte-identical to today).
 */
import { DataTable } from "@erp/ui";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { SalesInvoiceLineRow } from "../lib/api-types";
import { formatNumerals, type NumeralsPreference } from "../lib/numerals";
import { activeLocaleHeader } from "./table-header";

export function InvoiceLinesTable({
  locale,
  lines,
  numerals = "western",
}: {
  locale: Locale;
  lines: readonly SalesInvoiceLineRow[];
  /** PHASE-063 (W-243 — T-13, OA-01): the per-user numerals rendering
   * preference — the DOCUMENT's line cells (qty · unit price · net ·
   * the line ordinal) render ٠١٢٣٤٥٦٧٨٩ for an arabic-indic user. */
  numerals?: NumeralsPreference;
}): JSX.Element {
  const d = getDictionary(locale);
  return (
    <DataTable<SalesInvoiceLineRow>
      columns={[
        {
          id: "lineNo",
          header: activeLocaleHeader(d.entityCardLineNo),
          accessor: (row) => String(row.lineNo),
          render: (row) => formatNumerals(String(row.lineNo), numerals),
        },
        {
          id: "description",
          header: activeLocaleHeader(d.entityCardLineDescription),
          accessor: (row) => row.description ?? row.descriptionAr ?? "—",
        },
        {
          id: "qty",
          header: activeLocaleHeader(d.salesQty),
          accessor: (row) => row.qty,
          numeric: true,
          render: (row) => formatNumerals(row.qty, numerals),
        },
        {
          id: "unitPrice",
          header: activeLocaleHeader(d.salesUnitPrice),
          accessor: (row) => row.unitPrice,
          numeric: true,
          render: (row) => formatNumerals(row.unitPrice, numerals),
        },
        {
          id: "netAmount",
          header: activeLocaleHeader(d.salesTotalNet),
          accessor: (row) => row.netAmount,
          numeric: true,
          render: (row) => formatNumerals(row.netAmount, numerals),
        },
      ]}
      rows={[...lines]}
      rowKey={(row) => row.id}
      empty={{ title: d.salesEmpty }}
    />
  );
}
