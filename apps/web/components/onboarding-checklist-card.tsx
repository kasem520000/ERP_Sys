"use client";

/**
 * PHASE-062 (W-221 — T-13; TB-15 — the first-10-minutes checklist):
 * the shipped activity-selection wizard's own EXTENSION — never a
 * re-implementation (CR-04's own law). The card renders the caller's
 * OWN trio state (create an item · post an invoice · run a report —
 * the three acts the phase doc names) from GET ux/onboarding/checklist,
 * with each PENDING act linking to its own surface (the directed
 * action — TB-07's law) and each DONE act showing its stamp.
 *
 * THE STAMP LAW (the wizard's journey_state precedent): the checklist
 * is GUIDANCE state — the surfaces stamp their own acts at their
 * success moments; it never gates a permission or an entitlement.
 * The all-done state folds the card into the celebratory one-liner.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Icon } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { formatDateTime } from "../lib/messages";
import { ErrorNotice } from "./notices";

export interface OnboardingChecklistState {
  readonly itemCreated: boolean;
  readonly itemCompletedAt: string | null;
  readonly invoicePosted: boolean;
  readonly invoiceCompletedAt: string | null;
  readonly reportRun: boolean;
  readonly reportCompletedAt: string | null;
  readonly completedAt: string | null;
}

type Act = "ITEM_CREATED" | "INVOICE_POSTED" | "REPORT_RUN";

export function OnboardingChecklistCard({ locale }: { locale: Locale }): JSX.Element | null {
  const d = getDictionary(locale);
  const [state, setState] = useState<OnboardingChecklistState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(true);

  const load = useCallback(async (): Promise<void> => {
    const result = await bffFetch<OnboardingChecklistState>("ux/onboarding/checklist");
    if (result.ok) {
      setState(result.data);
    } else {
      // The guidance floor never blocks the page — an unreachable
      // register degrades to the honest one-line note.
      setError(result.error.code);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // The completion celebration: the all-done trio folds the card —
  // the checklist never nags a finished user (TB-15's own letter).
  if (state !== null && state.completedAt !== null) {
    if (!visible) {
      return null;
    }
    return (
      <section
        aria-label={d.checklistTitle}
        className="rounded-lg border border-success-border bg-success-bg p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-success-text">{d.checklistAllDone}</p>
          <button
            type="button"
            onClick={() => setVisible(false)}
            className="inline-flex min-h-11 items-center rounded-md px-2 text-sm text-success-text underline-offset-2 hover:underline"
          >
            {d.checklistDismiss}
          </button>
        </div>
        <p className="mt-1 text-xs text-success-text">
          {d.checklistCompletedAt.replace("{ts}", formatDateTime(state.completedAt, locale))}
        </p>
      </section>
    );
  }

  const rows: ReadonlyArray<{
    act: Act;
    done: boolean;
    stampedAt: string | null;
    href: string;
    label: string;
    hint: string;
  }> = [
    {
      act: "ITEM_CREATED",
      done: state?.itemCreated ?? false,
      stampedAt: state?.itemCompletedAt ?? null,
      href: `/${locale}/inventory/items/new`,
      label: d.checklistItem,
      hint: d.checklistItemHint,
    },
    {
      act: "INVOICE_POSTED",
      done: state?.invoicePosted ?? false,
      stampedAt: state?.invoiceCompletedAt ?? null,
      href: `/${locale}/sales/invoices`,
      label: d.checklistInvoice,
      hint: d.checklistInvoiceHint,
    },
    {
      act: "REPORT_RUN",
      done: state?.reportRun ?? false,
      stampedAt: state?.reportCompletedAt ?? null,
      href: `/${locale}/reports`,
      label: d.checklistReport,
      hint: d.checklistReportHint,
    },
  ];

  return (
    <section aria-label={d.checklistTitle} className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
      <h2 className="text-md font-semibold text-gray-900">{d.checklistTitle}</h2>
      <p className="mt-1 text-sm text-gray-600">{d.checklistSubtitle}</p>
      {error !== null ? (
        <div className="mt-3">
          <ErrorNotice>{d.checklistUnavailable}</ErrorNotice>
        </div>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {rows.map((row) => (
            <li
              key={row.act}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-subtle px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <Icon
                  name={row.done ? "circle-check" : "circle"}
                  size={16}
                  className={row.done ? "text-success-700" : "text-gray-400"}
                />
                <div>
                  <p className={`text-sm font-medium ${row.done ? "text-gray-500 line-through" : "text-gray-900"}`}>
                    {row.label}
                  </p>
                  <p className="text-xs text-gray-600">{row.hint}</p>
                </div>
              </div>
              {row.done ? (
                <span className="text-xs text-gray-500">
                  {formatDateTime(row.stampedAt, locale)}
                </span>
              ) : (
                <a
                  href={row.href}
                  className="inline-flex min-h-11 items-center rounded-md border border-default bg-surface-card px-3 text-sm font-medium text-gray-800 underline-offset-2 hover:border-strong hover:underline"
                >
                  {d.checklistGoAction}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
