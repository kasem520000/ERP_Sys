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
 * blocking).
 *
 * THE 2026-12-15 W-244 KEY-SHAPE CORRECTION (the F1 underscore law):
 * the underscore spelling `prayer_hints` — the 0006 entitlements
 * key-shape floor refuses hyphenated segments, and the W-244 full DB
 * sweep caught every registration/trial entitlement materialization
 * failing on the W-230 hyphenated spelling (migration 0232's data-only
 * rename at every site, the third instance of the class after
 * `ic_trade` and `bi_feeds`). */
export const PRAYER_HINTS_FEATURE_FLAG = "localization.hijri.prayer_hints";

/** PHASE-063 (W-235 — T-05, D-04): THE TAFQEET FLAG — the closed
 * catalog's own key (default-ON for Arabic document prints with the
 * TENANT off-switch; registered at W-230, CONSUMED at the surfaces —
 * never re-registered). The on-screen money surfaces read it through
 * its OWN entitlements read, fail-closed OFF: a failed read or an
 * unflagged tenant keeps every narration surface silent (the absent
 * line is the honest floor, never an error surface). */
export const TAFQEET_FEATURE_FLAG = "localization.tafqeet";

/** PHASE-063 (W-236 — T-06, D-05): THE SEASONS FLAG — the closed
 * catalog's own family key `localization.seasons` (W-230's
 * registration, CONSUMED at the season surfaces — never
 * re-registered). The seasonal board reads it through its OWN
 * entitlements read, fail-closed OFF (the resolveTafqeetSurface
 * precedent):
 *
 * - a FAILED entitlements read → false (the board renders the honest
 *   not-enabled state, never an error page);
 * - the flag ABSENT → false (the W-230 closed catalog's own tenant
 *   off-switch — an unflagged tenant gets NO seasonal surfaces);
 * - granted → true (the board renders; the API's own
 *   RequireFeature/RequirePermissions gates stay the WRITE floor —
 *   the page's flag read is the honest display floor, never the
 *   enforcement). */
export const SEASONS_FEATURE_FLAG = "localization.seasons";

/** PHASE-063 (W-239 — T-09, D-06): THE ISLAMIC FINANCE FLAG — the
 * closed catalog's own family key `localization.islamic_finance`
 * (W-230's registration with the 0231 underscore spelling, CONSUMED
 * at the murabaha/tawarruq surfaces — never re-registered). The
 * family's boards read it through their OWN entitlements read,
 * fail-closed OFF (the resolveSeasonsSurface precedent):
 *
 * - a FAILED entitlements read → false (the honest not-enabled
 *   state, never an error page — the api's own RequireFeature
 *   gates stay the enforcement floor either way);
 * - the flag ABSENT → false (the W-230 closed catalog's tenant
 *   off-switch — an unflagged tenant gets NO islamic-finance
 *   surfaces);
 * - granted → true (the board + the contract card render).
 *
 * The pages' own permission reads (the session payload's
 * localization.islamic-finance.manage / .post keys) govern the WRITE
 * affordances independently — the flag gates the FAMILY, the two keys
 * gate the ACTS (the SoD author/post split at the affordance floor). */
export const ISLAMIC_FINANCE_FEATURE_FLAG = "localization.islamic_finance";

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

/** PHASE-063 (W-235 — T-05, D-04): THE ON-SCREEN TAFQEET SURFACE
 * RESOLUTION — the localization.tafqeet entitlement read for the
 * CLIENT-side money surfaces (the POS counter's live cart total —
 * computed in the browser before any server document exists, so the
 * narration rides the client mirror of the W-234 platform), the
 * resolvePrayerHintsSurface precedent's own fail-closed shape:
 *
 * - a FAILED entitlements read → false (the narration stays OFF);
 * - the flag ABSENT → false (the W-230 tenant off-switch — the
 *   unflagged tenant renders NO line on any surface);
 * - granted → true (the surfaces then narrate through the mirror
 *   and degrade line-by-line at their own fail-closed floors — a
 *   typed narrator refusal still renders NO line).
 *
 * The outcome never gates any operation: the cart, the tender act,
 * and the sale all run identically either way (the narration is a
 * display line, never a wall). */
export async function resolveTafqeetSurface(): Promise<boolean> {
  const entitlements = await fetchApi<DerivedEntitlements>("tenancy/entitlements");
  if (!entitlements.ok) {
    return false;
  }
  return entitlements.data.featureKeys.includes(TAFQEET_FEATURE_FLAG);
}

/** PHASE-063 (W-236 — T-06, D-05): THE SEASONS SURFACE RESOLUTION —
 * the localization.seasons family-flag entitlement read for the
 * seasonal board's pages (the resolveTafqeetSurface precedent's own
 * fail-closed OFF shape):
 *
 * - a FAILED entitlements read → false (the honest not-enabled
 *   state, never an error page — the API's own gates stay the
 *   enforcement floor either way);
 * - the flag ABSENT → false (the W-230 closed catalog's tenant
 *   off-switch — an unflagged tenant gets NO seasonal surfaces);
 * - granted → true (the board + the pack cards render).
 *
 * The page's own permission read (localization.seasons.manage from
 * the session payload) governs the WRITE affordances independently —
 * the flag gates the FAMILY, the permission gates the ACTS. */
export async function resolveSeasonsSurface(): Promise<boolean> {
  const entitlements = await fetchApi<DerivedEntitlements>("tenancy/entitlements");
  if (!entitlements.ok) {
    return false;
  }
  return entitlements.data.featureKeys.includes(SEASONS_FEATURE_FLAG);
}

/** The re-export the page-level callers may use (the DEFAULT city —
 * the honest fallback the failed profile read resolves to). */
export { PRAYER_DEFAULT_CITY };

/** PHASE-063 (W-239 — T-09, D-06): THE ISLAMIC FINANCE SURFACE
 * RESOLUTION — the localization.islamic_finance family-flag entitlement
 * read for the murabaha/tawarruq board + contract card pages (the
 * resolveSeasonsSurface precedent's own fail-closed OFF shape):
 *
 * - a FAILED entitlements read → false (the honest not-enabled state,
 *   never an error page — the api's own RequireFeature gates stay the
 *   enforcement floor either way);
 * - the flag ABSENT → false (the W-230 closed catalog's tenant
 *   off-switch — an unflagged tenant gets NO islamic-finance surfaces);
 * - granted → true (the board + the card render).
 *
 * The pages' own permission reads govern the acts independently: the
 * AUTHORING affordances ride localization.islamic-finance.manage, the
 * TWO financial acts (the contract post + the installment settle) ride
 * the SoD poster key localization.islamic-finance.post — the flag
 * gates the FAMILY, the two keys gate the ACTS. */
export async function resolveIslamicFinanceSurface(): Promise<boolean> {
  const entitlements = await fetchApi<DerivedEntitlements>("tenancy/entitlements");
  if (!entitlements.ok) {
    return false;
  }
  return entitlements.data.featureKeys.includes(ISLAMIC_FINANCE_FEATURE_FLAG);
}
