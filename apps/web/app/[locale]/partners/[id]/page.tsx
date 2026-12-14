/**
 * /{locale}/partners/[id] — partner detail (generic-detail archetype), the
 * PHASE-062 W-215 (T-07, D-07) ENTITY CARD adoption: the shared
 * TabbedEntityCard carries the header (name + code + the FD-13 KPI chips —
 * balance · overdue days · last payment, computed server-side over the
 * EXISTING contracts: the partner balance read + the AR open-items + the
 * receipts list) and the tab strip. The general tab keeps the existing
 * surface verbatim (edit form, contacts, addresses, the DRAFTS-only balance
 * card, archive, attachments); the related tab renders the FD-12
 * related-records graph panel (invoices → returns → cheques — the EXISTING
 * list contracts composed at the page, one navigable panel; a group whose
 * permission is missing degrades away, never renders a lie). 404 →
 * notFound; 401 → login; reference-list 403s degrade gracefully.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

// P5-T12: the money helpers are PURE (no client context) and ride their own
// ./money subpath — safe for a server module (the barrel stays forbidden).
import { formatMoneyDisplay } from "@erp/ui/money";

import { AppShell } from "../../../../components/app-shell";
import { ArchiveAction } from "../../../../components/archive-action";
import { AttachmentsSection } from "../../../../components/attachments-section";
import { ErrorState } from "../../../../components/client-ui";
import { type KpiChipDatum } from "../../../../components/kpi-chip";
import { PartnerAddresses } from "../../../../components/partner-addresses";
import { PartnerBalanceCard } from "../../../../components/partner-balance-card";
import { PartnerContacts } from "../../../../components/partner-contacts";
import { PartnerForm } from "../../../../components/partner-form";
import { RecordPlane } from "../../../../components/record-plane";
import {
  RelatedRecordsPanel,
  type RelatedRecordGroup,
} from "../../../../components/related-records-panel";
import { RetryButton } from "../../../../components/retry-button";
import { TabbedEntityCard } from "../../../../components/tabbed-entity-card";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  ArOpenItemRow,
  AttachmentView,
  CreditTermsRow,
  CurrentSession,
  NoteListRow,
  PartnerAddressRow,
  PartnerBalanceRow,
  PartnerContactRow,
  PartnerRow,
  PriceListRow,
  RmaRow,
  SalesInvoiceRow,
  TreasuryDocRow,
} from "../../../../lib/api-types";
import { localizedName, localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

const DAY_MS = 86_400_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** FD-13 — the customer's overdue days: the worst open AR item's age past due.
 * ADR-0009 note: NO floating rounding — both bounds parse to UTC midnight,
 * so their difference is an exact multiple of DAY_MS and the division is
 * exact (the eslint Math.floor ban stays honored). */
function maxOverdueDays(rows: readonly ArOpenItemRow[], todayMs: number): number | null {
  let worst: number | null = null;
  for (const row of rows) {
    if (row.dueDate === null || Number(row.outstanding) <= 0) {
      continue;
    }
    const dueMs = Date.parse(`${row.dueDate}T00:00:00Z`);
    if (!Number.isFinite(dueMs) || dueMs >= todayMs) {
      continue;
    }
    const days = (todayMs - dueMs) / DAY_MS;
    if (worst === null || days > worst) {
      worst = days;
    }
  }
  return worst;
}

/** FD-13 — the customer's last payment: the newest POSTED receipt's value date. */
function lastPaymentDate(rows: readonly TreasuryDocRow[]): string | null {
  let last: string | null = null;
  for (const row of rows) {
    if (row.status !== "POSTED") {
      continue;
    }
    if (last === null || row.valueDate > last) {
      last = row.valueDate;
    }
  }
  return last;
}

export default async function PartnerDetailPage({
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

  const [partner, creditTerms, priceLists] = await Promise.all([
    fetchApi<PartnerRow>(`partners/partners/${id}`),
    fetchApi<readonly CreditTermsRow[]>("partners/credit-terms"),
    fetchApi<readonly PriceListRow[]>("items/price-lists?kind=SALE"),
  ]);
  if (!partner.ok && partner.status === 401) {
    redirect(`/${locale}/login`);
  }
  if (!partner.ok && partner.status === 404) {
    notFound();
  }
  if (!partner.ok) {
    const forbidden = partner.status === 403 || partner.error.code === "FORBIDDEN";
    return (
      <AppShell locale={localeValue} pagePath={`partners/${id}`} title={d.navPartnersDirectory}>
        <ErrorState
          title={
            forbidden
              ? d.errorsForbidden
              : localizedApiError(d, partner.error, partner.retryAfterSeconds)
          }
          retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }
  if (
    (!creditTerms.ok && creditTerms.status === 401) ||
    (!priceLists.ok && priceLists.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  const detail = partner.data;
  const [
    contacts,
    addresses,
    balance,
    attachments,
    session,
    // FD-13 — the chip reads (the EXISTING contracts): the AR open-items +
    // the receipts list. FD-12 — the related-records reads: the invoices,
    // returns, and cheques list contracts, composed at the page.
    openItems,
    receipts,
    relatedInvoices,
    relatedReturns,
    relatedCheques,
  ] = await Promise.all([
    fetchApi<readonly PartnerContactRow[]>(`partners/partners/${id}/contacts`),
    fetchApi<readonly PartnerAddressRow[]>(`partners/partners/${id}/addresses`),
    fetchApi<PartnerBalanceRow>(`partners/partners/${id}/balance`),
    fetchApi<readonly AttachmentView[]>(`partners/partners/${id}/attachments`),
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<readonly ArOpenItemRow[]>(`sales/ar/open-items?customerId=${id}&limit=200`),
    fetchApi<readonly TreasuryDocRow[]>(`treasury/receipts?partnerId=${id}&limit=200`),
    fetchApi<readonly SalesInvoiceRow[]>(`sales/sales-invoices?customerId=${id}&limit=50`),
    fetchApi<readonly RmaRow[]>(`sales/returns?partnerId=${id}&limit=50`),
    fetchApi<readonly NoteListRow[]>(`notes?partnerId=${id}&kind=CHEQUE&limit=50`),
  ]);
  if (
    (!contacts.ok && contacts.status === 401) ||
    (!addresses.ok && addresses.status === 401) ||
    (!balance.ok && balance.status === 401) ||
    (!attachments.ok && attachments.status === 401) ||
    (!session.ok && session.status === 401) ||
    (!openItems.ok && openItems.status === 401) ||
    (!receipts.ok && receipts.status === 401) ||
    (!relatedInvoices.ok && relatedInvoices.status === 401) ||
    (!relatedReturns.ok && relatedReturns.status === 401) ||
    (!relatedCheques.ok && relatedCheques.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  const archived = detail.status === "ARCHIVED";
  const todayMs = Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z");

  // FD-13 — the KPI chips: each surface contributes its chip ONLY when its
  // own read succeeded (the permission-gated degradation — a missing chip,
  // never a fabricated zero).
  const chips: KpiChipDatum[] = [];
  if (balance.ok) {
    chips.push({
      id: "balance",
      label: d.entityCardKpiBalance,
      value: formatMoneyDisplay(balance.data.openBalance, 2),
    });
  }
  if (openItems.ok) {
    const overdue = maxOverdueDays(openItems.data, todayMs);
    if (overdue !== null) {
      chips.push({
        id: "overdue-days",
        label: d.entityCardKpiOverdueDays,
        value: String(overdue),
        tone: overdue > 0 ? "danger" : "success",
      });
    }
  }
  if (receipts.ok) {
    chips.push({
      id: "last-payment",
      label: d.entityCardKpiLastPayment,
      value: lastPaymentDate(receipts.data) ?? "—",
    });
  }

  // FD-12 — the related-records graph: one navigable panel over the EXISTING
  // list contracts. A denied surface (403 / a feature off) renders no group.
  const relatedGroups: RelatedRecordGroup[] = [];
  if (relatedInvoices.ok) {
    relatedGroups.push({
      id: "invoices",
      label: d.navSalesInvoices,
      emptyLabel: d.relatedRecordsEmpty,
      rows: relatedInvoices.data.map((row) => ({
        id: row.id,
        title: row.invoiceNo ?? "—",
        subtitle: row.kind === "CASH" ? d.salesKindCash : d.salesKindCredit,
        meta: `${row.invoiceDate} · ${row.status}`,
        href: `/${locale}/sales/invoices/${row.id}`,
      })),
    });
  }
  if (relatedReturns.ok) {
    relatedGroups.push({
      id: "returns",
      label: d.relatedRecordsReturns,
      emptyLabel: d.relatedRecordsEmpty,
      rows: relatedReturns.data.map((row) => ({
        id: row.id,
        title: row.rmaNo ?? "—",
        meta: `${row.status} · ${row.totalGross}`,
      })),
    });
  }
  if (relatedCheques.ok) {
    relatedGroups.push({
      id: "cheques",
      label: d.relatedRecordsCheques,
      emptyLabel: d.relatedRecordsEmpty,
      rows: relatedCheques.data.map((row) => ({
        id: row.id,
        title: row.number ?? "—",
        subtitle: row.status,
        meta: `${row.maturityDate} · ${row.amount}`,
        href: `/${locale}/notes/${row.id}`,
      })),
    });
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath={`partners/${id}`}
      title={localizedName(detail.name, detail.nameAr, localeValue)}
    >
      <TabbedEntityCard
        title={localizedName(detail.name, detail.nameAr, localeValue)}
        subtitle={<span className="font-mono">{detail.code}</span>}
        badges={[
          { label: detail.kind, mono: true },
          ...(archived ? [{ label: d.statusArchived, tone: "primary" as const }] : []),
        ]}
        kpis={chips}
        kpiAriaLabel={d.entityCardKpiBalance}
        items={[
          { value: "general", label: d.entityCardGeneralTab },
          { value: "related", label: d.relatedRecordsTitle },
          { value: "record", label: d.entityCardRecordTab },
        ]}
      >
        <div data-slot="general" className="flex flex-col gap-6 pt-4">
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <PartnerForm
              locale={localeValue}
              mode="edit"
              partner={detail}
              creditTerms={creditTerms.ok ? creditTerms.data : []}
              priceLists={priceLists.ok ? priceLists.data : []}
            />
            <div className="flex flex-col gap-6">
              {balance.ok && <PartnerBalanceCard locale={localeValue} balance={balance.data} />}
              <div className="flex items-center justify-end">
                <ArchiveAction
                  locale={localeValue}
                  archiveEndpoint={`partners/partners/${id}/archive`}
                  redirectTo={`/${locale}/partners`}
                  disabled={archived}
                  labels={{
                    button: d.partnerArchiveButton,
                    confirmTitle: d.partnerArchiveConfirmTitle,
                    confirmBody: d.partnerArchiveConfirmBody,
                    successToast: d.partnerArchivedToast,
                  }}
                />
              </div>
            </div>
          </div>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <PartnerContacts
              locale={localeValue}
              partnerId={id}
              rows={contacts.ok ? contacts.data : []}
            />
            <PartnerAddresses
              locale={localeValue}
              partnerId={id}
              rows={addresses.ok ? addresses.data : []}
            />
          </div>
          <AttachmentsSection
            locale={localeValue}
            issuePath={`partners/partners/${id}/attachments`}
            rows={attachments.ok ? attachments.data : []}
          />
        </div>
        <div data-slot="related" className="pt-4">
          <RelatedRecordsPanel groups={relatedGroups} ariaLabel={d.relatedRecordsTitle} />
        </div>
        <div data-slot="record" className="pt-4">
          <RecordPlane
            locale={localeValue}
            recordType="partner"
            recordId={id}
            canComment={session.ok ? session.data.permissions.includes("ux.comments.create") : false}
            canManageAttachments={
              session.ok ? session.data.permissions.includes("ux.attachments.manage") : false
            }
            currentUserId={session.ok ? session.data.user.id : ""}
          />
        </div>
      </TabbedEntityCard>
    </AppShell>
  );
}
