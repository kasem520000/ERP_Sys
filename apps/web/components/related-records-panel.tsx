"use client";

/**
 * PHASE-062 (W-215 — T-07, D-07/FD-12) — the related-records graph panel:
 * ONE navigable panel composing an entity's related surfaces (customer →
 * invoices → returns → cheques; item → stock moves; invoice → its
 * customer's other invoices). The law (the master plan D-07): the panel is
 * PRESENTATIONAL — every group arrives as plain serializable data read
 * through the EXISTING list contracts at the server page (never new
 * contracts); a row navigates only where a detail surface EXISTS (the href
 * is the row's own route, absent surfaces render honestly as non-linked
 * rows); a group whose permission is missing never renders (the page's
 * 403 degradation — never a panel that lies).
 */
import Link from "next/link";
import type { JSX } from "react";

import { Badge } from "@erp/ui";

/** One related record — title/subtitle/meta pre-localized at the page. */
export interface RelatedRecordRow {
  id: string;
  title: string;
  subtitle?: string;
  /** The trailing meta line (dates, statuses, warehouses). */
  meta?: string;
  /** Present only when a detail surface exists for this record kind. */
  href?: string;
}

/** One related surface (invoices, returns, cheques, moves …). */
export interface RelatedRecordGroup {
  id: string;
  label: string;
  /** The group's honest empty notice (no rows). */
  emptyLabel: string;
  rows: readonly RelatedRecordRow[];
}

export function RelatedRecordsPanel({
  groups,
  ariaLabel,
}: {
  groups: readonly RelatedRecordGroup[];
  ariaLabel: string;
}): JSX.Element {
  return (
    <section aria-label={ariaLabel} className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
      <div className="flex flex-col gap-5">
        {groups.map((group) => (
          <div key={group.id} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-md font-semibold leading-5 text-gray-900">{group.label}</h2>
              {/* The count badge — mono, visible to every reader (no aria-label: the
                  number IS the content). */}
              <Badge mono>{String(group.rows.length)}</Badge>
            </div>
            {group.rows.length === 0 ? (
              <p className="text-sm leading-5 text-gray-600">{group.emptyLabel}</p>
            ) : (
              <ul className="flex max-h-96 flex-col gap-1.5 overflow-y-auto pe-1">
                {group.rows.map((row) => (
                  <li
                    key={row.id}
                    className="rounded-sm border border-subtle bg-surface-card px-3 py-2 transition-colors"
                  >
                    {row.href !== undefined ? (
                      <Link
                        href={row.href}
                        className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-sm text-primary-800 underline-offset-2 hover:underline focus-visible:underline"
                      >
                        <span className="font-mono text-sm font-medium leading-5">{row.title}</span>
                        {row.subtitle !== undefined && (
                          <span className="text-sm leading-5 text-gray-600">{row.subtitle}</span>
                        )}
                        {row.meta !== undefined && (
                          <span dir="ltr" className="ms-auto font-mono text-xs leading-4 text-gray-600">
                            {row.meta}
                          </span>
                        )}
                      </Link>
                    ) : (
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <span className="font-mono text-sm font-medium leading-5 text-gray-900">{row.title}</span>
                        {row.subtitle !== undefined && (
                          <span className="text-sm leading-5 text-gray-600">{row.subtitle}</span>
                        )}
                        {row.meta !== undefined && (
                          <span dir="ltr" className="ms-auto font-mono text-xs leading-4 text-gray-600">
                            {row.meta}
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
