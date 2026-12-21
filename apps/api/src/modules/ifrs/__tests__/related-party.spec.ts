import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  RELATED_PARTY_CODE_SHAPE,
  RelatedPartyService,
  relatedPartyEvidenceFloor,
  relatedPartyPartyTypeFloor,
  relatedPartyRelationTypeFloor,
  relatedPartyShareFloor,
} from "../application/related-party-service";
import {
  RelatedPartyCodeConflictError,
  RelatedPartyCodeInvalidError,
  RelatedPartyEvidenceRequiredError,
  RelatedPartyNotFoundError,
  RelatedPartyPartyTypeError,
  RelatedPartyRelationTypeError,
  RelatedPartyShareInvalidError,
  RelatedPartySodRefusedError,
  RelatedPartyStatusInvalidError,
} from "../domain/ifrs-errors";
import type { RelatedPartyRelationRow } from "../infrastructure/related-party.store";

/**
 * PHASE-066 (W-287 — T-02, CR-42, L2-01/IAS 24) · `related-party.spec` —
 * THE RELATED-PARTY GRAPH SERVICE's unit battery (the unit law: no DB,
 * no Nest container — the referral-service.spec + islamic-finance.spec
 * precedents: the store plane faked, the service constructed direct
 * with the audit + TP-feed mocks):
 *
 * - (i) THE TYPED TAXONOMY: the closed party_type × related_type
 *   vocabularies refuse typed at the seam (never a raw DB CHECK), zero
 *   writes;
 * - (ii) THE SHARE BAND: 0..100 with at most two decimals — the
 *   out-of-band shapes refuse typed; an OWNERSHIP relation carries its
 *   quantified share (the migration's own letter), a CONTROL/KMP/FAMILY
 *   relation may omit it;
 * - (iii) THE D-05 EVIDENCE LAW: absent/blank evidence refuses typed
 *   with ZERO writes (no relation without its cited source);
 * - (iv) THE AUTHORING ACT: the valid shape lands DRAFT with
 *   created_by = the author (the SoD anchor) + the audit row;
 * - (v) THE SoD REFUSAL: the author approving their own row is the
 *   typed RelatedPartySodRefusedError with ZERO residue (the
 *   ISLAMIC_FINANCE_SOD_REFUSED precedent — the guarded UPDATE never
 *   fires, the row stays DRAFT); a different actor activates it;
 * - (vi) THE STATUS LADDER: the DRAFT-only metadata edit, the ACTIVE →
 *   RETIRED terminal, and every illegal move's typed refusal;
 * - (vii) THE DERIVATION: the per-counterparty disclosure fold over
 *   the 054 TP EXTRACT FEED (called through its existing API with the
 *   ACTIVE relations' deduped partner ids — never a second extraction;
 *   DRAFT relations never disclose) + the balances from the standing
 *   partner_balances read model + the honest empty graph;
 * - (viii) THE ROUTES REGISTRY: the six rows ride the 0253-seeded keys.
 */

// The mocked store plane (the referral-service.spec shape): every
// function faked; the service's module-level import binds here.
vi.mock("../infrastructure/related-party.store", () => ({
  insertRelation: vi.fn(),
  findRelationByCode: vi.fn(),
  findRelationById: vi.fn(),
  listRelations: vi.fn(),
  updateRelation: vi.fn(),
  approveRelation: vi.fn(),
  retireRelation: vi.fn(),
  findPartnerOpenBalances: vi.fn(),
}));

import * as store from "../infrastructure/related-party.store";

const insertRelationMock = vi.mocked(store.insertRelation);
const findRelationByCodeMock = vi.mocked(store.findRelationByCode);
const findRelationByIdMock = vi.mocked(store.findRelationById);
const listRelationsMock = vi.mocked(store.listRelations);
const updateRelationMock = vi.mocked(store.updateRelation);
const approveRelationMock = vi.mocked(store.approveRelation);
const retireRelationMock = vi.mocked(store.retireRelation);
const findPartnerOpenBalancesMock = vi.mocked(store.findPartnerOpenBalances);

const AUTHOR = "66020000-0000-4000-8000-0000000000aa";
const APPROVER = "66020000-0000-4000-8000-0000000000bb";
const PARTNER_A = "66020000-0000-4000-8000-0000000000c1";
const PARTNER_B = "66020000-0000-4000-8000-0000000000c2";
const EMPLOYEE_E = "66020000-0000-4000-8000-0000000000c3";
const RELATION_ID = "66020000-0000-4000-8000-0000000000d1";

function relationRow(overrides?: Partial<RelatedPartyRelationRow>): RelatedPartyRelationRow {
  return {
    id: RELATION_ID,
    code: "RP-OWN-A",
    partyType: "PARTNER",
    partyRef: PARTNER_A,
    relatedType: "OWNERSHIP",
    relatedPartyRef: null,
    relationDetails: null,
    sharePct: "55.00",
    evidence: "the W-287 fixtures: the shareholders register extract",
    status: "DRAFT",
    createdBy: AUTHOR,
    version: 1,
    createdAt: "2026-12-18T00:00:00.000Z",
    updatedAt: "2026-12-18T00:00:00.000Z",
    ...overrides,
  };
}

/** The fresh service with the audit + the 054 TP-feed mocks (the
 * direct-construction shape). */
function newService() {
  const audit = { record: vi.fn() };
  const tpExtract = vi.fn();
  return {
    audit,
    tpExtract,
    service: new RelatedPartyService(audit as never, { transferPricingExtract: tpExtract } as never),
  };
}

const VALID_CREATE = {
  code: "RP-OWN-A",
  partyType: "PARTNER",
  partyRef: PARTNER_A,
  relatedType: "OWNERSHIP",
  relatedPartyRef: null,
  relationDetails: null,
  sharePct: "55.00",
  evidence: "the W-287 fixtures: the shareholders register extract",
} as const;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-066 W-287 (i) — the typed taxonomy (the closed vocabularies at the seam)", () => {
  it("a non-member party_type refuses typed, zero writes", async () => {
    const { service } = newService();
    await expect(
      service.createRelation({ ...VALID_CREATE, partyType: "SHAREHOLDER" }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyPartyTypeError);
    expect(insertRelationMock).not.toHaveBeenCalled();
  });

  it("a non-member related_type refuses typed, zero writes", async () => {
    const { service } = newService();
    await expect(
      service.createRelation({ ...VALID_CREATE, relatedType: "PARENT" }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyRelationTypeError);
    expect(insertRelationMock).not.toHaveBeenCalled();
  });

  it("every taxonomy member passes the pure floors (the standard's own criteria)", () => {
    for (const partyType of ["PARTNER", "EMPLOYEE", "GROUP_ENTITY"]) {
      expect(() => relatedPartyPartyTypeFloor(partyType)).not.toThrow();
    }
    for (const relatedType of ["OWNERSHIP", "CONTROL", "KMP", "FAMILY"]) {
      expect(() => relatedPartyRelationTypeFloor(relatedType)).not.toThrow();
    }
    expect(() => relatedPartyPartyTypeFloor("SUPPLIER")).toThrow(RelatedPartyPartyTypeError);
    expect(() => relatedPartyRelationTypeFloor("SPOUSE")).toThrow(RelatedPartyRelationTypeError);
  });

  it("a malformed party_ref (non-uuid) refuses typed at the shape floor", async () => {
    const { service } = newService();
    await expect(
      service.createRelation({ ...VALID_CREATE, partyRef: "not-a-uuid" }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyCodeInvalidError);
    expect(insertRelationMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-287 (ii) — the share band (0249's CHECK mirrored at the service)", () => {
  it("the out-of-band / over-scale shapes refuse typed", () => {
    for (const bad of ["-1.00", "100.01", "33.333", "abc", "120", ""]) {
      expect(() => relatedPartyShareFloor(bad, "OWNERSHIP")).toThrow(RelatedPartyShareInvalidError);
    }
  });

  it("the in-band shapes pass (0 and 100 included — the band is the migration's own, never a narrowed threshold)", () => {
    expect(relatedPartyShareFloor("0", "OWNERSHIP")).toBe("0");
    expect(relatedPartyShareFloor("55.5", "OWNERSHIP")).toBe("55.5");
    expect(relatedPartyShareFloor("100.00", "OWNERSHIP")).toBe("100.00");
  });

  it("an OWNERSHIP relation REQUIRES its quantified share (the migration's «present where the relation is an OWNERSHIP» letter)", () => {
    expect(() => relatedPartyShareFloor(null, "OWNERSHIP")).toThrow(RelatedPartyShareInvalidError);
    // a CONTROL/KMP/FAMILY relation may omit it — never an invented requirement
    expect(relatedPartyShareFloor(null, "KMP")).toBeNull();
    expect(relatedPartyShareFloor(null, "FAMILY")).toBeNull();
  });

  it("the authoring act enforces the share floors (a bad share never inserts)", async () => {
    const { service } = newService();
    await expect(
      service.createRelation({ ...VALID_CREATE, sharePct: "100.01" }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyShareInvalidError);
    await expect(
      service.createRelation({ ...VALID_CREATE, sharePct: null }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyShareInvalidError);
    expect(insertRelationMock).not.toHaveBeenCalled();
  });

  it("a KMP relation authors WITHOUT a share (the optional arm inserts null)", async () => {
    const { service } = newService();
    insertRelationMock.mockResolvedValue(
      relationRow({
        code: "RP-KMP-E",
        partyType: "EMPLOYEE",
        partyRef: EMPLOYEE_E,
        relatedType: "KMP",
        sharePct: null,
      }),
    );
    findRelationByCodeMock.mockResolvedValue(undefined);
    const row = await service.createRelation(
      {
        code: "RP-KMP-E",
        partyType: "EMPLOYEE",
        partyRef: EMPLOYEE_E,
        relatedType: "KMP",
        relatedPartyRef: null,
        relationDetails: null,
        sharePct: null,
        evidence: "the executive register extract",
      },
      AUTHOR,
    );
    expect(row.sharePct).toBeNull();
    expect(insertRelationMock).toHaveBeenCalledWith(
      expect.objectContaining({ relatedType: "KMP", sharePct: null }),
    );
  });
});

describe("PHASE-066 W-287 (iii) — THE D-05 EVIDENCE LAW (REQUIRES_VERIFICATION)", () => {
  it("absent, blank, and whitespace-only evidence refuse typed with ZERO writes", () => {
    for (const bad of [undefined, null, "", "   "]) {
      expect(() => relatedPartyEvidenceFloor(bad, "RP-OWN-A")).toThrow(
        RelatedPartyEvidenceRequiredError,
      );
    }
  });

  it("the authoring act refuses typed without the citation (never a DRAFT unaudited)", async () => {
    const { service } = newService();
    await expect(
      service.createRelation({ ...VALID_CREATE, evidence: "   " }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyEvidenceRequiredError);
    expect(insertRelationMock).not.toHaveBeenCalled();
    expect(findRelationByCodeMock).not.toHaveBeenCalled();
  });

  it("a cited source passes the floor verbatim (the documented citation)", () => {
    expect(relatedPartyEvidenceFloor("commercial register extract 2026-12-01", "RP")).toBe(
      "commercial register extract 2026-12-01",
    );
  });
});

describe("PHASE-066 W-287 (iv) — THE AUTHORING ACT (the valid shape lands DRAFT)", () => {
  it("the row lands DRAFT with created_by = the author (the SoD anchor) + the audit row", async () => {
    const { service, audit } = newService();
    findRelationByCodeMock.mockResolvedValue(undefined);
    insertRelationMock.mockResolvedValue(relationRow());
    const row = await service.createRelation({ ...VALID_CREATE }, AUTHOR);
    expect(row.status).toBe("DRAFT");
    expect(row.createdBy).toBe(AUTHOR);
    expect(insertRelationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "RP-OWN-A",
        partyType: "PARTNER",
        partyRef: PARTNER_A,
        relatedType: "OWNERSHIP",
        sharePct: "55.00",
        evidence: "the W-287 fixtures: the shareholders register extract",
        createdBy: AUTHOR,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ifrs.related_party_created",
        entityType: "related_party_relation",
        entityId: RELATION_ID,
      }),
    );
  });

  it("a taken code refuses typed (the honest conflict — never a silent overwrite)", async () => {
    const { service } = newService();
    findRelationByCodeMock.mockResolvedValue(relationRow());
    await expect(service.createRelation({ ...VALID_CREATE }, AUTHOR)).rejects.toBeInstanceOf(
      RelatedPartyCodeConflictError,
    );
    expect(insertRelationMock).not.toHaveBeenCalled();
  });

  it("a malformed code refuses typed at the shape floor", async () => {
    const { service } = newService();
    await expect(
      service.createRelation({ ...VALID_CREATE, code: "bad code!" }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyCodeInvalidError);
    expect(RELATED_PARTY_CODE_SHAPE.test("RP-OWN-A")).toBe(true);
    expect(RELATED_PARTY_CODE_SHAPE.test("bad code!")).toBe(false);
  });
});

describe("PHASE-066 W-287 (v) — THE SoD REFUSAL (the author ≠ the approver)", () => {
  it("the author approving their own relation is the typed refusal with ZERO residue (the guarded UPDATE never fires)", async () => {
    const { service, audit } = newService();
    findRelationByIdMock.mockResolvedValue(relationRow());
    await expect(service.approveRelation(RELATION_ID, AUTHOR)).rejects.toBeInstanceOf(
      RelatedPartySodRefusedError,
    );
    expect(approveRelationMock).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("a different actor activates the relation (the SoD-compliant path)", async () => {
    const { service, audit } = newService();
    findRelationByIdMock.mockResolvedValue(relationRow());
    approveRelationMock.mockResolvedValue(relationRow({ status: "ACTIVE", version: 2 }));
    const row = await service.approveRelation(RELATION_ID, APPROVER);
    expect(row.status).toBe("ACTIVE");
    expect(approveRelationMock).toHaveBeenCalledWith(RELATION_ID);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.related_party_approved" }),
    );
  });

  it("a system-authored row (created_by null) approves for any actor (no author to separate from)", async () => {
    const { service } = newService();
    findRelationByIdMock.mockResolvedValue(relationRow({ createdBy: null }));
    approveRelationMock.mockResolvedValue(relationRow({ status: "ACTIVE", createdBy: null }));
    const row = await service.approveRelation(RELATION_ID, APPROVER);
    expect(row.status).toBe("ACTIVE");
  });
});

describe("PHASE-066 W-287 (vi) — the status ladder (the D-03 register law)", () => {
  it("the DRAFT-only metadata edit: an ACTIVE row's facts are frozen (the typed ladder refusal)", async () => {
    const { service } = newService();
    findRelationByIdMock.mockResolvedValue(relationRow({ status: "ACTIVE" }));
    await expect(
      service.updateRelation(RELATION_ID, { relationDetails: "an edit" }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyStatusInvalidError);
    expect(updateRelationMock).not.toHaveBeenCalled();
  });

  it("a DRAFT row's metadata edits (the floors re-proven: the share band + the D-05 evidence)", async () => {
    const { service } = newService();
    findRelationByIdMock.mockResolvedValue(relationRow());
    updateRelationMock.mockResolvedValue(relationRow({ relationDetails: "an edit", version: 2 }));
    const row = await service.updateRelation(
      RELATION_ID,
      { relationDetails: "an edit", sharePct: "60.00" },
      AUTHOR,
    );
    expect(row.relationDetails).toBe("an edit");
    expect(updateRelationMock).toHaveBeenCalledWith(RELATION_ID, {
      relationDetails: "an edit",
      sharePct: "60.00",
    });
    await expect(
      service.updateRelation(RELATION_ID, { sharePct: "101" }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyShareInvalidError);
    await expect(
      service.updateRelation(RELATION_ID, { evidence: " " }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyEvidenceRequiredError);
  });

  it("the retire terminal: DRAFT refuses typed (approve first), ACTIVE retires, RETIRED never re-enters", async () => {
    const { service } = newService();
    findRelationByIdMock.mockResolvedValue(relationRow({ status: "DRAFT" }));
    await expect(service.retireRelation(RELATION_ID, AUTHOR)).rejects.toBeInstanceOf(
      RelatedPartyStatusInvalidError,
    );
    expect(retireRelationMock).not.toHaveBeenCalled();

    findRelationByIdMock.mockResolvedValue(relationRow({ status: "ACTIVE" }));
    retireRelationMock.mockResolvedValue(relationRow({ status: "RETIRED", version: 2 }));
    const retired = await service.retireRelation(RELATION_ID, AUTHOR);
    expect(retired.status).toBe("RETIRED");

    findRelationByIdMock.mockResolvedValue(relationRow({ status: "RETIRED" }));
    await expect(service.approveRelation(RELATION_ID, APPROVER)).rejects.toBeInstanceOf(
      RelatedPartyStatusInvalidError,
    );
    await expect(service.retireRelation(RELATION_ID, AUTHOR)).rejects.toBeInstanceOf(
      RelatedPartyStatusInvalidError,
    );
  });

  it("an unknown id is the honest typed not-found (A7 parity)", async () => {
    const { service } = newService();
    findRelationByIdMock.mockResolvedValue(undefined);
    await expect(service.approveRelation(RELATION_ID, APPROVER)).rejects.toBeInstanceOf(
      RelatedPartyNotFoundError,
    );
    await expect(
      service.updateRelation(RELATION_ID, { relationDetails: "x" }, AUTHOR),
    ).rejects.toBeInstanceOf(RelatedPartyNotFoundError);
    await expect(service.retireRelation(RELATION_ID, AUTHOR)).rejects.toBeInstanceOf(
      RelatedPartyNotFoundError,
    );
  });

  it("a bad board filter refuses typed (never an empty-board silent pass)", async () => {
    const { service } = newService();
    await expect(service.listRelations({ status: "ARCHIVED" })).rejects.toBeInstanceOf(
      RelatedPartyStatusInvalidError,
    );
    await expect(service.listRelations({ partyType: "SUPPLIER" })).rejects.toBeInstanceOf(
      RelatedPartyPartyTypeError,
    );
    await expect(service.listRelations({ relatedType: "SPOUSE" })).rejects.toBeInstanceOf(
      RelatedPartyRelationTypeError,
    );
    expect(listRelationsMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-287 (vii) — THE DERIVATION (the disclosure fold over the 054 TP feed)", () => {
  it("the ACTIVE relations' deduped partner ids drive the TP feed call — NEVER a second extraction", async () => {
    const { service, tpExtract } = newService();
    listRelationsMock.mockResolvedValue([
      relationRow({ id: "r1", status: "ACTIVE", partyRef: PARTNER_A }),
      relationRow({ id: "r2", code: "RP-CTRL-A2", status: "ACTIVE", partyRef: PARTNER_A, relatedType: "CONTROL" }),
      relationRow({ id: "r3", code: "RP-OWN-B", status: "ACTIVE", partyRef: PARTNER_B }),
      // the DRAFT row NEVER discloses (unapproved facts are not facts)
      relationRow({ id: "r4", code: "RP-OWN-C", status: "DRAFT", partyRef: PARTNER_B }),
      // the non-partner arms (the graph's own disclosure plane)
      relationRow({
        id: "r5",
        code: "RP-KMP-E",
        partyType: "EMPLOYEE",
        partyRef: EMPLOYEE_E,
        relatedType: "KMP",
        sharePct: null,
        status: "ACTIVE",
      }),
    ]);
    tpExtract.mockResolvedValue({
      rows: [],
      bandThresholds: [],
      partnerYearTotals: [
        {
          partnerId: PARTNER_A,
          partnerCode: "RP-A",
          partnerName: "Related Party A",
          yearName: "FY2026",
          lineCount: 2,
          debitTotal: "0.0000",
          creditTotal: "1250.0000",
        },
      ],
    });
    findPartnerOpenBalancesMock.mockResolvedValue(new Map([[PARTNER_A, "-1250.0000"]]));

    const disclosure = await service.disclosure({ fromDate: "2026-01-01", toDate: "2026-12-31" });

    // THE FEED CALL — the 054 API with the deduped ACTIVE partner ids
    // (PARTNER_B appears once — its ACTIVE relation carries it; the
    // DRAFT row adds nothing) and NO band ladder (the ALL band).
    expect(tpExtract).toHaveBeenCalledTimes(1);
    expect(tpExtract).toHaveBeenCalledWith({
      fromDate: "2026-01-01",
      toDate: "2026-12-31",
      partnerIds: [PARTNER_A, PARTNER_B],
    });
    // the balances read the standing read model (never a second derivation)
    expect(findPartnerOpenBalancesMock).toHaveBeenCalledWith([PARTNER_A, PARTNER_B]);

    // the per-counterparty shape: A carries its relations + the fold +
    // the balance; B carries its relation with the honest empty fold
    // (the relationship itself is disclosed; null name — the feed never
    // saw it, never a fabricated name).
    expect(disclosure.counterparties).toHaveLength(2);
    const a = disclosure.counterparties[0]!;
    expect(a.partnerId).toBe(PARTNER_A);
    expect(a.partnerCode).toBe("RP-A");
    expect(a.relations).toHaveLength(2);
    expect(a.years).toEqual([
      {
        yearName: "FY2026",
        lineCount: 2,
        debitTotal: "0.0000",
        creditTotal: "1250.0000",
      },
    ]);
    expect(a.balance).toBe("-1250.0000");
    const b = disclosure.counterparties[1]!;
    expect(b.partnerId).toBe(PARTNER_B);
    expect(b.years).toEqual([]);
    expect(b.balance).toBeNull();
    expect(b.partnerCode).toBeNull();

    // the non-partner relations ride the graph's own disclosure plane
    expect(disclosure.nonPartnerRelations).toHaveLength(1);
    expect(disclosure.nonPartnerRelations[0]!.partyType).toBe("EMPLOYEE");
  });

  it("an EMPTY relation graph is the honest empty disclosure — the feed is never called", async () => {
    const { service, tpExtract } = newService();
    listRelationsMock.mockResolvedValue([]);
    const disclosure = await service.disclosure({ fromDate: "2026-01-01", toDate: "2026-12-31" });
    expect(disclosure.counterparties).toEqual([]);
    expect(disclosure.nonPartnerRelations).toEqual([]);
    expect(tpExtract).not.toHaveBeenCalled();
    expect(findPartnerOpenBalancesMock).toHaveBeenCalledWith([]);
  });

  it("the passthrough filters ride the 054 service's own arms (the book clause + the segment picker's both-or-neither)", async () => {
    const { service, tpExtract } = newService();
    listRelationsMock.mockResolvedValue([relationRow({ status: "ACTIVE" })]);
    tpExtract.mockResolvedValue({ rows: [], bandThresholds: [], partnerYearTotals: [] });
    findPartnerOpenBalancesMock.mockResolvedValue(new Map());
    await service.disclosure({
      fromDate: "2026-01-01",
      toDate: "2026-12-31",
      book: "ZAKAT",
      dimensionCode: "segment",
      valueId: PARTNER_B,
    });
    expect(tpExtract).toHaveBeenCalledWith({
      fromDate: "2026-01-01",
      toDate: "2026-12-31",
      partnerIds: [PARTNER_A],
      book: "ZAKAT",
      dimensionCode: "segment",
      valueId: PARTNER_B,
    });
  });
});

describe("PHASE-066 W-287 (viii) — the routes registry (the ledger rows)", () => {
  it("ROUTE_PERMISSIONS carries the six related-party rows on the 0253-seeded keys", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) =>
      rule.path.startsWith("/api/v1/ifrs/related-parties"),
    );
    expect(rows).toHaveLength(6);
    expect(rows.map((rule) => `${rule.method} ${rule.path} → ${rule.permission}`)).toEqual([
      "POST /api/v1/ifrs/related-parties → ifrs.related-parties.manage",
      "GET /api/v1/ifrs/related-parties → ifrs.related-parties.manage",
      "PATCH /api/v1/ifrs/related-parties/:id → ifrs.related-parties.manage",
      "POST /api/v1/ifrs/related-parties/:id/approve → ifrs.related-parties.manage",
      "POST /api/v1/ifrs/related-parties/:id/retire → ifrs.related-parties.manage",
      "GET /api/v1/ifrs/related-parties/disclosure → ifrs.disclosures.read",
    ]);
    // the standing count pin re-anchored in the SAME increment (the
    // jofotara.spec site carries the dated note — 1,822 → 1,828).
    // PHASE-066 (W-288 — T-03, dated 2026-12-18): re-anchored again
    // 1,828 → 1,836 — the government-grants family's eight rows (the
    // grants' own spec carries the family's route rows).
      // PHASE-066 (W-289 — T-04, dated 2026-12-18): the pin re-anchored
  // 1,836 → 1,845 — the IFRS family's THIRD route family (the IFRS 5
  // held-for-sale + IAS 40 investment-property asset extensions: the
  // HFS board + classify/remeasure/reverse/declassify acts on
  // ifrs.held-for-sale.manage + the IP board/elect/fair-value acts on
  // ifrs.investment-property.manage + the IAS 40 disclosure pack read
  // on ifrs.disclosures.read — the 0253-seeded keys' first route
  // consumers, keys-seed-first) — re-anchored in the SAME increment
  // that adds the rows (the standing discipline).
expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-305 — T-04, dated 2026-12-20): 1,917 → 1,920 — the contingent-consideration family's three routes (the register board + the instrument/runs read + THE REMEASUREMENT ACT [POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure — the liability-class P&L remeasurement through the standing engine; the equity class NEVER remeasured, IFRS 3.32] all on ifrs.combinations.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-304 — T-03, dated 2026-12-20): 1,916 → 1,917 — the combination posting-engine act (POST /api/v1/ifrs/combinations/:id/post on ifrs.combinations.manage — the G-85 acquisition journal through the standing engine + the D-07 goodwill landing into the 066 register + the D-10 acquisition-time consolidation entry into the 034 machinery + the BR-114 completeness refusal + the idempotence law) — re-anchored in the SAME increment that adds the row // PHASE-067 (W-303 — T-02, dated 2026-12-19): 1,907 → 1,916 — the IFRS 3 combination family's nine routes (the acquisition register authoring/board/row/patch/retire + the PPA worksheet line + the correction reversal + the worksheet read on ifrs.combinations.manage; THE SoD APPROVAL ACT on the OWNER-ONLY ifrs.combinations.approve — the 0265-seeded keys' first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-294 — T-13, dated 2026-12-19): 1,898 → 1,907 — the ECL engine family's nine routes (the evidenced-rate register + the BR-113 worksheet read + the run ledger + the provisions-family movement schedule feed, all on ifrs.ecl.manage — the 0253-seeded key's first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-293 — T-08, dated 2026-12-19): 1,890 → 1,898 — the going-concern assessment family's eight routes (the IAS 1 assessment template at period close with the completion gate + the D-16 material-uncertainty drafting surface + the 058 risk-register linkage + the close board probe; the ifrs.going-concern.manage key seeded at 0253, this wave its first consumer — the drafting surface + the close probe ride the 0253-seeded ifrs.disclosures.read) — re-anchored in the SAME increment that adds the rows. The W-292 re-anchor: 1,871 → 1,890 (+19, the provisions + contingencies family).
  });
});
