/**
 * PHASE-022 (DR-P22-10) — the minimal Expo application config.
 * Source-only in the sandbox: nothing in the pnpm workspace install reads
 * this file — EAS CI and the native toolchain do (a later task refines).
 *
 * Deliberately imports nothing (not even `ExpoConfig` from "expo/config") so
 * the sandbox lint/typecheck/dependency-cruiser gates never need `expo`
 * installed (DR-P22-01: the native glue dir owns the expo toolchain). The
 * shape mirrors expo/config's ExpoConfig for the fields we pin; `extra` is
 * intentionally absent (none); `jsEngine` is the RN 0.76 / Expo 52 default
 * (Hermes), pinned explicitly for the record.
 *
 * PHASE-062 (W-223 — T-15, UX-11; D-14): THE iOS TARGET joins the android
 * platform — the Expo target over the EXISTING mobile API surface (the
 * same flows the parity suite pins). THE HONEST HEADLESS CLASS (the W-200
 * precedent, disclosed): the sandbox gates prove the config, the build
 * definition, and the parity tests; the TestFlight UPLOAD itself rides the
 * owner's on-site checklist (an Apple developer account + a signed upload
 * cannot happen from this environment) — the acceptance bar is the
 * TestFlight-READY pipeline, never a fabricated submission claim.
 */
const appConfig = {
  name: "ERP Field",
  slug: "erp-field",
  scheme: "erpfield",
  version: "0.1.0",
  platforms: ["android", "ios"] as const,
  android: {
    // placeholder applicationId — task 4-a pins the real id + signing config
    package: "com.erp.field",
  },
  ios: {
    // PHASE-062 (W-223 — UX-11): the iOS bundle id mirrors the android
    // applicationId (the reverse-DNS house shape) — the TestFlight track's
    // own identifier.
    bundleIdentifier: "com.erp.field",
  },
  jsEngine: "hermes" as const,
};

export default appConfig;
