"use client";

/**
 * PHASE-062 (W-221 — T-13; TB-17/UX-15 — the CONTEXTUAL help widget):
 * the floating door to the help center — the same HELP_TOPICS
 * registry with the same locale-aware search, riding the @erp/ui
 * Dialog (the page and the widget are ONE source, never two
 * content planes), plus the report-a-problem door (FD-34) and the
 * full help-center link. The button is a landmark (aria-label) and
 * the dialog owns the focus floor (the primitive's own law).
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import { Dialog, Icon, Input } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { HELP_TOPICS, filterHelpTopics } from "./help-topics";
import { ProblemReportButton } from "./problem-report-button";

export function HelpWidget({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const topics = useMemo(
    () => filterHelpTopics(HELP_TOPICS, d, query).slice(0, 5),
    [d, locale, query],
  );

  return (
    <div className="fixed bottom-4 end-4 z-[var(--erp-z-toast)] print:hidden">
      <button
        type="button"
        aria-label={d.helpWidgetLabel}
        data-testid="help-widget"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-default bg-surface-card text-gray-700 shadow-e2 outline-none hover:border-strong hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-primary-300"
      >
        <Icon name="help-circle" size={20} aria-hidden="true" />
      </button>
      <Dialog
        open={open}
        onOpenChange={(next) => setOpen(next)}
        title={d.helpWidgetTitle}
        description={d.helpWidgetSubtitle}
        size="md"
      >
        <div className="flex flex-col gap-3">
          <Input
            value={query}
            placeholder={d.helpSearchPlaceholder}
            onValueChange={setQuery}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setQuery("");
              }
            }}
          />
          {topics.length === 0 ? (
            <p className="text-sm text-gray-600">{d.helpNoResultsTitle}</p>
          ) : (
            <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
              {topics.map((topic) => (
                <li key={topic.id}>
                  <a
                    href={topic.href.startsWith("/") ? `/${locale}${topic.href}` : topic.href}
                    className="flex min-h-11 flex-col justify-center rounded-md border border-transparent px-2 py-1 text-sm text-gray-800 outline-none hover:border-strong hover:bg-surface-sunken focus-visible:ring-2 focus-visible:ring-primary-300"
                  >
                    <span className="font-medium">{String(d[topic.titleKey])}</span>
                    <span className="text-xs text-gray-600">
                      {String(d[topic.bodyKey]).slice(0, 90)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3">
            <a
              href={`/${locale}/help`}
              className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-700 underline-offset-2 hover:underline"
            >
              {d.helpOpenCenter}
              <Icon name="arrow-end" size={14} aria-hidden="true" />
            </a>
            <ProblemReportButton locale={locale} />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
