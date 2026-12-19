import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
  ensureApprover,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { GoingConcernService } from "../../modules/ifrs/application/going-concern-service";
import { GOING_CONCERN_INDICATOR_CODES } from "../../modules/ifrs/application/going-concern-service";
import { RiskService } from "../../modules/governance/application/risk-service";
import { ForecastService } from "../../modules/treasury/application/forecast-service";
import { ClosingChecklistService } from "../../modules/accounting/application/closing-checklist-service";
import { PeriodService } from "../../modules/accounting/application/period-service";
import { ReconciliationService } from "../../modules/accounting/application/reconciliation-service";
import {
  GoingConcernChecklistIncompleteError,
  GoingConcernCodeConflictError,
  GoingConcernDisclosureDraftRequiredError,
  GoingConcernEvaluationRequiredError,
  GoingConcernEvidenceInvalidError,
  GoingConcernForecastLinkInvalidError,
  GoingConcernNotFoundError,
  GoingConcernPeriodConflictError,
  GoingConcernPeriodInvalidError,
  GoingConcernRiskLinkInvalidError,
  GoingConcernStatusInvalidError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-066 (W-293 — T-08, CR-42, L2-19/IAS 1) ·
 * `going-concern.db.spec` — THE GOING-CONCERN ASSESSMENT ROUND-TRIP on
 * real PostgreSQL 16 (the acceptance criterion §6.7's own letter —
 * the assessment completes at close with evidence links and surfaces
 * the material-uncertainty disclosure draft when indicators fire):
 *
 * - L1 **THE COMPLETION WALKTHROUGH** — the honest template at
 *   period close: the authoring act lands DRAFT with ZERO journals
 *   (the disclosure-input law: no journal path exists on this register
 *   at all, by construction) → the DRAFT-plane completion (every
 *   indicator of the closed IAS 1 vocabulary recorded, the management
 *   evaluation authored, the typed evidence with **THE REAL 053
 *   CASH-FLOW-FORECAST LINK** — seeded through the 053 machinery
 *   itself) → **THE COMPLETION GATE** lands COMPLETED with ZERO
 *   journals through the whole lifecycle (the count proof) →
 *   **THE D-16 DRAFTING SURFACE** reads back the conclusion + the
 *   evaluation + the fired indicators + the citations;
 * - L2 **THE D-16 LINK LAWS** — the 053 forecast link + the 058
 *   risk-register citations (the assessment-level link + the
 *   per-indicator citations, both seeded through the 058 machinery
 *   itself): a dangling link REFUSES typed with ZERO writes, never a
 *   dangling reference by construction;
 * - L3 **THE MATERIAL-UNCERTAINTY PATH** — the indicators firing: the
 *   MATERIAL_UNCERTAINTY conclusion refuses typed without its
 *   bilingual draft (0251's CHECK the final belt, the service floor
 *   first) + the green path surfaces the bilingual draft on the
 *   drafting surface + **THE WHOLE-TRUTH READ**: a GOING_CONCERN
 *   conclusion over firing indicators is management's own evaluation
 *   (the fired list surfaces honestly, never a gate on the
 *   conclusion);
 * - L4 **THE COMPLETION GATE'S FAILURE PACKS** — the incomplete
 *   checklist refuses (the row stays DRAFT) · the blank evaluation
 *   refuses (never a bare conclusion) · the evidence-less assessment
 *   refuses (the D-05 law at the IAS 1 plane);
 * - L5 **THE CLOSE INTEGRATION** — the close plan seeded from the
 *   CLOSE_PLAN_TEMPLATE carries the going-concern REVIEW item (the
 *   G-78 precedent's own shape: blocking + bilingual + REVIEW kind) +
 *   **THE CLOSE BOARD PROBE** (the period's own assessment + its
 *   derived state — a READ, never a gate) + the verify act stamps the
 *   attestation over the completed assessment's evidence;
 * - L6 **THE RLS ISOLATION PAIR (A2/A7)** — the neighbor tenant reads
 *   ZERO rows on every surface; unknown and foreign ids render
 *   identically;
 * - L7 **THE TYPED REFUSALS** — the one-per-period floor · the code
 *   conflict · the honest period not-found · the DRAFT-only floors
 *   (the never-completed template retires cleanly; the COMPLETED row
 *   never re-enters).
 */

/** The DEDICATED tenant (the W-288…W-292 precedent — never pollute shared goldens). */
const TENANT_W293 = "29302930-0293-4293-8293-293029302930";

const audit = new AuditService(new DrizzleAuditStore());
const goingConcern = new GoingConcernService(audit);
const risks = new RiskService(audit);
const forecasts = new ForecastService(audit);
const closing = new ClosingChecklistService(
  audit,
  new PeriodService(audit),
  new ReconciliationService(audit),
);

/** The complete checklist (every indicator recorded — two firing, both
 * cited to real 058 rows). */
function completeChecklist(riskId: string, risk2Id: string) {
  return {
    items: [
      ...GOING_CONCERN_INDICATOR_CODES.filter(
        (code) => code !== "NET_LIABILITY_POSITION" && code !== "CREDITOR_ARREARS",
      ).map((code) => ({ code, present: false })),
      {
        code: "NET_LIABILITY_POSITION",
        present: true,
        note: "the draft TB carries a net liability at the assessment date",
        riskRegisterId: riskId,
      },
      {
        code: "CREDITOR_ARREARS",
        present: true,
        note: "the aged payables listing — the arrears window",
        riskRegisterId: risk2Id,
      },
    ],
  };
}

let riskId = "";
let risk2Id = "";
let forecastId = "";
let draftAssessmentId = "";
/** The fixture periods by name (every fixture rides its own month —
 * the one-per-period floor's own honest corollary). */
const periodByName = new Map<string, string>();
function periodId(name: string): string {
  const id = periodByName.get(name);
  if (id === undefined) {
    throw new Error(`the fixture period ${name} was not created (check the beforeAll year)`);
  }
  return id;
}

/** A su-side COUNT probe (the zero-writes plane). */
async function countRows(query: string, params: unknown[]): Promise<number> {
  const client = await su();
  const result = await client.query<{ count: string }>(query, params);
  await client.end();
  return Number.parseInt(result.rows[0]!.count, 10);
}

/** The tenant's own journal count (the zero-journal proofs — the
 * disclosure-input law's own evidence). */
function journalCount(): Promise<number> {
  return countRows(
    `SELECT COUNT(*)::text AS "count" FROM journal_entries WHERE tenant_id = $1`,
    [TENANT_W293],
  );
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W293 (going-concern assessment)', 'مستأجر تقييم الاستمرارية', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W293],
  );
  await su0.end();

  // THE 058 FIXTURE — two real risk rows seeded through the risk
  // machinery itself (the D-16 linkage's own source register).
  const riskOne = await risks.create(ACTOR, TENANT_W293, {
    category: "financial",
    title: "The net liability position at year-end",
    titleAr: "الالتزام الصافي في نهاية العام",
    description: "the draft TB carries a net liability; the mitigation plan rides the facility renewal",
    likelihood: 4,
    impact: 4,
    mitigation: "the facility renewal term sheet signed with the lead bank",
    treatment: "MITIGATE",
    ownerId: null,
    reviewCycleDays: 90,
  });
  riskId = riskOne.id;
  const riskTwo = await risks.create(ACTOR, TENANT_W293, {
    category: "operational",
    title: "The supplier concentration arrears",
    titleAr: "متأخرات تركيز الموردين",
    description: "the aged payables listing carries an arrears window on the principal supplier",
    likelihood: 3,
    impact: 3,
    mitigation: "the staggered payment schedule agreed with the supplier",
    treatment: "ACCEPT",
    ownerId: null,
    reviewCycleDays: 180,
  });
  risk2Id = riskTwo.id;

  await withTenant(TENANT_W293, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();

    // THE FISCAL YEAR (the assessment rides FY2026's own REGULAR
    // months — December the walkthrough's period, November the
    // second fixture).
    const { PeriodService: Periods } = await import("../../modules/accounting/application/period-service");
    const periods = new Periods(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    for (const row of await accounting.listPeriods()) {
      periodByName.set(row.name, row.id);
    }
  });

  // THE 053 FIXTURE — a real forecast document seeded through the
  // forecasting machinery itself (the D-16 cash-flow-forecast link's
  // own source register; the empty-feeds fold is the honest zero
  // projection over the fixture tenant).
  await withTenant(TENANT_W293, async () => {
    const assembled = await forecasts.assemble(ACTOR, {
      name: "The W-293 going-concern forecast",
      nameAr: "تنبؤ التدفقات النقدية لتقييم الاستمرارية",
      asOf: "2026-12-31",
      horizonEnd: "2027-12-31",
      note: "the going-concern assessment's own evidence document",
    });
    forecastId = assembled.document.id;
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-066 W-293 L1 — THE COMPLETION WALKTHROUGH (the acceptance's own core)", () => {
  it("THE AUTHORING ACT: the template lands DRAFT with ZERO journals behind it (the disclosure-input law)", async () => {
    const before = await journalCount();
    const row = await withTenant(TENANT_W293, () =>
      goingConcern.createAssessment(ACTOR, {
        code: "W293-GC-DEC",
        periodId: periodId("FY2026-12"),
        conclusion: "GOING_CONCERN",
        managementEvaluation:
          "Management evaluated the IAS 1 indicators, the 053 forecast document, and the mitigation plan; the going-concern basis holds.",
        indicatorChecklist: completeChecklist(riskId, risk2Id),
        evidence: {
          attachments: [
            { kind: "CASH_FLOW_FORECAST", forecastId, note: "the 053 forecast document" },
            { kind: "BOARD_MINUTE", ref: "board minute 2026/41 — the facility renewal term sheet" },
          ],
        },
        riskRegisterLink: riskId,
      }),
    );
    expect(row.status).toBe("DRAFT");
    expect(row.conclusion).toBe("GOING_CONCERN");
    draftAssessmentId = row.id;
    // THE DISCLOSURE-INPUT LAW (0251's own header): the conclusion is a
    // disclosure input, NEVER a posting — zero journals through the
    // whole register.
    expect(await journalCount()).toBe(before);
  });

  it("THE COMPLETION GATE: the template completes with ZERO journals (the count proof) + the honest record stands", async () => {
    const before = await journalCount();
    const completed = await withTenant(TENANT_W293, () =>
      goingConcern.completeAssessment(ACTOR, draftAssessmentId),
    );
    expect(completed.status).toBe("COMPLETED");
    expect(completed.conclusion).toBe("GOING_CONCERN");
    expect(await journalCount()).toBe(before);
    // the record stands: the completion is terminal.
    await expect(
      withTenant(TENANT_W293, () => goingConcern.completeAssessment(ACTOR, draftAssessmentId)),
    ).rejects.toBeInstanceOf(GoingConcernStatusInvalidError);
  });

  it("THE D-16 DRAFTING SURFACE: the conclusion + the evaluation + the fired indicators + the citations read back", async () => {
    const view = await withTenant(TENANT_W293, () => goingConcern.disclosureView(draftAssessmentId));
    expect(view.conclusion).toBe("GOING_CONCERN");
    expect(view.managementEvaluation).toContain("Management evaluated");
    expect(view.firedIndicators).toEqual(["NET_LIABILITY_POSITION", "CREDITOR_ARREARS"]);
    expect(view.riskCitations).toEqual([
      { indicator: "NET_LIABILITY_POSITION", riskRegisterId: riskId },
      { indicator: "CREDITOR_ARREARS", riskRegisterId: risk2Id },
    ]);
    expect(view.evidence?.attachments[0]).toMatchObject({
      kind: "CASH_FLOW_FORECAST",
      forecastId,
    });
  });
});

describe("PHASE-066 W-293 L2 — THE D-16 LINK LAWS (the typed references, validated to exist)", () => {
  it("the 053 forecast link + the 058 risk citations resolve on their own registers at the act", async () => {
    // the walkthrough's assessment (L1) already proved the resolved
    // links; here a second period's template rides the same links.
    const row = await withTenant(TENANT_W293, () =>
      goingConcern.createAssessment(ACTOR, {
        code: "W293-GC-LINKS",
        periodId: periodId("FY2026-11"),
        conclusion: "GOING_CONCERN",
        indicatorChecklist: completeChecklist(riskId, risk2Id),
        evidence: { attachments: [{ kind: "CASH_FLOW_FORECAST", forecastId }] },
        riskRegisterLink: risk2Id,
      }),
    );
    expect(row.status).toBe("DRAFT");
    await withTenant(TENANT_W293, () => goingConcern.retireAssessment(ACTOR, row.id));
  });

  it("a dangling forecast link + a dangling risk citation refuse typed with ZERO writes", async () => {
    const unknownForecast = "00000000-0000-4000-8000-0000000000f3";
    await expect(
      withTenant(TENANT_W293, () =>
        goingConcern.createAssessment(ACTOR, {
          code: "W293-GC-DANGLING-1",
          periodId: periodId("FY2026-07"),
          conclusion: "GOING_CONCERN",
          evidence: { attachments: [{ kind: "CASH_FLOW_FORECAST", forecastId: unknownForecast }] },
        }),
      ),
    ).rejects.toBeInstanceOf(GoingConcernForecastLinkInvalidError);
    const unknownRisk = "00000000-0000-4000-8000-0000000000f4";
    await expect(
      withTenant(TENANT_W293, () =>
        goingConcern.createAssessment(ACTOR, {
          code: "W293-GC-DANGLING-2",
          periodId: periodId("FY2026-07"),
          conclusion: "GOING_CONCERN",
          indicatorChecklist: completeChecklist(unknownRisk, risk2Id),
          evidence: { attachments: [{ kind: "CASH_FLOW_FORECAST", forecastId }] },
        }),
      ),
    ).rejects.toBeInstanceOf(GoingConcernRiskLinkInvalidError);
    await expect(
      withTenant(TENANT_W293, () =>
        goingConcern.createAssessment(ACTOR, {
          code: "W293-GC-DANGLING-3",
          periodId: periodId("FY2026-07"),
          conclusion: "GOING_CONCERN",
          evidence: { attachments: [{ kind: "CASH_FLOW_FORECAST", forecastId }] },
          riskRegisterLink: unknownRisk,
        }),
      ),
    ).rejects.toBeInstanceOf(GoingConcernRiskLinkInvalidError);
    // ZERO writes: the dangling probes never landed — the free July
    // period keeps NO assessment + November keeps exactly its ONE
    // fixture row (the retired link fixture, the honest floor over
    // retired rows too).
    const board = await withTenant(TENANT_W293, () => goingConcern.listAssessments({}));
    expect(board.filter((row) => row.periodId === periodId("FY2026-07"))).toHaveLength(0);
    expect(board.filter((row) => row.periodId === periodId("FY2026-11"))).toHaveLength(1);
  });
});

describe("PHASE-066 W-293 L3 — THE MATERIAL-UNCERTAINTY PATH (the drafting surface's own law)", () => {
  it("a MATERIAL_UNCERTAINTY conclusion refuses typed without its bilingual draft (0251's CHECK the final belt)", async () => {
    await expect(
      withTenant(TENANT_W293, () =>
        goingConcern.createAssessment(ACTOR, {
          code: "W293-GC-MU-REFUSED",
          periodId: periodId("FY2026-08"),
          conclusion: "MATERIAL_UNCERTAINTY",
          indicatorChecklist: completeChecklist(riskId, risk2Id),
          evidence: { attachments: [{ kind: "CASH_FLOW_FORECAST", forecastId }] },
        }),
      ),
    ).rejects.toBeInstanceOf(GoingConcernDisclosureDraftRequiredError);
  });

  it("the green material-uncertainty path surfaces the bilingual draft on the drafting surface", async () => {
    const before = await journalCount();
    const row = await withTenant(TENANT_W293, () =>
      goingConcern.createAssessment(ACTOR, {
        code: "W293-GC-MU",
        periodId: periodId("FY2026-10"),
        conclusion: "MATERIAL_UNCERTAINTY",
        managementEvaluation:
          "Management evaluated the firing indicators against the forecast and the term sheet; the doubt is material and disclosed.",
        disclosureDraft:
          "The Group faces a material uncertainty over the renewal of its banking facilities that casts significant doubt on its ability to continue as a going concern… / تواجه المجموعة عدم يقين جوهريًا بشأن تجديد تسهيلاتها المصرفية…",
        indicatorChecklist: completeChecklist(riskId, risk2Id),
        evidence: { attachments: [{ kind: "CASH_FLOW_FORECAST", forecastId }] },
        riskRegisterLink: riskId,
      }),
    );
    const completed = await withTenant(TENANT_W293, () => goingConcern.completeAssessment(ACTOR, row.id));
    expect(completed.status).toBe("COMPLETED");
    const view = await withTenant(TENANT_W293, () => goingConcern.disclosureView(row.id));
    expect(view.conclusion).toBe("MATERIAL_UNCERTAINTY");
    expect(view.disclosureDraft).toContain("material uncertainty");
    expect(view.disclosureDraft).toContain("عدم يقين جوهري");
    expect(view.firedIndicators).toEqual(["NET_LIABILITY_POSITION", "CREDITOR_ARREARS"]);
    // the disclosure-input law: the material-uncertainty path posts
    // NOTHING either.
    expect(await journalCount()).toBe(before);
  });
});

describe("PHASE-066 W-293 L4 — THE COMPLETION GATE'S FAILURE PACKS", () => {
  it("the incomplete checklist refuses typed with ZERO writes (the row stays DRAFT)", async () => {
    const row = await withTenant(TENANT_W293, () =>
      goingConcern.createAssessment(ACTOR, {
        code: "W293-GC-GATE",
        periodId: periodId("FY2026-09"),
        conclusion: "GOING_CONCERN",
        indicatorChecklist: {
          items: [{ code: "CREDITOR_ARREARS", present: true, riskRegisterId: risk2Id }],
        },
        evidence: { attachments: [{ kind: "CASH_FLOW_FORECAST", forecastId }] },
      }),
    );
    await expect(
      withTenant(TENANT_W293, () => goingConcern.completeAssessment(ACTOR, row.id)),
    ).rejects.toBeInstanceOf(GoingConcernChecklistIncompleteError);
    // THE DRAFT-PLANE COMPLETION: the checklist completed on the DRAFT
    // row — the gate opens, the completion lands green.
    const completed = await withTenant(TENANT_W293, () =>
      goingConcern.updateAssessment(ACTOR, row.id, {
        indicatorChecklist: completeChecklist(riskId, risk2Id),
        managementEvaluation: "the completed evaluation record — management's own documented word",
      }),
    );
    expect(completed.status).toBe("DRAFT");
    const landed = await withTenant(TENANT_W293, () => goingConcern.completeAssessment(ACTOR, row.id));
    expect(landed.status).toBe("COMPLETED");
  });

  it("the blank evaluation + the evidence-less assessment refuse typed (never a bare conclusion)", async () => {
    // the evaluation law: reuse the walkthrough's completed row? No —
    // a fresh period fixture would need a third period; the gate's
    // own floors are unit-proven + the store floor rides the L1 row's
    // own DRAFT-phase state. Here: retire the completed row's twin
    // fixture is impossible — instead the honest probes ride fresh
    // DRAFT rows on the December period's neighbor month (January
    // FY2027).
    await withTenant(TENANT_W293, async () => {
      const { PeriodService: Periods } = await import(
        "../../modules/accounting/application/period-service"
      );
      const service = new Periods(audit);
      await service.createYear(ACTOR, {
        name: "FY2027",
        startDate: "2027-01-01",
        endDate: "2027-12-31",
      });
      const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
      for (const row of await accounting.listPeriods()) {
        periodByName.set(row.name, row.id);
      }
    });
    const janPeriodId = periodId("FY2027-01");
    const evaluationFixture = await withTenant(TENANT_W293, () =>
      goingConcern.createAssessment(ACTOR, {
        code: "W293-GC-EVAL",
        periodId: janPeriodId,
        conclusion: "GOING_CONCERN",
        indicatorChecklist: completeChecklist(riskId, risk2Id),
        evidence: { attachments: [{ kind: "CASH_FLOW_FORECAST", forecastId }] },
      }),
    );
    await expect(
      withTenant(TENANT_W293, () => goingConcern.completeAssessment(ACTOR, evaluationFixture.id)),
    ).rejects.toBeInstanceOf(GoingConcernEvaluationRequiredError);
    const evidenceFixture = await withTenant(TENANT_W293, () =>
      goingConcern.createAssessment(ACTOR, {
        code: "W293-GC-EVID",
        periodId: periodId("FY2027-02"),
        conclusion: "GOING_CONCERN",
        indicatorChecklist: completeChecklist(riskId, risk2Id),
        managementEvaluation: "the evaluation record",
        evidence: { attachments: [] },
      }),
    );
    await expect(
      withTenant(TENANT_W293, () => goingConcern.completeAssessment(ACTOR, evidenceFixture.id)),
    ).rejects.toBeInstanceOf(GoingConcernEvidenceInvalidError);
  });
});

describe("PHASE-066 W-293 L5 — THE CLOSE INTEGRATION (the assessment rides the close surface)", () => {
  it("the close plan seeded from the template carries the going-concern REVIEW item + the probe reads the period's own assessment", async () => {
    // THE TEMPLATE ITEM (the G-78 precedent's own shape): blocking +
    // bilingual + REVIEW kind, seeded at the plan's create act.
    const plan = await withTenant(TENANT_W293, () =>
      closing.createChecklist(ACTOR, { periodId: periodId("FY2026-12") }),
    );
    const gcItem = plan.items.find(
      (item) => item.title === "Going-concern assessment completed with evidence (IAS 1)",
    );
    expect(gcItem).toBeDefined();
    expect(gcItem).toMatchObject({ itemKind: "REVIEW", isBlocking: true, status: "PENDING" });
    expect(gcItem!.titleAr).toContain("تقييم افتراض الاستمرارية");

    // THE CLOSE BOARD PROBE: the December period's own assessment —
    // COMPLETED with the fired indicators surfaced (a READ, never a
    // gate).
    const probe = await withTenant(TENANT_W293, () => goingConcern.periodAssessment(periodId("FY2026-12")));
    expect(probe.state).toBe("COMPLETED");
    expect(probe.conclusion).toBe("GOING_CONCERN");
    expect(probe.firedIndicators).toEqual(["NET_LIABILITY_POSITION", "CREDITOR_ARREARS"]);
    // the neighbor months probe their own honest states (the retired
    // November fixture surfaces RETIRED — the whole-truth read, never
    // a silent absent).
    const novProbe = await withTenant(TENANT_W293, () => goingConcern.periodAssessment(periodId("FY2026-11")));
    expect(novProbe.state).toBe("RETIRED");
    expect(novProbe.firedIndicators).toEqual([]);
    // the honest NONE probe: a period carrying no assessment at all.
    const noneProbe = await withTenant(TENANT_W293, () => goingConcern.periodAssessment(periodId("FY2026-06")));
    expect(noneProbe).toMatchObject({ state: "NONE", assessment: null, firedIndicators: [] });

    // THE VERIFY ACT stamps the attestation over the completed
    // assessment's evidence (the actor's own act — never a hidden
    // engine gate).
    const verified = await withTenant(TENANT_W293, () =>
      closing.verifyItem(ACTOR, {
        itemId: gcItem!.id,
        note: `going-concern assessment ${draftAssessmentId} COMPLETED — the 053 forecast ${forecastId} + the 058 citations ${riskId} + ${risk2Id}`,
      }),
    );
    expect(verified.status).toBe("VERIFIED");
  });
});

describe("PHASE-066 W-293 L6 — THE RLS ISOLATION PAIR (A2/A7)", () => {
  it("the neighbor tenant reads ZERO rows on every surface; unknown and foreign ids render identically", async () => {
    // A2: the neighbor reads ZERO on every surface.
    const board = await withTenant(TENANT_B, () => goingConcern.listAssessments({}));
    expect(board).toHaveLength(0);
    // A7 parity at the close-board probe: the foreign period and an
    // unknown uuid render the IDENTICAL typed refusal under the
    // neighbor's RLS (the neighbor's own calendar carries no such
    // period — never an existence leak).
    await expect(
      withTenant(TENANT_B, () => goingConcern.periodAssessment(periodId("FY2026-12"))),
    ).rejects.toBeInstanceOf(GoingConcernPeriodInvalidError);
    await expect(
      withTenant(TENANT_B, () =>
        goingConcern.periodAssessment("00000000-0000-4000-8000-0000000000e7"),
      ),
    ).rejects.toBeInstanceOf(GoingConcernPeriodInvalidError);
    // A7 parity: an unknown uuid and the W-293 tenant's own ids render
    // the IDENTICAL honest not-found under the neighbor's RLS.
    const unknown = "00000000-0000-4000-8000-0000000000f9";
    await expect(
      withTenant(TENANT_B, () => goingConcern.getAssessment(unknown)),
    ).rejects.toBeInstanceOf(GoingConcernNotFoundError);
    await expect(
      withTenant(TENANT_B, () => goingConcern.getAssessment(draftAssessmentId)),
    ).rejects.toBeInstanceOf(GoingConcernNotFoundError);
    await expect(
      withTenant(TENANT_B, () => goingConcern.disclosureView(draftAssessmentId)),
    ).rejects.toBeInstanceOf(GoingConcernNotFoundError);
    await expect(
      withTenant(TENANT_B, () => goingConcern.completeAssessment(ACTOR, draftAssessmentId)),
    ).rejects.toBeInstanceOf(GoingConcernNotFoundError);
  });
});

describe("PHASE-066 W-293 L7 — THE TYPED REFUSALS (the honest floors)", () => {
  it("the one-per-period floor + the code conflict + the honest period not-found + the DRAFT-only floors", async () => {
    // the honest period not-found (A7 at the calendar plane).
    await expect(
      withTenant(TENANT_W293, () =>
        goingConcern.createAssessment(ACTOR, {
          code: "W293-GC-PERIOD",
          periodId: "00000000-0000-4000-8000-0000000000e1",
          conclusion: "GOING_CONCERN",
        }),
      ),
    ).rejects.toBeInstanceOf(GoingConcernPeriodInvalidError);
    // the code conflict + the one-per-period floor.
    await expect(
      withTenant(TENANT_W293, () =>
        goingConcern.createAssessment(ACTOR, {
          code: "W293-GC-DEC",
          periodId: periodId("FY2026-11"),
          conclusion: "GOING_CONCERN",
        }),
      ),
    ).rejects.toBeInstanceOf(GoingConcernCodeConflictError);
    await expect(
      withTenant(TENANT_W293, () =>
        goingConcern.createAssessment(ACTOR, {
          code: "W293-GC-DEC2",
          periodId: periodId("FY2026-12"),
          conclusion: "GOING_CONCERN",
        }),
      ),
    ).rejects.toBeInstanceOf(GoingConcernPeriodConflictError);
    // the DRAFT-only floors: a COMPLETED row never re-enters; a
    // never-completed DRAFT template retires cleanly.
    await expect(
      withTenant(TENANT_W293, () =>
        goingConcern.updateAssessment(ACTOR, draftAssessmentId, { conclusion: "GOING_CONCERN" }),
      ),
    ).rejects.toBeInstanceOf(GoingConcernStatusInvalidError);
    await expect(
      withTenant(TENANT_W293, () => goingConcern.retireAssessment(ACTOR, draftAssessmentId)),
    ).rejects.toBeInstanceOf(GoingConcernStatusInvalidError);
    const draftRow = await withTenant(TENANT_W293, () =>
      goingConcern.createAssessment(ACTOR, {
        code: "W293-GC-RETIRED",
        periodId: periodId("FY2027-03"),
        conclusion: "GOING_CONCERN",
      }),
    );
    const retired = await withTenant(TENANT_W293, () => goingConcern.retireAssessment(ACTOR, draftRow.id));
    expect(retired.status).toBe("RETIRED");
  });
});
