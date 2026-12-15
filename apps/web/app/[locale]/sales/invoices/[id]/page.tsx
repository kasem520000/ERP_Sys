/**
 * /{locale}/sales/invoices/[id] — the sales-invoice ENTITY CARD (PHASE-062
 * W-215 — T-07, D-07/FD-11): the shared TabbedEntityCard carries the header
 * (invoice no + kind + the FD-13 KPI chips — net · tax · gross · the due
 * state, all the row's own document facts) and the tab strip. The overview
 * tab is the document's READ face (the facts DefList + the lines table);
 * the lifecycle actions (submit/approve/post) stay in the workspace — the
 * card never edits (the workspace is the ONLY editing surface). The related
 * tab composes the EXISTING list contract (the customer's other invoices)
 * plus the customer's own link — the FD-12 per-entity related read. This
 * page also closes the W-214 dangling route: the list's "open" quick action
 * now lands here. 404 → notFound; 401 → login; the customer read degrades.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

// P5-T12: the money helpers are PURE (no client context) and ride their own
// ./money subpath — safe for a server module (the barrel stays forbidden).
import { formatMoneyDisplay } from "@erp/ui/money";

import { AppShell } from "../../../../../components/app-shell";
import { ErrorState } from "../../../../../components/client-ui";
import { DefList } from "../../../../../components/def-list";
import { DualDate } from "../../../../../components/dual-date";
import { InvoiceLinesTable } from "../../../../../components/invoice-lines-table";
import { type KpiChipDatum } from "../../../../../components/kpi-chip";
import { RecordPlane } from "../../../../../components/record-plane";
import {
  RelatedRecordsPanel,
  type RelatedRecordGroup,
} from "../../../../../components/related-records-panel";
import { RetryButton } from "../../../../../components/retry-button";
import { TabbedEntityCard } from "../../../../../components/tabbed-entity-card";
import { getDictionary, isLocale, type Locale } from "../../../../../i18n/dictionaries";
import type {
  CurrentSession,
  PartnerRow,
  SalesInvoiceRow,
  SalesInvoiceWithLines,
} from "../../../../../lib/api-types";
import { localizedApiError, localizedName } from "../../../../../lib/messages";
import { resolveCalendarPreference } from "../../../../../lib/calendar-preference";
import { formatNumerals, resolveNumeralsPreference } from "../../../../../lib/numerals-preference";
import { fetchApi, requireSessionToken } from "../../../../../lib/server-api";

const DAY_MS = 86_400_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SalesInvoiceDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<JSX.Element> {
  const { locale, id } = await params;
  if (!isLocale(locale)) {
    notFound();
  }
  if (!UUID_RE.test(id)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  await requireSessionToken(localeValue);

  const invoice = await fetchApi<SalesInvoiceWithLines>(`sales/sales-invoices/${id}`);
  if (!invoice.ok && invoice.status === 401) {
    redirect(`/${locale}/login`);
  }
  if (!invoice.ok && invoice.status === 404) {
    notFound();
  }
  if (!invoice.ok) {
    const forbidden = invoice.status === 403 || invoice.error.code === "FORBIDDEN";
    return (
      <AppShell locale={localeValue} pagePath={`sales/invoices/${id}`} title={d.navSalesInvoices}>
        <ErrorState
          title={
            forbidden
              ? d.errorsForbidden
              : localizedApiError(d, invoice.error, invoice.retryAfterSeconds)
          }
          retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  const detail = invoice.data;
  const [customer, otherInvoices, session, calendar, numerals] = await Promise.all([
    fetchApi<PartnerRow>(`partners/partners/${detail.customerId}`),
    fetchApi<readonly SalesInvoiceRow[]>(
      `sales/sales-invoices?customerId=${detail.customerId}&limit=50`,
    ),
    fetchApi<CurrentSession>("identity/sessions/current"),
    // PHASE-063 (W-232 — T-02): the flag-gated calendar preference (the
    // invoice DOCUMENT surface's dual render — the sampled document).
    resolveCalendarPreference(),
    // PHASE-063 (W-243 — T-13, OA-01): the per-user numerals preference
    // (the DOCUMENT surface's KPI chips + the lines table render
    // ٠١٢٣٤٥٦٧٨٩ for an arabic-indic user — the 062-stored flag).
    resolveNumeralsPreference(),
  ]);
  if (
    (!customer.ok && customer.status === 401) ||
    (!otherInvoices.ok && otherInvoices.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  // FD-13 — the KPI chips: the document's own facts (net · tax · gross) +
  // the due state (days to due, or days overdue when past). ADR-0009 note:
  // NO floating rounding — both bounds parse to UTC midnight, so the
  // division is exact (the Math.floor ban stays honored).
  const todayMs = Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const dueMs = Date.parse(`${detail.dueDate}T00:00:00Z`);
  const chips: KpiChipDatum[] = [
    {
      id: "net",
      label: d.salesTotalNet,
      // PHASE-063 (W-243 — T-13, OA-01): the KPI chip values render
      // through the per-user numerals preference (the 062-stored
      // flag; 'western' the identity floor).
      value: formatNumerals(formatMoneyDisplay(detail.totalNet, 2), numerals),
    },
    {
      id: "tax",
      label: d.salesTotalTax,
      value: formatNumerals(formatMoneyDisplay(detail.totalTax, 2), numerals),
    },
    {
      id: "gross",
      label: d.salesTotalGross,
      value: formatNumerals(formatMoneyDisplay(detail.totalGross, 2), numerals),
    },
  ];
  if (Number.isFinite(dueMs)) {
    const delta = (dueMs - todayMs) / DAY_MS;
    chips.push(
      delta >= 0
        ? {
            id: "due-in-days",
            label: d.entityCardKpiDueInDays,
            value: formatNumerals(String(delta), numerals),
            tone: delta <= 7 ? "warning" : "neutral",
          }
        : {
            id: "overdue-days",
            label: d.entityCardKpiOverdueDays,
            value: formatNumerals(String(-delta), numerals),
            tone: "danger",
          },
    );
  }

  // FD-12 — the related read: the customer (navigable — the partner card)
  // + the customer's other invoices (the EXISTING list contract, the
  // current document excluded — its own card is this page).
  const relatedGroups: RelatedRecordGroup[] = [];
  if (customer.ok) {
    relatedGroups.push({
      id: "customer",
      label: d.salesCustomer,
      emptyLabel: d.relatedRecordsEmpty,
      rows: [
        {
          id: customer.data.id,
          title: customer.data.code,
          subtitle: localizedName(customer.data.name, customer.data.nameAr, localeValue),
          href: `/${locale}/partners/${customer.data.id}`,
        },
      ],
    });
  }
  if (otherInvoices.ok) {
    relatedGroups.push({
      id: "other-invoices",
      label: d.relatedRecordsOtherInvoices,
      emptyLabel: d.relatedRecordsEmpty,
      rows: otherInvoices.data
        .filter((row) => row.id !== id)
        .map((row) => ({
          id: row.id,
          title: row.invoiceNo ?? "—",
          subtitle: row.kind === "CASH" ? d.salesKindCash : d.salesKindCredit,
          meta: `${row.invoiceDate} · ${row.status}`,
          href: `/${locale}/sales/invoices/${row.id}`,
        })),
    });
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath={`sales/invoices/${id}`}
      title={detail.invoiceNo ?? d.navSalesInvoices}
    >
      <TabbedEntityCard
        title={detail.invoiceNo ?? "—"}
        subtitle={
          <span className="font-mono">
            {detail.kind === "CASH" ? d.salesKindCash : d.salesKindCredit} · {detail.currencyCode}
          </span>
        }
        badges={[{ label: detail.status, mono: true }]}
        kpis={chips}
        kpiAriaLabel={d.salesTotalGross}
        items={[
          { value: "general", label: d.entityCardGeneralTab },
          { value: "related", label: d.relatedRecordsTitle },
          { value: "record", label: d.entityCardRecordTab },
        ]}
      >
        <div data-slot="general" className="flex flex-col gap-6 pt-4">
          <div className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
            <DefList
              items={[
                {
                  term: d.salesInvoiceNo,
                  children: <span className="font-mono">{detail.invoiceNo ?? "—"}</span>,
                },
                {
                  term: d.salesCustomer,
                  children:
                    customer.ok
                      ? localizedName(customer.data.name, customer.data.nameAr, localeValue)
                      : "—",
                },
                {
                  term: d.salesInvoiceDate,
                  // PHASE-063 (W-232 — T-02): the dual-calendar document
                  // dates (the sampled invoice DOCUMENT surface).
                  children: (
                    <DualDate iso={detail.invoiceDate} calendar={calendar} locale={localeValue} />
                  ),
                },
                {
                  term: d.salesDueDate,
                  children: <DualDate iso={detail.dueDate} calendar={calendar} locale={localeValue} />,
                },
                {
                  term: d.salesCurrency,
                  children: <span className="font-mono">{detail.currencyCode}</span>,
                },
                // PHASE-063 (W-235 — T-05, DF-03): the invoice
                // entity card's AMOUNT-IN-WORDS ROW — the gross
                // total narrated in the invoice's own currency
                // (the api's own server-side enrichment through
                // the W-234 platform; the paper face's payload
                // carries the SAME words through the SAME seam).
                // Absent member = the honest floor (an unflagged
                // tenant or a typed narrator refusal): NO row at
                // all, never a guessed wording.
                ...(detail.tafqeet !== undefined
                  ? [
                      {
                        term: d.tafqeetAmountWords,
                        children: (
                          <span>
                            <span dir="rtl">{detail.tafqeet.words}</span>
                            {detail.tafqeet.pendingReview ? (
                              <span className="text-xs text-muted-foreground">
                                {" "}
                                · {d.tafqeetPendingReviewNote}
                              </span>
                            ) : null}
                          </span>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
          <InvoiceLinesTable locale={localeValue} lines={detail.lines} numerals={numerals} />
        </div>
        <div data-slot="related" className="pt-4">
          <RelatedRecordsPanel groups={relatedGroups} ariaLabel={d.relatedRecordsTitle} />
        </div>
        <div data-slot="record" className="pt-4">
          <RecordPlane
            locale={localeValue}
            recordType="sales_invoice"
            recordId={id}
            canComment={session.ok ? session.data.permissions.includes("ux.comments.create") : false}
            canManageAttachments={false}
            currentUserId={session.ok ? session.data.user.id : ""}
          />
        </div>
      </TabbedEntityCard>
    </AppShell>
  );
}
