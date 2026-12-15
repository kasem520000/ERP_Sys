/**
 * PHASE-063 (W-236 — T-06, DF-02): the season packs board's pure label
 * helpers — the kind/status label maps the register list, the pack card,
 * and the create form share (the messages.ts pure-presentation class:
 * server pages and client components import these alike, never a client
 * boundary). The kind/status vocabularies are the 0229 CHECK's own four
 * kinds + the frozen lifecycle's three states, re-expressed at the view
 * seam exactly as the api's domain carries them.
 */
import type { Dictionary } from "../i18n/dictionaries";
import type { SeasonKind, SeasonStatus } from "./api-types";

/** The four season kinds in the register's own stable order. */
export const SEASON_KIND_ORDER: readonly SeasonKind[] = ["ramadan", "hajj", "eid", "custom"];

/** The lifecycle states in the frozen machine's own order. */
export const SEASON_STATUS_ORDER: readonly SeasonStatus[] = ["draft", "active", "archived"];

export function seasonKindLabel(d: Dictionary, kind: SeasonKind | string): string {
  switch (kind) {
    case "ramadan":
      return d.seasonPacksKindRamadan;
    case "hajj":
      return d.seasonPacksKindHajj;
    case "eid":
      return d.seasonPacksKindEid;
    default:
      return d.seasonPacksKindCustom;
  }
}

export function seasonStatusLabel(d: Dictionary, status: SeasonStatus | string): string {
  switch (status) {
    case "draft":
      return d.seasonPacksStatusDraft;
    case "active":
      return d.seasonPacksStatusActive;
    default:
      return d.seasonPacksStatusArchived;
  }
}

/** The create form's kind options (the four kinds, the register's order). */
export function seasonKindOptions(d: Dictionary): { value: string; label: string }[] {
  return SEASON_KIND_ORDER.map((kind) => ({ value: kind, label: seasonKindLabel(d, kind) }));
}

/** The register's status filter options (the frozen machine's own states). */
export function seasonStatusOptions(d: Dictionary): { value: string; label: string }[] {
  return SEASON_STATUS_ORDER.map((status) => ({ value: status, label: seasonStatusLabel(d, status) }));
}

/** The status badge's tone class (the locale-packs-board's own status
 * span precedent: active renders the success chip, draft the neutral
 * gray, archived the muted gray). */
export function seasonStatusClass(status: SeasonStatus | string): string {
  switch (status) {
    case "active":
      return "rounded bg-success-100 px-2 py-0.5 text-xs text-success-800";
    case "draft":
      return "rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600";
    default:
      return "rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-400";
  }
}

/** The 7-entry weekly pattern's weekday labels in the 045 engine's own
 * ISO order (Monday…Sunday — the applyRotation contract's law). */
export function seasonPatternDayLabels(d: Dictionary): readonly string[] {
  return [
    d.seasonPacksPatternMon,
    d.seasonPacksPatternTue,
    d.seasonPacksPatternWed,
    d.seasonPacksPatternThu,
    d.seasonPacksPatternFri,
    d.seasonPacksPatternSat,
    d.seasonPacksPatternSun,
  ];
}
