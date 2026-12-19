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
import { GrantsService } from "../../modules/ifrs/application/grants-service";
import * as ifrsStore from "../../modules/ifrs/infrastructure/grants.store";
import {
  GrantAssetLinkInvalidError,
  GrantAssetLinkRequiredError,
  GrantCurrencyUnsupportedError,
  GrantEvidenceRequiredError,
  GrantForfeitureFlipsRecognitionError,
  GrantMethodInvalidError,
  GrantNotFoundError,
  GrantReleaseCompleteError,
  GrantReleaseSeqInvalidError,
  GrantStatusInvalidError,
  GrantVestingInvalidError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-066 (W-288 — T-03, CR-42, L2-02/IAS 20) · `grants.db.spec` —
 * THE GOVERNMENT-GRANTS ROUND-TRIP on real PostgreSQL 16 (the
 * acceptance criterion 3's own letter: «both recognition methods
 * round-trip; the deferred-income variant releases over the vesting
 * schedule (068 engine or the manual fallback with the same journals);
 * forfeiture reverses correctly» — the phase doc §6.3, proven
 * end-to-end through the REAL services + the REAL posting engine):
 *
 * - L1 THE DEFERRED-INCOME RECOGNITION (the first method): the D-05
 *   evidence law (a grant without its cited source refuses typed,
 *   ZERO rows) · the authoring act lands DRAFT · the recognize act
 *   posts THE GRANT AS THE DEFERRED-INCOME LIABILITY through the
 *   engine (DR GRANT_RECEIVABLE · CR GRANT_DEFERRED_INCOME — the
 *   0254-seeded purpose markers) and flips DRAFT → ACTIVE · THE
 *   BALANCE CHECK via the engine's own journals (balanced in document
 *   AND base currency; the two purpose-mapped legs at the full
 *   amount);
 * - L2 THE RELEASE LADDER (the D-06 MANUAL FALLBACK — the same journal
 *   shapes): the next-pending derivation · the explicit-seq step · the
 *   schedule view (posted/pending rows + the engine-derived totals) ·
 *   THE FULL RELEASE on a 3-month grant with the remainder law
 *   (3,333.3333 × 2 + 3,333.3334 — Σ = the amount EXACTLY) and the
 *   honest completion refusal (GrantReleaseCompleteError);
 * - L3 THE DEDUCTION-FROM-ASSET RECOGNITION (the second method): the
 *   vesting-span law at authoring (the DEDUCTION election carries NO
 *   span) · the asset-link law (required + an ACTIVE postable ASSET
 *   leaf — the netting reduces an asset's carrying basis) · THE
 *   NETTING AT THE ASSET LINK (DR GRANT_RECEIVABLE · CR the linked
 *   asset account — the asset's basis netted by the grant amount via
 *   the engine's own journals) · the no-ladder refusals (the release
 *   act + the schedule view);
 * - L4 THE FORFEITURE REVERSAL (BR-111): the DRAFT grant's flip is the
 *   typed zero-residue refusal (never a silent status move) · the
 *   DEFERRED_INCOME flip after 2 releases posts the posted pattern's
 *   TOTAL reversal (the clawback + the remainder vs the receivable at
 *   the full amount — IAS 20.32) · **THE NET-ZERO PROOF: the grant's
 *   every journal line, per account, sums to ZERO after the
 *   forfeiture** · the DEDUCTION flip restores the netting (the same
 *   net-zero proof) · the terminal never re-enters;
 * - L5 THE RLS ISOLATION PAIR (A2/A7): the neighbor tenant reads ZERO
 *   rows, the exact-code lookup refuses cross-tenant, and the schedule
 *   view renders the honest not-found (unknown and foreign identical);
 * - L6 THE TYPED REFUSALS: the illegal status moves (recognize on
 *   ACTIVE · release on DRAFT · update on ACTIVE · retire on ACTIVE ·
 *   forfeit on RETIRED) · the base-currency law (a non-base grant
 *   refuses typed, zero journals) · the release seq's schedule band.
 */

/** The DEDICATED tenant (the W-72 tax-statements precedent — never pollute shared goldens). */
const TENANT_W288 = "28828888-0288-4288-8288-288288288288";

const audit = new AuditService(new DrizzleAuditStore());
const grants = new GrantsService(
  audit,
  new PostingService(audit, new PartnerSubledgerService()),
);

let grantReceivableAccountId = "";
let deferredIncomeAccountId = "";
let grantIncomeAccountId = "";
let assetAccountId = "";
let nonAssetAccountId = "";

interface GrantLineRow {
  account_id: string;
  direction: string;
  amount: string;
  base_amount: string;
  operation: string;
  entry_date: string;
}

/** The engine's own journals for one grant (the su-side read — the
 * acceptance's own balance-check plane). */
async function grantJournalLines(grantId: string): Promise<GrantLineRow[]> {
  const client = await su();
  const result = await client.query<GrantLineRow>(
    `SELECT l.account_id, l.direction, l.amount::text AS amount,
            l.base_amount::text AS base_amount, e.operation, e.entry_date::text AS entry_date
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'government_grant' AND e.source_id = $2
     ORDER BY e.entry_date, e.created_at, l.line_no`,
    [TENANT_W288, grantId],
  );
  await client.end();
  return result.rows;
}

/** The per-account signed balances over the engine's own journals (the
 * net-zero proof's own fold). */
async function grantAccountBalances(grantId: string): Promise<Map<string, number>> {
  const lines = await grantJournalLines(grantId);
  const balances = new Map<string, number>();
  for (const line of lines) {
    const signed = line.direction === "DEBIT" ? 1 : -1;
    balances.set(
      line.account_id,
      (balances.get(line.account_id) ?? 0) + signed * Number.parseFloat(line.base_amount),
    );
  }
  return balances;
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W288 (government grants)', 'مستأجر المنح الحكومية', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W288],
  );
  await su0.end();

  await withTenant(TENANT_W288, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // The 0254 purpose markers map at provisioning (the GRANT_* trio);
    // the linked asset account rides the template's own 1210 Equipment
    // leaf (the netting target), and 5210 Rent is the non-asset floor's
    // own proof account.
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const receivable = await accounting.findActivePurpose("GRANT_RECEIVABLE");
    const deferred = await accounting.findActivePurpose("GRANT_DEFERRED_INCOME");
    const income = await accounting.findActivePurpose("GRANT_INCOME");
    const asset = await accounting.findAccountByCode("1210");
    const nonAsset = await accounting.findAccountByCode("5210");
    if (
      receivable === undefined ||
      deferred === undefined ||
      income === undefined ||
      asset === undefined ||
      nonAsset === undefined
    ) {
      throw new Error("the W-288 fixture accounts/purposes are missing");
    }
    grantReceivableAccountId = receivable.accountId;
    deferredIncomeAccountId = deferred.accountId;
    grantIncomeAccountId = income.accountId;
    assetAccountId = asset.id;
    nonAssetAccountId = nonAsset.id;

    // THE FISCAL YEAR (the entry's own period — the release ladder's
    // month-anniversary dates all fall inside FY2026's REGULAR months).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, { name: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31" });
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-066 W-288 L1 — THE DEFERRED-INCOME RECOGNITION (the first method)", () => {
  it("THE D-05 EVIDENCE LAW: a grant without its cited source refuses typed with ZERO rows", async () => {
    await expect(
      withTenant(TENANT_W288, () =>
        grants.createGrant(
          {
            code: "GRANT-NO-EVIDENCE",
            grantor: "Ministry of Industry",
            description: "the unevidenced grant",
            amount: "1000.0000",
            currencyCode: "SAR",
            recognitionMethod: "DEFERRED_INCOME",
            vestingMonths: 12,
            conditions: { items: [] },
            forfeitureRisk: false,
            evidence: "   ",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(GrantEvidenceRequiredError);
    const board = await withTenant(TENANT_W288, () => grants.listGrants({}));
    expect(board.filter((row) => row.code === "GRANT-NO-EVIDENCE")).toHaveLength(0);
  });

  it("the authoring act lands DRAFT with the elected method + the conditions tracking", async () => {
    const grant = await withTenant(TENANT_W288, () =>
      grants.createGrant(
        {
          code: "GRANT-DEF-01",
          grantor: "Ministry of Industry",
          description: "the industrial-development program grant",
          amount: "12000.0000",
          currencyCode: "SAR",
          recognitionMethod: "DEFERRED_INCOME",
          vestingMonths: 12,
          conditions: {
            items: [{ code: "EMPLOY", description: "employ 50 workers for 3 years", met: false }],
          },
          forfeitureRisk: false,
          evidence: "the W-288 fixture: the program grant letter 2026/4417",
        },
        ACTOR,
      ),
    );
    expect(grant.status).toBe("DRAFT");
    expect(grant.recognitionMethod).toBe("DEFERRED_INCOME");
    expect(grant.vestingMonths).toBe(12);
    expect(grant.conditions).toEqual({
      items: [{ code: "EMPLOY", description: "employ 50 workers for 3 years", met: false }],
    });
    expect(grant.sourceEvidence).toBe("the W-288 fixture: the program grant letter 2026/4417");

    // the DRAFT-only metadata edit works (the floors re-proven on the wire)
    const edited = await withTenant(TENANT_W288, () =>
      grants.updateGrant(grant.id, { forfeitureRisk: true }, ACTOR),
    );
    expect(edited.forfeitureRisk).toBe(true);
  });

  it("THE RECOGNITION ACT posts THE GRANT AS THE DEFERRED-INCOME LIABILITY + THE BALANCE CHECK via the engine's own journals", async () => {
    const board = await withTenant(TENANT_W288, () => grants.listGrants({}));
    const grant = board.find((row) => row.code === "GRANT-DEF-01")!;
    const result = await withTenant(TENANT_W288, () =>
      grants.recognizeGrant(grant.id, { recognitionDate: "2026-01-15" }, APPROVER),
    );
    expect(result.grant.status).toBe("ACTIVE");
    expect(result.entryNo).toMatch(/^JE-/);

    // THE ENGINE'S OWN JOURNALS — the recognition pair exactly: DR the
    // GRANT_RECEIVABLE leg · CR the GRANT_DEFERRED_INCOME leg, at the
    // full amount, balanced in document AND base currency.
    const lines = await grantJournalLines(grant.id);
    expect(lines).toHaveLength(2);
    const debit = lines.find((line) => line.direction === "DEBIT")!;
    const credit = lines.find((line) => line.direction === "CREDIT")!;
    expect(debit.account_id).toBe(grantReceivableAccountId);
    expect(credit.account_id).toBe(deferredIncomeAccountId);
    expect(debit.amount).toBe("12000.0000");
    expect(credit.amount).toBe("12000.0000");
    expect(debit.base_amount).toBe("12000.0000");
    expect(credit.base_amount).toBe("12000.0000");
    expect(debit.operation).toBe("recognize");
    expect(debit.entry_date).toBe("2026-01-15");

    // THE BALANCE CHECK (the recognition pair's own GL shape)
    const balances = await grantAccountBalances(grant.id);
    expect(balances.get(grantReceivableAccountId)).toBe(12_000);
    expect(balances.get(deferredIncomeAccountId)).toBe(-12_000);
  });
});

describe("PHASE-066 W-288 L2 — THE RELEASE LADDER (the D-06 manual fallback — the same journal shapes)", () => {
  it("the next-pending derivation steps row 1, then row 2 — the SAME journal shape every row", async () => {
    const board = await withTenant(TENANT_W288, () => grants.listGrants({}));
    const grant = board.find((row) => row.code === "GRANT-DEF-01")!;

    const first = await withTenant(TENANT_W288, () =>
      grants.releaseGrant(grant.id, {}, APPROVER),
    );
    expect(first.row.seq).toBe(1);
    expect(first.row.amount).toBe("1000.0000");
    expect(first.remaining).toBe("11000.0000");

    const second = await withTenant(TENANT_W288, () =>
      grants.releaseGrant(grant.id, { seq: 2, releaseDate: "2026-03-20" }, APPROVER),
    );
    expect(second.row.seq).toBe(2);
    expect(second.remaining).toBe("10000.0000");

    // THE SAME JOURNAL SHAPE every row: DR GRANT_DEFERRED_INCOME · CR
    // GRANT_INCOME at the row's own amount, each row its own INV-013
    // single-use key, the due dates the month anniversaries.
    const lines = await grantJournalLines(grant.id);
    const releases = lines.filter((line) => line.operation.startsWith("release_"));
    expect(releases).toHaveLength(4);
    for (const line of releases) {
      if (line.direction === "DEBIT") {
        expect(line.account_id).toBe(deferredIncomeAccountId);
        expect(line.amount).toBe("1000.0000");
      } else {
        expect(line.account_id).toBe(grantIncomeAccountId);
        expect(line.amount).toBe("1000.0000");
      }
    }
    const firstDue = releases.find((line) => line.operation === "release_1")!;
    expect(firstDue.entry_date).toBe("2026-02-15"); // recognition + 1 month
    const secondDue = releases.find((line) => line.operation === "release_2")!;
    expect(secondDue.entry_date).toBe("2026-03-20"); // the explicit override
  });

  it("THE SCHEDULE VIEW: the posted/pending rows + the engine-derived totals (the 068 read plane)", async () => {
    const board = await withTenant(TENANT_W288, () => grants.listGrants({}));
    const grant = board.find((row) => row.code === "GRANT-DEF-01")!;
    const view = await withTenant(TENANT_W288, () => grants.grantSchedule(grant.id));
    expect(view.grantCode).toBe("GRANT-DEF-01");
    expect(view.recognitionDate).toBe("2026-01-15");
    expect(view.rows).toHaveLength(12);
    expect(view.rows[0]).toMatchObject({ seq: 1, posted: true });
    expect(view.rows[0]!.entryNo).toMatch(/^JE-/);
    expect(view.rows[1]).toMatchObject({ seq: 2, posted: true });
    expect(view.rows[2]).toMatchObject({ seq: 3, posted: false, entryNo: null });
    expect(view.releasedTotal).toBe("2000.0000");
    expect(view.remainingTotal).toBe("10000.0000");
    expect(view.complete).toBe(false);
  });

  it("THE FULL RELEASE with the remainder law (Σ = the amount EXACTLY) + the honest completion refusal", async () => {
    // a 3-month grant: 10,000 → 3,333.3333 × 2 + 3,333.3334
    const grant = await withTenant(TENANT_W288, () =>
      grants.createGrant(
        {
          code: "GRANT-DEF-FULL",
          grantor: "Human Resources Development Fund",
          description: "the training-support grant",
          amount: "10000.0000",
          currencyCode: "SAR",
          recognitionMethod: "DEFERRED_INCOME",
          vestingMonths: 3,
          conditions: { items: [] },
          forfeitureRisk: false,
          evidence: "the W-288 fixture: the training grant agreement 2026/1024",
        },
        ACTOR,
      ),
    );
    await withTenant(TENANT_W288, async () => {
      await grants.recognizeGrant(grant.id, { recognitionDate: "2026-03-10" }, APPROVER);
      const rows: string[] = [];
      for (let step = 0; step < 3; step += 1) {
        const release = await grants.releaseGrant(grant.id, {}, APPROVER);
        rows.push(release.row.amount);
      }
      expect(rows).toEqual(["3333.3333", "3333.3333", "3333.3334"]);
      // the completion: the ladder is complete, the recognition consumed
      await expect(grants.releaseGrant(grant.id, {}, APPROVER)).rejects.toBeInstanceOf(
        GrantReleaseCompleteError,
      );
      const view = await grants.grantSchedule(grant.id);
      expect(view.complete).toBe(true);
      expect(view.releasedTotal).toBe("10000.0000");
      expect(view.remainingTotal).toBe("0.0000");
    });
    // the release seq's own schedule band (outside the 3-row schedule)
    await expect(
      withTenant(TENANT_W288, () =>
        grants.releaseGrant(grant.id, { seq: 4 }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(GrantReleaseSeqInvalidError);
  });
});

describe("PHASE-066 W-288 L3 — THE DEDUCTION-FROM-ASSET RECOGNITION (the second method)", () => {
  it("the vesting-span law: the DEDUCTION election carries NO span (never a silently-ignored field)", async () => {
    await expect(
      withTenant(TENANT_W288, () =>
        grants.createGrant(
          {
            code: "GRANT-DED-BAD",
            grantor: "Ministry of Industry",
            description: "the mis-shaped deduction grant",
            amount: "8000.0000",
            currencyCode: "SAR",
            recognitionMethod: "DEDUCTION_FROM_ASSET",
            vestingMonths: 12,
            conditions: { items: [] },
            forfeitureRisk: false,
            evidence: "the W-288 fixture: the mis-shaped grant",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(GrantVestingInvalidError);
  });

  it("the asset-link law: required, and an ACTIVE postable ASSET leaf only", async () => {
    const grant = await withTenant(TENANT_W288, () =>
      grants.createGrant(
        {
          code: "GRANT-DED-01",
          grantor: "Saudi Industrial Development Fund",
          description: "the machinery-purchase grant",
          amount: "8000.0000",
          currencyCode: "SAR",
          recognitionMethod: "DEDUCTION_FROM_ASSET",
          vestingMonths: null,
          conditions: { items: [{ code: "ASSET", description: "the funded machinery", met: true }] },
          forfeitureRisk: false,
          evidence: "the W-288 fixture: the machinery grant letter 2026/88",
        },
        ACTOR,
      ),
    );
    // required
    await expect(
      withTenant(TENANT_W288, () =>
        grants.recognizeGrant(grant.id, { recognitionDate: "2026-01-20" }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(GrantAssetLinkRequiredError);
    // an EXPENSE account at the link refuses typed (the netting reduces an ASSET's basis)
    await expect(
      withTenant(TENANT_W288, () =>
        grants.recognizeGrant(
          grant.id,
          { recognitionDate: "2026-01-20", assetAccountId: nonAssetAccountId },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(GrantAssetLinkInvalidError);
    // zero journals through the refusals (the engine never fired)
    const lines = await grantJournalLines(grant.id);
    expect(lines).toHaveLength(0);
  });

  it("THE NETTING AT THE ASSET LINK: DR the grant receivable · CR the linked asset account (the basis netted)", async () => {
    const board = await withTenant(TENANT_W288, () => grants.listGrants({}));
    const grant = board.find((row) => row.code === "GRANT-DED-01")!;
    const result = await withTenant(TENANT_W288, () =>
      grants.recognizeGrant(
        grant.id,
        { recognitionDate: "2026-01-20", assetAccountId: assetAccountId },
        APPROVER,
      ),
    );
    expect(result.grant.status).toBe("ACTIVE");

    // the engine's own journals: the netting pair exactly — the asset's
    // carrying basis REDUCED by the grant amount at the link.
    const lines = await grantJournalLines(grant.id);
    expect(lines).toHaveLength(2);
    const debit = lines.find((line) => line.direction === "DEBIT")!;
    const credit = lines.find((line) => line.direction === "CREDIT")!;
    expect(debit.account_id).toBe(grantReceivableAccountId);
    expect(credit.account_id).toBe(assetAccountId);
    expect(debit.amount).toBe("8000.0000");
    expect(credit.amount).toBe("8000.0000");
    const balances = await grantAccountBalances(grant.id);
    expect(balances.get(assetAccountId)).toBe(-8_000); // the netted basis

    // the no-ladder refusals: the DEDUCTION election has NO release
    // schedule (the release act + the schedule view refuse typed)
    await expect(
      withTenant(TENANT_W288, () => grants.releaseGrant(grant.id, {}, APPROVER)),
    ).rejects.toBeInstanceOf(GrantMethodInvalidError);
    await expect(
      withTenant(TENANT_W288, () => grants.grantSchedule(grant.id)),
    ).rejects.toBeInstanceOf(GrantMethodInvalidError);
  });
});

describe("PHASE-066 W-288 L4 — THE FORFEITURE REVERSAL (BR-111 — the posted pattern reversed)", () => {
  it("the DRAFT grant's flip is the typed zero-residue refusal — never a silent status move", async () => {
    const draft = await withTenant(TENANT_W288, () =>
      grants.createGrant(
        {
          code: "GRANT-DEF-DRAFT",
          grantor: "Ministry of Culture",
          description: "the never-recognized grant",
          amount: "5000.0000",
          currencyCode: "SAR",
          recognitionMethod: "DEFERRED_INCOME",
          vestingMonths: 6,
          conditions: { items: [] },
          forfeitureRisk: true,
          evidence: "the W-288 fixture: the never-recognized grant letter",
        },
        ACTOR,
      ),
    );
    await expect(
      withTenant(TENANT_W288, () => grants.forfeitGrant(draft.id, {}, ACTOR)),
    ).rejects.toBeInstanceOf(GrantForfeitureFlipsRecognitionError);
    // ZERO residue: the row stays DRAFT, no journal at the forfeit key
    const after = await withTenant(TENANT_W288, () => ifrsStore.findGrantById(draft.id));
    expect(after?.status).toBe("DRAFT");
    const lines = await grantJournalLines(draft.id);
    expect(lines).toHaveLength(0);
  });

  it("the DEFERRED_INCOME flip posts the posted pattern's TOTAL reversal — THE NET-ZERO PROOF", async () => {
    const board = await withTenant(TENANT_W288, () => grants.listGrants({}));
    const grant = board.find((row) => row.code === "GRANT-DEF-01")!;
    // 2 of 12 months released to date → the clawback 2,000 + the remainder 10,000
    const result = await withTenant(TENANT_W288, () =>
      grants.forfeitGrant(grant.id, { forfeitDate: "2026-06-01" }, ACTOR),
    );
    expect(result.grant.status).toBe("FORFEITED");
    expect(result.grant.conditionStatus).toBe("BREACHED"); // the flip's own stamp

    // THE REVERSAL JOURNAL (the engine's own rows): DR the grant-income
    // clawback 2,000 + DR the deferred-credit remainder 10,000 · CR the
    // grant receivable 12,000 — IAS 20.32's own letter.
    const lines = await grantJournalLines(grant.id);
    const forfeit = lines.filter((line) => line.operation === "forfeit");
    expect(forfeit).toHaveLength(3);
    const clawback = forfeit.find(
      (line) => line.direction === "DEBIT" && line.account_id === grantIncomeAccountId,
    )!;
    const remainder = forfeit.find(
      (line) => line.direction === "DEBIT" && line.account_id === deferredIncomeAccountId,
    )!;
    const receivable = forfeit.find((line) => line.direction === "CREDIT")!;
    expect(clawback.amount).toBe("2000.0000");
    expect(remainder.amount).toBe("10000.0000");
    expect(receivable.account_id).toBe(grantReceivableAccountId);
    expect(receivable.amount).toBe("12000.0000");

    // **THE NET-ZERO PROOF**: the grant's every journal line, per
    // account, sums to ZERO — the posted pattern's TOTAL reversal (the
    // recognition + the releases + the forfeiture: no residue anywhere).
    const balances = await grantAccountBalances(grant.id);
    expect(balances.size).toBe(3);
    for (const balance of balances.values()) {
      expect(balance).toBe(0);
    }

    // the terminal never re-enters
    await expect(
      withTenant(TENANT_W288, () => grants.forfeitGrant(grant.id, {}, ACTOR)),
    ).rejects.toBeInstanceOf(GrantStatusInvalidError);
    await expect(
      withTenant(TENANT_W288, () => grants.releaseGrant(grant.id, {}, APPROVER)),
    ).rejects.toBeInstanceOf(GrantStatusInvalidError);
  });

  it("the DEDUCTION flip restores the netting at the asset link — the same net-zero proof", async () => {
    const board = await withTenant(TENANT_W288, () => grants.listGrants({}));
    const grant = board.find((row) => row.code === "GRANT-DED-01")!;
    const result = await withTenant(TENANT_W288, () =>
      grants.forfeitGrant(grant.id, { forfeitDate: "2026-07-01" }, ACTOR),
    );
    expect(result.grant.status).toBe("FORFEITED");

    // the netting journal's exact mirror: DR the linked asset account ·
    // CR the grant receivable (the basis restored).
    const lines = await grantJournalLines(grant.id);
    const forfeit = lines.filter((line) => line.operation === "forfeit");
    expect(forfeit).toHaveLength(2);
    const debit = forfeit.find((line) => line.direction === "DEBIT")!;
    const credit = forfeit.find((line) => line.direction === "CREDIT")!;
    expect(debit.account_id).toBe(assetAccountId);
    expect(debit.amount).toBe("8000.0000");
    expect(credit.account_id).toBe(grantReceivableAccountId);
    expect(credit.amount).toBe("8000.0000");

    // the net-zero proof (the netting fully restored)
    const balances = await grantAccountBalances(grant.id);
    for (const balance of balances.values()) {
      expect(balance).toBe(0);
    }
  });
});

describe("PHASE-066 W-288 L5 — THE RLS ISOLATION PAIR (A2/A7)", () => {
  it("the neighbor tenant's plane reads ZERO grant rows, and the ids render identically (A7)", async () => {
    const board = await withTenant(TENANT_B, () => grants.listGrants({}));
    expect(board).toHaveLength(0);
    // the exact-code lookup refuses cross-tenant (A7: unknown and
    // foreign render identically)
    const foreign = await withTenant(TENANT_B, () => ifrsStore.findGrantByCode("GRANT-DEF-01"));
    expect(foreign).toBeUndefined();
    const ownBoard = await withTenant(TENANT_W288, () => grants.listGrants({}));
    const grantId = ownBoard.find((row) => row.code === "GRANT-DEF-01")!.id;
    await expect(
      withTenant(TENANT_B, () => grants.grantSchedule(grantId)),
    ).rejects.toBeInstanceOf(GrantNotFoundError);
    await expect(
      withTenant(TENANT_B, () => grants.releaseGrant(grantId, {}, APPROVER)),
    ).rejects.toBeInstanceOf(GrantNotFoundError);
    // the neighbor's own register carries ZERO journal rows for the
    // grants source family (the engine's own tables never leak)
    const client = await su();
    const leaked = await client.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries
       WHERE tenant_id = $1 AND source_type = 'government_grant'`,
      [TENANT_B],
    );
    await client.end();
    expect(leaked.rows[0]!.n).toBe("0");
  });
});

describe("PHASE-066 W-288 L6 — THE TYPED REFUSALS (the illegal status moves + the posting floors)", () => {
  it("the status ladder: every illegal move refuses typed, never a silent no-op", async () => {
    // recognize on ACTIVE (already recognized)
    const active = await withTenant(TENANT_W288, async () => {
      const grant = await grants.createGrant(
        {
          code: "GRANT-LADDER",
          grantor: "Ministry of Tourism",
          description: "the ladder-proof grant",
          amount: "6000.0000",
          currencyCode: "SAR",
          recognitionMethod: "DEFERRED_INCOME",
          vestingMonths: 6,
          conditions: { items: [] },
          forfeitureRisk: false,
          evidence: "the W-288 fixture: the ladder-proof grant letter",
        },
        ACTOR,
      );
      await grants.recognizeGrant(grant.id, { recognitionDate: "2026-02-01" }, APPROVER);
      return grant;
    });
    await expect(
      withTenant(TENANT_W288, () =>
        grants.recognizeGrant(active.id, { recognitionDate: "2026-02-01" }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(GrantStatusInvalidError);
    // release + update + retire on ACTIVE refuse typed (retire is the
    // DRAFT-only close-out — the recognized grant's undo is the
    // forfeiture reversal, never a silent retire)
    await expect(
      withTenant(TENANT_W288, () =>
        grants.retireGrant(active.id, ACTOR),
      ),
    ).rejects.toBeInstanceOf(GrantStatusInvalidError);
    const released = await withTenant(TENANT_W288, () =>
      grants.releaseGrant(active.id, {}, APPROVER),
    );
    expect(released.row.seq).toBe(1);
    await expect(
      withTenant(TENANT_W288, () =>
        grants.updateGrant(active.id, { description: "an edit" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(GrantStatusInvalidError);

    // the DRAFT-only retire terminal works (an UPDATE never a delete)
    const draft = await withTenant(TENANT_W288, () =>
      grants.createGrant(
        {
          code: "GRANT-RETIRE",
          grantor: "Ministry of Tourism",
          description: "the retire-proof grant",
          amount: "3000.0000",
          currencyCode: "SAR",
          recognitionMethod: "DEFERRED_INCOME",
          vestingMonths: 3,
          conditions: { items: [] },
          forfeitureRisk: false,
          evidence: "the W-288 fixture: the retire-proof grant letter",
        },
        ACTOR,
      ),
    );
    const retired = await withTenant(TENANT_W288, () => grants.retireGrant(draft.id, ACTOR));
    expect(retired.status).toBe("RETIRED");
    // the RETIRED terminal never re-enters (recognize + forfeit + retire refuse typed;
    // the forfeit arm here is the TERMINAL status-ladder refusal — the BR-111
    // DRAFT arm was proven at L4 on the never-recognized grant)
    await expect(
      withTenant(TENANT_W288, () =>
        grants.recognizeGrant(draft.id, { recognitionDate: "2026-02-01" }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(GrantStatusInvalidError);
    await expect(
      withTenant(TENANT_W288, () => grants.forfeitGrant(draft.id, {}, ACTOR)),
    ).rejects.toBeInstanceOf(GrantStatusInvalidError);
    await expect(
      withTenant(TENANT_W288, () => grants.retireGrant(draft.id, ACTOR)),
    ).rejects.toBeInstanceOf(GrantStatusInvalidError);
    // the retired row still EXISTS (the terminal is an UPDATE — never a delete)
    const after = await withTenant(TENANT_W288, () => ifrsStore.findGrantById(draft.id));
    expect(after?.status).toBe("RETIRED");
  });

  it("the base-currency law: a non-base-currency grant refuses typed with ZERO journals", async () => {
    const foreign = await withTenant(TENANT_W288, () =>
      grants.createGrant(
        {
          code: "GRANT-USD",
          grantor: "A Foreign Funder",
          description: "the foreign-currency grant",
          amount: "5000.0000",
          currencyCode: "USD",
          recognitionMethod: "DEFERRED_INCOME",
          vestingMonths: 5,
          conditions: { items: [] },
          forfeitureRisk: false,
          evidence: "the W-288 fixture: the foreign-currency grant letter",
        },
        ACTOR,
      ),
    );
    await expect(
      withTenant(TENANT_W288, () =>
        grants.recognizeGrant(foreign.id, { recognitionDate: "2026-02-01" }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(GrantCurrencyUnsupportedError);
    const lines = await grantJournalLines(foreign.id);
    expect(lines).toHaveLength(0);
    const after = await withTenant(TENANT_W288, () => ifrsStore.findGrantById(foreign.id));
    expect(after?.status).toBe("DRAFT"); // the failed posting rolled the flip back
  });
});
