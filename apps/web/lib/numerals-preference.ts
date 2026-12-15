/**
 * PHASE-063 (W-243 — T-13, OA-01; D-10/D-12): THE PAGE-SIDE
 * NUMERALS PREFERENCE RESOLUTION — the one server helper every
 * numeric surface's page calls: the per-user preference read
 * (ux/preferences → user_ui_preferences.numerals, the 062-stored
 * column the W-222 picker persists). NO feature-flag gate: the
 * per-user rendering preference rides the SESSION plane on every
 * plan (the master plan §0b's own least-privilege floor — the 062
 * accessibility-floor precedent: never a permission wall, never a
 * flag wall; D-12's own letter "the per-user rendering preference
 * itself rides the session plane on every plan").
 *
 * SERVER-ONLY (the server-api seam — next/headers cookies; never
 * imported from a client component). The honest degradation: a
 * FAILED preferences read falls to the column's own DEFAULT
 * 'western' (the fail-ASCII floor — a failed read never fabricates
 * Arabic-Indic digits; numeralsPreferenceOf stays the single
 * honest-read law, shared with the client-side reads).
 */
import type { UiPreferencesView } from "./api-types";
import { formatNumerals, numeralsPreferenceOf, type NumeralsPreference } from "./numerals";
import { fetchApi } from "./server-api";

/** The resolved numerals preference for the calling user — the
 * value the numeric surfaces' pages pass to their renderers (and
 * apply through formatNumerals on their server-computed display
 * strings). */
export async function resolveNumeralsPreference(): Promise<NumeralsPreference> {
  const preferences = await fetchApi<UiPreferencesView>("ux/preferences");
  return numeralsPreferenceOf(preferences.ok ? preferences.data.numerals : undefined);
}

/** The display formatter re-export — the server pages' single
 * import seam (resolve + format in one module; the client
 * components import from ./numerals directly — the pure module
 * stays the single computation source, this seam adds no math). */
export { formatNumerals };
