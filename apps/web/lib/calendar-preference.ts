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
  const [preferences, entitlements] = await Promise.all([
    fetchApi<UiPreferencesView>("ux/preferences"),
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  const preference = preferences.ok
    ? calendarPreferenceOf(preferences.data.calendar)
    : "dual";
  const hasFlag =
    entitlements.ok && entitlements.data.featureKeys.includes(HIJRI_FEATURE_FLAG);
  return effectiveCalendarPreference(hasFlag, preference);
}
