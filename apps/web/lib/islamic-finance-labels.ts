/**
 * PHASE-063 (W-239 — T-09, DF-10): THE ISLAMIC FINANCE BOARD'S PURE
 * LABEL + MONEY-SUM HELPERS — the structure/status label maps the
 * board, the contract card, the schedule grid, and the documented
 * structures readout share (the season-packs-labels precedent: the
 * messages.ts pure-presentation class — server pages and client
 * components import these alike, never a client boundary). The
 * vocabularies are the 0230 CHECKs' own (the two structures + the
 * three lifecycles), re-expressed at the view seam exactly as the
 * api's domain carries them.
 *
 * THE MONEY-SUM LAW (the ADR-0009 spirit at the display floor): the
 * register's money strings are decimal-exact at 4dp; every DISPLAY
 * sum rides the exact BigInt arithmetic below (scaled integers,
 * never a binary float) — the schedule footer's Σ identity renders
 * the api's own numbers folded exactly, never a rounding drift.
 */
import type { Dictionary } from "../i18n/dictionaries";
import type {
  IslamicFinanceContractStatus,
  IslamicFinanceInstallmentStatus,
  IslamicFinanceProductStatus,
  IslamicFinanceStructure,
} from "./api-types";

/** The two instrument structures in the register's own stable order. */
export const ISLAMIC_FINANCE_STRUCTURE_ORDER: readonly IslamicFinanceStructure[] = [
  "murabaha",
  "tawarruq",
];

/** The template board's lifecycle states (active → retired, no way
 * back — a retired template never authors). */
export const ISLAMIC_FINANCE_PRODUCT_STATUS_ORDER: readonly IslamicFinanceProductStatus[] = [
  "active",
  "retired",
];

/** The contract machine's own states (the register filter's order). */
export const ISLAMIC_FINANCE_CONTRACT_STATUS_ORDER: readonly IslamicFinanceContractStatus[] = [
  "draft",
  "active",
  "completed",
  "cancelled",
];

export function islamicFinanceStructureLabel(
  d: Dictionary,
  structure: IslamicFinanceStructure | string,
): string {
  switch (structure) {
    case "murabaha":
      return d.islamicFinanceStructureMurabaha;
    default:
      return d.islamicFinanceStructureTawarruq;
  }
}

export function islamicFinanceProductStatusLabel(
  d: Dictionary,
  status: IslamicFinanceProductStatus | string,
): string {
  switch (status) {
    case "active":
      return d.islamicFinanceProductStatusActive;
    default:
      return d.islamicFinanceProductStatusRetired;
  }
}

export function islamicFinanceContractStatusLabel(
  d: Dictionary,
  status: IslamicFinanceContractStatus | string,
): string {
  switch (status) {
    case "draft":
      return d.islamicFinanceContractStatusDraft;
    case "active":
      return d.islamicFinanceContractStatusActive;
    case "completed":
      return d.islamicFinanceContractStatusCompleted;
    default:
      return d.islamicFinanceContractStatusCancelled;
  }
}

export function islamicFinanceInstallmentStatusLabel(
  d: Dictionary,
  status: IslamicFinanceInstallmentStatus | string,
): string {
  switch (status) {
    case "scheduled":
      return d.islamicFinanceInstallmentStatusScheduled;
    case "due":
      return d.islamicFinanceInstallmentStatusDue;
    case "paid":
      return d.islamicFinanceInstallmentStatusPaid;
    case "waived":
      return d.islamicFinanceInstallmentStatusWaived;
    default:
      return d.islamicFinanceInstallmentStatusCancelled;
  }
}

/** The board's structure filter options (the two structures). */
export function islamicFinanceStructureOptions(
  d: Dictionary,
): { value: string; label: string }[] {
  return ISLAMIC_FINANCE_STRUCTURE_ORDER.map((structure) => ({
    value: structure,
    label: islamicFinanceStructureLabel(d, structure),
  }));
}

/** The template board's status filter options. */
export function islamicFinanceProductStatusOptions(
  d: Dictionary,
): { value: string; label: string }[] {
  return ISLAMIC_FINANCE_PRODUCT_STATUS_ORDER.map((status) => ({
    value: status,
    label: islamicFinanceProductStatusLabel(d, status),
  }));
}

/** The contracts register's status filter options (the frozen machine). */
export function islamicFinanceContractStatusOptions(
  d: Dictionary,
): { value: string; label: string }[] {
  return ISLAMIC_FINANCE_CONTRACT_STATUS_ORDER.map((status) => ({
    value: status,
    label: islamicFinanceContractStatusLabel(d, status),
  }));
}

/** The status badge's tone class (the season-packs-board's own status
 * span precedent: active/completed/paid render the success chip, draft
 * the neutral gray, the terminal/cancelled states the muted gray). */
export function islamicFinanceContractStatusClass(status: IslamicFinanceContractStatus | string): string {
  switch (status) {
    case "active":
      return "rounded bg-success-100 px-2 py-0.5 text-xs text-success-800";
    case "completed":
      return "rounded bg-success-100 px-2 py-0.5 text-xs text-success-700";
    case "draft":
      return "rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600";
    default:
      return "rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-400";
  }
}

/** The schedule grid's status badge's tone class. */
export function islamicFinanceInstallmentStatusClass(
  status: IslamicFinanceInstallmentStatus | string,
): string {
  switch (status) {
    case "paid":
      return "rounded bg-success-100 px-2 py-0.5 text-xs text-success-800";
    case "due":
      return "rounded bg-warning-bg px-2 py-0.5 text-xs text-warning-text";
    case "scheduled":
      return "rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600";
    default:
      return "rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-400";
  }
}

/** The template board's status span class (the register's own two
 * states). */
export function islamicFinanceProductStatusClass(
  status: IslamicFinanceProductStatus | string,
): string {
  switch (status) {
    case "active":
      return "rounded bg-success-100 px-2 py-0.5 text-xs text-success-800";
    default:
      return "rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-400";
  }
}

/**
 * THE EXACT DISPLAY-SUM FLOOR (the ADR-0009 spirit at the view seam):
 * fold the api's own 4dp money strings through scaled BigInt integers
 * — never a binary float — so the schedule footer's Σ identity renders
 * exactly (Σ totals = cost + markup to the cent, the schedule law's
 * own voice at the display floor). Malformed values are refused
 * honestly (returned verbatim — never a fabricated sum).
 */
export function sumMoney4(amounts: readonly string[]): string {
  const scaled = amounts.map((amount) => {
    const match = /^(\d+)(?:\.(\d{1,4}))?$/.exec(amount);
    if (match === null) {
      return null;
    }
    const fraction = (match[2] ?? "").padEnd(4, "0");
    return BigInt(match[1]!) * 10_000n + BigInt(fraction);
  });
  let total = 0n;
  for (const value of scaled) {
    if (value === null) {
      return amounts.join(" + ");
    }
    total += value;
  }
  const sign = total < 0n ? "-" : "";
  const absolute = total < 0n ? -total : total;
  const whole = absolute / 10_000n;
  const fraction = (absolute % 10_000n).toString().padStart(4, "0");
  return `${sign}${whole}.${fraction}`;
}
