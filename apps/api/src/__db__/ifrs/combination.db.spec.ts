import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
  APPROVER,
  ensureApprover,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { CombinationService } from "../../modules/ifrs/application/combination-service";
import * as ifrsStore from "../../modules/ifrs/infrastructure/combination.store";
import {
  CombinationAmountInvalidError,
  CombinationCodeConflictError,
  CombinationEvidenceRequiredError,
  CombinationNotFoundError,
  CombinationPartiesInvalidError,
  CombinationSodRefusedError,
  CombinationStatusInvalidError,
  PpaAllocationEvidenceRequiredError,
  PpaAllocationNotFoundError,
  PpaAllocationStatusError,
  PpaReversalInvalidError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-067 (W-303 — T-02, CR-43, L2-06/IFRS 3) ·
 * `combination.db.spec` — THE COMBINATION WORKFLOW on real PostgreSQL 16
 * (the phase doc §6.2's own first half — the header + the PPA worksheet
 * + the SoD approval floor, proven end-to-end through the REAL service
 * over the REAL 0260 registers; the W-287 related-party db-spec
 * precedent verbatim):
 *
 * - L1 THE AUTHORING + THE SoD: the D-05 evidence law (a combination
 *   without its cited agreement refuses typed, ZERO rows) · the
 *   parties' law (a non-member party refuses typed; the acquirer =
 *   the acquiree refuses typed) · the authoring act lands DRAFT with
 *   the full consideration breakdown + the NCI/method election
 *   verbatim · **THE AUTHOR'S OWN APPROVAL IS THE TYPED
 *   CombinationSodRefusedError WITH ZERO RESIDUE** (the row stays
 *   DRAFT, the approval pair never lands) · a DIFFERENT actor approves
 *   it;
 * - L2 THE PPA WORKSHEET: the D-05 line law (a fair value without its
 *   cited source refuses typed, ZERO lines) · **THE NET-IDENTIFIABLE-
 *   ASSETS FOLD GOLDEN** (the SQL's own SUMs over the live ORIGINAL
 *   lines) · **THE REQUIRES_VERIFICATION POSTURE** (every line floats
 *   while DRAFT → the approval clears the flags → a post-approval
 *   line re-flags: the approver never saw it) · **THE CORRECTION
 *   MODEL** (a REVERSAL row negates the ORIGINAL — never an edit, one
 *   reversal per line, the corrected value rides a new ORIGINAL; the
 *   fold nets them);
 * - L3 THE RLS TEETH (A2): the neighbor tenant reads ZERO combination
 *   rows and ZERO worksheet lines; the foreign id is the honest
 *   not-found (A7 parity);
 * - L4 THE STATUS LADDER (the D-03 register law): the DRAFT-only header
 *   edit, the retire terminal (an UPDATE, never a delete) + the
 *   never-re-enter law, the COMPLETED freeze (the planted register —
 *   a posted combination's worksheet is frozen, its corrections the
 *   W-304 engine's own class).
 */

/** The DEDICATED tenant (the W-287 tax-statements precedent — never pollute shared goldens). */
const TENANT_W303 = "30300303-0303-4303-8303-303030303030";
/** The group members' own tenant rows (group_entities.member_tenant_id
 * references tenants — the 034 machinery's own shape). */
const MEMBER_TENANT_1 = "30300303-0303-4303-8303-303030303101";
const MEMBER_TENANT_2 = "30300303-0303-4303-8303-303030303102";

const audit = new AuditService(new DrizzleAuditStore());
let combinations: CombinationService;

let acquirerEntityId = "";

/** The seeded acquisition's own shape (the L1/L2 fixtures share it). */
const ACQUISITION = {
  code: "BC-W303-01",
  acquirerEntityId: "", // bound at the fixture
  acquireeEntityId: "", // bound at the fixture
  acquisitionDate: "2026-07-01",
  description: "the W-303 fixture acquisition (the IFRS 3 header)",
  cashConsideration: "8000000.0000",
  equityConsideration: "2000000.0000",
  otherConsideration: "0.0000",
  contingentConsiderationFv: "500000.0000",
  contingentClass: "LIABILITY" as const,
  contingentEvidence: "the earn-out agreement §4.2 (the SPA schedule B)",
  currencyCode: "SAR",
  nciPercentageAtAcquisition: "20.00",
  goodwillMethod: "PARTIAL" as const,
  sourceEvidence: "the SPA signed 2026-06-30 (the board resolution 2026-14)",
};

beforeAll(async () => {
  // The accounting fixture boots the suite db + the ACTOR/APPROVER
  // user rows (the audit trail's own FK floor — the W-287 precedent;
  // this family posts nothing, so the GL substrate itself stays unused,
  // disclosed).
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W303 (combinations)', 'المستأجر الاندماج', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'W303 member 1', 'عضو ١', 'SAR', 'SA', 'Asia/Riyadh'),
       ($3, 'W303 member 2', 'عضو ٢', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W303, MEMBER_TENANT_1, MEMBER_TENANT_2],
  );
  await su0.end();

  combinations = new CombinationService(audit);

  await withTenant(TENANT_W303, async () => {
    // THE 034 MACHINERY'S OWN MEMBERS: the acquirer + the acquiree are
    // group entities (the composite FK's own parties — never a
    // fabricated member).
    const { insertGroup, insertGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const group = await insertGroup({
      name: "W303 Group",
      nameAr: "مجموعة W303",
      baseCurrency: "SAR",
      fxTranslationMethod: "CLOSING_RATE",
      createdBy: null,
    });
    const acquirer = await insertGroupMember({
      groupId: group.id,
      memberTenantId: MEMBER_TENANT_1,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
    const acquiree = await insertGroupMember({
      groupId: group.id,
      memberTenantId: MEMBER_TENANT_2,
      ownershipPercent: "80.0000",
      createdBy: null,
    });
    acquirerEntityId = acquirer.id;
    ACQUISITION.acquirerEntityId = acquirer.id;
    ACQUISITION.acquireeEntityId = acquiree.id;
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-067 W-303 L1 — the authoring + THE SoD (the typed rejection)", () => {
  it("THE D-05 EVIDENCE LAW: a combination without its cited acquisition agreement refuses typed with ZERO rows", async () => {
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.createCombination(
          { ...ACQUISITION, code: "BC-NO-EVIDENCE", sourceEvidence: "   " },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(CombinationEvidenceRequiredError);
    const board = await withTenant(TENANT_W303, () => combinations.listCombinations({}));
    expect(board.filter((row) => row.code === "BC-NO-EVIDENCE")).toHaveLength(0);
  });

  it("THE PARTIES' LAW: a non-member party refuses typed with ZERO rows (the composite FK's own reading at the seam)", async () => {
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.createCombination(
          {
            ...ACQUISITION,
            code: "BC-NON-MEMBER",
            acquireeEntityId: "30300303-0303-4303-8303-ffffffffff01",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(CombinationPartiesInvalidError);
    // the acquirer = the acquiree arm (0260 §1's own CHECK mirrored at
    // the service — a combination of an entity with itself is no
    // acquisition at all)
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.createCombination(
          { ...ACQUISITION, code: "BC-SAME-PARTY", acquireeEntityId: acquirerEntityId },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(CombinationPartiesInvalidError);
    const board = await withTenant(TENANT_W303, () => combinations.listCombinations({}));
    expect(board.filter((row) => row.code.startsWith("BC-"))).toHaveLength(0);
  });

  it("the authoring act lands DRAFT with the full consideration breakdown + the NCI/method election verbatim", async () => {
    const combination = await withTenant(TENANT_W303, () =>
      combinations.createCombination({ ...ACQUISITION }, ACTOR),
    );
    expect(combination.status).toBe("DRAFT");
    expect(combination.createdBy).toBe(ACTOR);
    expect(combination.cashConsideration).toBe("8000000.0000");
    expect(combination.equityConsideration).toBe("2000000.0000");
    expect(combination.otherConsideration).toBe("0.0000");
    expect(combination.contingentConsiderationFv).toBe("500000.0000");
    expect(combination.contingentClass).toBe("LIABILITY");
    expect(combination.contingentEvidence).toBe("the earn-out agreement §4.2 (the SPA schedule B)");
    expect(combination.nciPercentageAtAcquisition).toBe("20.00");
    expect(combination.goodwillMethod).toBe("PARTIAL");
    expect(combination.approvedBy).toBeNull();
    expect(combination.approvedAt).toBeNull();
    // the posting links stay empty (the D-07 landing zone — the W-304
    // engine populates, never here)
    expect(combination.journalId).toBeNull();
    expect(combination.goodwillRecordId).toBeNull();
    // a taken code refuses typed (the honest conflict)
    await expect(
      withTenant(TENANT_W303, () => combinations.createCombination({ ...ACQUISITION }, ACTOR)),
    ).rejects.toBeInstanceOf(CombinationCodeConflictError);
  });

  it("THE SoD REFUSAL: the AUTHOR'S own approval is the typed rejection with ZERO residue (the row stays DRAFT, the pair never lands)", async () => {
    const board = await withTenant(TENANT_W303, () => combinations.listCombinations({}));
    const combination = board.find((row) => row.code === "BC-W303-01")!;
    await expect(
      withTenant(TENANT_W303, () => combinations.approveCombination(combination.id, ACTOR)),
    ).rejects.toBeInstanceOf(CombinationSodRefusedError);
    const stillDraft = await withTenant(TENANT_W303, () =>
      ifrsStore.findCombinationById(combination.id),
    );
    expect(stillDraft?.status).toBe("DRAFT");
    expect(stillDraft?.approvedBy).toBeNull();
    expect(stillDraft?.approvedAt).toBeNull();
    expect(stillDraft?.version).toBe(combination.version);

    // a DIFFERENT actor approves it (the SoD-compliant path — the
    // approval pair lands atomically with the move)
    const approved = await withTenant(TENANT_W303, () =>
      combinations.approveCombination(combination.id, APPROVER),
    );
    expect(approved.status).toBe("APPROVED");
    expect(approved.approvedBy).toBe(APPROVER);
    expect(approved.approvedAt).not.toBeNull();
    expect(approved.version).toBe(stillDraft!.version + 1);
  });

  it("the unknown id is the honest typed not-found (A7 parity)", async () => {
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.approveCombination("30300303-0303-4303-8303-30303030ff99", APPROVER),
      ),
    ).rejects.toBeInstanceOf(CombinationNotFoundError);
  });
});

describe("PHASE-067 W-303 L2 — THE PPA WORKSHEET (the fold + the posture + the correction model)", () => {
  it("THE D-05 LINE LAW: a fair value without its cited source refuses typed with ZERO lines", async () => {
    const board = await withTenant(TENANT_W303, () => combinations.listCombinations({}));
    const combination = board.find((row) => row.code === "BC-W303-01")!;
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.addAllocation(
          combination.id,
          {
            assetLiabilityType: "ASSET",
            description: "the acquiree's PPE at fair value",
            carryingAmount: "3000000.0000",
            fairValue: "4200000.0000",
            sourceEvidence: "  ",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(PpaAllocationEvidenceRequiredError);
    const lines = await withTenant(TENANT_W303, () => ifrsStore.listPpaLines(combination.id));
    expect(lines).toHaveLength(0);
  });

  it("THE FOLD GOLDEN: the evidenced lines land and the net-identifiable-assets SUM proves over the ledger", async () => {
    const board = await withTenant(TENANT_W303, () => combinations.listCombinations({}));
    const combination = board.find((row) => row.code === "BC-W303-01")!;
    const add = (line: {
      assetLiabilityType: "ASSET" | "LIABILITY";
      description: string;
      carryingAmount: string;
      fairValue: string;
      sourceEvidence: string;
    }) =>
      withTenant(TENANT_W303, () => combinations.addAllocation(combination.id, line, ACTOR));

    await add({
      assetLiabilityType: "ASSET",
      description: "the acquiree's PPE at fair value",
      carryingAmount: "3000000.0000",
      fairValue: "4200000.0000",
      sourceEvidence: "the independent appraisal report 2026-06",
    });
    const receivables = await add({
      assetLiabilityType: "ASSET",
      description: "the acquiree's trade receivables at fair value",
      carryingAmount: "480000.0000",
      fairValue: "500000.0000",
      sourceEvidence: "the aging + ECL study 2026-06",
    });
    await add({
      assetLiabilityType: "LIABILITY",
      description: "the acquiree's bank loan at fair value",
      carryingAmount: "1000000.0000",
      fairValue: "1000000.0000",
      sourceEvidence: "the payoff statement 2026-07-01",
    });

    const worksheet = await withTenant(TENANT_W303, () =>
      combinations.worksheet(combination.id),
    );
    // THE FOLD — the SQL's own SUMs over the live ORIGINAL lines:
    // assets 4,200,000 + 500,000 = 4,700,000 · liabilities 1,000,000
    // · net identifiable assets 3,700,000
    expect(worksheet.totals.assetsFv).toBe("4700000.0000");
    expect(worksheet.totals.liabilitiesFv).toBe("1000000.0000");
    expect(worksheet.totals.netIdentifiableAssets).toBe("3700000.0000");
    expect(worksheet.totals.originalCount).toBe(3);
    expect(worksheet.totals.reversedCount).toBe(0);
    // THE CONSIDERATION TOTAL — cash + equity + other + contingent
    // (Decimal-exact at 4dp): 8,000,000 + 2,000,000 + 0 + 500,000
    expect(worksheet.considerationTotal).toBe("10500000.0000");
    // the goodwill preview stays the W-304 engine's own computation —
    // this worksheet surfaces the raw fold only (the D-04 monopoly);
    // the receivables line rides the next test's correction model
    expect(receivables.lineKind).toBe("ORIGINAL");
    expect(receivables.sourceEvidence).toBe("the aging + ECL study 2026-06");
  });

  it("THE REQUIRES_VERIFICATION POSTURE: every line floats while DRAFT → the approval clears the flags → a post-approval line re-flags", async () => {
    const board = await withTenant(TENANT_W303, () => combinations.listCombinations({}));
    const byCode = new Map(board.map((row) => [row.code, row]));
    // a SECOND DRAFT combination (the posture's own fixture — the
    // first is already APPROVED)
    const draft = await withTenant(TENANT_W303, () =>
      combinations.createCombination(
        { ...ACQUISITION, code: "BC-W303-02", contingentConsiderationFv: "0.0000", contingentClass: null, contingentEvidence: null },
        ACTOR,
      ),
    );
    const line = await withTenant(TENANT_W303, () =>
      combinations.addAllocation(
        draft.id,
        {
          assetLiabilityType: "ASSET",
          description: "the second fixture's land at fair value",
          carryingAmount: "900000.0000",
          fairValue: "1200000.0000",
          sourceEvidence: "the land appraisal 2026-08",
        },
        ACTOR,
      ),
    );

    // THE DRAFT POSTURE: every line floats — REQUIRES_VERIFICATION
    let worksheet = await withTenant(TENANT_W303, () => combinations.worksheet(draft.id));
    expect(worksheet.lines.every((row) => row.requiresVerification)).toBe(true);
    expect(worksheet.requiresVerification).toBe(true);

    // THE APPROVED POSTURE: the approval act verifies the package —
    // the pre-approval lines clear their flags
    const approved = await withTenant(TENANT_W303, () =>
      combinations.approveCombination(draft.id, APPROVER),
    );
    expect(approved.status).toBe("APPROVED");
    worksheet = await withTenant(TENANT_W303, () => combinations.worksheet(draft.id));
    expect(worksheet.lines.every((row) => row.requiresVerification)).toBe(false);
    expect(worksheet.requiresVerification).toBe(false);

    // THE MEASUREMENT-PERIOD ARM: a line appended AFTER the approval
    // re-flags (the approver never saw it — the floating remainder)
    const postApproval = await withTenant(TENANT_W303, () =>
      combinations.addAllocation(
        draft.id,
        {
          assetLiabilityType: "LIABILITY",
          description: "the diligence-discovered warranty provision",
          carryingAmount: "100000.0000",
          fairValue: "100000.0000",
          sourceEvidence: "the Q3 diligence memo",
        },
        ACTOR,
      ),
    );
    worksheet = await withTenant(TENANT_W303, () => combinations.worksheet(draft.id));
    const flagged = worksheet.lines.find((row) => row.id === postApproval.id)!;
    expect(flagged.requiresVerification).toBe(true);
    expect(worksheet.requiresVerification).toBe(true);
    // the pre-approval line stays verified (the flag is per-line, the
    // approval's own coverage — never a blanket flip)
    const verifiedLine = worksheet.lines.find((row) => row.id === line.id)!;
    expect(verifiedLine.requiresVerification).toBe(false);
    // the second fixture's own fold: 1,200,000 − 100,000 = 1,100,000
    expect(worksheet.totals.netIdentifiableAssets).toBe("1100000.0000");

    // the board vocabulary floor + the status filter (the watch list)
    const draftBoard = await withTenant(TENANT_W303, () =>
      combinations.listCombinations({ status: "DRAFT" }),
    );
    expect(draftBoard.map((row) => row.code)).not.toContain("BC-W303-02");
    await expect(
      withTenant(TENANT_W303, () => combinations.listCombinations({ status: "ARCHIVED" })),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);
    expect(byCode.get("BC-W303-01")!.status).toBe("APPROVED");
  });

  it("THE CORRECTION MODEL: a REVERSAL row negates the ORIGINAL (never an edit); one reversal per line; the fold nets them", async () => {
    const board = await withTenant(TENANT_W303, () => combinations.listCombinations({}));
    const combination = board.find((row) => row.code === "BC-W303-01")!;
    const worksheet = await withTenant(TENANT_W303, () =>
      combinations.worksheet(combination.id),
    );
    const receivables = worksheet.lines.find(
      (row) => row.description.includes("trade receivables"),
    )!;

    // a foreign line (another combination's) is the honest not-found
    // (A7 parity — never a cross-combination reversal)
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.reverseAllocation(combination.id, "30300303-0303-4303-8303-30303fffff01", { evidence: "x" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(PpaAllocationNotFoundError);

    // THE REVERSAL: negates the receivables line (500,000) with the
    // correction's own citation
    const reversal = await withTenant(TENANT_W303, () =>
      combinations.reverseAllocation(
        combination.id,
        receivables.id,
        { evidence: "the corrected aging study 2026-09" },
        ACTOR,
      ),
    );
    expect(reversal.lineKind).toBe("REVERSAL");
    expect(reversal.reversesLineId).toBe(receivables.id);
    expect(reversal.fairValue).toBe("500000.0000");

    // the fold nets the negated ORIGINAL: 3,700,000 − 500,000
    let after = await withTenant(TENANT_W303, () => combinations.worksheet(combination.id));
    expect(after.totals.netIdentifiableAssets).toBe("3200000.0000");
    expect(after.totals.originalCount).toBe(3);
    expect(after.totals.reversedCount).toBe(1);

    // ONE REVERSAL PER LINE: the second reversal of the same line
    // refuses typed
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.reverseAllocation(
          combination.id,
          receivables.id,
          { evidence: "the second attempt" },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(PpaReversalInvalidError);
    // never a reversal of a reversal
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.reverseAllocation(
          combination.id,
          reversal.id,
          { evidence: "the reversal of the reversal" },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(PpaReversalInvalidError);

    // THE CORRECTED VALUE rides a NEW ORIGINAL line: 600,000
    await withTenant(TENANT_W303, () =>
      combinations.addAllocation(
        combination.id,
        {
          assetLiabilityType: "ASSET",
          description: "the corrected trade receivables at fair value",
          carryingAmount: "480000.0000",
          fairValue: "600000.0000",
          sourceEvidence: "the corrected aging study 2026-09",
        },
        ACTOR,
      ),
    );
    after = await withTenant(TENANT_W303, () => combinations.worksheet(combination.id));
    // 4,200,000 + 600,000 − 1,000,000 = 3,800,000 · the ORIGINAL count
    // grows (a fact once written); the reversed one stays negated
    expect(after.totals.netIdentifiableAssets).toBe("3800000.0000");
    expect(after.totals.originalCount).toBe(4);
    expect(after.totals.reversedCount).toBe(1);
    expect(after.lines.filter((row) => row.lineKind === "REVERSAL")).toHaveLength(1);
  });
});

describe("PHASE-067 W-303 L3 — the RLS teeth (A2)", () => {
  it("the neighbor tenant's plane reads ZERO combination rows and ZERO worksheet lines (never a leak)", async () => {
    const board = await withTenant(TENANT_B, () => combinations.listCombinations({}));
    expect(board).toHaveLength(0);
    // the exact-code lookup refuses cross-tenant (A7: unknown and
    // foreign render identically)
    const foreign = await withTenant(TENANT_B, () =>
      ifrsStore.findCombinationByCode("BC-W303-01"),
    );
    expect(foreign).toBeUndefined();
    // the W-303 combination's id read from the neighbor is the honest
    // not-found (the typed A7 class)
    const own = await withTenant(TENANT_W303, () => ifrsStore.findCombinationByCode("BC-W303-01"));
    expect(own).toBeDefined();
    await expect(
      withTenant(TENANT_B, () => combinations.getCombination(own!.id)),
    ).rejects.toBeInstanceOf(CombinationNotFoundError);
    await expect(
      withTenant(TENANT_B, () => combinations.worksheet(own!.id)),
    ).rejects.toBeInstanceOf(CombinationNotFoundError);
    // the ledger's own tenant-scoped read: ZERO lines on the neighbor
    const neighborLines = await withTenant(TENANT_B, () => ifrsStore.listPpaLines(own!.id));
    expect(neighborLines).toHaveLength(0);
  });
});

describe("PHASE-067 W-303 L4 — the status ladder (the D-03 register law)", () => {
  it("the DRAFT-only header edit: an APPROVED row's facts are frozen; a DRAFT row's edit re-proves the floors", async () => {
    const board = await withTenant(TENANT_W303, () => combinations.listCombinations({}));
    const approved = board.find((row) => row.code === "BC-W303-01")!;
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.updateCombination(approved.id, { description: "an edit" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);

    // a fresh DRAFT row for the edit arm
    const draft = await withTenant(TENANT_W303, () =>
      combinations.createCombination(
        { ...ACQUISITION, code: "BC-W303-03", contingentConsiderationFv: "0.0000", contingentClass: null, contingentEvidence: null },
        ACTOR,
      ),
    );
    const edited = await withTenant(TENANT_W303, () =>
      combinations.updateCombination(
        draft.id,
        { cashConsideration: "8100000.0000", description: "the amended cash consideration" },
        ACTOR,
      ),
    );
    expect(edited.cashConsideration).toBe("8100000.0000");
    expect(edited.version).toBe(draft.version + 1);
    // the merged-shape floor: a bad amount never lands
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.updateCombination(draft.id, { cashConsideration: "-1" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(CombinationAmountInvalidError);
  });

  it("the retire terminal: an APPROVED row retires as an UPDATE (never a delete), never re-enters, and its worksheet closes", async () => {
    const draft = await withTenant(TENANT_W303, () =>
      combinations.createCombination(
        { ...ACQUISITION, code: "BC-W303-04", contingentConsiderationFv: "0.0000", contingentClass: null, contingentEvidence: null },
        ACTOR,
      ),
    );
    await withTenant(TENANT_W303, () => combinations.approveCombination(draft.id, APPROVER));
    const retired = await withTenant(TENANT_W303, () =>
      combinations.retireCombination(draft.id, ACTOR),
    );
    expect(retired.status).toBe("RETIRED");
    // the row still EXISTS (the terminal is an UPDATE — never a delete)
    const after = await withTenant(TENANT_W303, () => ifrsStore.findCombinationById(draft.id));
    expect(after?.status).toBe("RETIRED");
    // never re-enters the ladder
    await expect(
      withTenant(TENANT_W303, () => combinations.approveCombination(draft.id, APPROVER)),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);
    await expect(
      withTenant(TENANT_W303, () => combinations.retireCombination(draft.id, ACTOR)),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);
    // the retired worksheet appends nothing
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.addAllocation(
          draft.id,
          {
            assetLiabilityType: "ASSET",
            description: "the late line",
            carryingAmount: "1.0000",
            fairValue: "1.0000",
            sourceEvidence: "the late citation",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(PpaAllocationStatusError);
  });

  it("THE COMPLETED FREEZE (the planted register): a posted combination's worksheet is FROZEN — its corrections the W-304 engine's own class", async () => {
    // A COMPLETED row planted via the migrate role (the planted-register
    // precedent — the W-304 engine's own flip, not reachable through
    // this wave's service by construction: the D-04 monopoly).
    const su0 = await su();
    const plantedId = "30300303-0303-4303-8303-30303030c0a1";
    await su0.query(
      `INSERT INTO business_combinations (id, tenant_id, created_by, code, acquirer_entity_id,
         acquiree_entity_id, acquisition_date, description, cash_consideration, equity_consideration,
         other_consideration, contingent_consideration_fv, currency_code, source_evidence,
         approved_by, approved_at, status)
       SELECT $1, tenant_id, created_by, 'BC-W303-POSTED', acquirer_entity_id, acquiree_entity_id,
         acquisition_date, description, cash_consideration, equity_consideration, other_consideration,
         0, currency_code, source_evidence, approved_by, approved_at, 'COMPLETED'
       FROM business_combinations WHERE code = 'BC-W303-01' AND tenant_id = $2
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [plantedId, TENANT_W303],
    );
    await su0.end();

    const planted = await withTenant(TENANT_W303, () => ifrsStore.findCombinationById(plantedId));
    expect(planted?.status).toBe("COMPLETED");
    // the planted row carries the flip WITHOUT its posting links (the
    // links are the W-304 engine's own writes — the ladder's own test
    // is the status alone, disclosed here)
    // the frozen worksheet: lines refuse typed (posted facts)
    await expect(
      withTenant(TENANT_W303, () =>
        combinations.addAllocation(
          plantedId,
          {
            assetLiabilityType: "ASSET",
            description: "the post-completion line",
            carryingAmount: "1.0000",
            fairValue: "1.0000",
            sourceEvidence: "the late citation",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(PpaAllocationStatusError);
    // COMPLETED never retires (the posted facts ride the engine's own
    // class)
    await expect(
      withTenant(TENANT_W303, () => combinations.retireCombination(plantedId, ACTOR)),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);
  });
});
