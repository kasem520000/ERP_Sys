import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReferralService } from "../application/referral-service";
import { ReferralConsoleService } from "../application/referral-console-service";
import type { AuditService } from "../../audit/api/audit";
import {
  InvalidReferralCodeConfigError,
  ReferralConsoleInvalidError,
  ReferralTenantNotFoundError,
} from "../domain/growth-errors";

/**
 * PHASE-065 (W-281 — T-14) · `referral-console.spec` — THE REFERRALS
 * CONSOLE's unit battery (the unit law: no DB, no Nest container — the
 * referral-service.spec's own mocking shape: the store planes faked,
 * the tenant-context seam mocked as pass-throughs):
 *
 * - (i) THE LIMIT LAW: absent → the 50 default · a numeric or numeric-
 *   string 1..100 passes · 0 / negative / 101 / a fraction / a
 *   non-numeric string are the typed ReferralConsoleInvalid refusal —
 *   never a guessed default, never a silent clamp at the seam;
 * - (ii) THE REGISTER PASS-THROUGH: the normalized limit reaches the
 *   0248 definer read verbatim + the rows pass through byte for byte;
 * - (iii) THE GENERATE PASS-THROUGH: the console act forwards the
 *   exact input shape to the W-269 service act (ONE generation engine
 *   — the F-7 one-path law; the label's blank-trim → null; the
 *   max-redemptions passthrough) and returns its row verbatim;
 * - (iv) THE AUDIT TRAIL: every generate act writes the platform
 *   ledger row platform.referrals.generated with the operator's
 *   actorId + the new row's evidence (entityId = the register row id);
 * the register read NEVER audits (the SLO law — reads never audit);
 * - (v) THE TYPED REFUSALS: the label cap (0236's varchar(120) mirrored
 *   at the seam) · the malformed tenant shape · the honest tenant
 *   not-found (the HealthTenantNotFoundError precedent class — the
 *   pre-check fires BEFORE the insert, never the raw FK violation,
 *   and the audit row never lands for a refused act) · the W-269 act's
 *   own max-redemptions floor surfacing through the pass-through.
 */

// The mocked seams: the growth store (the console's definer read + the
// tenant probe + the W-269 act's own register arms) + the
// tenant-context helpers (the platform UoW and the per-operation
// tenant scoping run as pass-throughs — the referral-service.spec
// shape verbatim).
const tenantContextMock = vi.hoisted(() => {
  const mockTx = { execute: vi.fn() };
  const openedTenantScopes: string[] = [];
  return {
    mockTx,
    openedTenantScopes,
    withPlatformScope: (fn: (tx: unknown) => Promise<unknown>) => fn(mockTx),
    withTenantOnTx: (tenantId: string, _tx: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      openedTenantScopes.push(tenantId);
      return fn(mockTx);
    },
    requireTenantContext: () => ({
      tenantId: "66030000-0000-4000-8000-0000000000aa",
      tx: mockTx,
    }),
  };
});
vi.mock("../../../infra/db/tenant-context", () => tenantContextMock);

vi.mock("../infrastructure/growth.store", () => ({
  listReferralCodes: vi.fn(),
  findReferralCodeByCode: vi.fn(),
  insertReferralCode: vi.fn(),
  incrementRedemption: vi.fn(),
  resolveReferralCodeByCode: vi.fn(),
  insertRewardCreditGrant: vi.fn(),
  insertRewardCreditApplication: vi.fn(),
  findGrantByAttribution: vi.fn(),
  creditBalance: vi.fn(),
  listRewardCredits: vi.fn(),
  platformTenantExists: vi.fn(),
  platformReferralRegister: vi.fn(),
}));

import * as growthStore from "../infrastructure/growth.store";

const platformTenantExistsMock = vi.mocked(growthStore.platformTenantExists);
const platformReferralRegisterMock = vi.mocked(growthStore.platformReferralRegister);
const resolveReferralCodeByCodeMock = vi.mocked(growthStore.resolveReferralCodeByCode);
const insertReferralCodeMock = vi.mocked(growthStore.insertReferralCode);

const TENANT_A = "66030000-0000-4000-8000-0000000000aa";
const TENANT_B = "66030000-0000-4000-8000-0000000000bb";
const OPERATOR = "66030000-0000-4000-8000-0000000000ff";
const CODE_ROW_ID = "66030000-0000-4000-8000-0000000000c1";
const UNKNOWN_TENANT = "66030000-0000-4000-8000-000000000099";

const auditMock = { recordPlatform: vi.fn() };

function codeRow(overrides?: Partial<growthStore.ReferralCodeRow>): growthStore.ReferralCodeRow {
  return {
    id: CODE_ROW_ID,
    tenantId: TENANT_A,
    code: "CONSOLE1",
    label: "the console label",
    status: "ACTIVE",
    maxRedemptions: null,
    redemptionCount: 0,
    createdAt: "2026-12-18T00:00:00.000Z",
    ...overrides,
  };
}

function registerRow(
  overrides?: Partial<growthStore.PlatformReferralRegisterRow>,
): growthStore.PlatformReferralRegisterRow {
  return {
    id: CODE_ROW_ID,
    tenantId: TENANT_A,
    code: "CONSOLE1",
    label: "the console label",
    status: "ACTIVE",
    maxRedemptions: null,
    redemptionCount: 0,
    creditBalance: "25.0000",
    createdAt: "2026-12-18T00:00:00.000Z",
    ...overrides,
  };
}

/** The REAL W-269 act inside the console seam (the F-7 one-path law —
 * the pass-through is proven by the real engine running through the
 * mocked register arms, never by a mocked generateCode). */
function makeService(): ReferralConsoleService {
  return new ReferralConsoleService(
    new ReferralService(),
    auditMock as unknown as AuditService,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  tenantContextMock.openedTenantScopes.length = 0;
});

describe("PHASE-065 W-281 (i) — the limit law (typed at the seam)", () => {
  let service: ReferralConsoleService;

  beforeEach(() => {
    service = makeService();
  });

  it("absent / empty / null render the 50 default; a numeric or numeric-string 1..100 passes", async () => {
    platformReferralRegisterMock.mockResolvedValue([]);
    for (const absent of [undefined, null, ""]) {
      await service.register(absent);
    }
    await service.register("25");
    await service.register(100);
    expect(platformReferralRegisterMock).toHaveBeenNthCalledWith(1, 50);
    expect(platformReferralRegisterMock).toHaveBeenNthCalledWith(2, 50);
    expect(platformReferralRegisterMock).toHaveBeenNthCalledWith(3, 50);
    expect(platformReferralRegisterMock).toHaveBeenNthCalledWith(4, 25);
    expect(platformReferralRegisterMock).toHaveBeenNthCalledWith(5, 100);
  });

  it("0 · negative · 101 · a fraction · a non-numeric string are the typed refusal — never a guessed default", async () => {
    for (const bad of [0, -1, 101, 1.5, "abc", "1e2", true]) {
      await expect(service.register(bad)).rejects.toBeInstanceOf(
        ReferralConsoleInvalidError,
      );
    }
    expect(platformReferralRegisterMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-065 W-281 (ii) — the register pass-through (the 0248 definer read)", () => {
  let service: ReferralConsoleService;

  beforeEach(() => {
    service = makeService();
  });

  it("the normalized limit reaches the definer read verbatim + the rows pass through byte for byte", async () => {
    const rows = [
      registerRow(),
      registerRow({
        id: "66030000-0000-4000-8000-0000000000c2",
        tenantId: TENANT_B,
        code: "CONSOLE2",
        creditBalance: "0",
        label: null,
      }),
    ];
    platformReferralRegisterMock.mockResolvedValue(rows);
    const rendered = await service.register("2");
    expect(platformReferralRegisterMock).toHaveBeenCalledWith(2);
    expect(rendered).toBe(rows);
    // The register read NEVER audits (the SLO law — reads never audit).
    expect(auditMock.recordPlatform).not.toHaveBeenCalled();
  });
});

describe("PHASE-065 W-281 (iii) — the generate pass-through (ONE engine, the F-7 law)", () => {
  let service: ReferralConsoleService;

  beforeEach(() => {
    service = makeService();
    platformTenantExistsMock.mockResolvedValue(true);
    resolveReferralCodeByCodeMock.mockResolvedValue(undefined); // every candidate free
    insertReferralCodeMock.mockImplementation(async (input) => codeRow(input));
  });

  it("forwards the exact input shape to the W-269 act and returns its row verbatim", async () => {
    const row = await service.generate(OPERATOR, {
      tenantId: TENANT_A,
      label: "  ",
      maxRedemptions: 5,
    });
    // The W-269 act's crypto-random code passes through verbatim (the
    // shape floor asserted at the insert below); everything else is
    // the register row's exact shape.
    expect(row).toEqual(codeRow({ code: row.code, label: null, maxRedemptions: 5 }));
    expect(row.code).toMatch(/^[A-Z0-9]{6,24}$/);
    // The insert ran through the W-269 act's own tenant lane (the
    // per-operation withTenantOnTx — the D-04 per-tenant-act reading).
    expect(tenantContextMock.openedTenantScopes).toEqual([TENANT_A]);
    expect(insertReferralCodeMock).toHaveBeenCalledTimes(1);
    expect(insertReferralCodeMock).toHaveBeenCalledWith({
      code: expect.stringMatching(/^[A-Z0-9]{6,24}$/),
      label: null, // the blank-trim → null (the W-269 reading)
      maxRedemptions: 5,
    });
  });

  it("a null maxRedemptions forwards the unlimited reading; an absent one stays absent", async () => {
    await service.generate(null, { tenantId: TENANT_A, maxRedemptions: null });
    expect(insertReferralCodeMock).toHaveBeenLastCalledWith({
      code: expect.any(String),
      label: null,
      maxRedemptions: null,
    });
    await service.generate(null, { tenantId: TENANT_A });
    expect(insertReferralCodeMock).toHaveBeenLastCalledWith({
      code: expect.any(String),
      label: null,
      maxRedemptions: null,
    });
  });
});

describe("PHASE-065 W-281 (iv) — the audited trail (the write act's own evidence)", () => {
  let service: ReferralConsoleService;

  beforeEach(() => {
    service = makeService();
    platformTenantExistsMock.mockResolvedValue(true);
    resolveReferralCodeByCodeMock.mockResolvedValue(undefined);
    insertReferralCodeMock.mockImplementation(async (input) =>
      codeRow({ code: input.code, label: input.label, maxRedemptions: input.maxRedemptions }),
    );
  });

  it("every generate act writes the platform.referrals.generated row with the operator's identity + the row's evidence", async () => {
    const row = await service.generate(OPERATOR, {
      tenantId: TENANT_A,
      label: "the console label",
      maxRedemptions: 3,
    });
    expect(auditMock.recordPlatform).toHaveBeenCalledTimes(1);
    expect(auditMock.recordPlatform).toHaveBeenCalledWith({
      action: "platform.referrals.generated",
      entityType: "referral_code",
      entityId: row.id,
      actorId: OPERATOR,
      after: {
        code: row.code,
        tenantId: TENANT_A,
        maxRedemptions: 3,
        label: "the console label",
      },
    });
  });

  it("the system path (actor null) records the row without an actorId — the shape-uniform evidence", async () => {
    await service.generate(null, { tenantId: TENANT_A });
    expect(auditMock.recordPlatform).toHaveBeenCalledWith(
      expect.objectContaining({ action: "platform.referrals.generated", actorId: undefined }),
    );
  });
});

describe("PHASE-065 W-281 (v) — the typed refusals (the console's own floors)", () => {
  let service: ReferralConsoleService;

  beforeEach(() => {
    service = makeService();
  });

  it("the label cap — 0236's varchar(120) mirrored at the seam — refuses BEFORE any register act", async () => {
    await expect(
      service.generate(OPERATOR, { tenantId: TENANT_A, label: "x".repeat(121) }),
    ).rejects.toBeInstanceOf(ReferralConsoleInvalidError);
    expect(platformTenantExistsMock).not.toHaveBeenCalled();
    expect(insertReferralCodeMock).not.toHaveBeenCalled();
    expect(auditMock.recordPlatform).not.toHaveBeenCalled();
  });

  it("a malformed tenant shape refuses typed BEFORE the probe (never a raw uuid cast)", async () => {
    await expect(
      service.generate(OPERATOR, { tenantId: "not-a-uuid" }),
    ).rejects.toBeInstanceOf(ReferralConsoleInvalidError);
    expect(platformTenantExistsMock).not.toHaveBeenCalled();
  });

  it("an unknown tenant is the honest typed not-found — the insert never runs, the audit row never lands", async () => {
    platformTenantExistsMock.mockResolvedValue(false);
    await expect(
      service.generate(OPERATOR, { tenantId: UNKNOWN_TENANT }),
    ).rejects.toBeInstanceOf(ReferralTenantNotFoundError);
    // The pre-check fired BEFORE the insert (the HealthTenantNotFound
    // precedent class — never the raw FK violation).
    expect(platformTenantExistsMock).toHaveBeenCalledWith(
      tenantContextMock.mockTx,
      UNKNOWN_TENANT,
    );
    expect(insertReferralCodeMock).not.toHaveBeenCalled();
    expect(auditMock.recordPlatform).not.toHaveBeenCalled();
  });

  it("the W-269 act's own max-redemptions floor surfaces through the pass-through untouched", async () => {
    platformTenantExistsMock.mockResolvedValue(true);
    await expect(
      service.generate(OPERATOR, { tenantId: TENANT_A, maxRedemptions: 0 }),
    ).rejects.toBeInstanceOf(InvalidReferralCodeConfigError);
    expect(insertReferralCodeMock).not.toHaveBeenCalled();
  });
});
