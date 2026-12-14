import { describe, expect, it } from "vitest";

/**
 * PHASE-062 (W-222 — T-14, D-13): THE RENDER LADDER'S OWN LAWS —
 * pack → en → the key itself, never a crash (the packs are DATA
 * layered over the EN base; unknown keys are inert; non-string
 * values never reach the render).
 */
import { getPackedDictionary, packDirection, packLookup } from "../pack-render";
import { dictionaries } from "../dictionaries";

describe("PHASE-062 W-222 the render ladder (packLookup)", () => {
  it("the pack's string WINS over the EN base", () => {
    expect(packLookup("navHome", { navHome: "ہوم" })).toBe("ہوم");
    expect(packLookup("navHome", { navHome: "Accueil" })).toBe("Accueil");
  });

  it("a key the pack does not carry falls to the EN base", () => {
    expect(packLookup("navHome", { navSettings: "ترتیبات" })).toBe(
      dictionaries.en.navHome,
    );
    expect(packLookup("navHome", undefined)).toBe(dictionaries.en.navHome);
  });

  it("a non-string or empty pack value is INERT — the base survives (the data floor re-expressed at the render)", () => {
    expect(packLookup("navHome", { navHome: { nested: "object" } })).toBe(
      dictionaries.en.navHome,
    );
    expect(packLookup("navHome", { navHome: "" })).toBe(dictionaries.en.navHome);
    expect(packLookup("navHome", { navHome: 42 })).toBe(dictionaries.en.navHome);
  });

  it("a base hole renders the KEY ITSELF — never undefined, never a crash (the ladder's third arm)", () => {
    // The typed Dictionary cannot hole at runtime; the ladder's own
    // guard is proven by a key the EN base genuinely lacks — the
    // interface's own compile-time keys all resolve, so the arm is
    // exercised through the guard's own shape (a key absent from the
    // base object literal).
    const base = dictionaries.en as unknown as Readonly<Record<string, unknown>>;
    const probe = "localesProbeKeyThatBaseLacks";
    if (base[probe] !== undefined) {
      throw new Error("the probe key unexpectedly exists in the EN base");
    }
    expect(
      packLookup(probe as unknown as keyof typeof dictionaries.en & string, undefined),
    ).toBe(probe);
  });

  it("unknown pack KEYS are inert data (tomorrow's dictionary may know them)", () => {
    const packed = getPackedDictionary({
      navHome: "ہوم",
      aKeyTheDictionaryDoesNotKnow: "x",
    });
    expect(packed.navHome).toBe("ہوم");
    expect(packed.navSettings).toBe(dictionaries.en.navSettings);
    expect(
      (packed as unknown as Readonly<Record<string, unknown>>).aKeyTheDictionaryDoesNotKnow,
    ).toBeUndefined();
  });

  it("getPackedDictionary without a pack IS the EN base (the no-pack identity)", () => {
    expect(getPackedDictionary(undefined)).toEqual(dictionaries.en);
    expect(getPackedDictionary({})).toEqual(dictionaries.en);
  });
});

describe("PHASE-062 W-222 the direction normalization (packDirection)", () => {
  it("rtl is preserved (TB-08) and ltr proven", () => {
    expect(packDirection("rtl")).toBe("rtl");
    expect(packDirection("ltr")).toBe("ltr");
  });

  it("an unknown value degrades to ltr (the honest floor — never a crash)", () => {
    expect(packDirection(undefined)).toBe("ltr");
    expect(packDirection("ttb")).toBe("ltr");
    expect(packDirection(42)).toBe("ltr");
  });
});
