import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ANOMALY_CUT,
  detectAnomalies,
  buildAnomalyBaseline,
  scoreAnomalyLine,
  type AnomalyLine,
} from "../domain/anomaly-detection";
import { ANOMALY_RULE_NAME, AnomalyService } from "../application/anomaly-service";

/**
 * PHASE-064 (W-260 — T-12) · `anomaly-detection.spec` — THE ANOMALY
 * DETECTION over the pure kernel + the faked store planes (the unit
 * law: no DB, no Nest container):
 *
 * - (i) THE AMOUNT AXIS: the z-band (|z| ≤ 2 → 0 · |z| ≥ 6 → 1 · the
 *   linear band between); the thin floor (< 5 samples → 0); a
 *   constant population (σ = 0) → 0; a malformed amount → 0.
 * - (ii) THE ACCOUNT + PARTNER AXES: the novelty signals — a partner
 *   (with ≥ 5 history lines) on a brand-new account → 1; an account
 *   (with ≥ 5 history lines) with a brand-new partner → 1; the thin
 *   floors; the null partner never scores the account axis.
 * - (iii) THE TIMING AXIS: the weekday rarity against the tenant's
 *   own distribution; the thin floor (< 20 → 0).
 * - (iv) THE COMBINED + THE CUT: the combined = the MAX single
 *   signal; a line is anomalous at ≥ 0.75; the detection returns the
 *   anomalous lines in the input order.
 * - (v) THE SERVICE over the faked stores: the honest empty (< 10
 *   history lines); the rule find-or-create (by the fixed NAME — the
 *   second run never creates a second rule); the per-account case
 *   opens through the 058 substrate (insertCase) with the dedupe law
 *   (an ACTIVE-state case for the same rule + subject never
 *   duplicates) + the audit row per open; the D-06 proof (no
 *   interaction/cost rows — structural).
 */

vi.mock("../../governance/infrastructure/fraud.store", () => ({
  listRules: vi.fn(),
  insertRule: vi.fn(),
  insertCase: vi.fn(),
  hasActiveCaseFor: vi.fn(),
}));
vi.mock("../../../infra/db/tenant-context", () => ({
  requireTenantContext: vi.fn(() => ({ tenantId: "tenant-1", tx: { execute: vi.fn() } })),
}));
vi.mock("../infrastructure/ai.store", () => ({
  listAnomalyHistory: vi.fn(),
}));

import * as fraudStore from "../../governance/infrastructure/fraud.store";
import * as aiStore from "../infrastructure/ai.store";

const listRulesMock = vi.mocked(fraudStore.listRules);
const insertRuleMock = vi.mocked(fraudStore.insertRule);
const insertCaseMock = vi.mocked(fraudStore.insertCase);
const hasActiveCaseForMock = vi.mocked(fraudStore.hasActiveCaseFor);
const listAnomalyHistoryMock = vi.mocked(aiStore.listAnomalyHistory);

const ACCOUNT_X = "acc-x";
const ACCOUNT_Y = "acc-y";
const ACCOUNT_NEW = "acc-new";
const PARTNER_A = "partner-a";
const PARTNER_B = "partner-b";
const PARTNER_NEW = "partner-new";

/** A normal line on X with partner A. */
function line(
  overrides: Partial<AnomalyLine> = {},
): AnomalyLine {
  return {
    accountId: ACCOUNT_X,
    partnerId: PARTNER_A,
    amount: "100.0000",
    entryDate: "2026-03-02",
    ...overrides,
  };
}

/** The baseline builder over a history list (the pure plane). */
function baselineOf(history: readonly AnomalyLine[]) {
  return buildAnomalyBaseline(history);
}

describe("PHASE-064 W-260 — the four-axis outlier scoring (the pure kernel)", () => {
  it("(i) THE AMOUNT AXIS: the z-band; the thin floor; σ = 0 → 0; malformed → 0", () => {
    // A population of 5 × 100 + one 400-line: mean 142.86, σ ≈ 107 —
    // the 400's z ≈ 2.4 → the band (2.4 − 2)/4 = 0.1.
    const history: AnomalyLine[] = [];
    for (let index = 0; index < 5; index += 1) {
      history.push(line());
    }
    const baseline = baselineOf(history);
    // The baseline line itself: z = |100 − 100|/0 = σ 0 → 0 (constant
    // population).
    expect(scoreAnomalyLine(line(), baseline).axes.amount).toBe(0);
    // A brand-new account (no population) → the thin floor → 0.
    expect(scoreAnomalyLine(line({ accountId: "unknown" }), baseline).axes.amount).toBe(0);
    // A malformed amount → 0 (never a throw).
    expect(scoreAnomalyLine(line({ amount: "not-a-number" }), baseline).axes.amount).toBe(0);

    // A varied population: 5 × 100 (σ = 0 exactly) — add variation: a
    // 6-line population with a real σ.
    const varied: AnomalyLine[] = [
      line({ amount: "100.0000" }),
      line({ amount: "110.0000" }),
      line({ amount: "90.0000" }),
      line({ amount: "105.0000" }),
      line({ amount: "95.0000" }),
    ];
    const variedBaseline = baselineOf(varied);
    // Mean = 100, σ = sqrt((0 + 100 + 100 + 25 + 25)/5) = sqrt(50) ≈ 7.07.
    // |z| for a 200-line ≈ 100/7.07 ≈ 14.1 → ≥ 6 → 1.0.
    expect(scoreAnomalyLine(line({ amount: "200.0000" }), variedBaseline).axes.amount).toBe(1);
    // |z| for a 103-line ≈ 3/7.07 ≈ 0.42 → ≤ 2 → 0.
    expect(scoreAnomalyLine(line({ amount: "103.0000" }), variedBaseline).axes.amount).toBe(0);
    // |z| for a 128-line ≈ 28/7.07 ≈ 3.96 → the band (3.96 − 2)/4 ≈ 0.49.
    expect(scoreAnomalyLine(line({ amount: "128.0000" }), variedBaseline).axes.amount).toBeCloseTo(0.49, 2);
  });

  it("(ii) THE ACCOUNT + PARTNER AXES: the novelty signals + the thin floors", () => {
    // Partner A has 5 history lines on X; partner B has 5 on Y.
    const history: AnomalyLine[] = [
      line({ partnerId: PARTNER_A }),
      line({ partnerId: PARTNER_A }),
      line({ partnerId: PARTNER_A }),
      line({ partnerId: PARTNER_A }),
      line({ partnerId: PARTNER_A }),
      line({ accountId: ACCOUNT_Y, partnerId: PARTNER_B }),
      line({ accountId: ACCOUNT_Y, partnerId: PARTNER_B }),
      line({ accountId: ACCOUNT_Y, partnerId: PARTNER_B }),
      line({ accountId: ACCOUNT_Y, partnerId: PARTNER_B }),
      line({ accountId: ACCOUNT_Y, partnerId: PARTNER_B }),
    ];
    const baseline = baselineOf(history);
    // Partner A (5 lines) on the brand-new account → the account axis 1.
    const newAccount = scoreAnomalyLine(
      line({ accountId: ACCOUNT_NEW, partnerId: PARTNER_A }),
      baseline,
    );
    expect(newAccount.axes.account).toBe(1);
    // The brand-new partner on account X (5 lines) → the partner axis 1.
    const newPartner = scoreAnomalyLine(line({ partnerId: PARTNER_NEW }), baseline);
    expect(newPartner.axes.partner).toBe(1);
    // The familiar pairs → both 0.
    const familiar = scoreAnomalyLine(line(), baseline);
    expect(familiar.axes.account).toBe(0);
    expect(familiar.axes.partner).toBe(0);
    // The thin floors: a partner with 4 lines → the account axis 0.
    const thinHistory: AnomalyLine[] = [
      line({ partnerId: PARTNER_A }),
      line({ partnerId: PARTNER_A }),
      line({ partnerId: PARTNER_A }),
      line({ partnerId: PARTNER_A }),
      line({ accountId: ACCOUNT_Y, partnerId: PARTNER_B }),
      line({ accountId: ACCOUNT_Y, partnerId: PARTNER_B }),
      line({ accountId: ACCOUNT_Y, partnerId: PARTNER_B }),
      line({ accountId: ACCOUNT_Y, partnerId: PARTNER_B }),
      line({ accountId: ACCOUNT_Y, partnerId: PARTNER_B }),
    ];
    const thinBaseline = baselineOf(thinHistory);
    expect(
      scoreAnomalyLine(line({ accountId: ACCOUNT_NEW, partnerId: PARTNER_A }), thinBaseline)
        .axes.account,
    ).toBe(0);
    // A null partner never scores the account axis.
    expect(scoreAnomalyLine(line({ partnerId: null }), baseline).axes.account).toBe(0);
  });

  it("(iii) THE TIMING AXIS: the weekday rarity against the tenant's own distribution; the thin floor", () => {
    // 20 history lines, all Mondays (2026-03-02) — a Tuesday line is
    // fully rare (share 0 → 1.0); a Monday line (share 1 → 0).
    const history: AnomalyLine[] = Array.from({ length: 20 }, () =>
      line({ entryDate: "2026-03-02" }),
    );
    const baseline = baselineOf(history);
    expect(scoreAnomalyLine(line({ entryDate: "2026-03-03" }), baseline).axes.timing).toBe(1);
    expect(scoreAnomalyLine(line({ entryDate: "2026-03-02" }), baseline).axes.timing).toBe(0);
    // The thin floor: 19 lines → 0.
    const thinBaseline = baselineOf(history.slice(1));
    expect(scoreAnomalyLine(line({ entryDate: "2026-03-03" }), thinBaseline).axes.timing).toBe(0);
  });

  it("(iv) THE COMBINED + THE CUT: the combined = the MAX single signal; the anomalies in the input order", () => {
    // A 10-line Monday population + 5-line varied-amount population on
    // the same account (mixed history).
    const history: AnomalyLine[] = [
      line({ entryDate: "2026-03-02", amount: "100.0000" }),
      line({ entryDate: "2026-03-02", amount: "110.0000" }),
      line({ entryDate: "2026-03-02", amount: "90.0000" }),
      line({ entryDate: "2026-03-02", amount: "105.0000" }),
      line({ entryDate: "2026-03-02", amount: "95.0000" }),
      line({ entryDate: "2026-03-09", partnerId: PARTNER_B, amount: "100.0000" }),
      line({ entryDate: "2026-03-09", partnerId: PARTNER_B, amount: "100.0000" }),
      line({ entryDate: "2026-03-09", partnerId: PARTNER_B, amount: "100.0000" }),
      line({ entryDate: "2026-03-09", partnerId: PARTNER_B, amount: "100.0000" }),
      line({ entryDate: "2026-03-09", partnerId: PARTNER_B, amount: "100.0000" }),
    ];
    const baseline = baselineOf(history);
    // The partner-new line: the partner axis 1 (the account has 10
    // lines, none with partner-new) → combined 1.
    const partnerNew = scoreAnomalyLine(line({ partnerId: PARTNER_NEW }), baseline);
    expect(partnerNew.combined).toBe(1);
    // A familiar-ish line: the combined low.
    const familiar = scoreAnomalyLine(line(), baseline);
    expect(familiar.combined).toBeLessThan(ANOMALY_CUT);

    // THE DETECTION: the anomalous lines in the input order.
    const evaluate: AnomalyLine[] = [
      line({ partnerId: PARTNER_NEW }),
      line(),
      line({ partnerId: PARTNER_NEW }),
    ];
    const anomalies = detectAnomalies(history, evaluate);
    expect(anomalies).toHaveLength(2);
    expect(anomalies[0]?.partnerId).toBe(PARTNER_NEW);
    expect(anomalies[1]?.partnerId).toBe(PARTNER_NEW);
    expect(ANOMALY_CUT).toBe(0.75);
  });
});

describe("PHASE-064 W-260 — the anomaly service over the faked stores", () => {
  let service: AnomalyService;
  const auditRecord = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    const audit = { record: auditRecord } as unknown as ConstructorParameters<
      typeof AnomalyService
    >[0];
    service = new AnomalyService(audit);
    insertRuleMock.mockResolvedValue("rule-1");
    hasActiveCaseForMock.mockResolvedValue(false);
    insertCaseMock.mockResolvedValue("case-1");
  });

  it("(v-a) THE HONEST EMPTY: fewer than 10 history lines → nothing scored, no case opened", async () => {
    listRulesMock.mockResolvedValue([]);
    listAnomalyHistoryMock.mockResolvedValue(
      Array.from({ length: 5 }, () => ({ accountId: ACCOUNT_X, partnerId: PARTNER_A, amount: "100.0000", entryDate: "2026-03-02" })),
    );
    const result = await service.run({ actorId: "actor-1" });
    expect(result.evaluated).toBe(0);
    expect(result.anomalies).toBe(0);
    expect(result.casesOpened).toBe(0);
    expect(insertCaseMock).not.toHaveBeenCalled();
    // The rule was still ensured (the FK anchor exists for the record).
    expect(insertRuleMock).toHaveBeenCalledTimes(1);
    expect(insertRuleMock.mock.calls[0]?.[1].name).toBe(ANOMALY_RULE_NAME);
  });

  it("(v-b) THE RUN: the anomalies grouped per account → ONE case per anomalous account (insertCase + the dedupe + the audit row per open)", async () => {
    listRulesMock.mockResolvedValue([]);
    // 30 history lines + the evaluated window (the most recent 25
    // includes the anomalies — the history read returns newest first).
    const rows = Array.from({ length: 30 }, () => ({
      accountId: ACCOUNT_X,
      partnerId: PARTNER_A,
      amount: "100.0000",
      entryDate: "2026-03-02",
    }));
    // The newest lines (evaluated): the two partner-new anomalies +
    // one familiar line.
    rows.unshift(
      { accountId: ACCOUNT_X, partnerId: PARTNER_NEW, amount: "100.0000", entryDate: "2026-04-06" },
      { accountId: ACCOUNT_X, partnerId: PARTNER_A, amount: "100.0000", entryDate: "2026-04-06" },
      { accountId: ACCOUNT_X, partnerId: PARTNER_NEW, amount: "100.0000", entryDate: "2026-04-06" },
    );
    listAnomalyHistoryMock.mockResolvedValue(rows);

    const result = await service.run({ actorId: "actor-1" });
    expect(result.evaluated).toBe(25);
    expect(result.anomalies).toBe(2);
    // ONE case for the account (the grouping).
    expect(result.casesOpened).toBe(1);
    expect(insertCaseMock).toHaveBeenCalledTimes(1);
    const caseInput = insertCaseMock.mock.calls[0]?.[1];
    expect(caseInput?.ruleId).toBe("rule-1");
    expect(caseInput?.subjectType).toBe("ACCOUNT");
    expect(caseInput?.subjectRef).toBe(ACCOUNT_X);
    expect((caseInput?.detail as { source: string }).source).toBe("ai.anomaly");
    expect((caseInput?.detail as { lines: unknown[] }).lines).toHaveLength(2);
    // The audit row per open.
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: "fraud.case.opened" }),
    );
    // The anomalies-by-account evidence envelope.
    expect(result.anomaliesByAccount).toHaveLength(1);
    expect(result.anomaliesByAccount[0]?.accountId).toBe(ACCOUNT_X);
    expect(result.anomaliesByAccount[0]?.lines).toHaveLength(2);
  });

  it("(v-c) THE DEDUPE LAW + THE RULE FIND-OR-CREATE: an ACTIVE-state case for the same rule + subject never duplicates; the second run never creates a second rule", async () => {
    // The rule exists (the first run's find-or-create).
    listRulesMock.mockResolvedValue([
      {
        id: "rule-existing",
        ruleNo: "FR-2026-000001",
        name: ANOMALY_RULE_NAME,
        nameAr: null,
        kind: "DEVIATION",
        target: "GL",
        params: {},
        scheduleCron: "0 */4 * * *",
        severity: "MEDIUM",
        active: true,
        lastFiredAt: null,
        lastEvaluatedAt: null,
        createdAt: "",
        updatedAt: "",
        version: 1,
      },
    ]);
    const rows = Array.from({ length: 30 }, () => ({
      accountId: ACCOUNT_X,
      partnerId: PARTNER_A,
      amount: "100.0000",
      entryDate: "2026-03-02",
    }));
    rows.unshift({
      accountId: ACCOUNT_X,
      partnerId: PARTNER_NEW,
      amount: "100.0000",
      entryDate: "2026-04-06",
    });
    listAnomalyHistoryMock.mockResolvedValue(rows);
    // An ACTIVE case already exists for the rule + subject.
    hasActiveCaseForMock.mockResolvedValue(true);

    const result = await service.run({ actorId: "actor-1" });
    expect(result.anomalies).toBe(1);
    expect(result.casesOpened).toBe(0);
    expect(result.skippedOpen).toBe(1);
    expect(insertCaseMock).not.toHaveBeenCalled();
    // The rule was NOT re-created (the find-by-NAME).
    expect(insertRuleMock).not.toHaveBeenCalled();
    expect(result.ruleId).toBe("rule-existing");
  });
});
