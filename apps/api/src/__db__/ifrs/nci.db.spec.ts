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
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { CombinationService } from "../../modules/ifrs/application/combination-service";
import { CombinationPostingService } from "../../modules/ifrs/application/combination-posting-service";
import { GoodwillService } from "../../modules/ifrs/application/goodwill-service";
import { CguService } from "../../modules/ifrs/application/cgu-service";
import { NciService } from "../../modules/ifrs/application/nci-service";
import {
  NciConsolidationRunNotFoundError,
  NciGoodwillInconsistentError,
  NciGroupEntityNotFoundError,
  NciGroupEntityStatusInvalidError,
  NciOwnershipComplementError,
  NciOwnershipEvidenceRequiredError,
  NciOwnershipInputInvalidError,
  NciOwnershipNotFormalizedError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-067 (W-310 — T-09, CR-43, L2-16/IFRS 10/IFRS 3) · `nci.db.spec` —
 * **THE NCI REGISTER** on real PostgreSQL 16 (the phase doc §2.6/§6.6's
 * own letter — the ownership percentage register per group entity over
 * the 0264 §3 ADDITIVE COLUMNS [D-10] + **THE PARTIAL-GOODWILL
 * ALLOCATION CONSISTENCY** with the 066 register + the honest floors +
 * the RLS teeth; the hyperinflation/combination-posting db-spec
 * precedents verbatim):
 *
 * - L1 **THE OWNERSHIP REGISTER + THE ADDITIVE-COLUMN LAW** — the
 *   board's honest NULLs (never a fabricated zero) + **THE
 *   FORMALIZATION ACT** (EXACTLY the three columns: nci_percentage +
 *   the D-05 ownership_evidence citation + ownership_formalized_at; the
 *   pre-existing row's every other fact byte-identical —
 *   ownership_percent [DR-006 — the single ownership source], status,
 *   include_from, note — never a mutation beyond the three columns, NO
 *   new rows) + the typed refusals with ZERO residue (the D-05
 *   evidence law, the DR-006 complement law, the band floors);
 * - L2 **THE PARTIAL-GOODWILL CONSISTENCY** — the W-304 posting engine's
 *   PARTIAL arm (NCI 20% at acquisition, goodwill 7,540,000 into the
 *   066 register at the parent's share) + the read-only consistency
 *   board (the W-304 pure fold's recomputed goodwill reconciled with
 *   the 066 register's own gross + the acquiree's formalized ownership);
 * - L3 **THE STEP-ACQUISITION GATE** — a second COMPLETED PARTIAL
 *   combination at a different acquisition-time NCI (10%) makes the
 *   stale formalization the typed NCI_GOODWILL_INCONSISTENT refusal
 *   with ZERO residue (the register never drifts from a 066-anchored
 *   acquisition fact);
 * - L4 **THE HONEST FLOORS** — the revoke act (the honest NULLs + the
 *   re-formalize) + the no-op refusal + the not-found + the status
 *   floor + the presentation's honest not-found (the 034 machinery's
 *   own verdict — no COMPLETED run means no fold to split);
 * - L5 **THE RLS TEETH (A2/A7)** — the neighbor tenant reads ZERO of
 *   the register on every surface; the foreign id is the honest
 *   not-found; ZERO NCI writes on the neighbor.
 *
 * THE INV-026 DB EXTENSION (the ownership split over the completed
 * run) lives in the standing suite — `__db__/consolidation/
 * inv-026-reconciliation.spec.ts` — extended additively this wave (the
 * master plan's own letter: the reconciliation tests extend with the
 * ownership split).
 */

/** The DEDICATED tenant (the W-304 engine precedent — never pollute shared goldens). */
const TENANT_W310 = "31000710-0710-4710-8710-310070707070";
const MEMBER_ACQUIREE = "31000710-0710-4710-8710-310070707101";
const MEMBER_THIRD = "31000710-0710-4710-8710-310070707102";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const goodwillService = new GoodwillService(audit);
const combinations = new CombinationService(audit);
const engine = new CombinationPostingService(audit, posting, goodwillService);
const cgus = new CguService(audit);
const nci = new NciService(audit);

/** The frozen acquisition fixture (the W-304 db-spec golden verbatim:
 * assets 4,700,000 · liabilities 1,000,000 · net identifiable assets
 * 3,700,000 · consideration 10,500,000 — the PARTIAL arm at NCI 20%
 * implies goodwill 7,540,000 + the NCI_EQUITY leg 740,000). */
const WORKSHEET_LINES = [
  {
    assetLiabilityType: "ASSET" as const,
    description: "the acquiree's PPE at fair value",
    carryingAmount: "3000000.0000",
    fairValue: "4200000.0000",
    sourceEvidence: "the independent appraisal report 2026-06",
  },
  {
    assetLiabilityType: "ASSET" as const,
    description: "the acquiree's trade receivables at fair value",
    carryingAmount: "480000.0000",
    fairValue: "500000.0000",
    sourceEvidence: "the aging + ECL study 2026-06",
  },
  {
    assetLiabilityType: "LIABILITY" as const,
    description: "the acquiree's bank loan at fair value",
    carryingAmount: "1000000.0000",
    fairValue: "1000000.0000",
    sourceEvidence: "the payoff statement 2026-07-01",
  },
];

/** The G-85 purpose set's own fixture mapping (the W-304 spec's own
 * set — every leg its own account so the engine's journals resolve). */
const PURPOSE_ACCOUNTS: ReadonlyArray<readonly [string, string]> = [
  ["ACQUISITION_ASSETS", "1140"],
  ["ACQUISITION_LIABILITIES", "2130"],
  ["GOODWILL", "1210"],
  ["BARGAIN_PURCHASE_GAIN", "4900"],
  ["CONSIDERATION_CASH", "1121"],
  ["CONSIDERATION_EQUITY", "3100"],
  ["CONSIDERATION_OTHER", "2140"],
  ["CONTINGENT_CONSIDERATION", "2120"],
  ["NCI_EQUITY", "3110"],
];

const EVIDENCE =
  "the shareholders' agreement §7 + the share register extract 2026-06-30 (the official registrar)";

let cguId = "";
let groupId = "";
let acquireeEntityId = "";
let thirdEntityId = "";
let ownerEntityId = "";

/** A su-side raw column read (the additive-column law's own probe). */
async function rawGroupEntityColumns(id: string): Promise<Record<string, unknown>> {
  const client = await su();
  const result = await client.query(
    `SELECT group_id, member_tenant_id, ownership_percent::text, status, include_from::text,
            note, note_ar, created_by
     FROM group_entities WHERE id = $1`,
    [id],
  );
  await client.end();
  return result.rows[0] as Record<string, unknown>;
}

async function groupEntityRowCount(tenantId: string): Promise<number> {
  const client = await su();
  const result = await client.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM group_entities WHERE tenant_id = $1`,
    [tenantId],
  );
  await client.end();
  return Number.parseInt(result.rows[0]!.count, 10);
}

/** Author + allocate + approve a PARTIAL combination over the frozen
 * worksheet (the W-304 helper precedent). */
async function authorApprovedPartialCombination(input: {
  code: string;
  nciPercentageAtAcquisition: string;
}): Promise<string> {
  return withTenant(TENANT_W310, async () => {
    const combination = await combinations.createCombination(
      {
        code: input.code,
        acquirerEntityId: ownerEntityId,
        acquireeEntityId: acquireeEntityId,
        acquisitionDate: "2026-07-01",
        description: "the W-310 fixture acquisition (the NCI register)",
        cashConsideration: "8000000.0000",
        equityConsideration: "2000000.0000",
        otherConsideration: "0.0000",
        contingentConsiderationFv: "500000.0000",
        contingentClass: "LIABILITY" as const,
        contingentEvidence: "the earn-out agreement §4.2 (the SPA schedule B)",
        currencyCode: "SAR",
        nciPercentageAtAcquisition: input.nciPercentageAtAcquisition,
        goodwillMethod: "PARTIAL" as const,
        sourceEvidence: "the SPA signed 2026-06-30 (the board resolution 2026-14)",
      },
      ACTOR,
    );
    for (const line of WORKSHEET_LINES) {
      await combinations.addAllocation(combination.id, line, ACTOR);
    }
    await combinations.approveCombination(combination.id, APPROVER);
    return combination.id;
  });
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W310 (the NCI register)', 'مستأجر سجل الحصص غير المسيطرة', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'W310 acquiree member', 'العضو المُستحوذ عليه', 'SAR', 'SA', 'Asia/Riyadh'),
       ($3, 'W310 third member', 'العضو الثالث', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W310, MEMBER_ACQUIREE, MEMBER_THIRD],
  );
  await su0.end();

  await withTenant(TENANT_W310, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    for (const [purposeKey, accountCode] of PURPOSE_ACCOUNTS) {
      if ((await accounting.findActivePurpose(purposeKey)) !== undefined) continue;
      const account = await accounting.findAccountByCode(accountCode);
      if (account === undefined) throw new Error(`fixture account ${accountCode} missing`);
      await accounting.mapPurpose({
        purposeKey,
        accountId: account.id,
        activeFrom: "2026-01-01",
      });
    }
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    await insertBranch({
      code: "W310-HQ",
      name: "W310 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });
    // THE 034 MACHINERY'S OWN REGISTER: the group + the members (the
    // acquirer at 100% + the acquiree at 80% — the ownership the NCI
    // register formalizes the complement of).
    const { insertGroup, insertGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const group = await insertGroup({
      name: "W310 Group",
      nameAr: "مجموعة W310",
      baseCurrency: "SAR",
      fxTranslationMethod: "CLOSING_RATE",
      createdBy: null,
    });
    groupId = group.id;
    const owner = await insertGroupMember({
      groupId: group.id,
      memberTenantId: TENANT_W310,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
    const acquiree = await insertGroupMember({
      groupId: group.id,
      memberTenantId: MEMBER_ACQUIREE,
      ownershipPercent: "80.0000",
      createdBy: null,
    });
    ownerEntityId = owner.id;
    acquireeEntityId = acquiree.id;
    thirdEntityId = (
      await insertGroupMember({
        groupId: group.id,
        memberTenantId: MEMBER_THIRD,
        ownershipPercent: "60.0000",
        createdBy: null,
      })
    ).id;
    const cgu = await cgus.createCgu(
      { code: "CGU-W310-01", name: "the W-310 acquiring unit", nameAr: "وحدة الاستحواذ" },
      ACTOR,
    );
    const active = await cgus.approveCgu(cgu.id, APPROVER);
    cguId = active.id;
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-067 W-310 L1 — THE OWNERSHIP REGISTER + THE ADDITIVE-COLUMN LAW (the honest NULLs + the formalization act)", () => {
  it("the board lists the register's honest NULLs (never a fabricated zero) — then THE FORMALIZATION ACT writes EXACTLY the three 0264 §3 columns, every other fact byte-identical, NO new rows", async () => {
    const rowsBefore = await groupEntityRowCount(TENANT_W310);
    const boardBefore = await withTenant(TENANT_W310, () => nci.ownershipBoard());
    const acquireeBefore = boardBefore.find((row) => row.id === acquireeEntityId)!;
    expect(acquireeBefore.ownershipPercent).toBe("80.0000");
    expect(acquireeBefore.nciPercentage).toBeNull();
    expect(acquireeBefore.ownershipEvidence).toBeNull();
    expect(acquireeBefore.ownershipFormalizedAt).toBeNull();

    const factsBefore = await rawGroupEntityColumns(acquireeEntityId);

    const formalized = await withTenant(TENANT_W310, () =>
      nci.formalizeOwnership(
        acquireeEntityId,
        { nciPercentage: "20", ownershipEvidence: EVIDENCE, ownershipFormalizedAt: "2026-07-01" },
        ACTOR,
      ),
    );
    expect(formalized.nciPercentage).toBe("20.0000");
    expect(formalized.ownershipEvidence).toBe(EVIDENCE);
    expect(formalized.ownershipFormalizedAt).toContain("2026-07-01");

    // **THE ADDITIVE-COLUMN LAW**: the pre-existing row's every other
    // fact byte-identical (ownership_percent stays the 034 machinery's
    // own single ownership source, DR-006) — and NO new rows.
    const factsAfter = await rawGroupEntityColumns(acquireeEntityId);
    expect(factsAfter).toEqual(factsBefore);
    expect(await groupEntityRowCount(TENANT_W310)).toBe(rowsBefore);

    // the single row read carries the same ownership plane.
    const single = await withTenant(TENANT_W310, () => nci.ownershipRow(acquireeEntityId));
    expect(single.nciPercentage).toBe("20.0000");
    expect(single.memberTenantId).toBe(MEMBER_ACQUIREE);
  });

  it("**THE D-05 EVIDENCE LAW + THE DR-006 COMPLEMENT LAW + THE BAND FLOORS** — each the typed refusal with ZERO residue (no column moves)", async () => {
    // the D-05 evidence law (the owner member at 100% has no NCI to
    // formalize — the evidence refusal is probed first, zero writes).
    await expect(
      withTenant(TENANT_W310, () =>
        nci.formalizeOwnership(acquireeEntityId, { nciPercentage: "20", ownershipEvidence: "   " }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(NciOwnershipEvidenceRequiredError);

    // the DR-006 complement law: ownership 80 → the NCI must be 20.
    await expect(
      withTenant(TENANT_W310, () =>
        nci.formalizeOwnership(acquireeEntityId, { nciPercentage: "25", ownershipEvidence: EVIDENCE }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(NciOwnershipComplementError);

    // the band floors: 0 and 100 are both typed refusals.
    for (const bad of ["0", "100", "150", "abc"]) {
      await expect(
        withTenant(TENANT_W310, () =>
          nci.formalizeOwnership(acquireeEntityId, { nciPercentage: bad, ownershipEvidence: EVIDENCE }, ACTOR),
        ),
      ).rejects.toBeInstanceOf(NciOwnershipInputInvalidError);
    }

    // ZERO residue: the formalized columns stand exactly as L1 left them.
    const after = await withTenant(TENANT_W310, () => nci.ownershipRow(acquireeEntityId));
    expect(after.nciPercentage).toBe("20.0000");
    expect(after.ownershipEvidence).toBe(EVIDENCE);
  });
});

describe("PHASE-067 W-310 L2 — THE PARTIAL-GOODWILL CONSISTENCY (the W-304 PARTIAL arm + the 066 register + the read-only board)", () => {
  it("the PARTIAL combination posts (goodwill 7,540,000 into the 066 register at the parent's share) — the board's verdicts CONSISTENT on both planes", async () => {
    const combinationId = await authorApprovedPartialCombination({
      code: "BC-W310-01",
      nciPercentageAtAcquisition: "20.00",
    });
    const result = await withTenant(TENANT_W310, () =>
      engine.postCombination(combinationId, { cguId }, ACTOR),
    );
    // the W-304 pure fold's own PARTIAL numbers (the frozen fixture).
    expect(result.computation.arm).toBe("PARTIAL");
    expect(result.computation.acquirerShareOfNetAssets).toBe("2960000.0000");
    expect(result.computation.nciShare).toBe("740000.0000");
    expect(result.computation.goodwill).toBe("7540000.0000");
    expect(result.combination.status).toBe("COMPLETED");

    // **THE PARTIAL-GOODWILL CONSISTENCY BOARD**: the W-304 fold's
    // recomputed goodwill == the 066 register's own gross, and the
    // acquiree's formalized NCI (20) == the acquisition-time NCI (20).
    const board = await withTenant(TENANT_W310, () => nci.goodwillConsistencyBoard());
    expect(board).toHaveLength(1);
    const row = board[0]!;
    expect(row.code).toBe("BC-W310-01");
    expect(row.arm).toBe("PARTIAL");
    expect(row.computedGoodwill).toBe("7540000.0000");
    expect(row.computedNciShare).toBe("740000.0000");
    expect(row.registerGoodwill).toBe("7540000.0000");
    expect(row.goodwillVerdict).toBe("CONSISTENT");
    expect(row.acquiree.nciPercentage).toBe("20.0000");
    expect(row.acquiree.formalized).toBe(true);
    expect(row.ownershipVerdict).toBe("CONSISTENT");
  });
});

describe("PHASE-067 W-310 L3 — THE STEP-ACQUISITION GATE (a 066-anchored ownership fact the register cannot drift from)", () => {
  it("a second COMPLETED PARTIAL combination at a different acquisition-time NCI (10%) makes the stale formalization the typed refusal with ZERO residue", async () => {
    const combinationId = await authorApprovedPartialCombination({
      code: "BC-W310-02",
      nciPercentageAtAcquisition: "10.00",
    });
    const result = await withTenant(TENANT_W310, () =>
      engine.postCombination(combinationId, { cguId }, ACTOR),
    );
    expect(result.combination.status).toBe("COMPLETED");

    // the re-formalization at 20 passes the complement law (ownership
    // stays 80) but the gate refuses: the register never drifts from a
    // 066-anchored acquisition fact — ZERO residue (the columns stand).
    const before = await withTenant(TENANT_W310, () => nci.ownershipRow(acquireeEntityId));
    await expect(
      withTenant(TENANT_W310, () =>
        nci.formalizeOwnership(acquireeEntityId, { nciPercentage: "20", ownershipEvidence: EVIDENCE }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(NciGoodwillInconsistentError);
    const after = await withTenant(TENANT_W310, () => nci.ownershipRow(acquireeEntityId));
    expect(after.nciPercentage).toBe(before.nciPercentage);
    expect(after.ownershipEvidence).toBe(before.ownershipEvidence);
    expect(after.ownershipFormalizedAt).toBe(before.ownershipFormalizedAt);

    // the board lists the drifted verdict honestly (never fabricated).
    const board = await withTenant(TENANT_W310, () => nci.goodwillConsistencyBoard());
    expect(board).toHaveLength(2);
    const consistent = board.find((row) => row.code === "BC-W310-01")!;
    expect(consistent.ownershipVerdict).toBe("CONSISTENT");
    const drifted = board.find((row) => row.code === "BC-W310-02")!;
    expect(drifted.computedGoodwill).toBe("7170000.0000");
    expect(drifted.computedNciShare).toBe("370000.0000");
    expect(drifted.goodwillVerdict).toBe("CONSISTENT");
    expect(drifted.ownershipVerdict).toBe("INCONSISTENT");
  });
});

describe("PHASE-067 W-310 L4 — THE HONEST FLOORS (the revoke act + the no-op + the not-found + the status floor + the presentation's 034 verdict)", () => {
  it("THE REVOKE ACT returns the honest NULLs (the three columns only) + the re-formalize works; the no-op refusal when nothing is formalized", async () => {
    const revoked = await withTenant(TENANT_W310, () =>
      nci.revokeOwnership(acquireeEntityId, ACTOR),
    );
    expect(revoked.nciPercentage).toBeNull();
    expect(revoked.ownershipEvidence).toBeNull();
    expect(revoked.ownershipFormalizedAt).toBeNull();
    // the pre-existing facts never moved (the additive-column law).
    expect(revoked.ownershipPercent).toBe("80.0000");
    expect(revoked.status).toBe("ACTIVE");

    await expect(
      withTenant(TENANT_W310, () => nci.revokeOwnership(acquireeEntityId, ACTOR)),
    ).rejects.toBeInstanceOf(NciOwnershipNotFormalizedError);

    // the clean formalize → revoke → re-formalize cycle (the third
    // member at 60% — no combinations over it, no gate: the register's
    // own full lifecycle).
    const cycle1 = await withTenant(TENANT_W310, () =>
      nci.formalizeOwnership(thirdEntityId, { nciPercentage: "40", ownershipEvidence: EVIDENCE }, ACTOR),
    );
    expect(cycle1.nciPercentage).toBe("40.0000");
    const cycle2 = await withTenant(TENANT_W310, () => nci.revokeOwnership(thirdEntityId, ACTOR));
    expect(cycle2.nciPercentage).toBeNull();
    const cycle3 = await withTenant(TENANT_W310, () =>
      nci.formalizeOwnership(thirdEntityId, { nciPercentage: "40.0000", ownershipEvidence: EVIDENCE }, ACTOR),
    );
    expect(cycle3.nciPercentage).toBe("40.0000");

    // **THE HONEST STUCK STATE** (disclosed): the complement law allows
    // only 20 while ownership_percent stays 80 — and the step
    // acquisition at 10% anchors the 066 register at 10 — so the
    // acquiree's re-formalization refuses typed (the register never
    // drifts from a 066-anchored acquisition fact). The tenant's
    // honest paths: keep the not-yet-formalized NULLs, or move the 034
    // machinery's OWN membership act (ownership_percent → 90) and
    // formalize the 10 the acquisition fact carries. ZERO residue: the
    // columns stand at the honest NULLs.
    await expect(
      withTenant(TENANT_W310, () =>
        nci.formalizeOwnership(acquireeEntityId, { nciPercentage: "20.0000", ownershipEvidence: EVIDENCE }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(NciGoodwillInconsistentError);
    const stuck = await withTenant(TENANT_W310, () => nci.ownershipRow(acquireeEntityId));
    expect(stuck.nciPercentage).toBeNull();
    expect(stuck.ownershipEvidence).toBeNull();
    expect(stuck.ownershipPercent).toBe("80.0000");
  });

  it("the not-found + the status floor + the presentation's honest not-found (no COMPLETED run means no fold to split)", async () => {
    await expect(
      withTenant(TENANT_W310, () =>
        nci.formalizeOwnership("00000000-0000-4000-8000-0000000000f1", { nciPercentage: "20", ownershipEvidence: EVIDENCE }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(NciGroupEntityNotFoundError);
    await expect(
      withTenant(TENANT_W310, () => nci.ownershipRow("00000000-0000-4000-8000-0000000000f1")),
    ).rejects.toBeInstanceOf(NciGroupEntityNotFoundError);

    // the status floor: a RETIRED membership never formalizes (the 034
    // machinery's own membership ladder — the store's guarded UPDATE is
    // the belt; the service floor the honest verdict).
    const { updateGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const { findGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    await withTenant(TENANT_W310, async () => {
      const ownerMember = await findGroupMember(groupId, TENANT_W310);
      await updateGroupMember(ownerMember!.id, { status: "REMOVED" });
    });
    await expect(
      withTenant(TENANT_W310, () =>
        nci.formalizeOwnership(ownerEntityId, { nciPercentage: "20", ownershipEvidence: EVIDENCE }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(NciGroupEntityStatusInvalidError);
    // restore the ACTIVE ladder (the suite's own fixture hygiene).
    await withTenant(TENANT_W310, async () => {
      await updateGroupMember(ownerEntityId, { status: "ACTIVE" });
    });

    // **THE PRESENTATION'S HONEST NOT-FOUND**: the W-310 group carries
    // no COMPLETED consolidation run — the split reads the 034
    // machinery's own completed snapshots, never live member books.
    const periods = await su();
    const periodResult = await periods.query<{ id: string }>(
      `SELECT id FROM fiscal_periods WHERE tenant_id = $1 AND kind = 'REGULAR' LIMIT 1`,
      [TENANT_W310],
    );
    await periods.end();
    const periodId = periodResult.rows[0]!.id;
    await expect(
      withTenant(TENANT_W310, () => nci.consolidatedSplit(groupId, periodId)),
    ).rejects.toBeInstanceOf(NciConsolidationRunNotFoundError);
  });
});

describe("PHASE-067 W-310 L5 — THE RLS TEETH (A2/A7)", () => {
  it("the neighbor tenant reads ZERO of the register on every surface; the foreign id is the honest not-found; ZERO NCI writes on the neighbor", async () => {
    // the board: the neighbor's own register carries no W-310 row.
    const neighborBoard = await withTenant(TENANT_B, () => nci.ownershipBoard());
    expect(neighborBoard.find((row) => row.id === acquireeEntityId)).toBeUndefined();
    expect(neighborBoard.find((row) => row.groupId === groupId)).toBeUndefined();

    // the foreign id: unknown and foreign render identically (A7).
    await expect(
      withTenant(TENANT_B, () => nci.ownershipRow(acquireeEntityId)),
    ).rejects.toBeInstanceOf(NciGroupEntityNotFoundError);
    await expect(
      withTenant(TENANT_B, () =>
        nci.formalizeOwnership(acquireeEntityId, { nciPercentage: "20", ownershipEvidence: EVIDENCE }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(NciGroupEntityNotFoundError);

    // the consistency board: the neighbor's own combinations only
    // (zero W-310 rows — the 0260 register is tenant-scoped by RLS).
    const neighborConsistency = await withTenant(TENANT_B, () =>
      nci.goodwillConsistencyBoard(),
    );
    expect(neighborConsistency.find((row) => row.code === "BC-W310-01")).toBeUndefined();
    expect(neighborConsistency.find((row) => row.code === "BC-W310-02")).toBeUndefined();

    // ZERO NCI writes on the neighbor: the W-310 row's columns never
    // moved through the neighbor's acts (the not-found refusals carry
    // zero residue by construction — re-proven from the row itself:
    // the honest post-revoke NULLs stand, untouched by the neighbor).
    const row = await withTenant(TENANT_W310, () => nci.ownershipRow(acquireeEntityId));
    expect(row.nciPercentage).toBeNull();
    expect(row.ownershipEvidence).toBeNull();
  });
});
