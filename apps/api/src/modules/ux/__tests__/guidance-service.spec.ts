import { describe, expect, it } from "vitest";

import {
  readChangelog,
  readChecklist,
  stampAct,
  submitProblemReport,
} from "../application/guidance-service";

/**
 * PHASE-062 (W-221 — T-13, D-12): the guidance service's VALIDATION
 * FLOOR (the W-211/W-214 pattern — the store's own context error,
 * never the validation error, proves the floor ACCEPTED the legal
 * shape): the act enum (the TB-15 trio), the screen route + the
 * description + the user agent + the context snapshot (the 0224 CHECK
 * shapes re-expressed at the seam), and the changelog's limit floor.
 */
describe("PHASE-062 W-221 the guidance validation floor", () => {
  it("REFUSES an act outside the TB-15 trio", async () => {
    await expect(stampAct("u1", "USER_SIGNED_UP")).rejects.toMatchObject({
      code: "GUIDANCE_INVALID",
    });
    await expect(stampAct("u1", "")).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
    await expect(stampAct("u1", undefined)).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
  });

  it("REFUSES a malformed screen route (1–200 chars — the 0224 CHECK at the seam)", async () => {
    await expect(
      submitProblemReport({ userId: "u1", screenRoute: "", description: "stuck button" }),
    ).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
    await expect(
      submitProblemReport({ userId: "u1", screenRoute: "x".repeat(201), description: "stuck button" }),
    ).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
    await expect(
      submitProblemReport({ userId: "u1", screenRoute: 42, description: "stuck button" }),
    ).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
  });

  it("REFUSES a description outside 5–5000 chars", async () => {
    await expect(
      submitProblemReport({ userId: "u1", screenRoute: "/sales/invoices", description: "no" }),
    ).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
    await expect(
      submitProblemReport({
        userId: "u1",
        screenRoute: "/sales/invoices",
        description: "x".repeat(5001),
      }),
    ).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
  });

  it("REFUSES a non-object context and a snapshot over the 16 KiB budget", async () => {
    await expect(
      submitProblemReport({
        userId: "u1",
        screenRoute: "/sales/invoices",
        description: "stuck button",
        context: ["array"],
      }),
    ).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
    const big: Record<string, string> = {};
    for (let i = 0; i < 512; i += 1) {
      big[`key${i}`] = "x".repeat(64);
    }
    await expect(
      submitProblemReport({
        userId: "u1",
        screenRoute: "/sales/invoices",
        description: "stuck button",
        context: big,
      }),
    ).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
  });

  it("REFUSES a user agent over the 300-char cap", async () => {
    await expect(
      submitProblemReport({
        userId: "u1",
        screenRoute: "/sales/invoices",
        description: "stuck button",
        userAgent: "a".repeat(301),
      }),
    ).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
  });

  it("REFUSES a changelog limit outside 1–100", async () => {
    await expect(readChangelog(0)).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
    await expect(readChangelog(101)).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
    await expect(readChangelog("not-a-number")).rejects.toMatchObject({ code: "GUIDANCE_INVALID" });
  });

  it("ACCEPTS the legal shapes — the store context error, never the validation error", async () => {
    // The checklist read's no-row ZERO STATE is the service's own
    // answer over the store's row — the store itself is still reached
    // (the ambient-context error, never a validation error, proves the
    // floor accepted the session's userId).
    await expect(readChecklist("u1")).rejects.not.toMatchObject({
      code: "GUIDANCE_INVALID",
    });
    await expect(stampAct("u1", "ITEM_CREATED")).rejects.not.toMatchObject({
      code: "GUIDANCE_INVALID",
    });
    await expect(readChangelog(50)).rejects.not.toMatchObject({ code: "GUIDANCE_INVALID" });
    await expect(readChangelog(undefined)).rejects.not.toMatchObject({
      code: "GUIDANCE_INVALID",
    });
    await expect(
      submitProblemReport({
        userId: "u1",
        screenRoute: "/sales/invoices",
        description: "the post button stays disabled",
        userAgent: "Mozilla/5.0",
        context: { locale: "ar", route: "/sales/invoices" },
      }),
    ).rejects.not.toMatchObject({ code: "GUIDANCE_INVALID" });
  });
});
