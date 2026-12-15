import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PrayerHintChip, cityUtcOffsetMinutes, prayerHintSnapshot } from "../prayer-hint-chip";
import { PRAYER_REFERENCE_CITIES, type PrayerReferenceCity } from "../../lib/prayer-times";

/**
 * PHASE-063 (W-233 — T-03, D-11; CR-33 DF-01): THE PRAYER-TIME HINT
 * CHIP's own spec — the flag-gated informational surface on the
 * deferred-post + batch-print planes. The D-11 law is asserted as a
 * RENDER property: the chip is a passive `role="status"` block with
 * no actions and no callbacks — nothing it renders can block or
 * automate anything, and its hosts' acts are covered in their own
 * specs (the print-studio batch test fires the batch WITH the chip
 * rendered).
 *
 * THE FIXED MOMENTS (the deterministic fixtures): the chip's snapshot
 * reads the clock through the runtime's own Intl zone tables — every
 * case below pins an exact epoch moment so the city-local date +
 * minute-of-day + offset are fully deterministic (the mirror's own
 * anchor pins cover the prayer-time math itself; here the fixture
 * values are the mirror's output for Riyadh 2026-12-15: Asr 14:47 ·
 * the day's window complete at 23:00 → tomorrow's Fajr 05:07).
 */

/** 2026-12-15T10:00:00Z — Riyadh 13:00 local (UTC+3, no DST). */
const MS_RIYADH_1300 = 1_797_328_800_000;
/** 2026-12-15T20:00:00Z — Riyadh 23:00 local (past Isha 18:37). */
const MS_RIYADH_2300 = 1_797_364_800_000;
/** 2026-06-21T10:00:00Z — the polar-day fixture moment. */
const MS_POLAR_DAY = 1_782_036_000_000;

const RIYADH: PrayerReferenceCity = PRAYER_REFERENCE_CITIES.find(
  (city) => city.countryCode === "SA",
)!;

/** A synthetic polar city (Tromsø-class) — the chip's typed-refusal
 * catch path (never a fabricated time). */
const POLAR_CITY: PrayerReferenceCity = {
  countryCode: "XX",
  cityEn: "Polar test",
  cityAr: "اختبار قطبي",
  latitude: 69.6492,
  longitude: 18.9553,
  utcOffsetMinutes: 120,
  timeZone: "Europe/Oslo",
};

afterEach(cleanup);

describe("PHASE-063 W-233 — the prayer-time hint chip (T-03, D-11)", () => {
  it("renders the next prayer as an informational status block — AR: the name + the clock + the city + the hints-only note + the verification chip + the official source", () => {
    render(<PrayerHintChip locale="ar" city={RIYADH} nowMs={MS_RIYADH_1300} />);
    const chip = screen.getByTestId("prayer-hint-chip");
    expect(chip.getAttribute("data-hint-state")).toBe("ok");
    expect(chip.getAttribute("role")).toBe("status");
    // Riyadh 13:00 → the next prayer is Asr 14:47 (the mirror's own anchor).
    expect(screen.getByText("العصر")).toBeTruthy();
    expect(screen.getByText("14:47")).toBeTruthy();
    expect(screen.getByText("أوقات الرياض")).toBeTruthy();
    // D-11 rendered, never narrated: the hints-only note is on the chip.
    expect(screen.getByText("للاسترشاد فقط — لا توقف أي مهمة ولا تؤتمت شيئاً ولا تعتمد عليها أي عملية.")).toBeTruthy();
    // The REQUIRES_VERIFICATION chip + the official-source link.
    expect(screen.getByText("يتطلب التحقق")).toBeTruthy();
    const source = screen.getByText("المصدر الرسمي");
    expect(source.getAttribute("href")).toBe("https://www.ummulqura.org.sa/");
    expect(source.getAttribute("target")).toBe("_blank");
    // HINTS ONLY: the chip renders no action whatsoever — no button,
    // no link other than the official source, no form control.
    expect(chip.querySelector("button")).toBeNull();
    expect(chip.querySelectorAll("a")).toHaveLength(1);
  });

  it("renders the same hint in EN (the next prayer + the city + the hints-only note)", () => {
    render(<PrayerHintChip locale="en" city={RIYADH} nowMs={MS_RIYADH_1300} />);
    const chip = screen.getByTestId("prayer-hint-chip");
    expect(chip.getAttribute("data-hint-state")).toBe("ok");
    expect(screen.getByText("Next prayer:")).toBeTruthy();
    expect(screen.getByText("Asr")).toBeTruthy();
    expect(screen.getByText("14:47")).toBeTruthy();
    expect(screen.getByText("Riyadh times")).toBeTruthy();
  });

  it("past Isha the hint is TOMORROW's Fajr, labeled — never a wrap-around guess", () => {
    render(<PrayerHintChip locale="ar" city={RIYADH} nowMs={MS_RIYADH_2300} />);
    const chip = screen.getByTestId("prayer-hint-chip");
    expect(chip.getAttribute("data-hint-state")).toBe("ok");
    expect(screen.getByText("الفجر")).toBeTruthy();
    expect(screen.getByText("05:07")).toBeTruthy();
    expect(screen.getByText("(غداً)")).toBeTruthy();
  });

  it("the polar-day typed refusal is CAUGHT — the honest unsupported note + the official source, never a fabricated time", () => {
    render(<PrayerHintChip locale="ar" city={POLAR_CITY} nowMs={MS_POLAR_DAY} />);
    const chip = screen.getByTestId("prayer-hint-chip");
    expect(chip.getAttribute("data-hint-state")).toBe("unsupported");
    expect(screen.getByText("تعذّر حساب مواقيت هذا اليوم لهذه المدينة.")).toBeTruthy();
    const source = screen.getByText("المصدر الرسمي");
    expect(source.getAttribute("href")).toBe("https://www.ummulqura.org.sa/");
  });

  it("the snapshot itself: the city-local now + the next prayer + the tomorrow wrap", () => {
    const at1300 = prayerHintSnapshot(RIYADH, MS_RIYADH_1300);
    expect(at1300.next).toEqual({ prayer: "ASR", atMinutes: 887, tomorrow: false });
    const at2300 = prayerHintSnapshot(RIYADH, MS_RIYADH_2300);
    expect(at2300.next).toEqual({ prayer: "FAJR", atMinutes: 307, tomorrow: true });
    // The DST-aware offset read: Riyadh is +180 year-round; Oslo reads
    // +120 in June (the shipped standard is the fallback, not the law).
    expect(cityUtcOffsetMinutes(RIYADH, MS_RIYADH_1300)).toBe(180);
    expect(cityUtcOffsetMinutes(POLAR_CITY, MS_POLAR_DAY)).toBe(120);
  });
});
