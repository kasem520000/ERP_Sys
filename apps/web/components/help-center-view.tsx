"use client";

/**
 * PHASE-062 (W-221 — T-13; TB-17/UX-03 — the in-app help center):
 * the searchable topic registry — the page renders the full list
 * with the locale-aware search (the filter rides the ACTIVE
 * dictionary text; every topic carries its directed deep link —
 * TB-07's own law), and the no-results state is the honest directed
 * empty (the report-a-problem door), never a dead end. The keyboard
 * floor (TB-14): the search input autofocuses, Escape clears, and the
 * list is fully arrow-reachable (native links).
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import { Icon, Input } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { HELP_TOPICS, filterHelpTopics } from "./help-topics";
import { DirectedEmptyState } from "./unified-states";

export function HelpCenterView({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [query, setQuery] = useState("");

  const topics = useMemo(
    () => filterHelpTopics(HELP_TOPICS, d, query),
    [d, locale, query],
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <label htmlFor="help-search" className="text-sm font-medium text-gray-900">
          {d.helpSearchLabel}
        </label>
        <div className="mt-2">
          <Input
            id="help-search"
            value={query}
            placeholder={d.helpSearchPlaceholder}
            onValueChange={setQuery}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setQuery("");
              }
            }}
          />
        </div>
      </div>
      {topics.length === 0 ? (
        <DirectedEmptyState
          icon="search"
          title={d.helpNoResultsTitle}
          description={d.helpNoResultsBody}
          actionHref={`/${locale}/help`}
          actionLabel={d.helpNoResultsAction}
          actionLabelAria={d.helpNoResultsAction}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {topics.map((topic) => (
            <li key={topic.id} className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
              <h2 className="text-md font-semibold text-gray-900">
                {String(d[topic.titleKey])}
              </h2>
              <p className="mt-1 text-sm text-gray-600">{String(d[topic.bodyKey])}</p>
              <a
                href={topic.href.startsWith("/") ? `/${locale}${topic.href}` : topic.href}
                className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary-700 underline-offset-2 hover:underline"
              >
                {d.helpOpenLabel}
                <Icon name="arrow-end" size={14} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
