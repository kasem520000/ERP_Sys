/**
 * PHASE-062 (W-215 — T-07, D-07/FD-13) — KPI chips on entity cards: the
 * quick-glance stat row (balance · overdue days · last payment for a
 * customer; on-hand · turnover for an item; net/tax/gross/due for an
 * invoice). Deliberately WITHOUT an @erp/ui import — the chip is pure
 * token-class composition (P5-T12's Card law: the catalog ships no Card;
 * the app composes token classes per DESIGN_SYSTEM §4), so the chip stays
 * safe in server and client components alike (the RSC graph never sees
 * the barrel). The tones are FIXED to the token map — the same status
 * vocabulary the Badge rides, re-anchored to the value text.
 */
import type { JSX } from "react";

import { cx } from "../lib/cx";

/** The chip's tone vocabulary — token classes only (dark-mode aware via §17). */
export type KpiChipTone = "neutral" | "primary" | "warning" | "danger" | "success";

const VALUE_TONE_CLASSES: Record<KpiChipTone, string> = {
  neutral: "text-gray-900",
  primary: "text-primary-800",
  warning: "text-warning-text",
  danger: "text-danger-text",
  success: "text-success-text",
};

const BORDER_TONE_CLASSES: Record<KpiChipTone, string> = {
  neutral: "border-subtle",
  primary: "border-primary-200",
  warning: "border-warning-border",
  danger: "border-danger-border",
  success: "border-success-border",
};

/** One chip datum — plain serializable data (the server page computes; the card renders). */
export interface KpiChipDatum {
  id: string;
  /** Already-localized label (AR/EN resolved at the page). */
  label: string;
  /** Already-formatted value (money/qty/date strings — the page's own formatting law). */
  value: string;
  tone?: KpiChipTone;
}

export function KpiChip({ label, value, tone = "neutral" }: Omit<KpiChipDatum, "id">): JSX.Element {
  return (
    <div
      className={cx(
        "flex min-w-[7.5rem] flex-col gap-0.5 rounded-sm border bg-surface-card px-2.5 py-1.5",
        BORDER_TONE_CLASSES[tone],
      )}
    >
      <span className="text-xs leading-4 text-gray-600">{label}</span>
      {/* bidi isolation: values are mono codes/money/dates in an RTL shell (RTL §5) */}
      <span
        dir="ltr"
        className={cx("font-mono text-sm font-semibold leading-5 tabular-nums", VALUE_TONE_CLASSES[tone])}
      >
        {value}
      </span>
    </div>
  );
}

/** The chip row — wraps on narrow screens (the entity-card header's stat rail). */
export function KpiChipRow({ chips, ariaLabel }: { chips: readonly KpiChipDatum[]; ariaLabel?: string }): JSX.Element | null {
  if (chips.length === 0) {
    return null;
  }
  return (
    <div role="group" aria-label={ariaLabel} className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <KpiChip key={chip.id} label={chip.label} value={chip.value} tone={chip.tone} />
      ))}
    </div>
  );
}
