"use client";

/**
 * PHASE-062 (W-215 — T-07) — the invoice card's lines table: the app-side
 * client bridge (the P5-T12 house rule — server pages reach the @erp/ui
 * barrel's interactive DataTable only through a client component) rendering
 * the invoice's own line draft read-only: line no · description · qty ·
 * unit price · net. The workspace stays the ONLY editing surface; the card
 * is the document's read face.
 */
import { DataTable } from "@erp/ui";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { SalesInvoiceLineRow } from "../lib/api-types";
import { activeLocaleHeader } from "./table-header";

export function InvoiceLinesTable({
  locale,
  lines,
}: {
  locale: Locale;
  lines: readonly SalesInvoiceLineRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  return (
    <DataTable<SalesInvoiceLineRow>
      columns={[
        { id: "lineNo", header: activeLocaleHeader(d.entityCardLineNo), accessor: (row) => String(row.lineNo) },
        {
          id: "description",
          header: activeLocaleHeader(d.entityCardLineDescription),
          accessor: (row) => row.description ?? row.descriptionAr ?? "—",
        },
        { id: "qty", header: activeLocaleHeader(d.salesQty), accessor: (row) => row.qty },
        { id: "unitPrice", header: activeLocaleHeader(d.salesUnitPrice), accessor: (row) => row.unitPrice },
        { id: "netAmount", header: activeLocaleHeader(d.salesTotalNet), accessor: (row) => row.netAmount },
      ]}
      rows={[...lines]}
      rowKey={(row) => row.id}
      empty={{ title: d.salesEmpty }}
    />
  );
}
