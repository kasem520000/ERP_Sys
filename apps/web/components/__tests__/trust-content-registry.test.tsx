import { describe, expect, it } from "vitest";

/**
 * PHASE-065 (W-277 — T-10, CR-35, D-17/D-11) — THE TRUST CONTENT
 * REGISTRY'S LAW TESTS: the placeholder-honest rule as STRUCTURAL,
 * pinned facts (the acceptance #7 letter — "the trust center renders
 * with NO unevidenced badge" — proven over the registry the public
 * page renders, not over prose):
 *
 * - (a) NO badge row carries evidence today — every row renders the
 *   honest "Planned" state (an `evidenceUrl` is the ONLY thing that
 *   flips the render to "Evidenced", and the owner supplies it through
 *   a reviewed content change — the sign-off gate).
 * - (b) THE TELEMETRY MIRROR — the public description's event
 *   vocabulary is EXACTLY the shipped 0237 closed set (the W-272
 *   service's domain, the W-275 adoption contract's CHECK domain);
 *   the page can never describe an event key the register refuses.
 * - (c) THE DIMENSION MIRROR — exactly the five dimension columns of
 *   the shipped register, and NO "payload" member anywhere (the
 *   structural no-payload law).
 * - (d) THE SUB-PROCESSOR DISCLOSURE GATE — every category row is
 *   undisclosed today (the owner's disclosure act flips it; no
 *   fabricated vendor names).
 */
import {
  TRUST_BADGES,
  TRUST_SUBPROCESSORS,
  TRUST_TELEMETRY_DIMENSIONS,
  TRUST_TELEMETRY_EVENT_VOCABULARY,
} from "../../lib/trust-content";

describe("PHASE-065 W-277 — the trust content registry (the placeholder-honest law)", () => {
  it("(a) NO unevidenced badge — every row carries evidenceUrl null (the owner's sign-off gate)", () => {
    expect(TRUST_BADGES.length).toBe(5);
    for (const row of TRUST_BADGES) {
      expect(row.evidenceUrl, `badge ${row.id}`).toBeNull();
    }
    // The badge id vocabulary is closed (no row can smuggle an id the
    // dictionary has no label for).
    expect(TRUST_BADGES.map((row) => row.id)).toEqual([
      "soc2-type-2",
      "iso-27001",
      "gdpr-dpa-alignment",
      "gcc-data-residency",
      "penetration-testing",
    ]);
  });

  it("(b) the telemetry mirror — the public vocabulary is EXACTLY the shipped 0237 closed set", () => {
    expect(TRUST_TELEMETRY_EVENT_VOCABULARY).toEqual([
      "module.activity",
      "report.run",
      "entity.created",
      "feature.adopted",
    ]);
  });

  it("(c) the dimension mirror — exactly the five shipped dimension columns, no payload member", () => {
    expect(TRUST_TELEMETRY_DIMENSIONS).toEqual([
      "module",
      "entity_type",
      "feature_key",
      "locale",
      "plan_key",
    ]);
    const joined = TRUST_TELEMETRY_DIMENSIONS.join(",");
    expect(joined.includes("payload")).toBe(false);
  });

  it("(d) the sub-processor disclosure gate — every category undisclosed today", () => {
    expect(TRUST_SUBPROCESSORS.length).toBe(3);
    for (const row of TRUST_SUBPROCESSORS) {
      expect(row.disclosed, `sub-processor ${row.id}`).toBe(false);
    }
  });
});
