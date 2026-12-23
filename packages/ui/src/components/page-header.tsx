"use client";

/**
 * PageHeader (UI-REDESIGN P3) — the standard page-top pattern: page title
 * (text-2xl/600, leading-heading for Arabic ascenders) + short secondary
 * description + end-of-line tools (ONE primary action + secondaries) +
 * optional underline tabs (active = teal underline). Every back-office
 * screen composes its top from this — no hand-rolled headers.
 */
import type { JSX, ReactNode } from "react";

import { cn } from "../utils/cn";

export interface PageHeaderTab {
  id: string;
  label: string;
  active?: boolean;
}

export interface PageHeaderProps {
  /** Page title — text-2xl/600. */
  title: ReactNode;
  /** One-line secondary description (xs–sm secondary text). */
  description?: ReactNode;
  /** End-of-line tools: exactly ONE primary + any secondaries. */
  actions?: ReactNode;
  /** Optional underline tabs under the header. */
  tabs?: PageHeaderTab[];
  onTabSelect?: (id: string) => void;
  className?: string;
  "data-testid"?: string;
}

export function PageHeader({
  title,
  description,
  actions,
  tabs,
  onTabSelect,
  className,
  ...rest
}: PageHeaderProps): JSX.Element {
  return (
    <header className={cn("flex flex-col gap-3", className)} {...rest}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-semibold leading-[var(--erp-leading-heading)] text-gray-900">{title}</h1>
          {description !== undefined && <p className="max-w-2xl text-sm text-gray-600">{description}</p>}
        </div>
        {actions !== undefined && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {tabs !== undefined && tabs.length > 0 && (
        <nav aria-label="page tabs" className="flex items-center gap-1 border-b border-subtle">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-current={tab.active ? "true" : undefined}
              onClick={() => onTabSelect?.(tab.id)}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm outline-none transition-colors duration-[var(--erp-duration-base)] ease-standard",
                tab.active
                  ? "border-primary-600 font-medium text-primary-800"
                  : "border-transparent text-gray-600 hover:border-strong hover:text-gray-800",
              )}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}
