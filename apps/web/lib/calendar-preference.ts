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
import type { DerivedEntitlements, TenantProfile, UiPreferencesView } from "./api-types";
import { fetchApi } from "./server-api";
import {
  calendarPreferenceOf,
  effectiveCalendarPreference,
  type CalendarPreference,
} from "./hijri-calendar";
import { PRAYER_DEFAULT_CITY, prayerReferenceCityForCountry, type PrayerReferenceCity } from "./prayer-times";

/** The localization family flag that gates the dual-calendar family
 * (the closed-catalog registration W-230 delivered). */
export const HIJRI_FEATURE_FLAG = "localization.hijri";

/** PHASE-063 (W-233 — T-03, D-11): the OPTIONAL prayer-hints sub-flag
 * — the closed catalog's own key (default OFF at the service floor:
 * "optional" by the phase doc's own letter; it rides its parent
 * family's BUSINESS+ENTERPRISE grant, disclosed at W-230). The hints
 * plane reads it through its OWN entitlements read, fail-closed OFF:
 * a failed read, an ungranted sub-flag, or an ungranted parent
 * family keeps every hint surface silent — and NOTHING operational
 * ever depends on the outcome either way (hints only, never
 * blocking). */
export const PRAYER_HINTS_FEATURE_FLAG = "localization.hijri.prayer-hints";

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

/** The resolved prayer-hints plane payload — the shipped reference
 * city the hint chips compute for. The country read rides the OWN
 * profile read: a failed profile read falls to the DEFAULT city
 * (Mecca — the method's own home; the chip names its city either
 * way, never a guess). */
export interface PrayerHintsSurface {
  readonly city: PrayerReferenceCity;
}

/** PHASE-063 (W-233 — T-03, D-11): THE PRAYER-HINTS SURFACE
 * RESOLUTION — the sub-flag's OWN entitlements read (never a
 * piggyback on another surface's cached resolution), fail-closed
 * OFF:
 *
 * - a FAILED entitlements read → null (the hints stay OFF);
 * - the sub-flag ABSENT → null (the W-230 default-OFF floor);
 * - the PARENT family flag ABSENT → null (the closed catalog's own
 *   dependency edge — the sub-flag rides its parent's grant);
 * - granted → the reference city resolved from the tenant's own
 *   country (unknown/absent → the DEFAULT Mecca).
 *
 * D-11's own law rides the return: hints ONLY — the null/nonnull
 * outcome never gates any operation; the deferred-post drain and the
 * batch-print act run identically either way (the surfaces' specs
 * assert it). */
export async function resolvePrayerHintsSurface(): Promise<PrayerHintsSurface | null> {
  const [entitlements, profile] = await Promise.all([
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
    fetchApi<TenantProfile>("tenancy/profile"),
  ]);
  if (!entitlements.ok) {
    return null;
  }
  const keys = entitlements.data.featureKeys;
  if (!keys.includes(PRAYER_HINTS_FEATURE_FLAG) || !keys.includes(HIJRI_FEATURE_FLAG)) {
    return null;
  }
  const city = prayerReferenceCityForCountry(profile.ok ? profile.data.countryCode : null);
  return { city };
}

/** The re-export the page-level callers may use (the DEFAULT city —
 * the honest fallback the failed profile read resolves to). */
export { PRAYER_DEFAULT_CITY };
