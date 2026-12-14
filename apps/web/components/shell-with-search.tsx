"use client";

/**
 * P6-T11a — ShellWithSearch: the client bridge that wires the CommandMenu to
 * the PHASE-006 trigram search endpoints. The server AppShell resolves the
 * navigation payload; THIS client component owns the debounced
 * (200ms, ≥2 chars) lazy fetch of the search arms and feeds the grouped
 * results into the @erp/ui AppShell's additive remote-search props. 403s
 * degrade silently (the user simply sees navigation matches only) — server
 * enforcement stays authoritative.
 *
 * PHASE-062 (W-219 — T-11, D-10): the arms widen from partners/items to
 * SIX — + invoices (sales-invoices/search), journal entries
 * (journal-entries/search), documents (ux/records/documents/search), and
 * reports (reporting/reports/search — the per-row requiredPermission
 * filter at the seam enforces the entitlement vanishing; a user without
 * reporting.reports.run sees nothing — the arm degrades silently like
 * every 403). The palette's grouping/debounce/degrade semantics are
 * UNCHANGED (the audit §21 "do not touch" law — extended, never
 * rewritten).
 */
import { useCallback, useRef, useState } from "react";
import type { JSX } from "react";

import {
  AppShell as UiAppShell,
  useDebouncedCallback,
  type AppShellProps,
  type CommandMenuRemoteGroup,
} from "@erp/ui";

import { getDictionary } from "../i18n/dictionaries";
import type {
  DocumentSearchRow,
  InvoiceSearchRow,
  ItemRow,
  JournalSearchRow,
  PartnerRow,
  ReportSearchRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedName } from "../lib/messages";

export function ShellWithSearch({
  locale,
  dir,
  navigation,
  activePath,
  brand,
  strings,
  userMenu,
  children,
}: Pick<
  AppShellProps,
  "locale" | "dir" | "navigation" | "activePath" | "brand" | "strings" | "userMenu" | "children"
>): JSX.Element {
  const d = getDictionary(locale);
  const [remoteGroups, setRemoteGroups] = useState<CommandMenuRemoteGroup[]>([]);
  const [searching, setSearching] = useState(false);
  const latestQuery = useRef("");

  const runSearch = useCallback(
    async (query: string): Promise<void> => {
      setSearching(true);
      const [partners, items, invoices, journals, documents, reports] = await Promise.all([
        bffFetch<readonly PartnerRow[]>(`partners/search?q=${encodeURIComponent(query)}`),
        bffFetch<readonly ItemRow[]>(`items/search?q=${encodeURIComponent(query)}`),
        bffFetch<readonly InvoiceSearchRow[]>(`sales/sales-invoices/search?q=${encodeURIComponent(query)}`),
        bffFetch<readonly JournalSearchRow[]>(`accounting/journal-entries/search?q=${encodeURIComponent(query)}`),
        bffFetch<readonly DocumentSearchRow[]>(`ux/records/documents/search?q=${encodeURIComponent(query)}`),
        bffFetch<readonly ReportSearchRow[]>(`reporting/reports/search?q=${encodeURIComponent(query)}`),
      ]);
      setSearching(false);
      if (latestQuery.current.trim() !== query.trim()) return; // stale response guard
      const groups: CommandMenuRemoteGroup[] = [];
      if (partners.ok && partners.data.length > 0) {
        groups.push({
          label: d.commandGroupPartners,
          items: partners.data.slice(0, 5).map((partner) => ({
            id: partner.id,
            label: `${localizedName(partner.name, partner.nameAr, locale)} · ${partner.code}`,
            href: `/${locale}/partners/${partner.id}`,
            icon: "users",
          })),
        });
      }
      if (items.ok && items.data.length > 0) {
        groups.push({
          label: d.commandGroupItems,
          items: items.data.slice(0, 5).map((item) => ({
            id: item.id,
            label: `${localizedName(item.name, item.nameAr, locale)} · ${item.sku}`,
            href: `/${locale}/inventory/items/${item.id}`,
            icon: "boxes",
          })),
        });
      }
      if (invoices.ok && invoices.data.length > 0) {
        groups.push({
          label: d.commandGroupInvoices,
          items: invoices.data.slice(0, 5).map((invoice) => ({
            id: invoice.id,
            label:
              `${invoice.invoiceNo ?? invoice.id.slice(0, 8)} · ` +
              `${localizedName(invoice.customerName ?? "—", invoice.customerNameAr, locale)} · ${invoice.status}`,
            href: `/${locale}/sales/invoices/${invoice.id}`,
            icon: "receipt",
          })),
        });
      }
      if (journals.ok && journals.data.length > 0) {
        groups.push({
          label: d.commandGroupJournals,
          items: journals.data.slice(0, 5).map((entry) => ({
            id: entry.id,
            label: `${entry.entryNo ?? entry.id.slice(0, 8)} · ${localizedName(
              entry.description ?? entry.descriptionAr ?? "—",
              entry.descriptionAr,
              locale,
            )}`,
            href: `/${locale}/accounting/journals?id=${entry.id}`,
            icon: "book-open",
          })),
        });
      }
      if (documents.ok && documents.data.length > 0) {
        // THE NAVIGABLE OWNER LAW: the palette navigates the owner
        // record's page (the entity card's attachments tab); owner
        // types without a navigable record (OPENING_BALANCE_DOC) are
        // skipped honestly — never a dead link.
        const navigable = documents.data
          .filter((doc) => doc.ownerType === "PARTNER" || doc.ownerType === "ITEM")
          .slice(0, 5);
        if (navigable.length > 0) {
          groups.push({
            label: d.commandGroupDocuments,
            items: navigable.map((doc) => ({
              id: doc.id,
              label: `${doc.name} · ${doc.contentType}`,
              href:
                doc.ownerType === "PARTNER"
                  ? `/${locale}/partners/${doc.ownerId}`
                  : `/${locale}/inventory/items/${doc.ownerId}`,
              icon: "file",
            })),
          });
        }
      }
      if (reports.ok && reports.data.length > 0) {
        groups.push({
          label: d.commandGroupReports,
          items: reports.data.slice(0, 5).map((report) => ({
            id: report.id,
            label: localizedName(report.title.en, report.title.ar, locale),
            href: `/${locale}/reports?report=${encodeURIComponent(report.id)}`,
            icon: "bar-chart",
          })),
        });
      }
      setRemoteGroups(groups);
    },
    [d, locale],
  );

  const debouncedSearch = useDebouncedCallback();

  const onCommandQuery = useCallback(
    (query: string): void => {
      latestQuery.current = query;
      const trimmed = query.trim();
      if (trimmed.length < 2) {
        setRemoteGroups([]);
        return;
      }
      debouncedSearch(trimmed, 200, () => {
        void runSearch(trimmed);
      });
    },
    [debouncedSearch, runSearch],
  );

  return (
    <UiAppShell
      locale={locale}
      dir={dir}
      density="compact"
      navigation={navigation}
      activePath={activePath}
      brand={brand}
      strings={strings}
      userMenu={userMenu}
      onCommandQuery={onCommandQuery}
      commandRemoteGroups={remoteGroups}
      commandRemoteLoadingLabel={searching ? d.loading : undefined}
    >
      {children}
    </UiAppShell>
  );
}
