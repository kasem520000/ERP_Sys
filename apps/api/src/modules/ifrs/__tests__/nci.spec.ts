import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  computeConsolidatedLines,
  type EliminationEffectLine,
  type MemberExtractLine,
} from "../../consolidation/application/consolidation-math";
import {
  computeNciSplit,
  NCI_EVIDENCE_MAX_LENGTH,
  NCI_PERCENTAGE_SHAPE,
  nciEvidenceFloor,
  NciService,
  nciPercentageFloor,
} from "../application/nci-service";
import {
  NciConsolidationRunNotFoundError,
  NciGoodwillInconsistentError,
  NciGroupEntityNotFoundError,
  NciGroupEntityStatusInvalidError,
  NciOwnershipComplementError,
  NciOwnershipEvidenceRequiredError,
  NciOwnershipInputInvalidError,
  NciOwnershipNotFormalizedError,
} from "../domain/ifrs-errors";
import type { NciOwnershipRow, PartialCombinationRef } from "../infrastructure/nci.store";
import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";

/**
 * PHASE-067 (W-310 — T-09, CR-43, L2-16/IFRS 10/IFRS 3) · `nci.spec` —
 * THE NCI family's unit battery (the unit law: no DB, no Nest container
 * — the hyperinflation/actuarial spec precedent verbatim: the store
 * plane faked, the service constructed direct with the audit mock):
 *
 * - (i) **THE PURE NCI SPLIT MATH** — the exact IFRS 10 presentation
 *   arithmetic on frozen fixtures (the 80/20 worked example; the
 *   complement law on the rounding case; the honest not-formalized
 *   posture; the loss arm; the eliminations riding the group plane;
 *   **THE INV-026 EXTENSION** — the ownership split reconciling back
 *   to the machinery's own consolidated fold, and the FAIL posture on
 *   a tampered fold);
 * - (ii) **THE OWNERSHIP REGISTER** — the formalization act (the three
 *   0264 §3 additive columns; **THE D-05 OWNERSHIP EVIDENCE LAW** +
 *   the band/shape floors + **THE DR-006 COMPLEMENT LAW** + **THE
 *   PARTIAL-GOODWILL CONSISTENCY GATE** — each the typed refusal with
 *   ZERO writes) + the revoke act (the honest NULLs + the no-op
 *   refusal) + the honest not-found/status floors;
 * - (iii) **THE SPLIT PRESENTATION + THE GOODWILL BOARD** — the
 *   presentation act over the 034 machinery's OWN snapshot (the
 *   figures + the reconciliation) + its honest not-found + the
 *   partial-goodwill consistency verdicts over the W-304 fold;
 * - (iv) THE STANDING COUNT PIN (this wave's own site).
 */

// The mocked store plane (the hyperinflation.spec shape — the 0264 §3
// columns' ONLY door + the read-only probes): every function faked;
// the service's module-level import binds here.
vi.mock("../infrastructure/nci.store", () => ({
  listOwnershipBoard: vi.fn(),
  findOwnershipRow: vi.fn(),
  formalizeGroupEntityOwnership: vi.fn(),
  revokeGroupEntityOwnership: vi.fn(),
  findLatestCompletedSnapshot: vi.fn(),
  listCompletedPartialCombinations: vi.fn(),
  listCompletedPartialCombinationsForAcquiree: vi.fn(),
}));

// The W-304 fold's own probes (the goodwill board's read-only sources).
vi.mock("../infrastructure/combination.store", () => ({
  foldPpaTotals: vi.fn(),
  findGroupEntityById: vi.fn(),
}));

vi.mock("../infrastructure/goodwill.store", () => ({
  findGoodwillById: vi.fn(),
}));

import * as store from "../infrastructure/nci.store";
import { foldPpaTotals } from "../infrastructure/combination.store";
import { findGoodwillById } from "../infrastructure/goodwill.store";

const listOwnershipBoardMock = vi.mocked(store.listOwnershipBoard);
const findOwnershipRowMock = vi.mocked(store.findOwnershipRow);
const formalizeGroupEntityOwnershipMock = vi.mocked(store.formalizeGroupEntityOwnership);
const revokeGroupEntityOwnershipMock = vi.mocked(store.revokeGroupEntityOwnership);
const findLatestCompletedSnapshotMock = vi.mocked(store.findLatestCompletedSnapshot);
const listCompletedPartialCombinationsMock = vi.mocked(store.listCompletedPartialCombinations);
const listCompletedPartialCombinationsForAcquireeMock = vi.mocked(
  store.listCompletedPartialCombinationsForAcquiree,
);
const foldPpaTotalsMock = vi.mocked(foldPpaTotals);
const findGoodwillByIdMock = vi.mocked(findGoodwillById);

const ACTOR = "67100000-0000-4000-8000-0000000000aa";
const ENTITY_ID = "67100000-0000-4000-8000-0000000000e1";
const GROUP_ID = "67100000-0000-4000-8000-0000000000g1";
const MEMBER_TENANT = "67100000-0000-4000-8000-0000000000m1";
const OTHER_MEMBER = "67100000-0000-4000-8000-0000000000m2";
const PERIOD_ID = "67100000-0000-4000-8000-0000000000p1";
const RUN_ID = "67100000-0000-4000-8000-0000000000r1";
const COMBINATION_ID = "67100000-0000-4000-8000-0000000000c1";
const GOODWILL_ID = "67100000-0000-4000-8000-0000000000w1";

const EVIDENCE =
  "the shareholders' agreement §7 + the share register extract 2026-06-30 (the official registrar)";

/** The frozen ownership-register row (the 034 machinery's own member
 * row read through the ownership plane — the honest NULLs the register
 * is born with). */
function ownershipRow(overrides?: Partial<NciOwnershipRow>): NciOwnershipRow {
  return {
    id: ENTITY_ID,
    groupId: GROUP_ID,
    groupName: "Gulf Trading Group",
    groupBaseCurrency: "SAR",
    memberTenantId: MEMBER_TENANT,
    memberName: "Group Member B (SAR)",
    ownershipPercent: "80.0000",
    nciPercentage: null,
    ownershipEvidence: null,
    ownershipFormalizedAt: null,
    includeFrom: "2026-01-01",
    status: "ACTIVE",
    note: null,
    noteAr: null,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

/** The frozen SAR-member extract (its own translated statement in the
 * consolidated fold — DR cash 2,000 / CR sales 2,000). */
const SAR_EXTRACTS: MemberExtractLine[] = [
  {
    memberTenantId: MEMBER_TENANT,
    accountCode: "1111",
    accountType: "ASSET",
    purposeKey: "CASH",
    amounts: { debit: "2000.0000", credit: "0.0000" },
  },
  {
    memberTenantId: MEMBER_TENANT,
    accountCode: "4100",
    accountType: "REVENUE",
    purposeKey: "SALES_REVENUE",
    amounts: { debit: "0.0000", credit: "2000.0000" },
  },
];

/** The frozen USD-member extract (the translated statement — 1,000 USD
 * cash at 3.75 → 3,750 SAR in the group currency). */
const USD_EXTRACTS: MemberExtractLine[] = [
  {
    memberTenantId: OTHER_MEMBER,
    accountCode: "1111",
    accountType: "ASSET",
    purposeKey: "CASH",
    amounts: { debit: "3750.0000", credit: "0.0000" },
  },
  {
    memberTenantId: OTHER_MEMBER,
    accountCode: "4100",
    accountType: "REVENUE",
    purposeKey: "SALES_REVENUE",
    amounts: { debit: "0.0000", credit: "3750.0000" },
  },
];

/** The frozen elimination set (the P&L-bearing unrealized intercompany
 * profit: DR the intercompany sales 300 / CR the cash-position asset
 * 300 — the parent's consolidation books). */
const ELIMINATIONS: EliminationEffectLine[] = [
  {
    eliminationId: "67100000-0000-4000-8000-0000000000x1",
    eliminationNo: "EL-0001",
    accountCode: "4100",
    purposeKey: null,
    amounts: { debit: "300.0000", credit: "0.0000" },
  },
  {
    eliminationId: "67100000-0000-4000-8000-0000000000x1",
    eliminationNo: "EL-0001",
    accountCode: "1111",
    purposeKey: null,
    amounts: { debit: "0.0000", credit: "300.0000" },
  },
];

/** The fresh NCI service with the audit mock. */
function newHarness() {
  const audit = { record: vi.fn() };
  return { audit, service: new NciService(audit as never) };
}

beforeEach(() => {
  vi.clearAllMocks();
});

// -- (i) the pure NCI split math ----------------------------------------------

describe("PHASE-067 W-310 (i) — THE PURE NCI SPLIT MATH (the exact IFRS 10 presentation arithmetic)", () => {
  it("THE 80/20 WORKED EXAMPLE — the formalized NCI splits the member's profit and equity contributions exactly", () => {
    const consolidated = computeConsolidatedLines(SAR_EXTRACTS, []);
    const result = computeNciSplit({
      members: [
        {
          memberTenantId: MEMBER_TENANT,
          memberName: "Group Member B (SAR)",
          ownershipPercent: "80.0000",
          nciPercentage: "20.0000",
        },
      ],
      memberExtracts: SAR_EXTRACTS,
      eliminations: [],
      consolidated,
    });
    const member = result.members[0]!;
    expect(member.profitContribution).toBe("2000.0000");
    expect(member.equityContribution).toBe("2000.0000");
    expect(member.parentShareOfProfit).toBe("1600.0000");
    expect(member.nciShareOfProfit).toBe("400.0000");
    expect(member.parentShareOfEquity).toBe("1600.0000");
    expect(member.nciShareOfEquity).toBe("400.0000");
    expect(member.formalized).toBe(true);
    expect(result.totals.consolidatedProfit).toBe("2000.0000");
    expect(result.totals.nciShareOfProfit).toBe("400.0000");
    expect(result.totals.parentShareOfProfit).toBe("1600.0000");
    expect(result.reconciliation.profitStatus).toBe("PASS");
    expect(result.reconciliation.equityStatus).toBe("PASS");
  });

  it("THE COMPLEMENT LAW on the rounding case — the parent share rounds at 4dp HALF_UP, the NCI leg takes the EXACT complement (parent + NCI == the contribution, never a rounding residual)", () => {
    const extracts: MemberExtractLine[] = [
      {
        memberTenantId: MEMBER_TENANT,
        accountCode: "4100",
        accountType: "REVENUE",
        purposeKey: "SALES_REVENUE",
        amounts: { debit: "0.0000", credit: "1000.0001" },
      },
    ];
    const result = computeNciSplit({
      members: [
        {
          memberTenantId: MEMBER_TENANT,
          memberName: null,
          ownershipPercent: "33.3333",
          nciPercentage: "66.6667",
        },
      ],
      memberExtracts: extracts,
      eliminations: [],
      consolidated: computeConsolidatedLines(extracts, []),
    });
    const member = result.members[0]!;
    expect(member.profitContribution).toBe("1000.0001");
    expect(member.parentShareOfProfit).toBe("333.3330");
    expect(member.nciShareOfProfit).toBe("666.6671");
    // parent + NCI == the contribution EXACTLY (the W-304 house ladder law).
    expect(
      Number(member.parentShareOfProfit) + Number(member.nciShareOfProfit),
    ).toBeCloseTo(Number(member.profitContribution), 10);
    expect(member.nciShareOfEquity).toBe("0.0000");
  });

  it("THE HONEST NOT-FORMALIZED POSTURE — a member without a formalized NCI presents wholly at the parent's share (never a fabricated split)", () => {
    const result = computeNciSplit({
      members: [
        {
          memberTenantId: MEMBER_TENANT,
          memberName: null,
          ownershipPercent: "100.0000",
          nciPercentage: null,
        },
      ],
      memberExtracts: SAR_EXTRACTS,
      eliminations: [],
      consolidated: computeConsolidatedLines(SAR_EXTRACTS, []),
    });
    const member = result.members[0]!;
    expect(member.formalized).toBe(false);
    expect(member.nciShareOfProfit).toBe("0.0000");
    expect(member.nciShareOfEquity).toBe("0.0000");
    expect(member.parentShareOfProfit).toBe("2000.0000");
    expect(member.parentShareOfEquity).toBe("2000.0000");
  });

  it("THE LOSS ARM — the NCI share of a loss-making member is signed (the complement law holds on the negative contribution)", () => {
    const extracts: MemberExtractLine[] = [
      {
        memberTenantId: MEMBER_TENANT,
        accountCode: "4100",
        accountType: "REVENUE",
        purposeKey: "SALES_REVENUE",
        amounts: { debit: "0.0000", credit: "1000.0000" },
      },
      {
        memberTenantId: MEMBER_TENANT,
        accountCode: "5100",
        accountType: "EXPENSE",
        purposeKey: "COGS",
        amounts: { debit: "1500.0000", credit: "0.0000" },
      },
    ];
    const result = computeNciSplit({
      members: [
        {
          memberTenantId: MEMBER_TENANT,
          memberName: null,
          ownershipPercent: "80.0000",
          nciPercentage: "20.0000",
        },
      ],
      memberExtracts: extracts,
      eliminations: [],
      consolidated: computeConsolidatedLines(extracts, []),
    });
    const member = result.members[0]!;
    expect(member.profitContribution).toBe("-500.0000");
    expect(member.parentShareOfProfit).toBe("-400.0000");
    expect(member.nciShareOfProfit).toBe("-100.0000");
  });

  it("THE ELIMINATIONS RIDE THE GROUP PLANE — the balanced G-32 intercompany elimination nets to zero on both measures; the P&L-bearing elimination carries its own signed effect", () => {
    const balanced: EliminationEffectLine[] = [
      {
        eliminationId: "67100000-0000-4000-8000-0000000000x2",
        eliminationNo: "EL-0002",
        accountCode: "2130",
        purposeKey: null,
        amounts: { debit: "500.0000", credit: "0.0000" },
      },
      {
        eliminationId: "67100000-0000-4000-8000-0000000000x2",
        eliminationNo: "EL-0002",
        accountCode: "1130",
        purposeKey: null,
        amounts: { debit: "0.0000", credit: "500.0000" },
      },
    ];
    const extracts: MemberExtractLine[] = [
      {
        memberTenantId: MEMBER_TENANT,
        accountCode: "2130",
        accountType: "LIABILITY",
        purposeKey: "AP_CONTROL",
        amounts: { debit: "0.0000", credit: "500.0000" },
      },
      {
        memberTenantId: OTHER_MEMBER,
        accountCode: "1130",
        accountType: "ASSET",
        purposeKey: "AR_CONTROL",
        amounts: { debit: "500.0000", credit: "0.0000" },
      },
    ];
    const result = computeNciSplit({
      members: [
        { memberTenantId: MEMBER_TENANT, memberName: null, ownershipPercent: "100.0000", nciPercentage: null },
        { memberTenantId: OTHER_MEMBER, memberName: null, ownershipPercent: "100.0000", nciPercentage: null },
      ],
      memberExtracts: extracts,
      eliminations: balanced,
      consolidated: computeConsolidatedLines(extracts, balanced),
    });
    expect(result.eliminations.profitEffect).toBe("0.0000");
    expect(result.eliminations.netAssetEffect).toBe("0.0000");

    const pnlResult = computeNciSplit({
      members: [
        { memberTenantId: MEMBER_TENANT, memberName: null, ownershipPercent: "80.0000", nciPercentage: "20.0000" },
      ],
      memberExtracts: SAR_EXTRACTS,
      eliminations: ELIMINATIONS,
      consolidated: computeConsolidatedLines(SAR_EXTRACTS, ELIMINATIONS),
    });
    expect(pnlResult.eliminations.profitEffect).toBe("-300.0000");
    expect(pnlResult.eliminations.netAssetEffect).toBe("-300.0000");
  });

  it("**THE INV-026 EXTENSION** — the ownership split reconciles back to the machinery's own consolidated fold (Σ parent + Σ NCI + the eliminations effect == the consolidated totals)", () => {
    const extracts = [...SAR_EXTRACTS, ...USD_EXTRACTS];
    const consolidated = computeConsolidatedLines(extracts, ELIMINATIONS);
    const result = computeNciSplit({
      members: [
        { memberTenantId: MEMBER_TENANT, memberName: "Group Member B (SAR)", ownershipPercent: "80.0000", nciPercentage: "20.0000" },
        { memberTenantId: OTHER_MEMBER, memberName: "Group Member A (USD)", ownershipPercent: "100.0000", nciPercentage: null },
      ],
      memberExtracts: extracts,
      eliminations: ELIMINATIONS,
      consolidated,
    });
    // the consolidated fold's own profit: 2,000 + 3,750 − 300 = 5,450.
    expect(result.totals.consolidatedProfit).toBe("5450.0000");
    expect(result.totals.parentShareOfProfit).toBe("5350.0000");
    expect(result.totals.nciShareOfProfit).toBe("400.0000");
    expect(result.totals.consolidatedEquity).toBe("5450.0000");
    expect(result.totals.parentShareOfEquity).toBe("5350.0000");
    expect(result.totals.nciShareOfEquity).toBe("400.0000");
    expect(result.reconciliation.profitStatus).toBe("PASS");
    expect(result.reconciliation.equityStatus).toBe("PASS");
    expect(result.reconciliation.profitLeft).toBe("5450.0000");
    expect(result.reconciliation.profitRight).toBe("5450.0000");
  });

  it("THE FAIL POSTURE — a tampered consolidated fold is the honest FAIL (the split never silently drifts)", () => {
    const extracts = [...SAR_EXTRACTS, ...USD_EXTRACTS];
    const consolidated = computeConsolidatedLines(extracts, ELIMINATIONS);
    const tampered = consolidated.map((line) =>
      line.accountCode === "1111"
        ? { ...line, amounts: { ...line.amounts, debit: "999999.0000" } }
        : line,
    );
    const result = computeNciSplit({
      members: [
        { memberTenantId: MEMBER_TENANT, memberName: null, ownershipPercent: "80.0000", nciPercentage: "20.0000" },
        { memberTenantId: OTHER_MEMBER, memberName: null, ownershipPercent: "100.0000", nciPercentage: null },
      ],
      memberExtracts: extracts,
      eliminations: ELIMINATIONS,
      consolidated: tampered,
    });
    expect(result.reconciliation.profitStatus).toBe("PASS");
    expect(result.reconciliation.equityStatus).toBe("FAIL");
  });
});

// -- (ii) the ownership register ------------------------------------------------

describe("PHASE-067 W-310 (ii) — THE OWNERSHIP REGISTER (the 0264 §3 additive columns)", () => {
  it("THE FORMALIZATION ACT writes EXACTLY the three additive columns (the D-05 evidence carried with the percentage) + the audit trail", async () => {
    const harness = newHarness();
    findOwnershipRowMock.mockResolvedValue(ownershipRow());
    formalizeGroupEntityOwnershipMock.mockResolvedValue(
      ownershipRow({
        nciPercentage: "20.0000",
        ownershipEvidence: EVIDENCE,
        ownershipFormalizedAt: "2026-07-01",
        version: 2,
      }),
    );
    listCompletedPartialCombinationsForAcquireeMock.mockResolvedValue([]);

    const row = await harness.service.formalizeOwnership(
      ENTITY_ID,
      { nciPercentage: "20", ownershipEvidence: EVIDENCE, ownershipFormalizedAt: "2026-07-01" },
      ACTOR,
    );

    expect(row.nciPercentage).toBe("20.0000");
    expect(row.ownershipEvidence).toBe(EVIDENCE);
    expect(row.ownershipFormalizedAt).toContain("2026-07-01");
    expect(formalizeGroupEntityOwnershipMock).toHaveBeenCalledTimes(1);
    expect(formalizeGroupEntityOwnershipMock.mock.calls[0]![0]).toBe(ENTITY_ID);
    const write = formalizeGroupEntityOwnershipMock.mock.calls[0]![1]!;
    expect(write.nciPercentage).toBe("20");
    expect(write.ownershipEvidence).toBe(EVIDENCE);
    expect(write.ownershipFormalizedAt).toBe("2026-07-01");
    expect(harness.audit.record).toHaveBeenCalledTimes(1);
    expect(harness.audit.record.mock.calls[0]![0]).toMatchObject({
      action: "ifrs.nci_ownership_formalized",
      entityId: ENTITY_ID,
    });
  });

  it("**THE D-05 OWNERSHIP EVIDENCE LAW** — no formalized NCI without its cited ownership evidence (the typed refusal, ZERO writes)", async () => {
    const harness = newHarness();
    findOwnershipRowMock.mockResolvedValue(ownershipRow());
    await expect(
      harness.service.formalizeOwnership(
        ENTITY_ID,
        { nciPercentage: "20", ownershipEvidence: "   " },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(NciOwnershipEvidenceRequiredError);
    expect(formalizeGroupEntityOwnershipMock).not.toHaveBeenCalled();
    expect(harness.audit.record).not.toHaveBeenCalled();
  });

  it("the band + shape + date floors (strictly between 0 and 100; the canonical percentage; the real ISO date — each the typed refusal with ZERO writes)", async () => {
    const harness = newHarness();
    findOwnershipRowMock.mockResolvedValue(ownershipRow());
    for (const bad of ["0", "0.0000", "100", "100.0000", "150", "-5", "abc", "12.34567", "20,5"]) {
      await expect(
        harness.service.formalizeOwnership(
          ENTITY_ID,
          { nciPercentage: bad, ownershipEvidence: EVIDENCE },
          ACTOR,
        ),
      ).rejects.toBeInstanceOf(NciOwnershipInputInvalidError);
    }
    await expect(
      harness.service.formalizeOwnership(
        ENTITY_ID,
        { nciPercentage: "20", ownershipEvidence: EVIDENCE, ownershipFormalizedAt: "2026-13-01" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(NciOwnershipInputInvalidError);
    await expect(
      harness.service.formalizeOwnership(
        ENTITY_ID,
        { nciPercentage: "20", ownershipEvidence: "x".repeat(NCI_EVIDENCE_MAX_LENGTH + 1) },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(NciOwnershipInputInvalidError);
    expect(formalizeGroupEntityOwnershipMock).not.toHaveBeenCalled();
    expect(NCI_PERCENTAGE_SHAPE.test("66.6667")).toBe(true);
    expect(nciPercentageFloor(" 20 ")).toBe("20");
    expect(nciEvidenceFloor(`  ${EVIDENCE}  `)).toBe(EVIDENCE);
  });

  it("**THE DR-006 COMPLEMENT LAW** — ownership_percent stays the single ownership source; a non-complement NCI is the typed refusal with ZERO writes", async () => {
    const harness = newHarness();
    findOwnershipRowMock.mockResolvedValue(ownershipRow({ ownershipPercent: "80.0000" }));
    await expect(
      harness.service.formalizeOwnership(
        ENTITY_ID,
        { nciPercentage: "25", ownershipEvidence: EVIDENCE },
        ACTOR,
      ),
    ).rejects.toMatchObject({
      code: "NCI_OWNERSHIP_COMPLEMENT",
    });
    expect(NciOwnershipComplementError).toBeDefined();
    expect(formalizeGroupEntityOwnershipMock).not.toHaveBeenCalled();

    // the honest pass: the exact complement reaches the write.
    listCompletedPartialCombinationsForAcquireeMock.mockResolvedValue([]);
    formalizeGroupEntityOwnershipMock.mockResolvedValue(
      ownershipRow({ nciPercentage: "20.0000", ownershipEvidence: EVIDENCE, version: 2 }),
    );
    await expect(
      harness.service.formalizeOwnership(
        ENTITY_ID,
        { nciPercentage: "20.0000", ownershipEvidence: EVIDENCE },
        ACTOR,
      ),
    ).resolves.toMatchObject({ nciPercentage: "20.0000" });
    expect(formalizeGroupEntityOwnershipMock).toHaveBeenCalledTimes(1);
  });

  it("**THE PARTIAL-GOODWILL CONSISTENCY GATE** — the acquiree of a COMPLETED PARTIAL-arm combination never formalizes a drifted NCI (the 066-anchored fact; the typed refusal with ZERO residue)", async () => {
    const harness = newHarness();
    const partialCombination: PartialCombinationRef = {
      id: COMBINATION_ID,
      code: "BC-W310-01",
      acquirerEntityId: "67100000-0000-4000-8000-0000000000e0",
      acquireeEntityId: ENTITY_ID,
      acquisitionDate: "2026-07-01",
      cashConsideration: "8000000.0000",
      equityConsideration: "2000000.0000",
      otherConsideration: "0.0000",
      contingentConsiderationFv: "500000.0000",
      nciPercentageAtAcquisition: "20.0000",
      goodwillMethod: "PARTIAL",
      goodwillRecordId: GOODWILL_ID,
      status: "COMPLETED",
    };
    findOwnershipRowMock.mockResolvedValue(
      ownershipRow({ ownershipPercent: "75.0000" }),
    );
    listCompletedPartialCombinationsForAcquireeMock.mockResolvedValue([partialCombination]);

    await expect(
      harness.service.formalizeOwnership(
        ENTITY_ID,
        { nciPercentage: "25", ownershipEvidence: EVIDENCE },
        ACTOR,
      ),
    ).rejects.toMatchObject({
      code: "NCI_GOODWILL_INCONSISTENT",
      details: { combinationCode: "BC-W310-01", nciAtAcquisition: "20.0000", nciPercentage: "25" },
    });
    expect(NciGoodwillInconsistentError).toBeDefined();
    expect(formalizeGroupEntityOwnershipMock).not.toHaveBeenCalled();
    expect(harness.audit.record).not.toHaveBeenCalled();

    // the matching NCI (the 066-anchored acquisition-time split) passes.
    findOwnershipRowMock.mockResolvedValue(ownershipRow({ ownershipPercent: "80.0000" }));
    formalizeGroupEntityOwnershipMock.mockResolvedValue(
      ownershipRow({ nciPercentage: "20.0000", ownershipEvidence: EVIDENCE, version: 2 }),
    );
    await expect(
      harness.service.formalizeOwnership(
        ENTITY_ID,
        { nciPercentage: "20", ownershipEvidence: EVIDENCE },
        ACTOR,
      ),
    ).resolves.toMatchObject({ nciPercentage: "20.0000" });

    // a zero-NCI-at-acquisition combination ran the FULL arm — the gate
    // never fabricates a PARTIAL constraint.
    listCompletedPartialCombinationsForAcquireeMock.mockResolvedValue([
      { ...partialCombination, nciPercentageAtAcquisition: null },
    ]);
    await expect(
      harness.service.formalizeOwnership(
        ENTITY_ID,
        { nciPercentage: "20", ownershipEvidence: EVIDENCE },
        ACTOR,
      ),
    ).resolves.toMatchObject({ nciPercentage: "20.0000" });
  });

  it("THE REVOKE ACT — the honest return to the not-yet-formalized NULLs (the three columns; the audit trail); the no-op refusal when nothing is formalized", async () => {
    const harness = newHarness();
    findOwnershipRowMock.mockResolvedValue(
      ownershipRow({ nciPercentage: "20.0000", ownershipEvidence: EVIDENCE, version: 2 }),
    );
    revokeGroupEntityOwnershipMock.mockResolvedValue(ownershipRow({ version: 3 }));

    const row = await harness.service.revokeOwnership(ENTITY_ID, ACTOR);
    expect(row.nciPercentage).toBeNull();
    expect(row.ownershipEvidence).toBeNull();
    expect(row.ownershipFormalizedAt).toBeNull();
    expect(revokeGroupEntityOwnershipMock).toHaveBeenCalledTimes(1);
    expect(harness.audit.record).toHaveBeenCalledTimes(1);
    expect(harness.audit.record.mock.calls[0]![0]).toMatchObject({
      action: "ifrs.nci_ownership_revoked",
    });

    findOwnershipRowMock.mockResolvedValue(ownershipRow());
    await expect(harness.service.revokeOwnership(ENTITY_ID, ACTOR)).rejects.toMatchObject({
      code: "NCI_OWNERSHIP_NOT_FORMALIZED",
    });
    expect(NciOwnershipNotFormalizedError).toBeDefined();
  });

  it("the honest floors — the unknown entity the typed not-found; the non-ACTIVE membership the status floor (both ZERO writes)", async () => {
    const harness = newHarness();
    findOwnershipRowMock.mockResolvedValue(undefined);
    await expect(
      harness.service.formalizeOwnership(
        ENTITY_ID,
        { nciPercentage: "20", ownershipEvidence: EVIDENCE },
        ACTOR,
      ),
    ).rejects.toMatchObject({ code: "NCI_GROUP_ENTITY_NOT_FOUND" });
    await expect(harness.service.revokeOwnership(ENTITY_ID, ACTOR)).rejects.toMatchObject({
      code: "NCI_GROUP_ENTITY_NOT_FOUND",
    });
    await expect(harness.service.ownershipRow(ENTITY_ID)).rejects.toBeInstanceOf(
      NciGroupEntityNotFoundError,
    );

    findOwnershipRowMock.mockResolvedValue(ownershipRow({ status: "RETIRED" }));
    await expect(
      harness.service.formalizeOwnership(
        ENTITY_ID,
        { nciPercentage: "20", ownershipEvidence: EVIDENCE },
        ACTOR,
      ),
    ).rejects.toMatchObject({
      code: "NCI_GROUP_ENTITY_STATUS_INVALID",
      details: { status: "RETIRED" },
    });
    expect(NciGroupEntityStatusInvalidError).toBeDefined();
    expect(formalizeGroupEntityOwnershipMock).not.toHaveBeenCalled();
    expect(revokeGroupEntityOwnershipMock).not.toHaveBeenCalled();
  });
});

// -- (iii) the split presentation + the goodwill board ---------------------------

describe("PHASE-067 W-310 (iii) — THE SPLIT PRESENTATION + THE PARTIAL-GOODWILL BOARD", () => {
  it("THE PRESENTATION ACT — the split computed READ-ONLY over the 034 machinery's OWN snapshot (the figures + the reconciliation carried with the machinery's meta)", async () => {
    const harness = newHarness();
    const extracts = [...SAR_EXTRACTS, ...USD_EXTRACTS];
    findLatestCompletedSnapshotMock.mockResolvedValue({
      id: RUN_ID,
      groupId: GROUP_ID,
      fiscalPeriodId: PERIOD_ID,
      status: "COMPLETED",
      completedAt: "2026-12-01T00:00:00.000Z",
      snapshot: {
        runId: RUN_ID,
        groupId: GROUP_ID,
        fiscalPeriodId: PERIOD_ID,
        periodEndDate: "2026-11-30",
        group: { name: "Gulf Trading Group", nameAr: "مجموعة الخليج التجارية", baseCurrency: "SAR" },
        members: [
          { memberTenantId: MEMBER_TENANT, memberName: "Group Member B (SAR)", ownershipPercent: "80.0000" },
          { memberTenantId: OTHER_MEMBER, memberName: "Group Member A (USD)", ownershipPercent: "100.0000" },
        ],
        memberExtracts: extracts,
        eliminations: ELIMINATIONS,
        consolidated: computeConsolidatedLines(extracts, ELIMINATIONS),
        inv026: { status: "PASS" },
      },
    });
    listOwnershipBoardMock.mockResolvedValue([
      ownershipRow({ nciPercentage: "20.0000", ownershipEvidence: EVIDENCE, version: 2 }),
      ownershipRow({
        id: "67100000-0000-4000-8000-0000000000e2",
        memberTenantId: OTHER_MEMBER,
        memberName: "Group Member A (USD)",
        ownershipPercent: "100.0000",
        includeFrom: null,
      }),
    ]);

    const presentation = await harness.service.consolidatedSplit(GROUP_ID, PERIOD_ID);
    expect(presentation.runId).toBe(RUN_ID);
    expect(presentation.groupName).toBe("Gulf Trading Group");
    expect(presentation.baseCurrency).toBe("SAR");
    expect(presentation.periodEndDate).toBe("2026-11-30");
    expect(presentation.inv026.status).toBe("PASS");
    expect(presentation.split.totals.consolidatedProfit).toBe("5450.0000");
    expect(presentation.split.totals.nciShareOfProfit).toBe("400.0000");
    expect(presentation.split.totals.parentShareOfProfit).toBe("5350.0000");
    const sar = presentation.split.members.find(
      (member) => member.memberTenantId === MEMBER_TENANT,
    )!;
    expect(sar.formalized).toBe(true);
    expect(sar.nciShareOfProfit).toBe("400.0000");
    expect(sar.nciShareOfEquity).toBe("400.0000");
    const usd = presentation.split.members.find(
      (member) => member.memberTenantId === OTHER_MEMBER,
    )!;
    expect(usd.formalized).toBe(false);
    expect(usd.nciShareOfProfit).toBe("0.0000");
    expect(presentation.split.reconciliation.profitStatus).toBe("PASS");
    expect(presentation.split.reconciliation.equityStatus).toBe("PASS");
    expect(findLatestCompletedSnapshotMock).toHaveBeenCalledWith(GROUP_ID, PERIOD_ID);
  });

  it("THE PRESENTATION'S HONEST NOT-FOUND — no COMPLETED run for the group + period is the typed refusal (the split reads snapshots, never live member books)", async () => {
    const harness = newHarness();
    findLatestCompletedSnapshotMock.mockResolvedValue(undefined);
    await expect(harness.service.consolidatedSplit(GROUP_ID, PERIOD_ID)).rejects.toMatchObject({
      code: "NCI_CONSOLIDATION_RUN_NOT_FOUND",
    });
    expect(NciConsolidationRunNotFoundError).toBeDefined();
  });

  it("THE PARTIAL-GOODWILL CONSISTENCY BOARD — the verdicts over the W-304 pure fold + the 066 register + the formalized ownership (never fabricated)", async () => {
    const harness = newHarness();
    listCompletedPartialCombinationsMock.mockResolvedValue([
      {
        id: COMBINATION_ID,
        code: "BC-W310-01",
        acquirerEntityId: "67100000-0000-4000-8000-0000000000e0",
        acquireeEntityId: ENTITY_ID,
        acquisitionDate: "2026-07-01",
        cashConsideration: "8000000.0000",
        equityConsideration: "2000000.0000",
        otherConsideration: "0.0000",
        contingentConsiderationFv: "500000.0000",
        nciPercentageAtAcquisition: "20.0000",
        goodwillMethod: "PARTIAL",
        goodwillRecordId: GOODWILL_ID,
        status: "COMPLETED",
      },
      {
        id: "67100000-0000-4000-8000-0000000000c2",
        code: "BC-W310-02",
        acquirerEntityId: "67100000-0000-4000-8000-0000000000e0",
        acquireeEntityId: "67100000-0000-4000-8000-0000000000e3",
        acquisitionDate: "2026-08-01",
        cashConsideration: "500000.0000",
        equityConsideration: "0.0000",
        otherConsideration: "0.0000",
        contingentConsiderationFv: "0.0000",
        nciPercentageAtAcquisition: "20.0000",
        goodwillMethod: "PARTIAL",
        goodwillRecordId: null,
        status: "COMPLETED",
      },
    ]);
    foldPpaTotalsMock.mockImplementation(async (combinationId: string) =>
      combinationId === COMBINATION_ID
        ? {
            assetsFv: "4700000.0000",
            liabilitiesFv: "1000000.0000",
            netIdentifiableAssets: "3700000.0000",
            originalCount: 3,
            reversedCount: 0,
          }
        : {
            assetsFv: "2000000.0000",
            liabilitiesFv: "1000000.0000",
            netIdentifiableAssets: "1000000.0000",
            originalCount: 2,
            reversedCount: 0,
          },
    );
    findGoodwillByIdMock.mockResolvedValue({ grossAmount: "7540000.0000" } as never);
    findOwnershipRowMock.mockImplementation(async (entityId: string) =>
      entityId === ENTITY_ID
        ? ownershipRow({ nciPercentage: "20.0000", ownershipEvidence: EVIDENCE, version: 2 })
        : undefined,
    );

    const board = await harness.service.goodwillConsistencyBoard();
    expect(board).toHaveLength(2);

    // the consistent row: the W-304 PARTIAL fold recomputes goodwill
    // 10,500,000 − (3,700,000 × 80%) = 7,540,000 — the 066 register's
    // own gross — and the acquiree's formalized NCI matches.
    const consistent = board[0]!;
    expect(consistent.arm).toBe("PARTIAL");
    expect(consistent.computedGoodwill).toBe("7540000.0000");
    expect(consistent.computedNciShare).toBe("740000.0000");
    expect(consistent.registerGoodwill).toBe("7540000.0000");
    expect(consistent.goodwillVerdict).toBe("CONSISTENT");
    expect(consistent.ownershipVerdict).toBe("CONSISTENT");
    expect(consistent.acquiree.formalized).toBe(true);

    // the bargain arm: NO goodwill record (a bargain purchase creates
    // none — the verdict never fabricates a reconciliation).
    const bargain = board[1]!;
    expect(bargain.computedGoodwill).toBe("0.0000");
    expect(bargain.computedNciShare).toBe("200000.0000");
    expect(bargain.goodwillVerdict).toBe("NO_GOODWILL_RECORD");
    expect(bargain.ownershipVerdict).toBe("NOT_FORMALIZED");

    // the drifted verdicts: a register gross that disagrees with the
    // W-304 fold + a formalized NCI that drifts from the acquisition
    // fact (both listed, never fabricated).
    findGoodwillByIdMock.mockResolvedValue({ grossAmount: "9999999.0000" } as never);
    findOwnershipRowMock.mockImplementation(async () =>
      ownershipRow({ ownershipPercent: "75.0000", nciPercentage: "25.0000", version: 2 }),
    );
    const drifted = await harness.service.goodwillConsistencyBoard();
    expect(drifted[0]!.goodwillVerdict).toBe("INCONSISTENT");
    expect(drifted[0]!.ownershipVerdict).toBe("INCONSISTENT");
  });
});

// -- (iv) the standing count pin --------------------------------------------------

describe("PHASE-067 W-310 (iv) — THE STANDING COUNT PIN", () => {
  it("ROUTE_PERMISSIONS 1,963 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns: the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows
  });
});
