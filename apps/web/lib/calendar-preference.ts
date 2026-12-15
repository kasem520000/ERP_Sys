/**
 * PHASE-063 (W-232 — T-02, D-02/D-12): THE PAGE-SIDE PREFERENCE
 * RESOLUTION — the one server helper every dual-calendar page calls:
 * the per-user preference read (ux/preferences → user_ui_preferences.
 * calendar) resolved against the localization.hijri family flag
 * (BUSINESS+ENTERPRISE, W-230) through the effectiveCalendarPreference
 * floor — a tenant without the flag renders Gregorian-only (the
 * fail-closed floor; the flag gates the FAMILY).
 *
 * SERVER-ONLY (the server-api seam — next/headers cookies; never
 * imported from a client component). The honest degradations: a failed
 * preferences read falls to the column's own DEFAULT 'dual'; a failed
 * entitlements read falls flag-OFF (the family's fail-closed floor).
 */
import type { DerivedEntitlements, UiPreferencesView } from "./api-types";
import { fetchApi } from "./server-api";
import {
  calendarPreferenceOf,
  effectiveCalendarPreference,
  type CalendarPreference,
} from "./hijri-calendar";

/** The localization family flag that gates the dual-calendar family
 * (the closed-catalog registration W-230 delivered). */
export const HIJRI_FEATURE_FLAG = "localization.hijri";

/** The flag-gated calendar preference for the calling user — the value
 * the sampled dual-calendar surfaces pass to their renderers. */
export async function resolveCalendarPreference(): Promise<CalendarPreference> {
  const { calendar } = await resolveCalendarSurface();
  return calendar;
}

/** The full W-232 step-2 surface resolution — the flag-gated calendar
 * preference PLUS the family flag itself: the localization.hijri flag
 * gates the WHOLE family (the master plan §0b's own words — the
 * dual-calendar + PERIOD-FILTER + CLOSING-NOTES family), so the
 * Hijri-aware period filters and the PP-09 closing labels render only
 * for a flagged tenant, INDEPENDENT of the per-user display preference
 * (a flagged tenant whose user renders Gregorian-only may still FILTER
 * by a Hijri month — the preference governs the display, the flag
 * governs the family). */
export async function resolveCalendarSurface(): Promise<{
  calendar: CalendarPreference;
  hijriFamily: boolean;
}> {
  const [preferences, entitlements] = await Promise.all([
    fetchApi<UiPreferencesView>("ux/preferences"),
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  const preference = preferences.ok
    ? calendarPreferenceOf(preferences.data.calendar)
    : "dual";
  const hasFlag =
    entitlements.ok && entitlements.data.featureKeys.includes(HIJRI_FEATURE_FLAG);
  return {
    calendar: effectiveCalendarPreference(hasFlag, preference),
    hijriFamily: hasFlag,
  };
}
