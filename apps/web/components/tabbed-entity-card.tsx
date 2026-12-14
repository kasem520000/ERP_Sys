"use client";

/**
 * PHASE-062 (W-215 — T-07, D-07/FD-11) — the shared TabbedEntityCard: the
 * generalization of the item-detail-tabs bridge (the P5-T12 house rule: a
 * server-module VALUE import of the @erp/ui barrel pulls client-context
 * modules into the RSC graph and fails the Turbopack build, so server pages
 * reach interactive overlays through app-side client bridges — and the
 * header's badges ride SERIALIZABLE data rendered here, never barrel
 * elements created in a server module). The card carries: the entity
 * header (title + subtitle + badges + the actions rail) + the KPI chip row
 * (FD-13 — plain serializable data computed at the page) + the tab strip.
 * Children cross the boundary as server-rendered ReactNode — the data-slot
 * mapping stays inside Tabs (each child carrying `data-slot="{value}"`
 * routes into its item's TabsContent).
 */
import type { JSX, ReactNode } from "react";

import { Badge, Tabs, type TabItem } from "@erp/ui";

import { KpiChipRow, type KpiChipDatum } from "./kpi-chip";

/** One header badge — plain serializable data (the server page sends
 * labels; the client card owns the Badge rendering — the barrel law). */
export interface EntityCardBadgeDatum {
  label: string;
  mono?: boolean;
  tone?: "neutral" | "primary";
}

export function TabbedEntityCard({
  title,
  subtitle,
  badges,
  actions,
  kpis,
  kpiAriaLabel,
  items,
  children,
  className,
}: {
  /** The entity's display name (already localized). */
  title: ReactNode;
  /** The secondary line (code · kind · classification). */
  subtitle?: ReactNode;
  /** Status/kind badges — serializable data (rendered here, the barrel law). */
  badges?: readonly EntityCardBadgeDatum[];
  /** The header's action rail (archive actions etc.). */
  actions?: ReactNode;
  /** FD-13 — the KPI chip data (computed at the page, rendered here). */
  kpis?: readonly KpiChipDatum[];
  kpiAriaLabel?: string;
  /** The tab strip (value + localized label per tab). */
  items: TabItem[];
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <section className={className ?? "flex flex-col gap-4"}>
      <header
        className={
          "flex flex-wrap items-start justify-between gap-3 rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
        }
      >
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-lg font-semibold leading-6 text-gray-900">{title}</h1>
            {(badges ?? []).map((badge) => (
              <Badge key={badge.label} mono={badge.mono} tone={badge.tone}>
                {badge.label}
              </Badge>
            ))}
          </div>
          {subtitle !== undefined && subtitle !== null && (
            <div className="text-sm leading-5 text-gray-600">{subtitle}</div>
          )}
          {kpis !== undefined && kpis.length > 0 && (
            <div className="pt-1">
              <KpiChipRow chips={kpis} ariaLabel={kpiAriaLabel} />
            </div>
          )}
        </div>
        {actions !== undefined && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </header>
      <Tabs items={items}>{children}</Tabs>
    </section>
  );
}
