import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

import {
  buildTaggedFacts,
  buildValidationReport,
  buildXbrlInstanceDocument,
  validateTaggedFacts,
  xbrlCodeFloor,
  xbrlContextRef,
  xbrlRunStatus,
  xbrlStatementDescriptor,
  XBRL_CODE_SHAPE,
  XBRL_INSTANCE_SCHEMA_VERSION,
  XBRL_STATEMENTS,
  XbrlService,
  type XbrlTaggedFact,
} from "../application/xbrl-service";
import {
  XbrlCodeConflictError,
  XbrlCodeInvalidError,
  XbrlExportBlockedError,
  XbrlMappingInputInvalidError,
  XbrlMappingLineConflictError,
  XbrlMappingNotFoundError,
  XbrlMappingStatusInvalidError,
  XbrlPeriodNotFoundError,
} from "../domain/ifrs-errors";
import type { XbrlMappingRow, XbrlRunRow } from "../infrastructure/xbrl.store";
import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";

/**
 * PHASE-067 (W-311 — T-10, CR-43, L2-18) · `xbrl.spec` — THE XBRL
 * family's unit battery (the unit law: no DB, no Nest container — the
 * nci.spec precedent verbatim: the store plane faked, the service
 * constructed direct with the audit + files mocks):
 *
 * - (i) **THE MAPPING FLOORS** — the register code shape + the closed
 *   XBRL statement set + **THE ONE-CONCEPT-PER-STATEMENT-LINE LAW** (the
 *   duplicate refuses typed, ZERO inserts) + the DRAFT-only correction
 *   + the guarded ACTIVE gate + the RETIRED terminal + the honest
 *   not-found;
 * - (ii) **THE TAGGING MATH on frozen fixtures** — the pure fold
 *   (mapped lines tagged with the taxonomy/concept + the context
 *   conventions [instant vs duration], unmapped lines recorded honestly,
 *   never fabricated) + the fact validation (the non-numeric amount the
 *   typed failing reason) + **THE VALIDATION-REPORT SHAPE** + the
 *   export-gate status law (COMPLETED ⇔ zero unmapped + zero failing);
 * - (iii) **THE EXPORT-REFUSAL PACK (D-09/BR-116)** — the export act
 *   refuses typed with the report's own counts when ANY unmapped/failing
 *   fact sits in scope (a REFUSED latest run · a missing statement run ·
 *   the empty period) — ZERO residue each (no file, no audit row);
 * - (iv) **THE EXPORT HAPPY PATH** — the instance document built from
 *   the tagged facts through the wizard's own pipeline (the file face +
 *   the sha256 + the audited issuance), the pure builder's element
 *   order + the injection-safe escaping law;
 * - (v) THE STANDING COUNT PIN (this wave's own site).
 */

// The mocked store plane (the nci.spec shape — the 0264 pair's ONLY
// door): every function faked; the service's module-level import binds
// here.
vi.mock("../infrastructure/xbrl.store", () => ({
  insertMappingDraft: vi.fn(),
  findMappingById: vi.fn(),
  findMappingByCode: vi.fn(),
  findMappingByLine: vi.fn(),
  listMappings: vi.fn(),
  activateMapping: vi.fn(),
  retireMapping: vi.fn(),
  updateMappingContent: vi.fn(),
  listActiveMappings: vi.fn(),
  findFiscalPeriodById: vi.fn(),
  insertTaggingRun: vi.fn(),
  findRunById: vi.fn(),
  findRunByCode: vi.fn(),
  listRuns: vi.fn(),
  listLatestRunsForPeriod: vi.fn(),
}));

// The ambient tenant context (the store plane is faked — the service's
// own tenant reads bind here; the module's own real surface preserved
// for the transitively-loaded reporting engine graph).
vi.mock("../../../infra/db/tenant-context", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../../infra/db/tenant-context")>();
  return {
    ...actual,
    requireTenantContext: () => ({
      tenantId: "67100000-0000-4000-8000-0000000000t1",
      tx: undefined,
    }),
  };
});

import * as store from "../infrastructure/xbrl.store";

const insertMappingDraftMock = vi.mocked(store.insertMappingDraft);
const findMappingByIdMock = vi.mocked(store.findMappingById);
const findMappingByCodeMock = vi.mocked(store.findMappingByCode);
const findMappingByLineMock = vi.mocked(store.findMappingByLine);
const activateMappingMock = vi.mocked(store.activateMapping);
const retireMappingMock = vi.mocked(store.retireMapping);
const updateMappingContentMock = vi.mocked(store.updateMappingContent);
const findFiscalPeriodByIdMock = vi.mocked(store.findFiscalPeriodById);
const listLatestRunsForPeriodMock = vi.mocked(store.listLatestRunsForPeriod);

const ACTOR = "67110000-0000-4000-8000-0000000000aa";
const MAPPING_ID = "67110000-0000-4000-8000-0000000000m1";
const PERIOD_ID = "67110000-0000-4000-8000-0000000000p1";
const RUN_ID = "67110000-0000-4000-8000-0000000000r1";
const RUN_ID_2 = "67110000-0000-4000-8000-0000000000r2";
const TENANT_ID = "67100000-0000-4000-8000-0000000000t1";

const FISCAL_PERIOD = {
  id: PERIOD_ID,
  fiscalYearId: "67110000-0000-4000-8000-0000000000f1",
  name: "FY2026-01",
  kind: "REGULAR",
  startDate: "2026-01-01",
  endDate: "2026-01-31",
  status: "OPEN",
};

/** The frozen mapping-register row (the 0264 §1 shape, born DRAFT). */
function mappingRow(overrides?: Partial<XbrlMappingRow>): XbrlMappingRow {
  return {
    id: MAPPING_ID,
    code: "IS-REV-4001",
    statementKey: "financial.income-statement",
    lineKey: "revenue:4001",
    taxonomy: "ifrs-full-2024",
    concept: "ifrs-full:Revenue",
    label: "Revenue",
    labelAr: "الإيرادات",
    status: "DRAFT",
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
    ...overrides,
  };
}

/** The frozen tagged fact (the 0264 §2 facts jsonb's own element). */
function taggedFact(overrides?: Partial<XbrlTaggedFact>): XbrlTaggedFact {
  return {
    lineKey: "revenue:4001",
    accountCode: "4001",
    lineLabel: "Sales revenue",
    taxonomy: "ifrs-full-2024",
    concept: "ifrs-full:Revenue",
    amount: "100000.0000",
    contextRef: "xbrl-ctx-duration-2026-01-01_2026-01-31",
    contextNature: "DURATION",
    ...overrides,
  };
}

/** The frozen append-only run row (the 0264 §2 shape). */
function runRow(overrides?: Partial<XbrlRunRow>): XbrlRunRow {
  return {
    id: RUN_ID,
    code: "XBRL-IS-JAN",
    periodId: PERIOD_ID,
    statementKey: "financial.income-statement",
    taxonomy: "ifrs-full-2024",
    status: "COMPLETED",
    unmappedCount: 0,
    failedCount: 0,
    facts: [taggedFact() as unknown as Record<string, unknown>],
    validationReport: {},
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
    ...overrides,
  };
}

/** The fresh XBRL service with the audit + files mocks (the export
 * act's wizard pipeline faked at the seam — the store's own law). */
function harness() {
  const audit = { record: vi.fn() };
  const writeObject = vi.fn(
    async (_tenantId: string, _filename: string, _body: Buffer, _contentType: string) => ({
      key: `tenants/${TENANT_ID}/xbrl/xbrl-instance-2026-01-01-2026-01-31.xml`,
    }),
  );
  const issueDownloadUrl = vi.fn(async (_tenantId: string, _key: string) => "https://files.example/signed-url");
  const files = { writeObject, issueDownloadUrl };
  return {
    audit,
    writeObject,
    issueDownloadUrl,
    service: new XbrlService(audit as never, files as never),
  };
}

/** The typed blocked-refusal reader (the catch plane's own cast — the
 * DomainError details' own shape re-typed at the spec's seam). */
interface BlockedDetails {
  periodId: string;
  totalUnmapped: number;
  totalFailed: number;
  statements: ReadonlyArray<{
    statementKey: string;
    taxonomy: string;
    runCode: string;
    status: string;
    unmappedCount: number;
    failedCount: number;
  }>;
}
function blockedDetails(error: unknown): BlockedDetails {
  return (error as XbrlExportBlockedError).details as unknown as BlockedDetails;
}

beforeEach(() => {
  vi.clearAllMocks();
  findMappingByCodeMock.mockResolvedValue(undefined);
  findMappingByLineMock.mockResolvedValue(undefined);
});

// ---------------------------------------------------------------------------
// (i) THE MAPPING FLOORS (the taxonomy mapping surface)
// ---------------------------------------------------------------------------

describe("PHASE-067 W-311 (i) — THE MAPPING FLOORS (the taxonomy mapping register)", () => {
  it("the register code floor: the house shape passes, the malformed shape refuses typed", () => {
    expect(xbrlCodeFloor("IS-REV-4001")).toBe("IS-REV-4001");
    expect(xbrlCodeFloor("  XBRL.BS_1110  ")).toBe("XBRL.BS_1110");
    expect(() => xbrlCodeFloor("is lower")).toThrow(XbrlCodeInvalidError);
    expect(() => xbrlCodeFloor("A")).toThrow(XbrlCodeInvalidError);
    expect(() => xbrlCodeFloor("TOO-LONG-FOR-THE-VARCHAR-40-COLUMN-XXXXXXXX")).toThrow(XbrlCodeInvalidError);
    expect(XBRL_CODE_SHAPE.test("XBRL-RUN-1")).toBe(true);
  });

  it("THE AUTHORING ACT lands DRAFT with the 0264 §1 columns + the audit trail (the code + the line free of conflict)", async () => {
    const { service, audit } = harness();
    insertMappingDraftMock.mockResolvedValue(mappingRow());
    const created = await service.createMapping(
      {
        code: "IS-REV-4001",
        statementKey: "financial.income-statement",
        lineKey: "revenue:4001",
        taxonomy: "ifrs-full-2024",
        concept: "ifrs-full:Revenue",
        label: "Revenue",
        labelAr: "الإيرادات",
      },
      ACTOR,
    );
    expect(created.status).toBe("DRAFT");
    expect(insertMappingDraftMock).toHaveBeenCalledTimes(1);
    expect(insertMappingDraftMock.mock.calls[0]![0]).toMatchObject({
      code: "IS-REV-4001",
      statementKey: "financial.income-statement",
      lineKey: "revenue:4001",
      taxonomy: "ifrs-full-2024",
      concept: "ifrs-full:Revenue",
      createdBy: ACTOR,
    });
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0]![0]).toMatchObject({
      action: "ifrs.xbrl_mapping_created",
      entityType: "xbrl_mapping",
      entityId: MAPPING_ID,
    });
  });

  it("THE ONE-CONCEPT-PER-STATEMENT-LINE LAW: the duplicate authoring act refuses typed with ZERO inserts (the 0264 §1 uq floor's own seam)", async () => {
    const { service, audit } = harness();
    findMappingByLineMock.mockResolvedValue(mappingRow({ status: "ACTIVE" }));
    await expect(
      service.createMapping(
        {
          code: "IS-REV-4001-SECOND",
          statementKey: "financial.income-statement",
          lineKey: "revenue:4001",
          taxonomy: "ifrs-full-2024",
          concept: "ifrs-full:RevenueFromContracts",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(XbrlMappingLineConflictError);
    expect(insertMappingDraftMock).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("the code conflict + the closed statement set + the taxonomy/concept/label floors refuse typed (each ZERO inserts)", async () => {
    const { service } = harness();
    findMappingByCodeMock.mockResolvedValue(mappingRow());
    await expect(
      service.createMapping(
        {
          code: "IS-REV-4001",
          statementKey: "financial.income-statement",
          lineKey: "expenses:5210",
          taxonomy: "ifrs-full-2024",
          concept: "ifrs-full:RentExpense",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(XbrlCodeConflictError);
    expect(insertMappingDraftMock).not.toHaveBeenCalled();

    await expect(
      service.createMapping(
        {
          code: "IS-OTHER-9999",
          statementKey: "financial.some-other-statement",
          lineKey: "revenue:4001",
          taxonomy: "ifrs-full-2024",
          concept: "ifrs-full:Revenue",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(XbrlMappingInputInvalidError);

    await expect(
      service.createMapping(
        {
          code: "IS-TAX-4001",
          statementKey: "financial.income-statement",
          lineKey: "revenue:4001",
          taxonomy: "Not A Taxonomy!",
          concept: "ifrs-full:Revenue",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(XbrlMappingInputInvalidError);

    await expect(
      service.createMapping(
        {
          code: "IS-CON-4001",
          statementKey: "financial.income-statement",
          lineKey: "revenue:4001",
          taxonomy: "ifrs-full-2024",
          concept: "not a concept!",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(XbrlMappingInputInvalidError);

    await expect(
      service.createMapping(
        {
          code: "IS-LBL-4001",
          statementKey: "financial.income-statement",
          lineKey: "revenue:4001",
          taxonomy: "ifrs-full-2024",
          concept: "ifrs-full:Revenue",
          label: "x".repeat(301),
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(XbrlMappingInputInvalidError);
    expect(insertMappingDraftMock).not.toHaveBeenCalled();
  });

  it("THE DRAFT-ONLY CONTENT CORRECTION: the ACTIVE register stays immutable; the DRAFT row's content updates with its audit trail", async () => {
    const { service, audit } = harness();
    findMappingByIdMock.mockResolvedValue(mappingRow({ status: "ACTIVE" }));
    await expect(
      service.updateMapping(MAPPING_ID, { taxonomy: "ifrs-full-2025", concept: "ifrs-full:Revenue" }, ACTOR),
    ).rejects.toBeInstanceOf(XbrlMappingStatusInvalidError);
    expect(updateMappingContentMock).not.toHaveBeenCalled();

    findMappingByIdMock.mockResolvedValue(mappingRow());
    updateMappingContentMock.mockResolvedValue(
      mappingRow({ taxonomy: "ifrs-full-2025", concept: "ifrs-full:RevenueFromContracts", version: 2 }),
    );
    const updated = await service.updateMapping(
      MAPPING_ID,
      { taxonomy: "ifrs-full-2025", concept: "ifrs-full:RevenueFromContracts" },
      ACTOR,
    );
    expect(updated.taxonomy).toBe("ifrs-full-2025");
    expect(audit.record.mock.calls[0]![0]).toMatchObject({
      action: "ifrs.xbrl_mapping_updated",
      before: { taxonomy: "ifrs-full-2024", concept: "ifrs-full:Revenue" },
      after: { taxonomy: "ifrs-full-2025", concept: "ifrs-full:RevenueFromContracts" },
    });
  });

  it("THE ACTIVE GATE + THE RETIRED TERMINAL: the DRAFT activates; the ACTIVE retires; the RETIRED row never re-enters (the ladder floor, ZERO writes on refusal)", async () => {
    const { service, audit } = harness();
    findMappingByIdMock.mockResolvedValue(mappingRow());
    activateMappingMock.mockResolvedValue(mappingRow({ status: "ACTIVE", version: 2 }));
    const active = await service.activateMapping(MAPPING_ID, ACTOR);
    expect(active.status).toBe("ACTIVE");
    expect(audit.record.mock.calls[0]![0]).toMatchObject({ action: "ifrs.xbrl_mapping_activated" });

    findMappingByIdMock.mockResolvedValue(mappingRow({ status: "ACTIVE" }));
    retireMappingMock.mockResolvedValue(mappingRow({ status: "RETIRED", version: 3 }));
    const retired = await service.retireMapping(MAPPING_ID, ACTOR);
    expect(retired.status).toBe("RETIRED");

    findMappingByIdMock.mockResolvedValue(mappingRow({ status: "RETIRED" }));
    await expect(service.activateMapping(MAPPING_ID, ACTOR)).rejects.toBeInstanceOf(
      XbrlMappingStatusInvalidError,
    );
    await expect(service.retireMapping(MAPPING_ID, ACTOR)).rejects.toBeInstanceOf(
      XbrlMappingStatusInvalidError,
    );
    expect(activateMappingMock).toHaveBeenCalledTimes(1);
    expect(retireMappingMock).toHaveBeenCalledTimes(1);
  });

  it("the honest not-found (A7 parity — the store's undefined is the typed 404)", async () => {
    const { service } = harness();
    findMappingByIdMock.mockResolvedValue(undefined);
    await expect(service.mappingRow(MAPPING_ID)).rejects.toBeInstanceOf(XbrlMappingNotFoundError);
  });

  it("the closed XBRL statement set binds the shipped statement engine's own contract keys + natures", () => {
    expect(XBRL_STATEMENTS.map((descriptor) => descriptor.key)).toEqual([
      "financial.income-statement",
      "financial.balance-sheet",
      "financial.cash-flow",
    ]);
    expect(xbrlStatementDescriptor("financial.balance-sheet")?.nature).toBe("INSTANT");
    expect(xbrlStatementDescriptor("financial.cash-flow")?.measure).toBe("delta");
    expect(xbrlStatementDescriptor("financial.trial-balance")).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// (ii) THE TAGGING MATH on frozen fixtures + the validation-report shape
// ---------------------------------------------------------------------------

describe("PHASE-067 W-311 (ii) — THE TAGGING MATH + THE VALIDATION REPORT", () => {
  const JANUARY = { startDate: "2026-01-01", endDate: "2026-01-31" };

  it("THE PURE TAGGING FOLD: the mapped lines tagged with the taxonomy/concept + the context convention; the unmapped lines RECORDED (never fabricated, never dropped)", () => {
    const lines = [
      { lineKey: "revenue:4001", lineLabel: "Sales revenue", accountCode: "4001", amount: "100000.0000" },
      { lineKey: "cogs:5000", lineLabel: "Cost of sales", accountCode: "5000", amount: "60000.0000" },
      { lineKey: "expenses:5210", lineLabel: "Rent expense", accountCode: "5210", amount: "10000.0000" },
    ];
    const mappings = new Map([
      ["revenue:4001", { taxonomy: "ifrs-full-2024", concept: "ifrs-full:Revenue" }],
      ["cogs:5000", { taxonomy: "ifrs-full-2024", concept: "ifrs-full:CostOfSales" }],
    ]);
    const { facts, unmapped } = buildTaggedFacts(lines, mappings, {
      statementKey: "financial.income-statement",
      taxonomy: "ifrs-full-2024",
      nature: "DURATION",
      period: JANUARY,
    });
    expect(facts).toHaveLength(2);
    expect(facts[0]).toMatchObject({
      lineKey: "revenue:4001",
      concept: "ifrs-full:Revenue",
      amount: "100000.0000",
      contextRef: "xbrl-ctx-duration-2026-01-01_2026-01-31",
      contextNature: "DURATION",
    });
    expect(unmapped).toEqual([
      { lineKey: "expenses:5210", lineLabel: "Rent expense", accountCode: "5210" },
    ]);
    // The instant convention (the balance sheet's own context):
    expect(xbrlContextRef("INSTANT", JANUARY)).toBe("xbrl-ctx-instant-2026-01-31");
  });

  it("THE FACT VALIDATION: the canonical numeric amounts pass; the null + the non-numeric amounts are the typed failing facts (NON_NUMERIC_AMOUNT)", () => {
    const failing = validateTaggedFacts([
      taggedFact(),
      taggedFact({ lineKey: "cogs:5000", concept: "ifrs-full:CostOfSales", amount: null }),
      taggedFact({ lineKey: "expenses:5210", concept: "ifrs-full:RentExpense", amount: "not-a-number" }),
    ]);
    expect(failing).toEqual([
      { lineKey: "cogs:5000", concept: "ifrs-full:CostOfSales", reason: "NON_NUMERIC_AMOUNT", amount: null },
      {
        lineKey: "expenses:5210",
        concept: "ifrs-full:RentExpense",
        reason: "NON_NUMERIC_AMOUNT",
        amount: "not-a-number",
      },
    ]);
  });

  it("THE VALIDATION-REPORT SHAPE: the fact count + the unmapped list + the failing list (the export gate's own evidence)", () => {
    const report = buildValidationReport({
      statementKey: "financial.income-statement",
      taxonomy: "ifrs-full-2024",
      period: { id: PERIOD_ID, startDate: "2026-01-01", endDate: "2026-01-31" },
      nature: "DURATION",
      factCount: 3,
      facts: [taggedFact()],
      unmapped: [{ lineKey: "expenses:5210", lineLabel: "Rent expense", accountCode: "5210" }],
      failing: [],
    });
    expect(report).toMatchObject({
      statementKey: "financial.income-statement",
      taxonomy: "ifrs-full-2024",
      period: { id: PERIOD_ID, startDate: "2026-01-01", endDate: "2026-01-31" },
      contextNature: "DURATION",
      contextRef: "xbrl-ctx-duration-2026-01-01_2026-01-31",
      factCount: 3,
      taggedCount: 1,
      unmappedCount: 1,
      failedCount: 0,
    });
    expect(report.unmapped).toHaveLength(1);
    expect(report.failing).toHaveLength(0);
  });

  it("THE EXPORT-GATE STATUS LAW: COMPLETED ⇔ zero unmapped + zero failing — anything else is the REFUSED posture (the 0264 §2 CHECK's own shape)", () => {
    expect(xbrlRunStatus({ unmappedCount: 0, failedCount: 0 })).toBe("COMPLETED");
    expect(xbrlRunStatus({ unmappedCount: 1, failedCount: 0 })).toBe("REFUSED");
    expect(xbrlRunStatus({ unmappedCount: 0, failedCount: 2 })).toBe("REFUSED");
    expect(xbrlRunStatus({ unmappedCount: 3, failedCount: 1 })).toBe("REFUSED");
  });
});

// ---------------------------------------------------------------------------
// (iii) THE EXPORT-REFUSAL PACK (D-09/BR-116 — the export blocked on
// failing facts; ZERO residue on every refusal)
// ---------------------------------------------------------------------------

describe("PHASE-067 W-311 (iii) — THE EXPORT-REFUSAL PACK (D-09/BR-116)", () => {
  it("the REFUSED latest run blocks the export typed with the report's own counts — ZERO residue (no file, no audit row)", async () => {
    const { service, audit, writeObject } = harness();
    findFiscalPeriodByIdMock.mockResolvedValue(FISCAL_PERIOD);
    listLatestRunsForPeriodMock.mockResolvedValue([
      runRow({
        status: "REFUSED",
        unmappedCount: 2,
        failedCount: 1,
      }),
    ]);
    const refusal = await service.exportStatements(PERIOD_ID, undefined, ACTOR).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(XbrlExportBlockedError);
    const details = blockedDetails(refusal);
    expect(details).toMatchObject({
      periodId: PERIOD_ID,
      totalUnmapped: 2,
      totalFailed: 1,
    });
    expect(details.statements[0]).toMatchObject({
      statementKey: "financial.income-statement",
      status: "REFUSED",
      unmappedCount: 2,
      failedCount: 1,
    });
    expect(writeObject).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
  it("a requested statement with NO run at all is the same typed refusal (the NO_RUN posture — never a silent partial instance)", async () => {
    const { service, writeObject } = harness();
    findFiscalPeriodByIdMock.mockResolvedValue(FISCAL_PERIOD);
    listLatestRunsForPeriodMock.mockResolvedValue([runRow()]);
    const refusal = await service
      .exportStatements(PERIOD_ID, ["financial.income-statement", "financial.balance-sheet"], ACTOR)
      .catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(XbrlExportBlockedError);
    const statements = blockedDetails(refusal).statements;
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatchObject({
      statementKey: "financial.balance-sheet",
      status: "NO_RUN",
    });
    expect(writeObject).not.toHaveBeenCalled();
  });

  it("the empty period (no runs at all) is the honest empty-scope refusal — never an empty instance document", async () => {
    const { service, writeObject } = harness();
    findFiscalPeriodByIdMock.mockResolvedValue(FISCAL_PERIOD);
    listLatestRunsForPeriodMock.mockResolvedValue([]);
    const refusal = await service.exportStatements(PERIOD_ID, undefined, ACTOR).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(XbrlExportBlockedError);
    expect(blockedDetails(refusal).statements).toEqual([]);
    expect(writeObject).not.toHaveBeenCalled();
  });

  it("the period's honest not-found (A7 parity — the tagging anchor + the export scope's own plane)", async () => {
    const { service } = harness();
    findFiscalPeriodByIdMock.mockResolvedValue(undefined);
    await expect(service.exportStatements(PERIOD_ID, undefined, ACTOR)).rejects.toBeInstanceOf(
      XbrlPeriodNotFoundError,
    );
  });
});

// ---------------------------------------------------------------------------
// (iv) THE EXPORT HAPPY PATH (the wizard's own pipeline) + the pure
// instance-document builder
// ---------------------------------------------------------------------------

describe("PHASE-067 W-311 (iv) — THE EXPORT HAPPY PATH (the instance document through the wizard's own pipeline)", () => {
  it("the clean scope exports the XML instance from the tagged facts: the file face + the sha256 + the audited issuance", async () => {
    const { service, audit, writeObject, issueDownloadUrl } = harness();
    findFiscalPeriodByIdMock.mockResolvedValue(FISCAL_PERIOD);
    listLatestRunsForPeriodMock.mockResolvedValue([
      runRow(),
      runRow({
        id: RUN_ID_2,
        code: "XBRL-BS-JAN",
        statementKey: "financial.balance-sheet",
        facts: [
          taggedFact({
            lineKey: "assets:1110",
            accountCode: "1110",
            lineLabel: "Cash",
            concept: "ifrs-full:CashAndCashEquivalents",
            amount: "50000.0000",
            contextRef: "xbrl-ctx-instant-2026-01-31",
            contextNature: "INSTANT",
          }) as unknown as Record<string, unknown>,
        ],
      }),
    ]);
    const result = await service.exportStatements(PERIOD_ID, undefined, ACTOR);

    // **THE WIZARD'S OWN PIPELINE** (the 054 SAF-T pattern verbatim):
    // the bytes stored under the tenant prefix, the signed URL issued.
    expect(writeObject).toHaveBeenCalledTimes(1);
    expect(writeObject.mock.calls[0]![0]).toBe(TENANT_ID);
    expect(writeObject.mock.calls[0]![1]).toBe("xbrl-instance-2026-01-01-2026-01-31.xml");
    expect(writeObject.mock.calls[0]![3]).toBe("application/xml");
    expect(result.url).toBe("https://files.example/signed-url");
    expect(issueDownloadUrl).toHaveBeenCalledTimes(1);

    // The artifact's own law: the sha256 + the bytes + the fact count.
    expect(result.schemaVersion).toBe(XBRL_INSTANCE_SCHEMA_VERSION);
    expect(result.statementKeys).toEqual([
      "financial.income-statement",
      "financial.balance-sheet",
    ]);
    expect(result.factCount).toBe(2);
    expect(result.bytes).toBe(Buffer.byteLength(result.xml, "utf8"));
    expect(result.sha256).toBe(createHash("sha256").update(Buffer.from(result.xml, "utf8")).digest("hex"));

    // **THE INSTANCE DOCUMENT** — the header + the contexts + the
    // facts, element-for-element.
    expect(result.xml).toContain(`<?xml version="1.0" encoding="UTF-8"?>`);
    expect(result.xml).toContain(`<TenantId>${TENANT_ID}</TenantId>`);
    expect(result.xml).toContain(`<FactCount>2</FactCount>`);
    expect(result.xml).toContain(
      `<Statement statementKey="financial.income-statement" taxonomy="ifrs-full-2024" runCode="XBRL-IS-JAN" contextNature="DURATION"/>`,
    );
    expect(result.xml).toContain(
      `<Context id="xbrl-ctx-duration-2026-01-01_2026-01-31" nature="DURATION" from="2026-01-01" to="2026-01-31"/>`,
    );
    expect(result.xml).toContain(
      `<Context id="xbrl-ctx-instant-2026-01-31" nature="INSTANT" instant="2026-01-31"/>`,
    );
    expect(result.xml).toContain(
      `<Fact statementKey="financial.income-statement" concept="ifrs-full:Revenue" contextRef="xbrl-ctx-duration-2026-01-01_2026-01-31">100000.0000</Fact>`,
    );
    expect(result.xml).toContain(
      `<Fact statementKey="financial.balance-sheet" concept="ifrs-full:CashAndCashEquivalents" contextRef="xbrl-ctx-instant-2026-01-31">50000.0000</Fact>`,
    );

    // The audited issuance (the export act's own record).
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0]![0]).toMatchObject({
      action: "ifrs.xbrl_exported",
      entityType: "xbrl_instance",
      after: {
        schemaVersion: XBRL_INSTANCE_SCHEMA_VERSION,
        periodId: PERIOD_ID,
        factCount: 2,
        storageKey: `tenants/${TENANT_ID}/xbrl/xbrl-instance-2026-01-01-2026-01-31.xml`,
      },
    });
  });

  it("the pure builder's own law: the fixed element order + the injection-safe escaping (no raw text ever rides the document)", () => {
    const xml = buildXbrlInstanceDocument({
      tenantId: `t&<>"'.example`,
      period: { id: PERIOD_ID, startDate: "2026-01-01", endDate: "2026-01-31" },
      generatedAt: "2026-12-20T00:00:00.000Z",
      statements: [
        {
          statementKey: "financial.income-statement",
          taxonomy: "ifrs-full-2024",
          runCode: "RUN&1",
          contextNature: "DURATION",
          facts: [
            taggedFact({
              concept: "ifrs-full:Revenue&<",
              amount: "1.0000",
            }),
          ],
        },
      ],
    });
    expect(xml).not.toContain("t&<>");
    expect(xml).toContain("t&amp;&lt;&gt;&quot;&apos;.example");
    expect(xml).toContain(`concept="ifrs-full:Revenue&amp;&lt;"`);
    expect(xml).toContain(`runCode="RUN&amp;1"`);
    // The fixed element order: Header → Contexts → Facts.
    const headerAt = xml.indexOf("<Header>");
    const contextsAt = xml.indexOf("<Contexts>");
    const factsAt = xml.indexOf("<Facts>");
    expect(headerAt).toBeGreaterThan(-1);
    expect(contextsAt).toBeGreaterThan(headerAt);
    expect(factsAt).toBeGreaterThan(contextsAt);
    expect(xml.endsWith("</XbrlInstance>\n")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// (v) THE STANDING COUNT PIN
// ---------------------------------------------------------------------------

describe("PHASE-067 W-311 (v) — THE STANDING COUNT PIN", () => {
  it("ROUTE_PERMISSIONS 1,973 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, one concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns: the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows
  });
});
