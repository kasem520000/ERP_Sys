import { beforeEach, describe, expect, it, vi } from "vitest";

import { tafqeetOnScreenLine } from "../application/tafqeet-on-screen";
import * as tenancyStore from "../../tenancy/infrastructure/tenancy.store";

/**
 * PHASE-063 (W-235 — T-05, DF-03): THE ON-SCREEN TAFQEET SEAM — the
 * server-side payload enrichment the in-app document detail surfaces
 * consume (the invoice entity card's amount-in-words row · the journal
 * detail's Σ total row). The mocked seam's resolved values assert the
 * seam's own laws:
 *
 * - THE FLAG GATE: localization.tafqeet (default-ON, the tenant
 *   off-switch) — an unflagged tenant or no active tenant renders NO
 *   line.
 * - THE FAIL-CLOSED DOCUMENT BOUNDARY: a typed narrator refusal (an
 *   unmapped currency · a malformed amount · a negative) renders NO
 *   line, never a guessed wording — and the view never breaks.
 * - THE REVIEW RIDER: the honest pending notice rides while the W-234
 *   sign-off record is PENDING.
 */

const TENANT_ID = "018f8000-0000-7000-8000-0000000000b";

vi.mock("../../tenancy/infrastructure/tenancy.store", () => ({
  tenantActiveEntitlements: vi.fn(),
}));

const tenancyMock = vi.mocked(tenancyStore);

beforeEach(() => {
  vi.clearAllMocks();
  tenancyMock.tenantActiveEntitlements.mockResolvedValue([
    { id: "e1", tenantId: TENANT_ID, featureKey: "localization.tafqeet", source: "plan", expiresAt: null },
  ]);
});

describe("PHASE-063 W-235 — the on-screen Tafqeet seam (the document detail payloads)", () => {
  it("narrates the document total with the pending rider for a flagged tenant", async () => {
    // 1234.56 SAR — the W-234 golden set's own flagship row.
    const line = await tafqeetOnScreenLine(TENANT_ID, "1234.5600", "SAR");
    expect(line).toEqual({
      words: "ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً",
      pendingReview: true,
    });
  });

  it("renders NO line for a tenant without the localization.tafqeet flag (the off-switch)", async () => {
    tenancyMock.tenantActiveEntitlements.mockResolvedValue([
      { id: "e2", tenantId: TENANT_ID, featureKey: "sales.rebates", source: "plan", expiresAt: null },
    ]);
    const line = await tafqeetOnScreenLine(TENANT_ID, "1234.56", "SAR");
    expect(line).toBeUndefined();
  });

  it("renders NO line without an active tenant (no cross-tenant fabrication)", async () => {
    const line = await tafqeetOnScreenLine(null, "1234.56", "SAR");
    expect(line).toBeUndefined();
    // The entitlements read never even fires.
    expect(tenancyMock.tenantActiveEntitlements).not.toHaveBeenCalled();
  });

  it("degrades honestly on a failed entitlements read — no line, never a broken view", async () => {
    tenancyMock.tenantActiveEntitlements.mockRejectedValue(new Error("db down"));
    const line = await tafqeetOnScreenLine(TENANT_ID, "1234.56", "SAR");
    expect(line).toBeUndefined();
  });

  it("degrades honestly on a typed narrator refusal — an unmapped currency renders NO line", async () => {
    // USD is outside the shipped nine-code map — the honest absent line.
    const line = await tafqeetOnScreenLine(TENANT_ID, "1234.56", "USD");
    expect(line).toBeUndefined();
  });

  it("degrades honestly on a malformed amount — never a guessed wording", async () => {
    const line = await tafqeetOnScreenLine(TENANT_ID, "12,34.56", "SAR");
    expect(line).toBeUndefined();
  });

  it("degrades honestly on a negative amount — a legal narration never renders a minus", async () => {
    const line = await tafqeetOnScreenLine(TENANT_ID, "-5.00", "SAR");
    expect(line).toBeUndefined();
  });

  it("narrates the journal-class total in an alternate shipped currency (the entry's own currency)", async () => {
    // 1.002 KWD — the fils grid (minorPerMajor 1000), the golden set's
    // own 3-digit-minor row: «دينار واحد وفلسان» (the final-1
    // absorption into the noun phrase).
    const line = await tafqeetOnScreenLine(TENANT_ID, "1.002", "KWD");
    expect(line?.words).toBe("دينار واحد وفلسان");
    expect(line?.pendingReview).toBe(true);
  });
});
