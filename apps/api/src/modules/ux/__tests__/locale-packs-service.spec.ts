import { describe, expect, it } from "vitest";

import {
  CANONICAL_LOCALES,
  installPack,
  listExamples,
  LOCALE_PACK_CODE_PATTERN,
  MESSAGES_MAX_KEYS,
  updatePack,
  uninstallPack,
} from "../application/locale-packs-service";

/**
 * PHASE-062 (W-222 — T-14): the locale packs service's VALIDATION
 * FLOOR — the 0225 CHECK shapes re-expressed at the seam (the code
 * shape, the direction, the bilingual name, the FLAT string map,
 * the version floor) + the canonical ar/en boundary + the substrate
 * examples' own self-conformance (the Urdu rtl + the French ltr —
 * H-23's both-direction proofs).
 *
 * The store's acts (install/update/uninstall) fail on the AMBIENT
 * TENANT CONTEXT absence in a unit run — the store-context error
 * (never the validation error) proves the floor accepted the legal
 * shapes (the branding precedent).
 */
describe("PHASE-062 W-222 the locale packs validation floor", () => {
  it("REFUSES a malformed code (the BCP-47 core shape)", async () => {
    await expect(
      installPack("t1", "u1", { code: "English", name: { en: "X" }, direction: "ltr", messages: { a: "b" }, packVersion: 1 }),
    ).rejects.toMatchObject({ code: "LOCALE_PACK_INVALID" });
  });

  it("REFUSES the canonical ar/en codes (the AR/EN parity boundary — the dictionaries stay the only ar/en plane)", async () => {
    for (const code of CANONICAL_LOCALES) {
      await expect(
        installPack("t1", "u1", { code, name: { en: "X" }, direction: "ltr", messages: { a: "b" }, packVersion: 1 }),
      ).rejects.toMatchObject({ code: "LOCALE_PACK_INVALID" });
    }
  });

  it("REFUSES an unknown direction", async () => {
    await expect(
      installPack("t1", "u1", { code: "ur", name: { en: "X" }, direction: "ttb", messages: { a: "b" }, packVersion: 1 }),
    ).rejects.toMatchObject({ code: "LOCALE_PACK_INVALID" });
  });

  it("REFUSES a non-object name and an empty name map", async () => {
    await expect(
      installPack("t1", "u1", { code: "ur", name: "Urdu", direction: "rtl", messages: { a: "b" }, packVersion: 1 }),
    ).rejects.toMatchObject({ code: "LOCALE_PACK_INVALID" });
    await expect(
      installPack("t1", "u1", { code: "ur", name: {}, direction: "rtl", messages: { a: "b" }, packVersion: 1 }),
    ).rejects.toMatchObject({ code: "LOCALE_PACK_INVALID" });
  });

  it("REFUSES a nested messages value (the FLAT string map law — a non-string value has no render meaning)", async () => {
    await expect(
      installPack("t1", "u1", {
        code: "ur",
        name: { en: "Urdu" },
        direction: "rtl",
        messages: { navHome: { nested: "object" } },
        packVersion: 1,
      }),
    ).rejects.toMatchObject({ code: "LOCALE_PACK_INVALID" });
  });

  it("REFUSES an empty messages map (an empty pack installs nothing)", async () => {
    await expect(
      installPack("t1", "u1", { code: "ur", name: { en: "Urdu" }, direction: "rtl", messages: {}, packVersion: 1 }),
    ).rejects.toMatchObject({ code: "LOCALE_PACK_INVALID" });
  });

  it("REFUSES a non-integer or sub-one packVersion", async () => {
    await expect(
      installPack("t1", "u1", { code: "ur", name: { en: "Urdu" }, direction: "rtl", messages: { a: "b" }, packVersion: 0 }),
    ).rejects.toMatchObject({ code: "LOCALE_PACK_INVALID" });
    await expect(
      installPack("t1", "u1", { code: "ur", name: { en: "Urdu" }, direction: "rtl", messages: { a: "b" }, packVersion: "1" }),
    ).rejects.toMatchObject({ code: "LOCALE_PACK_INVALID" });
  });

  it("REFUSES the key-count ceiling overrun (the render payload's ceiling)", async () => {
    const messages: Record<string, string> = {};
    for (let index = 0; index < MESSAGES_MAX_KEYS + 1; index += 1) {
      messages[`k${index}`] = "v";
    }
    await expect(
      installPack("t1", "u1", { code: "ur", name: { en: "Urdu" }, direction: "rtl", messages, packVersion: 1 }),
    ).rejects.toMatchObject({ code: "LOCALE_PACK_INVALID" });
  });

  it("REFUSES a non-boolean isEnabled on the metadata update", async () => {
    await expect(updatePack("t1", "id-1", { isEnabled: "yes" })).rejects.toMatchObject({
      code: "LOCALE_PACK_INVALID",
    });
  });

  it("REFUSES a non-string id on the update and the uninstall", async () => {
    await expect(updatePack("t1", 42, { isEnabled: true })).rejects.toMatchObject({
      code: "LOCALE_PACK_INVALID",
    });
    await expect(uninstallPack("t1", null)).rejects.toMatchObject({
      code: "LOCALE_PACK_INVALID",
    });
  });

  it("the legal shapes pass validation (the store context error — never the validation error — proves the floor accepted)", async () => {
    await expect(
      installPack("t1", "u1", {
        code: "ur",
        name: { ar: "الأردية", en: "Urdu" },
        direction: "rtl",
        messages: { navHome: "ہوم" },
        packVersion: 1,
      }),
    ).rejects.not.toMatchObject({ code: "LOCALE_PACK_INVALID" });
  });

  it("accepts the dash-subtag codes the BCP-47 core allows (e.g. zh-Hans)", async () => {
    await expect(
      installPack("t1", "u1", {
        code: "zh-Hans",
        name: { en: "Simplified Chinese" },
        direction: "ltr",
        messages: { navHome: "首页" },
        packVersion: 1,
      }),
    ).rejects.not.toMatchObject({ code: "LOCALE_PACK_INVALID" });
  });
});

describe("PHASE-062 W-222 the locale pack code pattern", () => {
  it("accepts the 2–3 letter cores with optional dash subtags", () => {
    expect(LOCALE_PACK_CODE_PATTERN.test("ur")).toBe(true);
    expect(LOCALE_PACK_CODE_PATTERN.test("fr")).toBe(true);
    expect(LOCALE_PACK_CODE_PATTERN.test("zh-Hans")).toBe(true);
    expect(LOCALE_PACK_CODE_PATTERN.test("pt-BR")).toBe(true);
  });

  it("refuses the shapes outside the pattern (uppercase, spaces, bare dashes)", () => {
    expect(LOCALE_PACK_CODE_PATTERN.test("UR")).toBe(false);
    expect(LOCALE_PACK_CODE_PATTERN.test("f r")).toBe(false);
    expect(LOCALE_PACK_CODE_PATTERN.test("fr-")).toBe(false);
    expect(LOCALE_PACK_CODE_PATTERN.test("english")).toBe(false);
  });
});

describe("PHASE-062 W-222 the substrate examples (H-23's both-direction proofs)", () => {
  it("serves BOTH substrate examples — the Urdu (rtl) and the French (ltr)", () => {
    const examples = listExamples();
    expect(examples.length).toBe(2);
    const byCode = new Map(examples.map((pack) => [pack.code, pack]));
    expect(byCode.get("ur")?.direction).toBe("rtl");
    expect(byCode.get("fr")?.direction).toBe("ltr");
  });

  it("each example carries a FLAT non-empty string map + the bilingual name + the version floor", () => {
    for (const pack of listExamples()) {
      expect((pack.name.ar ?? "").length).toBeGreaterThan(0);
      expect((pack.name.en ?? "").length).toBeGreaterThan(0);
      expect(pack.packVersion).toBeGreaterThanOrEqual(1);
      const entries = Object.entries(pack.messages);
      expect(entries.length).toBeGreaterThan(0);
      for (const [key, message] of entries) {
        expect(typeof key).toBe("string");
        expect(key.length).toBeGreaterThan(0);
        expect(typeof message).toBe("string");
        expect(message.length).toBeGreaterThan(0);
      }
    }
  });

  it("the examples self-conform to the install validation floor (the installable-data law — the examples ride the SAME seam)", async () => {
    for (const pack of listExamples()) {
      await expect(
        installPack("t1", "u1", { ...pack }),
      ).rejects.not.toMatchObject({ code: "LOCALE_PACK_INVALID" });
    }
  });

  it("the examples translate the dictionary seam's own stable keys (the render ladder's overlay targets)", () => {
    for (const pack of listExamples()) {
      for (const key of Object.keys(pack.messages)) {
        expect(key).toMatch(/^[a-z][A-Za-z0-9]*$/);
      }
      // the shared shell keys both examples carry (the render preview's
      // own sample set).
      for (const key of ["appTitle", "navHome", "settingsTitle", "signOut"]) {
        expect(pack.messages[key]).toBeDefined();
      }
    }
  });
});
