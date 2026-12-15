import { describe, expect, it } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  SeasonBudgetWindowError,
  SeasonPackInvalidError,
  SeasonPackStateError,
  SeasonShiftPatternError,
} from "../domain/localization-errors";
import {
  SEASON_KINDS,
  SEASON_SHIFT_PATTERN_LENGTH,
  SEASON_STATUSES,
  SEASON_TRANSITIONS,
  SEASONS_FEATURE_FLAG,
  deriveSeasonWindow,
  isIsoDate,
  isMoney,
  isUuid,
} from "../domain/season-packs";
import {
  seasonBudgetTemplateFloor,
  seasonKindFloor,
  seasonNameFloor,
  seasonShiftPatternFloor,
  seasonWindowFloor,
  spreadSeasonAmount,
} from "../application/season-packs-service";

/**
 * PHASE-063 (W-236 — T-06): THE SEASON PACKS DOMAIN SUITE — the pure
 * arms of the seasonal register:
 *
 * - (1) THE SHAPE FLOORS: the kinds, the lifecycle's frozen machine,
 *   the name/window/template/pattern validation refusals (typed,
 *   fail-closed — never a guessed season);
 * - (2) THE HIJRI DERIVATION LAW (the Umm al-Qura single source —
 *   never fabricated season data): Ramadan = the whole month 9, Eid
 *   al-Fitr = Shawwal days 1–3, Hajj = Dhul-Hijjah days 1–13, each
 *   pinned to the shipped table's own values, with the
 *   REQUIRES_VERIFICATION disclosure riding every payload + the
 *   custom-kind refusal (the owner types those windows) + the
 *   out-of-range AH surfacing the service's own typed refusal;
 * - (3) THE SPREAD: the budget materialization's Decimal-exact
 *   day-proportional spread (the remainder on the last period — the
 *   template's amount to the cent, never a rounding drift) + the
 *   no-overlap refusal;
 * - (4) THE REGISTRY ROWS: this wave's 12 route rows in
 *   ROUTE_PERMISSIONS, every one on the family's single key.
 */

describe("PHASE-063 W-236 — (1) the shape floors", () => {
  it("the kinds + the frozen lifecycle machine (draft → active → archived; no way back)", () => {
    expect([...SEASON_KINDS]).toEqual(["ramadan", "hajj", "eid", "custom"]);
    expect([...SEASON_STATUSES]).toEqual(["draft", "active", "archived"]);
    expect(SEASON_TRANSITIONS.draft).toEqual(["active"]);
    expect(SEASON_TRANSITIONS.active).toEqual(["archived"]);
    expect(SEASON_TRANSITIONS.archived).toEqual([]);
    // The family flag rides W-230's closed catalog (consumed, never
    // re-registered).
    expect(SEASONS_FEATURE_FLAG).toBe("localization.seasons");
  });

  it("the name/window/budget/pattern floors — the typed refusals", () => {
    expect(() => seasonNameFloor("")).toThrow(SeasonPackInvalidError);
    expect(() => seasonNameFloor("x".repeat(201))).toThrow(SeasonPackInvalidError);
    expect(() => seasonKindFloor("winter")).toThrow(SeasonPackInvalidError);
    expect(() => seasonKindFloor("ramadan")).not.toThrow();
    expect(() => seasonWindowFloor("2026-02-18", "2026-02-17")).toThrow(SeasonPackInvalidError);
    expect(() => seasonWindowFloor("2026-2-18", "2026-03-19")).toThrow(SeasonPackInvalidError);
    expect(() => seasonWindowFloor("2026-02-18", "2026-03-19")).not.toThrow();
    // The budget template: uuid accounts + money amounts, bounded.
    expect(() =>
      seasonBudgetTemplateFloor({ lines: [{ accountId: "not-a-uuid", amount: "100" }] }),
    ).toThrow(SeasonPackInvalidError);
    expect(() =>
      seasonBudgetTemplateFloor({
        lines: [{ accountId: "64000900-0000-4000-8000-000000000001", amount: "-5" }],
      }),
    ).toThrow(SeasonPackInvalidError);
    expect(() =>
      seasonBudgetTemplateFloor({
        lines: [{ accountId: "64000900-0000-4000-8000-000000000001", amount: "10.12345" }],
      }),
    ).toThrow(SeasonPackInvalidError);
    expect(() =>
      seasonBudgetTemplateFloor({
        lines: [
          { accountId: "64000900-0000-4000-8000-000000000001", amount: "10000.0000" },
        ],
      }),
    ).not.toThrow();
    // The shift pattern: EXACTLY 7 entries, a shift uuid or null.
    expect(() => seasonShiftPatternFloor(["x"])).toThrow(SeasonShiftPatternError);
    expect(() => seasonShiftPatternFloor(new Array(8).fill(null))).toThrow(SeasonShiftPatternError);
    expect(() =>
      seasonShiftPatternFloor(["64000900-0000-4000-8000-000000000001", null, null, null, null, null, null]),
    ).not.toThrow();
    expect(SEASON_SHIFT_PATTERN_LENGTH).toBe(7);
    // The lifecycle refusal's own shape (constructed, not thrown here —
    // the frozen machine's message names the illegal move).
    const stateError = new SeasonPackStateError({ packId: "p", from: "archived", to: "active" });
    expect(stateError).toBeInstanceOf(SeasonPackStateError);
    expect(stateError.message).toContain("archived → active is not a legal transition");
    expect(isIsoDate("2026-02-18")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isUuid("64000900-0000-4000-8000-000000000001")).toBe(true);
    expect(isMoney("12.3456")).toBe(true);
    expect(isMoney("12.34567")).toBe(false);
  });
});

describe("PHASE-063 W-236 — (2) the Hijri derivation law (the Umm al-Qura single source)", () => {
  it("Ramadan = the WHOLE month 9 — 1447 AH pinned to the shipped table's own bounds", () => {
    const window = deriveSeasonWindow({ kind: "ramadan", ah: 1447 });
    expect(window.startIso).toBe("2026-02-18");
    expect(window.endIso).toBe("2026-03-19");
    expect(window.lengthDays).toBe(30);
    expect(window.hijriMonth).toEqual({ ah: 1447, month: 9, nameEn: "Ramadan", nameAr: "رمضان" });
    expect(window.source).toBe("umm-alqura-tabular");
    expect(window.requiresVerification).toBe(true);
  });

  it("Eid al-Fitr = Shawwal days 1–3 · Hajj = Dhul-Hijjah days 1–13 — the 1447/1448 pins", () => {
    const eid = deriveSeasonWindow({ kind: "eid", ah: 1447 });
    expect(eid.startIso).toBe("2026-03-20");
    expect(eid.endIso).toBe("2026-03-22");
    expect(eid.lengthDays).toBe(3);
    expect(eid.hijriMonth.month).toBe(10);
    const eid1448 = deriveSeasonWindow({ kind: "eid", ah: 1448 });
    expect(eid1448.startIso).toBe("2027-03-10");
    expect(eid1448.endIso).toBe("2027-03-12");
    const hajj = deriveSeasonWindow({ kind: "hajj", ah: 1447 });
    expect(hajj.startIso).toBe("2026-05-18");
    expect(hajj.endIso).toBe("2026-05-30");
    expect(hajj.lengthDays).toBe(13);
    expect(hajj.hijriMonth.month).toBe(12);
  });

  it("the disclosure rides every derived window (bilingual, REQUIRES_VERIFICATION)", () => {
    const window = deriveSeasonWindow({ kind: "ramadan", ah: 1447 });
    expect(window.noteEn).toContain("Umm al-Qura");
    expect(window.noteAr).toContain("أم القرى");
    expect(window.requiresVerification).toBe(true);
  });

  it("a custom season is NEVER derived — the owner types the window", () => {
    expect(() => deriveSeasonWindow({ kind: "custom", ah: 1447 })).toThrow(
      /custom season window is never derived/,
    );
  });

  it("an AH outside the shipped 1340–1500 table surfaces the service's own typed refusal (never a fabricated window)", () => {
    expect(() => deriveSeasonWindow({ kind: "ramadan", ah: 1501 })).toThrow(
      /outside the shipped tabular range/,
    );
    expect(() => deriveSeasonWindow({ kind: "ramadan", ah: 1339 })).toThrow(
      /outside the shipped tabular range/,
    );
  });
});

describe("PHASE-063 W-236 — (3) the seasonal budget spread (Decimal-exact, the remainder on the last)", () => {
  const PERIODS = [
    { id: "period-01", startDate: "2026-01-01", endDate: "2026-01-31" },
    { id: "period-02", startDate: "2026-02-01", endDate: "2026-02-28" },
    { id: "period-03", startDate: "2026-03-01", endDate: "2026-03-31" },
    { id: "period-04", startDate: "2026-04-01", endDate: "2026-04-30" },
  ];

  it("a window inside ONE period carries the whole amount on that period", () => {
    const spread = spreadSeasonAmount("1000.0000", PERIODS, "2026-01-05", "2026-01-20");
    expect(spread).toEqual([{ fiscalPeriodId: "period-01", amount: "1000.0000" }]);
  });

  it("a window spanning periods splits by overlap days — the total is the template amount TO THE CENT", () => {
    // Ramadan 1447: 2026-02-18 … 2026-03-19 — 11 days of February +
    // 19 days of March = 30 overlap days over 100,000.0000.
    const spread = spreadSeasonAmount("100000.0000", PERIODS, "2026-02-18", "2026-03-19");
    expect(spread).toHaveLength(2);
    const feb = spread.find((row) => row.fiscalPeriodId === "period-02")!;
    const mar = spread.find((row) => row.fiscalPeriodId === "period-03")!;
    expect(feb.amount).toBe("36666.6667"); // 11/30 × 100000 → 36666.6667 (4dp half-up)
    expect(mar.amount).toBe("63333.3333"); // the exact remainder
    const total = Number(feb.amount) + Number(mar.amount);
    expect(total).toBe(100000);
  });

  it("a window overlapping NO period of the year is the typed refusal's own precondition (the empty spread)", () => {
    expect(spreadSeasonAmount("100.0000", PERIODS, "2027-06-01", "2027-06-30")).toEqual([]);
    // The service's own typed error shape (constructed, not thrown here
    // — the DB spec proves the seam end-to-end).
    const windowError = new SeasonBudgetWindowError({
      packId: "p",
      fiscalYearId: "y",
      windowStart: "2027-06-01",
      windowEnd: "2027-06-30",
      reason: "NO_OVERLAPPING_PERIOD",
    });
    expect(windowError).toBeInstanceOf(SeasonBudgetWindowError);
    expect(windowError.message).toContain("overlaps no period of fiscal year y");
  });
});

describe("PHASE-063 W-236 — (4) the registry rows (this wave's own route ledger)", () => {
  it("ROUTE_PERMISSIONS carries the twelve season rows — every one on the family's single key", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) =>
      rule.path.startsWith("/api/v1/localization/season-"),
    );
    // PHASE-063 (W-236): 1,742 → 1,754 — the pack CRUD (POST/GET/PATCH
    // + the two lifecycle acts) + the demand profiles (list/upsert/
    // remove) + the budget materialize + the shift apply + the window
    // derivation read. All on localization.seasons.manage (the plan's
    // family-key reading, the sales.rebates precedent).
    expect(rows).toHaveLength(12);
    expect(new Set(rows.map((rule) => rule.permission))).toEqual(
      new Set(["localization.seasons.manage"]),
    );
    expect(rows.map((rule) => `${rule.method} ${rule.path}`)).toEqual([
      "POST /api/v1/localization/season-packs",
      "GET /api/v1/localization/season-packs",
      "GET /api/v1/localization/season-packs/:id",
      "PATCH /api/v1/localization/season-packs/:id",
      "POST /api/v1/localization/season-packs/:id/activate",
      "POST /api/v1/localization/season-packs/:id/archive",
      "GET /api/v1/localization/season-packs/:id/demand-profiles",
      "PUT /api/v1/localization/season-packs/:id/demand-profiles",
      "DELETE /api/v1/localization/season-packs/:id/demand-profiles/:itemId",
      "POST /api/v1/localization/season-packs/:id/budget",
      "POST /api/v1/localization/season-packs/:id/shift-pattern",
      "GET /api/v1/localization/season-windows",
    ]);
  });
});
