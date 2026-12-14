/**
 * PHASE-062 (W-222 — T-14, CR-32; H-23/OA-01): THE RENDER LADDER —
 * the pluggable additional-locale packs' render seam (D-13's own
 * law): the dictionaries' SAME get(key) seam with the pack's
 * messages layered OVER the EN base — the fallback ladder
 * pack → en → the key itself, NEVER a crash.
 *
 * THE DATA LAW (the phase doc §4's boundary, documented at
 * LOCALIZATION_ARCHITECTURE.md): packs are DATA, never dictionary
 * keys — AR/EN stay canonical (the parity rule remains
 * AR/EN-only); the render layers a pack's VALID string values over
 * the EN base for the keys the dictionary seam KNOWS (unknown keys
 * are inert data — tomorrow's dictionary may know them), and a
 * non-string or empty value never reaches the render (the service
 * floor refuses it; the render's own guard re-expresses it).
 */
import { dictionaries, type Dictionary } from "./dictionaries";

/** The direction the pack's strings render with (TB-08: the RTL
 * preserved; the French example proves LTR). */
export type PackDirection = "ltr" | "rtl";

/** A pack's messages payload as the render sees it — an untrusted
 * jsonb object (the API's validation floor already proved the
 * flat string map; the render's own guard re-expresses it: the
 * ladder NEVER trusts the payload's shape). */
export type PackMessages = Readonly<Record<string, unknown>> | undefined;

/** THE LADDER (the get(key) seam): pack → en → the key itself.
 * A missing pack entry renders the EN base; a base hole (a runtime
 * impossibility under the typed Dictionary — the honest floor
 * anyway) renders the key itself, never undefined, never a crash. */
export function packLookup(
  key: keyof Dictionary & string,
  messages: PackMessages,
): string {
  const packed = messages?.[key];
  if (typeof packed === "string" && packed.length > 0) {
    return packed;
  }
  const base = (dictionaries.en as unknown as Readonly<Record<string, unknown>>)[key];
  return typeof base === "string" && base.length > 0 ? base : key;
}

/** The full overlay — the EN base with the pack's valid string
 * values applied for the KNOWN keys only (unknown keys inert; a
 * future consumer renders the packed dictionary through the same
 * typed surface every page reads). */
export function getPackedDictionary(messages: PackMessages): Dictionary {
  const base = dictionaries.en as unknown as Readonly<Record<string, unknown>>;
  const overlay: Record<string, unknown> = { ...base };
  if (messages !== undefined) {
    for (const [key, value] of Object.entries(messages)) {
      if (typeof value === "string" && value.length > 0 && key in base) {
        overlay[key] = value;
      }
    }
  }
  return overlay as unknown as Dictionary;
}

/** The direction normalization: rtl preserved, ltr proven, an
 * unknown value degrades to ltr (the honest floor — a direction
 * the render does not know renders the neutral default, never a
 * crash). */
export function packDirection(direction: unknown): PackDirection {
  return direction === "rtl" ? "rtl" : "ltr";
}
