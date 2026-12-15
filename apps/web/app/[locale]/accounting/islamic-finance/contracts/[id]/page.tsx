/**
 * /{locale}/accounting/islamic-finance/contracts/[id] — THE ISLAMIC
 * FINANCE CONTRACT CARD (PHASE-063 W-239 — T-09, DF-10): the
 * murabaha/tawarruq contract's own tabbed entity card (the W-215
 * TabbedEntityCard pattern; the season pack card precedent) — the
 * three planes the plan's own list names:
 *
 * - THE OVERVIEW TAB: the contract's own fields (the register inputs,
 *   the DUAL-DATE discipline on the start date — the per-user calendar
 *   preference, the fiscal machinery stays Gregorian, the SoD stamps
 *   created_by/posted_by/posted_at — the register's own separation
 *   proof rendered, the bilingual notes).
 * - THE SCHEDULE TAB: the deferred installment grid (the api's own
 *   derived rows, the DualDate discipline on every schedule date, the
 *   settle acts gated by the SoD poster key, the Σ identity footer).
 * - THE STRUCTURES TAB: the documented-structures readout (the
 *   product's three designated accounts · the ONE recognition
 *   journal's posted shape · the schedule law) — the plan's own
 *   "documented-structures pages (cost account · markup receivable ·
 *   installment schedule)".
 *
 * THE SHARIA-BOARD DISCLAIMER renders on the card (every surface and
 * document of the family — the honest-scope statement, never a fatwa).
 * THE HONEST FLOORS (the season pack card's own laws): the family flag
 * fail-closed OFF state; the detail read's own 404 → notFound; the
 * product read's failure degrades the structures tab honestly (the
 * honest note, never a fabricated name — never a broken card).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../../../components/client-ui";

import { AppShell } from "../../../../../../components/app-shell";
import { DefList, type DefItem } from "../../../../../../components/def-list";
import { DualDate } from "../../../../../../components/dual-date";
import { InfoNotice } from "../../../../../../components/notices";
import { IslamicFinanceContractActions } from "../../../../../../components/islamic-finance-contract-actions";
import { IslamicFinanceDisclaimer } from "../../../../../../components/islamic-finance-sharia-disclaimer";
import { IslamicFinanceSchedule } from "../../../../../../components/islamic-finance-schedule";
import { IslamicFinanceStructures } from "../../../../../../components/islamic-finance-structures";
import { LinkButton } from "../../../../../../components/link-button";
import { RetryButton } from "../../../../../../components/retry-button";
import { TabbedEntityCard } from "../../../../../../components/tabbed-entity-card";
import { getDictionary, isLocale, type Locale } from "../../../../../../i18n/dictionaries";
import type {
  AccountRow,
  CurrentSession,
  IslamicFinanceContractView,
  IslamicFinanceInstallmentView,
  IslamicFinanceProductView,
} from "../../../../../../lib/api-types";
import {
  resolveCalendarPreference,
  resolveIslamicFinanceSurface,
} from "../../../../../../lib/calendar-preference";
import { formatDateTime, localizedApiError } from "../../../../../../lib/messages";
import {
  islamicFinanceContractStatusLabel,
  islamicFinanceStructureLabel,
  sumMoney4,
} from "../../../../../../lib/islamic-finance-labels";
import { fetchApi, requireSessionToken } from "../../../../../../lib/server-api";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function IslamicFinanceContractCardPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<JSX.Element> {
  const { locale, id } = await params;
  if (!isLocale(locale) || !UUID_RE.test(id)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  await requireSessionToken(localeValue);
  const [session, contract, installments, accounts, calendar, familyFlag] =
    await Promise.all([
      fetchApi<CurrentSession>("identity/sessions/current"),
      fetchApi<IslamicFinanceContractView>(`localization/islamic-finance/contracts/${id}`),
      fetchApi<readonly IslamicFinanceInstallmentView[]>(
        `localization/islamic-finance/contracts/${id}/installments`,
      ),
      fetchApi<readonly AccountRow[]>("accounting/accounts"),
      resolveCalendarPreference(),
      resolveIslamicFinanceSurface(),
    ]);
  if (
    (!session.ok && session.status === 401) ||
    (!contract.ok && contract.status === 401) ||
    (!installments.ok && installments.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  // THE FLAG FLOOR — fail-closed OFF (the board page's own law).
  if (!familyFlag) {
    return (
      <AppShell
        locale={localeValue}
        pagePath={`accounting/islamic-finance/contracts/${id}`}
        title={d.islamicFinanceTitle}
      >
        <h1 className="text-lg font-semibold text-gray-900">{d.islamicFinanceFlagOffTitle}</h1>
        <InfoNotice>{d.islamicFinanceFlagOffNote}</InfoNotice>
      </AppShell>
    );
  }

  if (!contract.ok) {
    if (contract.status === 404) {
      notFound();
    }
    const forbidden = contract.status === 403 || contract.error.code === "FORBIDDEN";
    return (
      <AppShell
        locale={localeValue}
        pagePath={`accounting/islamic-finance/contracts/${id}`}
        title={d.islamicFinanceTitle}
      >
        <ErrorState
          title={
            forbidden
              ? d.errorsForbidden
              : localizedApiError(d, contract.error, contract.retryAfterSeconds)
          }
          retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  const detail = contract.data;
  const permissions = session.ok ? session.data.permissions : [];
  const canManage = permissions.includes("localization.islamic-finance.manage");
  const canPost = permissions.includes("localization.islamic-finance.post");
  const sessionUserId = session.ok ? session.data.user.id : "";

  // The documented-structures tab's own read: the contract's product
  // template (the THREE designated account refs, G-79's own shape).
  // Its own failure degrades the structures tab honestly (the honest
  // note below — never a fabricated name, never a broken card).
  const productRead = await fetchApi<IslamicFinanceProductView>(
    `localization/islamic-finance/products/${detail.productId}`,
  );
  const product: IslamicFinanceProductView | null = productRead.ok ? productRead.data : null;

  const scheduleRows = installments.ok ? installments.data : [];
  const scheduleTotal = sumMoney4(scheduleRows.map((row) => row.totalAmount));

  const overview: DefItem[] = [
    { term: d.islamicFinanceContractNoLabel, children: detail.contractNo },
    {
      term: d.islamicFinanceCustomerLabel,
      children:
        localeValue === "ar" && detail.customerNameAr !== null
          ? detail.customerNameAr
          : detail.customerName,
    },
    {
      term: d.islamicFinanceProductLabel,
      children: (
        <span className="font-mono text-xs" dir="ltr">
          {detail.productCode}
        </span>
      ),
    },
    {
      term: d.islamicFinanceStructureLabel,
      children: islamicFinanceStructureLabel(d, detail.productStructure),
    },
    {
      term: d.islamicFinanceCostAmountLabel,
      children: (
        <span className="font-mono tabular-nums" dir="ltr">
          {detail.costAmount}
        </span>
      ),
    },
    {
      term: d.islamicFinanceMarkupAmountLabel,
      children: (
        <span className="font-mono tabular-nums" dir="ltr">
          {detail.markupAmount}
        </span>
      ),
    },
    {
      term: d.islamicFinanceInstallmentCountLabel,
      children: String(detail.installmentCount),
    },
    {
      term: d.islamicFinanceStartDateLabel,
      children: (
        <span className="inline-flex flex-col gap-0" data-testid="islamic-finance-card-start">
          <DualDate iso={detail.startDate} calendar={calendar} locale={localeValue} />
        </span>
      ),
    },
    {
      term: d.islamicFinanceColStatus,
      children: islamicFinanceContractStatusLabel(d, detail.status),
    },
    {
      term: d.islamicFinanceCreatedByLabel,
      children: (
        <span className="font-mono text-xs" dir="ltr">
          {detail.createdBy ?? "—"}
        </span>
      ),
    },
    {
      term: d.islamicFinancePostedByLabel,
      children:
        detail.postedBy !== null ? (
          <span className="inline-flex flex-col gap-0">
            <span className="font-mono text-xs" dir="ltr">
              {detail.postedBy}
            </span>
            {detail.postedAt !== null ? (
              <span className="text-xs text-gray-500">
                {formatDateTime(detail.postedAt, localeValue)}
              </span>
            ) : null}
          </span>
        ) : (
          d.islamicFinanceNotPostedYet
        ),
    },
    { term: d.islamicFinanceNoteLabel, children: detail.note ?? "—" },
    { term: d.islamicFinanceNoteArLabel, children: detail.noteAr ?? "—" },
  ];

  return (
    <AppShell
      locale={localeValue}
      pagePath={`accounting/islamic-finance/contracts/${id}`}
      title={detail.contractNo}
    >
      <div className="flex flex-col gap-3">
        <div>
          <LinkButton href={`/${locale}/accounting/islamic-finance`} variant="ghost">
            {d.islamicFinanceCardBackLink}
          </LinkButton>
        </div>
        <TabbedEntityCard
          title={detail.contractNo}
          subtitle={
            <span className="inline-flex flex-wrap items-center gap-2">
              <span>
                {localeValue === "ar" && detail.customerNameAr !== null
                  ? detail.customerNameAr
                  : detail.customerName}
              </span>
              <span aria-hidden="true">·</span>
              <span>{islamicFinanceStructureLabel(d, detail.productStructure)}</span>
              <span aria-hidden="true">·</span>
              <span>{islamicFinanceContractStatusLabel(d, detail.status)}</span>
            </span>
          }
          badges={[
            { label: islamicFinanceStructureLabel(d, detail.productStructure), mono: true },
            {
              label: islamicFinanceContractStatusLabel(d, detail.status),
              tone:
                detail.status === "active" || detail.status === "completed"
                  ? ("primary" as const)
                  : "neutral",
            },
          ]}
          kpis={[
            {
              id: "cost",
              label: d.islamicFinanceCostAmountLabel,
              value: detail.costAmount,
            },
            {
              id: "markup",
              label: d.islamicFinanceMarkupAmountLabel,
              value: detail.markupAmount,
            },
            {
              id: "installments",
              label: d.islamicFinanceColCount,
              value: String(detail.installmentCount),
            },
            {
              id: "schedule-total",
              label: d.islamicFinanceScheduleTotalKpi,
              value: scheduleTotal,
            },
          ]}
          kpiAriaLabel={d.islamicFinanceScheduleTotalKpi}
          actions={
            <IslamicFinanceContractActions
              locale={localeValue}
              contract={detail}
              canManage={canManage}
              canPost={canPost}
              sessionUserId={sessionUserId}
            />
          }
          items={[
            { value: "overview", label: d.islamicFinanceCardOverviewTab },
            { value: "schedule", label: d.islamicFinanceCardScheduleTab },
            { value: "structures", label: d.islamicFinanceCardStructuresTab },
          ]}
        >
          <div data-slot="overview" className="pt-4">
            <DefList items={overview} />
          </div>
          <div data-slot="schedule" className="pt-4">
            <IslamicFinanceSchedule
              locale={localeValue}
              calendar={calendar}
              contractId={detail.id}
              contractStatus={detail.status}
              initialInstallments={scheduleRows}
              canPost={canPost}
            />
          </div>
          <div data-slot="structures" className="pt-4">
            {product !== null ? (
              <IslamicFinanceStructures
                locale={localeValue}
                product={product}
                accounts={accounts.ok ? accounts.data : []}
                costAmount={detail.costAmount}
                markupAmount={detail.markupAmount}
              />
            ) : (
              // The product read's honest degrade: the structures
              // readout needs the template's designated accounts — a
              // failed read renders the honest note, never a fabricated
              // structure.
              <p className="text-sm text-gray-500">{d.islamicFinanceStructuresUnavailable}</p>
            )}
          </div>
        </TabbedEntityCard>
        {/* THE SHARIA-BOARD DISCLAIMER — the card's own document plane
         * (every surface and document of the family carries it). */}
        <IslamicFinanceDisclaimer locale={localeValue} />
      </div>
    </AppShell>
  );
}
