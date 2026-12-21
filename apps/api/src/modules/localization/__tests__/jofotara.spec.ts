import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { GENESIS_PIH } from "../../tax/application/zatca/hash-chain";
import { tlvDecode } from "../../tax/application/zatca/tlv";
import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import { JofotaraDraftInvalidError, JofotaraRequiresVerificationError } from "../domain/localization-errors";
import {
  JOFOTARA_ADAPTER_ID,
  JOFOTARA_COUNTRY_CODE,
  JOFOTARA_COUNTRY_PACKS_MANAGE_KEY,
  JOFOTARA_DRAFT_HASH_SPEC_VERSION,
  JOFOTARA_FEATURE_FLAG,
  JOFOTARA_LIVE_INTEGRATION_PATH,
  JOFOTARA_QR_DRAFT_SPEC_VERSION,
  JOFOTARA_STUB_STATUS_VOCABULARY,
  JOFOTARA_UNMET_GATE_ITEMS,
  JOFOTARA_QR_DRAFT_TAGS,
  buildJofotaraQrDraftPayload,
  jofotaraDraftHash,
  type JofotaraDraftSource,
} from "../domain/jofotara";
import { JofotaraStubService, jofotaraDraftSourceFloor } from "../application/jofotara-service";

/**
 * PHASE-063 (W-240 — T-10): THE JOFOTARA STUB SUITE — the ZATCA GATE
 * discipline proven at every layer (the acceptance criterion §6.7's
 * own letter: the stub produces a well-formed draft payload AND
 * fails closed with a typed REQUIRES_VERIFICATION error on any
 * clearance attempt):
 *
 * - (1) THE GATE DISCIPLINE: every clearance-shaped surface (submit ·
 *   validate · status) refuses fail-closed with the typed error
 *   naming ALL FOUR unmet gate items — zero residue, never a live
 *   call, never a guessed wire;
 * - (2) THE GATE RECORD: the documented integration path — what a
 *   REAL deployment requires (the owner's on-site
 *   credentials/endpoint, the TestFlight-class law — never in the
 *   repo);
 * - (3) THE WELL-FORMED DRAFT ACCEPTANCE: the generation side is
 *   REAL (the UBL payload shapes + the counter stamp + the QR block
 *   over the 037 real-QR substrate, round-tripped through the 037
 *   TLV codec);
 * - (4) THE CHAIN DISCIPLINE: the draft digest is deterministic,
 *   covers every money fact (the tamper signal), and changes with
 *   the counter;
 * - (5) THE VALIDATION FLOORS: the typed refusals for every
 *   malformed shape — never a guessed or silently-repaired draft;
 * - (6) THE NO-NETWORK LAW (the GATE law's own teeth): the stub's
 *   source files carry NO network client and NO URL — and ZERO
 *   persistence (no tables, nothing imported from any store);
 * - (7) THE REGISTRY ROWS: this wave's 3 route rows in
 *   ROUTE_PERMISSIONS — the family flag + the country-pack family's
 *   single 0231-seeded key.
 */

const SERVICE = new JofotaraStubService();

/** The documented sample draft source (the spec's own pinned vector). */
const SAMPLE_SOURCE: JofotaraDraftSource = {
  invoiceNo: "JO-INV-2026-0001",
  issueDate: "2026-12-15",
  issueInstant: "2026-12-15T09:30:00Z",
  currencyCode: "JOD",
  sellerName: "Jordan Trading Company",
  sellerTaxNumber: "123456789",
  buyerName: "Amman Retail Store",
  buyerTaxNumber: "987654321",
  lines: [
    {
      lineNo: 1,
      description: "Consulting services — December",
      qty: "1.0000",
      unitPrice: "100.0000",
      netAmount: "100.0000",
      taxAmount: "16.0000",
    },
    {
      lineNo: 2,
      description: "Delivery",
      qty: "2.0000",
      unitPrice: "5.0000",
      netAmount: "10.0000",
      taxAmount: "1.6000",
    },
  ],
  totalNet: "110.0000",
  totalTax: "17.6000",
  totalGross: "127.6000",
  counter: 7,
  previousInvoiceHash: null,
};

describe("PHASE-063 W-240 — (1) the GATE discipline (fail-closed typed on every clearance surface)", () => {
  it("submitForClearance ALWAYS refuses typed — the four unmet gates named verbatim, zero residue", async () => {
    await expect(
      SERVICE.submitForClearance({ invoiceNo: "JO-INV-2026-0001", draftDigest: "abcd" }),
    ).rejects.toBeInstanceOf(JofotaraRequiresVerificationError);
    const error = await SERVICE.submitForClearance({
      invoiceNo: "JO-INV-2026-0001",
      draftDigest: "abcd",
    }).catch((caught: unknown) => caught as JofotaraRequiresVerificationError);
    expect(error.code).toBe("JOFOTARA_REQUIRES_VERIFICATION");
    expect(error.details).toEqual({
      operation: "clearance submission",
      unmetGateItems: JOFOTARA_UNMET_GATE_ITEMS.map((gate) => gate.item),
    });
    // The refusal names the gate law's own letter (stub-until-verified).
    expect(error.message).toContain("STUB");
    expect(error.message).toContain("fail-closed");
    expect(JOFOTARA_UNMET_GATE_ITEMS).toHaveLength(4);
    for (const gate of JOFOTARA_UNMET_GATE_ITEMS) {
      expect(gate.status).toBe("NOT_VERIFIED");
      expect(error.message).toContain(gate.item);
    }
  });

  it("validateWithAuthority refuses identically (the authority-side validation is a live interaction)", async () => {
    await expect(
      SERVICE.validateWithAuthority({ invoiceNo: "JO-INV-2026-0001", draftDigest: "abcd" }),
    ).rejects.toBeInstanceOf(JofotaraRequiresVerificationError);
    const error = await SERVICE.validateWithAuthority({
      invoiceNo: "JO-INV-2026-0001",
      draftDigest: "abcd",
    }).catch((caught: unknown) => caught as JofotaraRequiresVerificationError);
    expect(error.code).toBe("JOFOTARA_REQUIRES_VERIFICATION");
    expect(error.message).toContain("authority-side draft validation");
  });

  it("clearanceStatus refuses identically (there is NO authority state to read)", async () => {
    await expect(
      SERVICE.clearanceStatus({ invoiceNo: "JO-INV-2026-0001", submissionReference: null }),
    ).rejects.toBeInstanceOf(JofotaraRequiresVerificationError);
    await expect(
      SERVICE.clearanceStatus({ invoiceNo: "JO-INV-2026-0001", submissionReference: "x" }),
    ).rejects.toThrow(JofotaraRequiresVerificationError);
  });

  it("the honest vocabulary: DRAFTED/REFUSED only — never an authority-interaction outcome", () => {
    expect(JOFOTARA_STUB_STATUS_VOCABULARY).toEqual(["DRAFTED", "REFUSED"]);
    expect(SERVICE.gate().status).toBe("REFUSED");
  });
});

describe("PHASE-063 W-240 — (2) the GATE record (the documented integration path)", () => {
  it("gate() reads the stub's own honest status — the owner's on-site checklist, never a repo credential", () => {
    const gate = SERVICE.gate();
    expect(gate.adapterId).toBe(JOFOTARA_ADAPTER_ID);
    expect(gate.adapterId).toBe("jofotara");
    expect(gate.countryCode).toBe(JOFOTARA_COUNTRY_CODE);
    expect(gate.countryCode).toBe("JO");
    expect(gate.regimeVerified).toBe(false);
    expect(gate.status).toBe("REFUSED");
    expect(gate.unmetGateItems).toEqual(JOFOTARA_UNMET_GATE_ITEMS.map((gateItem) => gateItem.item));
    // The documented live path: FIVE owner-driven steps, each naming
    // its gate — the credentials/endpoint are the OWNER'S on-site
    // configuration (the TestFlight-class law).
    expect(gate.liveIntegrationPath).toEqual(JOFOTARA_LIVE_INTEGRATION_PATH);
    expect(gate.liveIntegrationPath).toHaveLength(5);
    expect(gate.liveIntegrationPath.join(" ")).toContain("never in this repo");
    expect(gate.gateLaw).toContain("stub-until-verified");
    expect(gate.gateLaw).toContain("no live clearance calls");
    expect(gate.gateLaw).toContain("no tables");
    expect(gate.gateLaw).toContain("no real credentials");
  });

  it("the four gates are the full checklist (documentation · owner enrollment · sandbox · the decision record)", () => {
    const items = JOFOTARA_UNMET_GATE_ITEMS.map((gate) => gate.item);
    expect(items[0]).toContain("GATE-1");
    expect(items[0]).toContain("documentation");
    expect(items[1]).toContain("GATE-2");
    expect(items[1]).toContain("on-site");
    expect(items[1]).toContain("never in this repo");
    expect(items[2]).toContain("GATE-3");
    expect(items[2]).toContain("sandbox");
    expect(items[3]).toContain("GATE-4");
    expect(items[3]).toContain("VERIFIED");
  });
});

describe("PHASE-063 W-240 — (3) the well-formed draft acceptance (the generation side is real)", () => {
  it("buildDraft assembles the well-formed draft: the UBL payload shapes + the counter stamp + the QR block", () => {
    const result = SERVICE.buildDraft(SAMPLE_SOURCE);
    expect(result.status).toBe("DRAFTED");
    // The UBL payload shape (the public OASIS element vocabulary).
    const ubl = result.draft.ublDocument;
    expect(ubl.id).toBe("JO-INV-2026-0001");
    expect(ubl.issueDate).toBe("2026-12-15");
    expect(ubl.issueTime).toBe("09:30:00Z");
    expect(ubl.documentCurrencyCode).toBe("JOD");
    expect(ubl.accountingSupplierParty).toEqual({
      registrationName: "Jordan Trading Company",
      companyTaxId: "123456789",
    });
    expect(ubl.accountingCustomerParty).toEqual({
      registrationName: "Amman Retail Store",
      companyTaxId: "987654321",
    });
    expect(ubl.taxTotal).toBe("17.6000");
    expect(ubl.legalMonetaryTotal).toEqual({
      lineExtensionAmount: "110.0000",
      taxInclusiveAmount: "127.6000",
    });
    expect(ubl.invoiceLines).toHaveLength(2);
    expect(ubl.invoiceLines[0]).toEqual({
      id: "1",
      invoicedQuantity: "1.0000",
      lineExtensionAmount: "100.0000",
      taxAmount: "16.0000",
      itemDescription: "Consulting services — December",
      priceAmount: "100.0000",
    });
    // The draft carries its own REQUIRES_VERIFICATION marker — a
    // local artifact, never a transmission claim.
    expect(result.draft.verification).toBe("REQUIRES_VERIFICATION");
    // The counter stamp: the caller's counter + the 037 genesis
    // sentinel convention when no predecessor is declared.
    expect(result.draft.stamp.counter).toBe(7);
    expect(result.draft.stamp.previousInvoiceHash).toBe(GENESIS_PIH);
    expect(result.draft.stamp.hashSpec).toBe(JOFOTARA_DRAFT_HASH_SPEC_VERSION);
    expect(result.draft.stamp.hashSpec).toBe("jofotara-draft-hash-v1");
    expect(result.draft.stamp.qrSpec).toBe(JOFOTARA_QR_DRAFT_SPEC_VERSION);
    expect(result.draft.stamp.qrSpec).toBe("jofotara-qr-draft-v1");
    expect(result.payloadDigest).toBe(result.draft.stamp.invoiceHash);
    expect(result.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  it("the QR block rides the 037 real-QR substrate — the TLV round-trip over the five facts", () => {
    const result = SERVICE.buildDraft(SAMPLE_SOURCE);
    const decoded = tlvDecode(result.draft.stamp.qrPayload);
    expect(decoded.get(JOFOTARA_QR_DRAFT_TAGS.SELLER_NAME)).toBe("Jordan Trading Company");
    expect(decoded.get(JOFOTARA_QR_DRAFT_TAGS.SELLER_TAX_NUMBER)).toBe("123456789");
    expect(decoded.get(JOFOTARA_QR_DRAFT_TAGS.TIMESTAMP)).toBe("2026-12-15T09:30:00Z");
    expect(decoded.get(JOFOTARA_QR_DRAFT_TAGS.INVOICE_TOTAL)).toBe("127.6000");
    expect(decoded.get(JOFOTARA_QR_DRAFT_TAGS.TAX_TOTAL)).toBe("17.6000");
    expect(decoded.size).toBe(5);
    // The pure builder is exported and consistent with the stamp.
    expect(
      buildJofotaraQrDraftPayload({
        sellerName: "Jordan Trading Company",
        sellerTaxNumber: "123456789",
        timestamp: "2026-12-15T09:30:00Z",
        invoiceTotal: "127.6000",
        taxTotal: "17.6000",
      }),
    ).toBe(result.draft.stamp.qrPayload);
  });

  it("a declared predecessor rides verbatim (the caller's own chain link)", () => {
    const result = SERVICE.buildDraft({
      ...SAMPLE_SOURCE,
      previousInvoiceHash: "cHJldmlvdXNfaGFzaA==",
    });
    expect(result.draft.stamp.previousInvoiceHash).toBe("cHJldmlvdXNfaGFzaA==");
  });

  it("a draft with no buyer renders the honest absence (the B2C shape)", () => {
    const result = SERVICE.buildDraft({
      ...SAMPLE_SOURCE,
      buyerName: null,
      buyerTaxNumber: null,
    });
    expect(result.draft.ublDocument.accountingCustomerParty).toBeNull();
  });
});

describe("PHASE-063 W-240 — (4) the chain discipline (the draft digest)", () => {
  it("deterministic over the same source; the tamper signal on every money fact", () => {
    const first = jofotaraDraftHash(SAMPLE_SOURCE);
    expect(jofotaraDraftHash(SAMPLE_SOURCE)).toBe(first);
    expect(jofotaraDraftHash({ ...SAMPLE_SOURCE, totalGross: "127.6001" })).not.toBe(first);
    expect(jofotaraDraftHash({ ...SAMPLE_SOURCE, totalTax: "17.6001" })).not.toBe(first);
    expect(
      jofotaraDraftHash({
        ...SAMPLE_SOURCE,
        lines: SAMPLE_SOURCE.lines.map((line, index) =>
          index === 0 ? { ...line, netAmount: "101.0000" } : line,
        ),
      }),
    ).not.toBe(first);
  });

  it("the counter is covered — the digest changes with the chain position", () => {
    const first = jofotaraDraftHash(SAMPLE_SOURCE);
    expect(jofotaraDraftHash({ ...SAMPLE_SOURCE, counter: 8 })).not.toBe(first);
    expect(jofotaraDraftHash({ ...SAMPLE_SOURCE, previousInvoiceHash: "eA==" })).not.toBe(first);
  });
});

describe("PHASE-063 W-240 — (5) the validation floors (typed, never a guessed draft)", () => {
  it("every malformed shape refuses typed", () => {
    expect(() => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, invoiceNo: "" })).toThrow(
      JofotaraDraftInvalidError,
    );
    expect(() => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, issueDate: "2026-13-01" })).toThrow(
      JofotaraDraftInvalidError,
    );
    expect(() => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, issueDate: "2026-02-30" })).toThrow(
      JofotaraDraftInvalidError,
    );
    expect(
      () => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, issueInstant: "2026-12-15 09:30:00" }),
    ).toThrow(JofotaraDraftInvalidError);
    expect(
      () => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, issueInstant: "2026-12-15T99:99:99Z" }),
    ).toThrow(JofotaraDraftInvalidError);
    expect(() => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, currencyCode: "jod" })).toThrow(
      JofotaraDraftInvalidError,
    );
    expect(() => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, sellerName: "" })).toThrow(
      JofotaraDraftInvalidError,
    );
    expect(() => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, sellerTaxNumber: "" })).toThrow(
      JofotaraDraftInvalidError,
    );
    expect(() => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, lines: [] })).toThrow(
      JofotaraDraftInvalidError,
    );
    expect(
      () =>
        jofotaraDraftSourceFloor({
          ...SAMPLE_SOURCE,
          lines: SAMPLE_SOURCE.lines.map((line, index) =>
            index === 0 ? { ...line, qty: "-1.0000" } : line,
          ),
        }),
    ).toThrow(JofotaraDraftInvalidError);
    expect(
      () => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, totalNet: "1.2e5" }),
    ).toThrow(JofotaraDraftInvalidError);
    expect(
      () => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, totalTax: "17.60001" }),
    ).toThrow(JofotaraDraftInvalidError);
    expect(() => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, counter: -1 })).toThrow(
      JofotaraDraftInvalidError,
    );
    expect(() => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, counter: 1.5 })).toThrow(
      JofotaraDraftInvalidError,
    );
    expect(
      () => jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, previousInvoiceHash: "" }),
    ).toThrow(JofotaraDraftInvalidError);
  });

  it("the typed error's own voice (the code + the field naming)", () => {
    try {
      jofotaraDraftSourceFloor({ ...SAMPLE_SOURCE, currencyCode: "jod" });
      expect.unreachable("the floor must throw");
    } catch (error) {
      expect(error).toBeInstanceOf(JofotaraDraftInvalidError);
      const typed = error as JofotaraDraftInvalidError;
      expect(typed.code).toBe("JOFOTARA_DRAFT_INVALID");
      expect(typed.message).toContain("currencyCode");
      expect(typed.details).toEqual({ reason: expect.stringContaining("currencyCode") });
    }
  });
});

describe("PHASE-063 W-240 — (6) THE NO-NETWORK LAW (the GATE law's own teeth)", () => {
  const STUB_FILES = [
    "domain/jofotara.ts",
    "application/jofotara-service.ts",
    "presentation/jofotara.controller.ts",
  ] as const;

  /** The stub's source, read from the family's module folder. */
  function stubSource(relative: (typeof STUB_FILES)[number]): string {
    return readFileSync(join(__dirname, "..", relative), "utf8");
  }

  it("ZERO network clients anywhere in the stub (no fetch/http/axios/undici — never a live call)", () => {
    for (const file of STUB_FILES) {
      const source = stubSource(file);
      // No network-module import specifier anywhere in the stub (the
      // specifier itself must be the network module — the family's
      // own infra imports never match).
      expect(source, file).not.toMatch(
        /(["'])(node:)?(https?|http2|net|tls|dgram|undici|axios|got|node-fetch|ws|socket\.io)\1/,
      );
      // No network client invocation.
      expect(source, file).not.toMatch(/\bfetch\s*\(/);
      expect(source, file).not.toMatch(/\baxios\b|\bXMLHttpRequest\b|\bWebSocket\b/);
      expect(source, file).not.toMatch(/\bnew\s+URL\b|\bURLSearchParams\b/);
      // No endpoint address anywhere: the official endpoint is the
      // owner's on-site configuration, never a repo literal.
      expect(source, file).not.toMatch(/https?:\/\/|wss?:\/\//);
    }
  });

  it("ZERO persistence (no tables, nothing imported from any store or db seam)", () => {
    for (const file of STUB_FILES) {
      const source = stubSource(file);
      expect(source, file).not.toMatch(/from\s+"[^"]*(store|db)[^"]*"/);
      expect(source, file).not.toMatch(/infra\/db|drizzle-orm|INSERT\s+INTO|\.insert\(/);
    }
  });
});

describe("PHASE-063 W-240 — (7) the registry rows", () => {
  it("ROUTE_PERMISSIONS carries the three jofotara rows — the family flag + the country-pack family's single key", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) =>
      rule.path.startsWith("/api/v1/localization/jofotara/"),
    );
    // PHASE-063 (W-240): 1,766 → 1,769 — the draft build (the
    // generation side) + the gate read (the stub's own status) + the
    // clearance attempt (the fail-closed typed refusal). ALL THREE
    // ride localization.country-packs.manage (the country-pack
    // family's single 0231-seeded key — consumed, never re-registered).
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((rule) => rule.permission))).toEqual(
      new Set([JOFOTARA_COUNTRY_PACKS_MANAGE_KEY]),
    );
    expect(rows.map((rule) => `${rule.method} ${rule.path}`)).toEqual([
      "POST /api/v1/localization/jofotara/drafts",
      "GET /api/v1/localization/jofotara/gate",
      "POST /api/v1/localization/jofotara/clearance",
    ]);
    expect(JOFOTARA_COUNTRY_PACKS_MANAGE_KEY).toBe("localization.country-packs.manage");
    expect(JOFOTARA_FEATURE_FLAG).toBe("localization.jofotara");
    // The wave's own count re-proved: 1,766 + this wave's 3.
    // PHASE-064 (W-250, dated 2026-12-16): the pin re-anchored 1,769 →
    // 1,774 — the AI settings/audit family's FIVE rows landed at W-250
    // WITHOUT re-anchoring this standing-count pin (the pin-site sweep
    // miss, caught + repaired at the W-252 window whose own gates law
    // re-runs the touched-family suites; the W-189/W-134 pin-site law).
    // PHASE-064 (W-252, dated 2026-12-16): the pin re-anchored 1,774 →
    // 1,775 — the copilot chat row (POST /api/v1/ai/copilot/ask).
    // PHASE-064 (W-253, dated 2026-12-17): the pin re-anchored 1,775 →
    // 1,781 — the OCR family's SIX rows (the upload path + the queue +
    // the drawer read + the confirm/discard/reject review acts).
    // PHASE-064 (W-256, dated 2026-12-18): the pin re-anchored 1,781 →
    // 1,784 — the GL classification suggester's THREE rows (the
    // classification proposal + the family's SHARED :id/resolve review
    // endpoint + the board's queue read).
    // PHASE-064 (W-257, dated 2026-12-18): the pin re-anchored 1,784 →
    // 1,786 — the bank-match fuzzy suggestions' TWO rows (the rec
    // screen's ephemeral read + the accept through the EXISTING
    // manualMatch).
    // PHASE-064 (W-258, dated 2026-12-18): the pin re-anchored 1,786 →
    // 1,787 — the smart reorder recommendations' generate row (the
    // 063 season profiles layered on the 043 engine; the queue read +
    // the review ride the W-256 SHARED endpoints).
    // PHASE-064 (W-259, dated 2026-12-18): the pin re-anchored 1,787 →
    // 1,788 — the cash-flow prediction's read row (the treasury
    // forecasts adjacency's advisory panel; the forecasts surface's
    // own key).
    // PHASE-064 (W-260, dated 2026-12-18): the pin re-anchored 1,788 →
    // 1,789 — the anomaly detection run row (the four-axis outlier
    // scoring feeding the 058 fraud queue; the fraud surface's own
    // key).
    // PHASE-064 (W-261, dated 2026-12-18): the pin re-anchored 1,789 →
    // 1,791 — the two narration routes (the Arabic report narration
    // over a completed run's own envelope [the reports workspace's own
    // key] + the PP-16 journal-entry narrative from the source
    // documents [the journal detail's own key]; a narration IS a model
    // call — the pre-call gate applies, D-08).
    // PHASE-064 (W-262, dated 2026-12-18): the pin re-anchored 1,791 →
    // 1,792 — the voice transcribe route (the Arabic speech-to-text
    // suggestion into the quick payment form — the transcript fills
    // the field, the user confirms; the quick form's own key).
    // PHASE-065 (W-272, dated 2026-12-17): the pin re-anchored 1,792 →
    // 1,802 — the growth waves' +10 landed without re-anchoring this
    // standing-count pin (the W-269 referral read +1 · the W-270 partner
    // console +7 · this wave's telemetry settings pair +2 — the
    // pin-site sweep miss, the W-252 window's own class, caught +
    // repaired in the SAME increment that would have tripped it:
    // ROUTE_PERMISSIONS is this wave's touched file).
    // PHASE-065 (W-273, dated 2026-12-18): the pin re-anchored 1,802 →
    // 1,804 — this wave's customer-health console pair (the run-now act
    // + the board read, both on the 0239-seeded growth.analytics.view
    // key) — re-anchored in the SAME increment that adds the rows (the
    // W-272 discipline, now standing).
    // PHASE-065 (W-274, dated 2026-12-18): the pin re-anchored 1,804 →
    // 1,806 — this wave's revenue console pair (the MRR/ARR overview
    // board + the churn/cohorts board, both driving the reporting
    // engine in the operator's session on growth.analytics.view) —
    // re-anchored in the SAME increment that adds the rows (the
    // standing discipline).
    // PHASE-065 (W-275, dated 2026-12-18): the pin re-anchored 1,806 →
    // 1,808 — this wave's adoption console pair (the feature-adoption
    // board on the 0244 usage_events fold + the customer-health board
    // on the W-273 advisory register's own read, both driving the
    // reporting engine in the operator's session on the same
    // growth.analytics.view key) — re-anchored in the SAME increment
    // that adds the rows (the standing discipline).
    // PHASE-065 (W-276, dated 2026-12-18): the pin re-anchored 1,808 →
    // 1,812 — this wave's announcement campaigns console family (the
    // board + the authoring act + the update/transition act + the
    // manual delivery act, all four on the 0239-seeded
    // growth.campaigns.manage key under @PlatformScope) — re-anchored
    // in the SAME increment that adds the rows (the standing
    // discipline).
    // PHASE-065 (W-278, dated 2026-12-18): the pin re-anchored 1,812 →
    // 1,815 — the trust changelog authoring console's family (the board
    // + the create act + the publish/unpublish transition act, all
    // three on the 0239-seeded platform.trust.manage key under
    // @PlatformScope — D-18's bind) — re-anchored in the SAME increment
    // that adds the rows (the standing discipline).
    // PHASE-065 (W-279, dated 2026-12-18): the pin re-anchored 1,815 →
    // 1,817 — the feedback moderation console's family (the queue + the
    // status-ladder transition act, both on the 0239-seeded
    // growth.feedback.moderate key under @PlatformScope — D-19's bind)
    // — re-anchored in the SAME increment that adds the rows.
    // PHASE-065 (W-280, dated 2026-12-18): the pin re-anchored 1,817 →
  // 1,820 — the self-serve conversion wave's rows (the change-plan
  // preview read on tenancy.subscription.manage + the sandbox→paid
  // conversion wizard's pair on platform.sandboxes — D-20's bind) —
  // re-anchored in the SAME increment that adds the rows (the standing
  // discipline).
  // PHASE-065 (W-281, dated 2026-12-18): the pin re-anchored 1,820 →
  // 1,822 — the referrals console's family (the W-269 engine's own
  // deferred console wave closing on the 0239-seeded
  // growth.referrals.manage key: the cross-tenant register read +
  // the generate act — the ~+30 service-wave band closes at 1,822) —
  // re-anchored in the SAME increment that adds the rows (the
  // standing discipline).
  // PHASE-066 (W-287 — T-02, dated 2026-12-18): the pin re-anchored
  // 1,822 → 1,828 — the IFRS family's FIRST route family (the IAS 24
  // related-party register's five acts on ifrs.related-parties.manage
  // [the authoring + the board + the DRAFT metadata edit + the SoD
  // approval + the retire terminal] + the RP transaction/balance
  // disclosure derivation read on ifrs.disclosures.read — the 0253-
  // seeded keys' first route consumers, keys-seed-first) — re-anchored
  // in the SAME increment that adds the rows (the standing discipline).
  // PHASE-066 (W-288 — T-03, dated 2026-12-18): the pin re-anchored
  // 1,828 → 1,836 — the IFRS family's SECOND route family (the IAS 20
  // government-grants register's seven acts on ifrs.grants.manage
  // [the authoring + the board + the DRAFT metadata edit + BOTH
  // recognition methods' recognize act + the D-06 manual-fallback
  // release step + the BR-111 forfeiture flip + the DRAFT retire
  // terminal] + the release-schedule view on ifrs.disclosures.read —
  // the 0253-seeded ifrs.grants.manage key's first route consumers,
  // keys-seed-first) — re-anchored in the SAME increment that adds the
  // rows (the standing discipline).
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
