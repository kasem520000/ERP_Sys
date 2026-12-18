import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
  APPROVER,
  ensureApprover,
  newDocId,
  posting,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { TaxStatementsService } from "../../modules/tax/application/tax-statements-service";
import { RelatedPartyService } from "../../modules/ifrs/application/related-party-service";
import * as ifrsStore from "../../modules/ifrs/infrastructure/related-party.store";
import {
  RelatedPartyEvidenceRequiredError,
  RelatedPartyNotFoundError,
  RelatedPartySodRefusedError,
  RelatedPartyStatusInvalidError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-066 (W-287 — T-02, CR-42, L2-01/IAS 24) ·
 * `related-party.db.spec` — THE RELATED-PARTY GRAPH + THE RP
 * TRANSACTION/BALANCE DERIVATION on real PostgreSQL 16 (the acceptance
 * #2's own shape: «a seeded relation graph produces the disclosure
 * report with transactions and balances per counterparty; unauthorized
 * relation authoring is a typed rejection (SoD)» — the phase doc §6.2,
 * proven end-to-end through the REAL services):
 *
 * - L1 THE AUTHORING + THE SoD (the phase doc's own law: the author of
 *   a relation row cannot be its approver): the D-05 evidence law (a
 *   relation without its cited source refuses typed, ZERO rows) · the
 *   author's row lands DRAFT with created_by = the author · the
 *   AUTHOR's own approval is the typed RelatedPartySodRefusedError
 *   with ZERO residue (the row stays DRAFT) · a DIFFERENT actor
 *   activates it;
 * - L2 THE DISCLOSURE DERIVATION over the 054 TP EXTRACT FEED (X-13 —
 *   the feed, never a second extraction): a real GL world seeded
 *   through the REAL posting engine (the partner-stamped AR/AP
 *   CONTROL lines — the same lines feed the TP extract's fold AND the
 *   partners module's standing partner_balances read model) — the
 *   per-counterparty shape: the relation graph + the per-year
 *   transaction totals (the feed's own fold) + the balance totals
 *   (the standing read model); the DRAFT relation's partner appears
 *   NOWHERE (unapproved facts are not facts — the derivation's own
 *   scoping law);
 * - L3 THE RLS TEETH (A2): the neighbor tenant's plane reads ZERO
 *   relation rows and the honest empty disclosure (never a leak);
 * - L4 THE STATUS LADDER (the D-03 register law): the metadata edit is
 *   DRAFT-only; the retire terminal is an UPDATE never a delete; a
 *   retired relation never re-enters.
 */

/** The DEDICATED tenant (the W-72 tax-statements precedent — never pollute shared goldens). */
const TENANT_W287 = "28728787-0287-4287-8287-287287287287";

/** The KMP arm's own party ref (the register is polymorphic by design —
 * the employee-plane uuid carries no FK; a dedicated fixture id keeps
 * the arms disjoint). */
const EMPLOYEE_KMP_ID = "28728787-0287-4287-8287-2872872872e1";

const BOTH_YEARS = { fromDate: "2026-01-01", toDate: "2026-12-31" };

const audit = new AuditService(new DrizzleAuditStore());
let relatedParties: RelatedPartyService;
let taxStatements: TaxStatementsService;

let apControlAccountId = "";
let arControlAccountId = "";
let rentAccountId = "";
let salesAccountId = "";
let partnerAId = "";
let partnerBId = "";

/** The AP-side entry (the related-party supplier): DEBIT rent / CREDIT
 * AP_CONTROL stamped with the partner — the partner-facing line is the
 * CONTROL line, so the SAME line feeds the TP fold AND the subledger
 * balance (the INV-009 append). */
function apEntry(input: { amount: string; entryDate: string; partnerId: string }): Parameters<typeof posting.post>[0] {
  return {
    source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
    entryDate: input.entryDate,
    description: { en: "W287 related-party spec", ar: "مواصفة الأطراف ذات العلاقة" },
    currency: "SAR",
    lines: [
      { accountId: rentAccountId, direction: "DEBIT" as const, amount: input.amount },
      {
        accountId: apControlAccountId,
        direction: "CREDIT" as const,
        amount: input.amount,
        partnerId: input.partnerId,
      },
    ],
  };
}

/** The AR-side entry (the regular customer): DEBIT AR_CONTROL stamped
 * with the partner / CREDIT sales. */
function arEntry(input: { amount: string; entryDate: string; partnerId: string }): Parameters<typeof posting.post>[0] {
  return {
    source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
    entryDate: input.entryDate,
    description: { en: "W287 related-party spec", ar: "مواصفة الأطراف ذات العلاقة" },
    currency: "SAR",
    lines: [
      {
        accountId: arControlAccountId,
        direction: "DEBIT" as const,
        amount: input.amount,
        partnerId: input.partnerId,
      },
      { accountId: salesAccountId, direction: "CREDIT" as const, amount: input.amount },
    ],
  };
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W287 (related parties)', 'المستأجر الأطراف ذات العلاقة', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W287],
  );
  await su0.end();

  taxStatements = new TaxStatementsService();
  relatedParties = new RelatedPartyService(audit, taxStatements);

  await withTenant(TENANT_W287, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const rent = await accounting.findAccountByCode("5210");
    const sales = await accounting.findAccountByCode("4100");
    const arControl = await accounting.findActivePurpose("AR_CONTROL");
    const apControl = await accounting.findActivePurpose("AP_CONTROL");
    if (
      rent === undefined ||
      sales === undefined ||
      arControl === undefined ||
      apControl === undefined
    ) {
      throw new Error("the CoA template fixture accounts/purposes are missing");
    }
    rentAccountId = rent.id;
    salesAccountId = sales.id;
    arControlAccountId = arControl.accountId;
    apControlAccountId = apControl.accountId;

    // The partners: A (the related-party supplier) · B (the regular
    // customer — the DRAFT-relation arm).
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const ensurePartner = async (code: string, name: string, kind: "SUPPLIER" | "CUSTOMER") => {
      const found = await partnersStore.findPartnerByCode(code);
      if (found !== undefined) return found.id;
      const created = await partnersStore.insertPartner({
        kind,
        code,
        name,
        nameAr: null,
        taxNumber: null,
        creditLimit: null,
        creditTermsId: null,
        priceListId: null,
      });
      return created.id;
    };
    partnerAId = await ensurePartner("W287-RELATED-A", "W287 Related Party A", "SUPPLIER");
    partnerBId = await ensurePartner("W287-CUSTOMER-B", "W287 Customer B", "CUSTOMER");

    // THE FISCAL YEAR (the entry's own period — the TP fold's year axis).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, { name: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31" });

    // -----------------------------------------------------------------
    // THE GL WORLD — every entry through the REAL posting engine (the
    // partner-facing lines are the AR/AP CONTROL lines, so the same
    // stamps feed BOTH the 054 TP extract fold AND the partners
    // module's standing partner_balances read model):
    //
    //   A (the related party): the AP-side rent 1000 + 250 = CREDIT
    //   1250 → open_balance −1250.0000 · TP fold creditTotal 1250.0000
    //   over 2 lines;
    //   B (the regular customer): the AR-side sale 400 → +400.0000
    //   (B carries a DRAFT relation only — never disclosed).
    // -----------------------------------------------------------------
    await posting.post(
      apEntry({ amount: "1000.0000", entryDate: "2026-08-15", partnerId: partnerAId }),
      { postedBy: ACTOR },
    );
    await posting.post(
      apEntry({ amount: "250.0000", entryDate: "2026-08-16", partnerId: partnerAId }),
      { postedBy: ACTOR },
    );
    await posting.post(
      arEntry({ amount: "400.0000", entryDate: "2026-08-17", partnerId: partnerBId }),
      { postedBy: ACTOR },
    );
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-066 W-287 L1 — the authoring + the SoD (the typed rejection)", () => {
  it("THE D-05 EVIDENCE LAW: a relation without its cited source refuses typed with ZERO rows", async () => {
    await expect(
      withTenant(TENANT_W287, () =>
        relatedParties.createRelation(
          {
            code: "RP-NO-EVIDENCE",
            partyType: "PARTNER",
            partyRef: partnerAId,
            relatedType: "CONTROL",
            relatedPartyRef: null,
            relationDetails: null,
            sharePct: null,
            evidence: "   ",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(RelatedPartyEvidenceRequiredError);
    const board = await withTenant(TENANT_W287, () => relatedParties.listRelations({}));
    expect(board.filter((row) => row.code === "RP-NO-EVIDENCE")).toHaveLength(0);
  });

  it("the authoring act lands DRAFT with created_by = the author (the SoD anchor)", async () => {
    const relation = await withTenant(TENANT_W287, () =>
      relatedParties.createRelation(
        {
          code: "RP-OWN-A",
          partyType: "PARTNER",
          partyRef: partnerAId,
          relatedType: "OWNERSHIP",
          relatedPartyRef: null,
          relationDetails: "the majority shareholder's supply entity",
          sharePct: "55.00",
          evidence: "the W-287 fixture: the shareholders register extract",
        },
        ACTOR,
      ),
    );
    expect(relation.status).toBe("DRAFT");
    expect(relation.createdBy).toBe(ACTOR);
    expect(relation.sharePct).toBe("55.00");

    // the second relation: B (the regular customer — the DRAFT arm)
    const draftB = await withTenant(TENANT_W287, () =>
      relatedParties.createRelation(
        {
          code: "RP-CTRL-B",
          partyType: "PARTNER",
          partyRef: partnerBId,
          relatedType: "CONTROL",
          relatedPartyRef: null,
          relationDetails: null,
          sharePct: null,
          evidence: "the W-287 fixture: the control register extract",
        },
        ACTOR,
      ),
    );
    expect(draftB.status).toBe("DRAFT");

    // the third relation: the KMP arm (the non-partner disclosure plane)
    const kmp = await withTenant(TENANT_W287, () =>
      relatedParties.createRelation(
        {
          code: "RP-KMP-E",
          partyType: "EMPLOYEE",
          partyRef: EMPLOYEE_KMP_ID,
          relatedType: "KMP",
          relatedPartyRef: null,
          relationDetails: "the chief financial officer",
          sharePct: null,
          evidence: "the W-287 fixture: the executive appointment register",
        },
        ACTOR,
      ),
    );
    expect(kmp.status).toBe("DRAFT");
  });

  it("THE SoD REFUSAL: the AUTHOR's own approval is the typed rejection with ZERO residue (the row stays DRAFT)", async () => {
    const relation = await withTenant(TENANT_W287, () =>
      relatedParties.createRelation(
        {
          code: "RP-OWN-A2",
          partyType: "PARTNER",
          partyRef: partnerAId,
          relatedType: "OWNERSHIP",
          relatedPartyRef: null,
          relationDetails: null,
          sharePct: "60.00",
          evidence: "the W-287 fixture: the second shareholders extract",
        },
        ACTOR,
      ),
    );
    await expect(
      withTenant(TENANT_W287, () => relatedParties.approveRelation(relation.id, ACTOR)),
    ).rejects.toBeInstanceOf(RelatedPartySodRefusedError);
    const stillDraft = await withTenant(TENANT_W287, () =>
      ifrsStore.findRelationById(relation.id),
    );
    expect(stillDraft?.status).toBe("DRAFT");

    // a DIFFERENT actor activates it (the SoD-compliant path)
    const approved = await withTenant(TENANT_W287, () =>
      relatedParties.approveRelation(relation.id, APPROVER),
    );
    expect(approved.status).toBe("ACTIVE");
    expect(approved.version).toBe(stillDraft!.version + 1);
  });

  it("the principal relations approve through the second actor (A: ACTIVE · the KMP arm: ACTIVE · B stays DRAFT)", async () => {
    const board = await withTenant(TENANT_W287, () => relatedParties.listRelations({}));
    const byCode = new Map(board.map((row) => [row.code, row]));
    const ownA = byCode.get("RP-OWN-A")!;
    const kmp = byCode.get("RP-KMP-E")!;
    const ctrlB = byCode.get("RP-CTRL-B")!;
    expect(await withTenant(TENANT_W287, () => relatedParties.approveRelation(ownA.id, APPROVER))).toMatchObject(
      { status: "ACTIVE" },
    );
    expect(await withTenant(TENANT_W287, () => relatedParties.approveRelation(kmp.id, APPROVER))).toMatchObject(
      { status: "ACTIVE" },
    );
    // B stays DRAFT (the L2 arm's own fixture)
    expect(ctrlB.status).toBe("DRAFT");
    // the unknown id is the honest typed not-found (A7 parity)
    await expect(
      withTenant(TENANT_W287, () => relatedParties.approveRelation("28728787-0287-4287-8287-2872872872ff", APPROVER)),
    ).rejects.toBeInstanceOf(RelatedPartyNotFoundError);
  });
});

describe("PHASE-066 W-287 L2 — THE DISCLOSURE DERIVATION (the 054 TP feed — never a second extraction)", () => {
  it("the per-counterparty shape: the relation graph + the per-year transaction totals (the feed's own fold) + the balance totals (the standing read model)", async () => {
    const disclosure = await withTenant(TENANT_W287, () =>
      relatedParties.disclosure(BOTH_YEARS),
    );

    // A alone is disclosed (B carries a DRAFT relation only —
    // unapproved facts are not facts).
    expect(disclosure.counterparties).toHaveLength(1);
    const a = disclosure.counterparties[0]!;
    expect(a.partnerId).toBe(partnerAId);
    expect(a.partnerCode).toBe("W287-RELATED-A");
    expect(a.partnerName).toBe("W287 Related Party A");
    // the relation graph: BOTH of A's ACTIVE relations (OWNERSHIP +
    // the second OWNERSHIP)
    expect(a.relations).toHaveLength(2);
    expect(a.relations.every((relation) => relation.partyType === "PARTNER")).toBe(true);
    expect(a.relations.map((relation) => relation.relatedType).sort()).toEqual([
      "OWNERSHIP",
      "OWNERSHIP",
    ]);
    // THE TRANSACTION FOLD — the 054 TP extract's own figures over the
    // partner-stamped CONTROL lines (A: two CREDIT lines = 1250)
    expect(a.years).toHaveLength(1);
    expect(a.years[0]).toEqual({
      yearName: "FY2026",
      lineCount: 2,
      debitTotal: "0.0000",
      creditTotal: "1250.0000",
    });
    // THE BALANCE TOTAL — the standing partner_balances read model
    // (the INV-009 subledger SUM: CREDIT 1000 + 250 = −1250)
    expect(a.balance).toBe("-1250.0000");

    // the non-partner relations ride the graph's own disclosure plane
    expect(disclosure.nonPartnerRelations).toHaveLength(1);
    expect(disclosure.nonPartnerRelations[0]!.partyType).toBe("EMPLOYEE");
    expect(disclosure.nonPartnerRelations[0]!.relatedType).toBe("KMP");
  });

  it("THE SCOPING LAW: a partner with stamped lines but NO active relation appears NOWHERE (B: +400 AR exists, never disclosed)", async () => {
    const disclosure = await withTenant(TENANT_W287, () =>
      relatedParties.disclosure(BOTH_YEARS),
    );
    expect(disclosure.counterparties.map((row) => row.partnerId)).not.toContain(partnerBId);
    // the honest cross-check: B's balance exists in the standing read
    // model (the derivation's scoping is the RELATION graph's own —
    // never a partner-list guess)
    const balances = await withTenant(TENANT_W287, () =>
      ifrsStore.findPartnerOpenBalances([partnerAId, partnerBId]),
    );
    expect(balances.get(partnerBId)).toBe("400.0000");
  });

  it("THE BOOK CLAUSE rides the 054 feed's own arm verbatim (the default IFRS window is the disclosure's)", async () => {
    const disclosure = await withTenant(TENANT_W287, () =>
      relatedParties.disclosure({ ...BOTH_YEARS, book: "IFRS" }),
    );
    expect(disclosure.counterparties[0]!.years[0]!.creditTotal).toBe("1250.0000");
  });

  it("an empty graph is the honest empty disclosure (never a fabricated counterparty)", async () => {
    const empty = await withTenant(TENANT_B, () => relatedParties.disclosure(BOTH_YEARS));
    expect(empty.counterparties).toEqual([]);
    expect(empty.nonPartnerRelations).toEqual([]);
  });
});

describe("PHASE-066 W-287 L3 — the RLS teeth (A2)", () => {
  it("the neighbor tenant's plane reads ZERO relation rows and ZERO audit-visible board", async () => {
    const board = await withTenant(TENANT_B, () => relatedParties.listRelations({}));
    expect(board).toHaveLength(0);
    const activeBoard = await withTenant(TENANT_B, () =>
      relatedParties.listRelations({ status: "ACTIVE" }),
    );
    expect(activeBoard).toHaveLength(0);
    // the exact-code lookup refuses cross-tenant (A7: unknown and
    // foreign render identically)
    const foreign = await withTenant(TENANT_B, () => ifrsStore.findRelationByCode("RP-OWN-A"));
    expect(foreign).toBeUndefined();
  });
});

describe("PHASE-066 W-287 L4 — the status ladder (the D-03 register law)", () => {
  it("the metadata edit is DRAFT-only; the terminal is an UPDATE never a delete; a retired relation never re-enters", async () => {
    const board = await withTenant(TENANT_W287, () => relatedParties.listRelations({}));
    const ownA = board.find((row) => row.code === "RP-OWN-A")!;
    const ctrlB = board.find((row) => row.code === "RP-CTRL-B")!;

    // an ACTIVE row's facts are frozen (the typed ladder refusal)
    await expect(
      withTenant(TENANT_W287, () =>
        relatedParties.updateRelation(ownA.id, { relationDetails: "an edit" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(RelatedPartyStatusInvalidError);

    // a DRAFT row's metadata edit works (the floors re-proven on the wire)
    const edited = await withTenant(TENANT_W287, () =>
      relatedParties.updateRelation(ctrlB.id, { relationDetails: "the draft edit" }, ACTOR),
    );
    expect(edited.relationDetails).toBe("the draft edit");

    // the terminal: ACTIVE → RETIRED (an UPDATE, never a delete)
    const retired = await withTenant(TENANT_W287, () =>
      relatedParties.retireRelation(ownA.id, ACTOR),
    );
    expect(retired.status).toBe("RETIRED");
    // a retired relation never re-enters the ladder
    await expect(
      withTenant(TENANT_W287, () => relatedParties.approveRelation(ownA.id, APPROVER)),
    ).rejects.toBeInstanceOf(RelatedPartyStatusInvalidError);
    await expect(
      withTenant(TENANT_W287, () => relatedParties.retireRelation(ownA.id, ACTOR)),
    ).rejects.toBeInstanceOf(RelatedPartyStatusInvalidError);
    // the retired row still EXISTS (the terminal is an UPDATE — never a delete)
    const after = await withTenant(TENANT_W287, () => ifrsStore.findRelationById(ownA.id));
    expect(after?.status).toBe("RETIRED");

    // A's ACTIVE relations are now ONE (the second OWNERSHIP pair —
    // RP-OWN-A2 stays ACTIVE), so the disclosure re-derives honestly
    const disclosure = await withTenant(TENANT_W287, () =>
      relatedParties.disclosure(BOTH_YEARS),
    );
    expect(disclosure.counterparties[0]!.relations).toHaveLength(1);
    expect(disclosure.counterparties[0]!.relations[0]!.code).toBe("RP-OWN-A2");
  });
});
