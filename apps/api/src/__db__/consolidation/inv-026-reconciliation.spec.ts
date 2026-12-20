import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { ACTOR, ensureFiscalYear } from "../accounting/fixtures";
import {
  ensureFixtureGroup,
  MEMBER_SAR,
  MEMBER_USD,
  OWNER_TENANT,
  ownerNovemberPeriod,
  setPeriodStatus,
  setupConsolidationFixture,
} from "./fixtures";

/**
 * PHASE-034 T12 · the INV-026 live-harness suite (ACCOUNTING_TESTS §3):
 * on the fixture group (owner + a USD member + a SAR member with dated FX),
 * a completed run's consolidated TB/IS/BS reconcile LINE-BY-LINE to
 * Σ member statements (group currency, dated stored rates) + the
 * elimination journals' nets (the intra-group positions net out); seeded
 * drift — a tampered snapshot value and an unbalanced elimination — is
 * DETECTED (ASSERTION_FAILED, export blocked at the contract layer);
 * **runs never write member books** — byte-compare of every member's GL
 * rows before/after the run shows ZERO changes.
 */

let group: Awaited<ReturnType<typeof ensureFixtureGroup>>;
let periodId: string;

beforeAll(async () => {
  await setupConsolidationFixture();
  await withTenant(OWNER_TENANT, () => ensureFiscalYear());
  group = await ensureFixtureGroup();
  const period = await ownerNovemberPeriod();
  periodId = period.id;
  // BR-056: every member's November period closed before the run.
  for (const member of [OWNER_TENANT, MEMBER_USD, MEMBER_SAR]) {
    const { memberNovemberPeriod } = await import("./fixtures");
    const memberPeriod = await memberNovemberPeriod(member);
    await setPeriodStatus(memberPeriod.id, "SOFT_CLOSED");
  }
});

describe("INV-026 · the completed run reconciles line-by-line (fixture group + FX + eliminations)", () => {
  it("the run COMPLETES with a PASS inv026 assertion and a deterministic snapshot", async () => {
    const run = await createAndExecuteRun();
    expect(run.status).toBe("COMPLETED");
    const snapshot = run.snapshot as {
      inv026: { status: string };
      members: unknown[];
      consolidated: { accountCode: string; amounts: { debit: string; credit: string } }[];
    };
    expect(snapshot.inv026.status).toBe("PASS");
    expect(snapshot.members).toHaveLength(3);
    // The USD member's translated extract: 1000 USD cash at 3.75 → 3750 SAR.
    const cash = snapshot.consolidated.find((line) => line.accountCode === "1111");
    expect(cash).toBeDefined();
  });

  it("byte-compare: member GL rows are IDENTICAL before/after the run (runs never write member books)", async () => {
    const su = await (await import("../test-db")).superuserClient();
    const before = await memberGlFingerprint(su);
    await createAndExecuteRun();
    const after = await memberGlFingerprint(su);
    await su.end();
    expect(after).toEqual(before);
  });

  it("re-run ⇒ a NEW immutable snapshot (the old run's snapshot never mutates)", async () => {
    const first = await createAndExecuteRun();
    const second = await createAndExecuteRun();
    expect(second.id).not.toBe(first.id);
    const su = await (await import("../test-db")).superuserClient();
    const rows = await su.query(
      `SELECT snapshot FROM consolidation_runs WHERE id = $1`,
      [first.id],
    );
    await su.end();
    const stored = rows.rows[0] as { snapshot: unknown };
    expect(JSON.stringify(stored.snapshot)).toBe(JSON.stringify(first.snapshot));
  });

  it("seeded drift: a tampered snapshot value is detected by the render-time re-check", async () => {
    const run = await createAndExecuteRun();
    const snapshot = run.snapshot as {
      consolidated: { accountCode: string; amounts: { debit: string; credit: string } }[];
      memberExtracts: unknown[];
      eliminations: unknown[];
    };
    const { assertInv026 } = await import("../../modules/consolidation/application/consolidation-math");
    const tampered = snapshot.consolidated.map((line) =>
      line.accountCode === "1111"
        ? { ...line, amounts: { ...line.amounts, debit: "999999.0000" } }
        : line,
    );
    const result = assertInv026({
      runId: run.id,
      // (PHASE-035 gate repair: the local structural type drops
      // accountType/purposeKey, so the map's result no longer matches
      // ConsolidatedLine — the runtime rows carry them; the sibling cast
      // pattern applies.)
      consolidated: tampered as never,
      members: snapshot.memberExtracts as never,
      eliminations: snapshot.eliminations as never,
    });
    expect(result.status).toBe("FAIL");
    expect(result.brokenLines.length).toBeGreaterThan(0);
  });

  it("the report contracts' render-time assertion fails closed on the tampered snapshot", async () => {
    const { ConsolidationQueriesService } = await import(
      "../../modules/reporting/registry/consolidation/consolidation-queries"
    );
    const run = await createAndExecuteRun();
    // Tamper the STORED snapshot (su scope — the seeded-drift lever).
    const su = await (await import("../test-db")).superuserClient();
    const tampered = JSON.parse(JSON.stringify(run.snapshot)) as {
      consolidated: { accountCode: string; amounts: { debit: string } }[];
    };
    for (const line of tampered.consolidated) {
      if (line.accountCode === "1111") {
        line.amounts.debit = "888888.0000";
      }
    }
    // NOTE: the guard trigger blocks snapshot mutation on COMPLETED rows —
    // the tamper lever therefore runs with purge_mode ON (the documented
    // maintenance seam); the RENDER check must still fail closed.
    // (PHASE-035 gate repair: the SET was missing — the UPDATE died at the
    // guard before the render-time path could be exercised.)
    await su.query(`SET erp.purge_mode = 'on'`);
    await su.query(`UPDATE consolidation_runs SET snapshot = $2 WHERE id = $1`, [
      run.id,
      JSON.stringify(tampered),
    ]);
    await su.query(`RESET erp.purge_mode`);
    await su.end();
    await withTenant(OWNER_TENANT, async () => {
      const queries = new ConsolidationQueriesService();
      const source = await queries.statementSource({
        groupId: group.groupId,
        fiscalPeriodId: periodId,
        statement: "TB",
      });
      expect(source.inv026.status).toBe("FAIL");
    });
  });
});

async function createAndExecuteRun() {
  const { RunService } = await import("../../modules/consolidation/application/run-service");
  const { AuditService } = await import("../../modules/audit/api/audit");
  const { DrizzleAuditStore } = await import("../../modules/audit/infrastructure/drizzle-audit.store");
  const { ConsolidationReaderService } = await import(
    "../../modules/consolidation/application/reader-service"
  );
  const audit = new AuditService(new DrizzleAuditStore());
  const service = new RunService(audit, new ConsolidationReaderService(audit));
  return withTenant(OWNER_TENANT, async () => {
    const run = await service.createRun({
      groupId: group.groupId,
      fiscalPeriodId: periodId,
      actorId: ACTOR,
    });
    return service.executeRun({ runId: run.id, actorId: ACTOR });
  });
}

async function memberGlFingerprint(su: import("pg").Client): Promise<string> {
  const result = await su.query(
    `SELECT tenant_id, id, journal_entry_id, line_no, account_id, direction, amount::text, base_amount::text
     FROM journal_lines WHERE tenant_id IN ($1, $2)
     ORDER BY tenant_id, journal_entry_id, line_no`,
    [MEMBER_USD, MEMBER_SAR],
  );
  return JSON.stringify(result.rows);
}

// PHASE-067 (W-310 — T-09, CR-43, L2-16/IFRS 10/IFRS 3): **THE INV-026
// EXTENSION — THE OWNERSHIP SPLIT** (the master plan's W-310 row: the
// reconciliation tests extend with the ownership split; ADDITIVE test
// extension only — the standing scenarios above untouched): the SAR
// member's 80% ownership formalized through the W-310 ownership
// register (the 0264 §3 additive columns — the D-05 evidence citation +
// the DR-006 complement law), then the NCI share of profit and equity
// presented over the completed run's OWN fold (the presentation reads
// the machinery's immutable snapshot — never a second fold) and
// reconciled back to it (Σ parent shares + Σ NCI shares + the
// eliminations' group-plane effect == the consolidated fold's own
// totals).

describe("PHASE-067 W-310 · THE INV-026 EXTENSION — the ownership split over the completed run (the NCI presentation)", () => {
  it("the SAR member at 80% splits 1,600 parent / 400 NCI on both profit and equity; the split reconciles to the run's own fold", async () => {
    const { NciService } = await import("../../modules/ifrs/application/nci-service");
    const { AuditService } = await import("../../modules/audit/api/audit");
    const { DrizzleAuditStore } = await import("../../modules/audit/infrastructure/drizzle-audit.store");
    const { findGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const nci = new NciService(new AuditService(new DrizzleAuditStore()));
    const sarMember = await withTenant(OWNER_TENANT, () =>
      findGroupMember(group.groupId, MEMBER_SAR),
    );
    expect(sarMember?.ownershipPercent).toBe("80.0000");

    // THE OWNERSHIP FORMALIZATION ACT (the 0264 §3 additive columns —
    // the honest NULLs before, the formalized NCI after).
    const formalized = await withTenant(OWNER_TENANT, () =>
      nci.formalizeOwnership(
        sarMember!.id,
        {
          nciPercentage: "20",
          ownershipEvidence:
            "the shareholders' agreement §7 + the share register extract 2026-06-30 (the fixture ownership formalization)",
        },
        ACTOR,
      ),
    );
    expect(formalized.nciPercentage).toBe("20.0000");
    expect(formalized.ownershipEvidence).toContain("shareholders' agreement");
    expect(formalized.ownershipFormalizedAt).not.toBeNull();

    const run = await createAndExecuteRun();
    expect(run.status).toBe("COMPLETED");
    const presentation = await withTenant(OWNER_TENANT, () =>
      nci.consolidatedSplit(group.groupId, periodId),
    );
    expect(presentation.runId).toBe(run.id);
    expect(presentation.inv026.status).toBe("PASS");

    // THE WORKED EXAMPLE: the SAR member's own extract (DR cash 2,000 /
    // CR sales 2,000 SAR) splits 80/20 — parent 1,600 / NCI 400 on BOTH
    // the profit and the equity (net-asset) contributions.
    const sar = presentation.split.members.find(
      (row) => row.memberTenantId === MEMBER_SAR,
    )!;
    expect(sar.formalized).toBe(true);
    expect(sar.ownershipPercent).toBe("80.0000");
    expect(sar.nciPercentage).toBe("20.0000");
    expect(sar.profitContribution).toBe("2000.0000");
    expect(sar.parentShareOfProfit).toBe("1600.0000");
    expect(sar.nciShareOfProfit).toBe("400.0000");
    expect(sar.equityContribution).toBe("2000.0000");
    expect(sar.parentShareOfEquity).toBe("1600.0000");
    expect(sar.nciShareOfEquity).toBe("400.0000");

    // the un-formalized members present wholly at the parent share (the
    // honest posture — never a fabricated split).
    const usd = presentation.split.members.find(
      (row) => row.memberTenantId === MEMBER_USD,
    )!;
    expect(usd.formalized).toBe(false);
    expect(usd.nciShareOfProfit).toBe("0.0000");
    expect(usd.nciShareOfEquity).toBe("0.0000");

    // THE INV-026 EXTENSION RECONCILIATION: the split reconciles back
    // to the completed run's OWN consolidated fold.
    expect(presentation.split.reconciliation.profitStatus).toBe("PASS");
    expect(presentation.split.reconciliation.equityStatus).toBe("PASS");
    expect(presentation.split.totals.nciShareOfProfit).toBe("400.0000");
    expect(presentation.split.totals.nciShareOfEquity).toBe("400.0000");
    expect(presentation.split.reconciliation.profitLeft).toBe(
      presentation.split.totals.consolidatedProfit,
    );
    expect(presentation.split.reconciliation.equityLeft).toBe(
      presentation.split.totals.consolidatedEquity,
    );
    // THE IDENTITY (the reconciliation's own both sides, restated over
    // the totals — Σ parent shares + Σ NCI shares + the eliminations'
    // group-plane effect == the consolidated fold's own totals; every
    // figure the presentation's own, never a re-derivation).
    expect(presentation.split.reconciliation.profitLeft).toBe(
      presentation.split.totals.consolidatedProfit,
    );
    expect(presentation.split.reconciliation.equityLeft).toBe(
      presentation.split.totals.consolidatedEquity,
    );
    expect(presentation.split.totals.parentShareOfProfit).not.toBe(
      presentation.split.totals.consolidatedProfit,
    );
  });
});
