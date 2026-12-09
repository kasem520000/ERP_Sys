import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { FraudService } from "../../modules/governance/application/fraud-service";
import { isRuleDue } from "../../modules/governance/infrastructure/fraud-eval.job";
import {
  FraudCaseNotFoundError,
  FraudCaseTransitionError,
  FraudDispositionRequiredError,
  FraudRuleCronInvalidError,
  FraudRuleNotFoundError,
  FraudRuleParamsInvalidError,
} from "../../modules/governance/domain/fraud-errors";

/**
 * PHASE-058 (W-143 — T-11, dated 2026-12-09) · `fraud.db.spec` — THE
 * DETERMINISTIC FRAUD ENGINE + THE CASE QUEUE (D-15 — the acceptance #6
 * law: the engine fires on seeded heuristics + opens auditable cases;
 * the queue shows the investigation states + the disposition) over real
 * PG16 (the chain 190 applied from zero by the suite's own boot):
 *
 * - THE PARAMS' CLOSED SHAPE: a THRESHOLD rule carries threshold +
 *   windowHours; a DEVIATION rule carries windowHours + zScore — every
 *   other shape refuses typed; the cron floor.
 * - THE GL THRESHOLD EVALUATION: the seeded heuristic (one large
 *   balanced entry among small ones) → the case opened (subject USER —
 *   the poster), the detail carrying the wire-string total, the rule's
 *   stamps (last_evaluated_at + last_fired_at), the audit trail
 *   (`fraud.evaluated` + `fraud.case.opened`).
 * - THE OPEN-CASE DEDUPE: the re-evaluation skips the ACTIVE-state case
 *   for the same rule + subject (the skipped count recorded, never a
 *   silent drop).
 * - THE USER-BEHAVIOR THRESHOLD: the per-actor audit-event counts over
 *   the append-only ledger → the case subject USER.
 * - THE CASE LADDER: the assignment → INVESTIGATING → ESCALATED →
 *   DISPOSED (the disposition floor + closed_at stamped); the illegal
 *   moves refuse typed.
 * - THE SWEEP: the entitlement gate + the active-flag gate (a suspended
 *   rule never evaluates; the cron-parser due evaluation).
 * - The tenant isolation (RLS + the A7 detail).
 *
 * THE 064 FENCE: the engine is DETERMINISTIC ONLY — threshold +
 * deviation-from-pattern reads over the shipped ledgers; no AI here.
 */

const audit = new AuditService(new DrizzleAuditStore());
const fraud = new FraudService(audit);

let su: Client;
let tenantId: string;
let actorId: string;

let glRuleId: string;

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  // A DEDICATED tenant (the W-129 shared-tenant lesson).
  tenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Fraud Engine Tenant', 'مستأجر محرك الاحتيال', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  const run = Date.now().toString(36);
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Fraud Engine Actor', 'x-fraud-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId = generateUuidV7(), `fraud-actor-${run}@fixture.test`],
  );
  // The entitlement (the sweep's own gate — the governance.suite plan
  // grant the 0187 §2 seeds in production; the fixture's own row).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'governance.suite', 'MANUAL')`,
    [generateUuidV7(), tenantId],
  );
  // The accounting calendar (the journal's composite FK needs one real
  // period — the trade fixture's own lean shape) + the account (the
  // fresh tenant's own minimal chart — the workflow fixture's own lean
  // shape).
  await su.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date, status)
     VALUES ($1, $2, 'FY-FC-2027', '2027-01-01', '2027-12-31', 'OPEN')`,
    [generateUuidV7(), tenantId],
  );
  await su.query(
    `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
     SELECT gen_random_uuid(), $1, fy.id, 'FC-2027-06', 'REGULAR', '2027-06-01', '2027-06-30', 'OPEN'
     FROM fiscal_years fy WHERE fy.tenant_id = $1 AND fy.name = 'FY-FC-2027'`,
    [tenantId],
  );
  const account = await su.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES (gen_random_uuid(), $1, '9401', 'Fraud Fixture Account', 'حساب مسبار الاحتيال', 'ASSET', true)
     RETURNING id`,
    [tenantId],
  );
  const accountId = account.rows[0]!.id;
  // THE SEEDED HEURISTIC SUBSTRATE: three small balanced entries (the
  // pattern) + ONE large balanced entry (the threshold/deviation hit —
  // the poster is the subject). Balanced pairs ride the posting
  // engine's own deferred balance trigger (never a replica bypass).
  const smallIds = [generateUuidV7(), generateUuidV7(), generateUuidV7()];
  for (const entryId of smallIds) {
    await su.query(
      `INSERT INTO journal_entries (id, tenant_id, entry_no, entry_date, fiscal_period_id,
         currency_code, source_type, operation, status, posted_at, posted_by, description)
       VALUES ($1, $2, $3, '2027-06-10',
         (SELECT id FROM fiscal_periods WHERE tenant_id = $2 AND status = 'OPEN' LIMIT 1),
         'SAR', 'fraud_fixture', 'post', 'POSTED', now(), $4, 'the pattern fixture')`,
      [entryId, tenantId, `FE-2027-${smallIds.indexOf(entryId) + 1}`, actorId],
    );
    await su.query(
      `INSERT INTO journal_lines (id, tenant_id, journal_entry_id, line_no, account_id, direction, amount, base_amount)
       VALUES
         ($1, $2, $3, 1, $4, 'DEBIT', 100, 100),
         ($5, $2, $3, 2, $4, 'CREDIT', 100, 100)`,
      [generateUuidV7(), tenantId, entryId, accountId, generateUuidV7()],
    );
  }
  const bigId = generateUuidV7();
  await su.query(
    `INSERT INTO journal_entries (id, tenant_id, entry_no, entry_date, fiscal_period_id,
       currency_code, source_type, operation, status, posted_at, posted_by, description)
     VALUES ($1, $2, 'FE-2027-99', '2027-06-12',
       (SELECT id FROM fiscal_periods WHERE tenant_id = $2 AND status = 'OPEN' LIMIT 1),
       'SAR', 'fraud_fixture', 'post', 'POSTED', now(), $3, 'the outlier fixture')`,
    [bigId, tenantId, actorId],
  );
  await su.query(
    `INSERT INTO journal_lines (id, tenant_id, journal_entry_id, line_no, account_id, direction, amount, base_amount)
     VALUES
       ($1, $2, $3, 1, $4, 'DEBIT', 90000, 90000),
       ($5, $2, $3, 2, $4, 'CREDIT', 90000, 90000)`,
    [generateUuidV7(), tenantId, bigId, accountId, generateUuidV7()],
  );
  // The user-behavior substrate: the actor's own audit trail (the
  // seeded activity burst over the append-only ledger).
  for (let i = 0; i < 30; i += 1) {
    await su.query(
      `INSERT INTO audit_events (id, tenant_id, actor_id, action, entity_type, entity_id)
       VALUES ($1, $2, $3, 'fraud.fixture.burst', 'fraud_fixture', $4)`,
      [generateUuidV7(), tenantId, actorId, generateUuidV7()],
    );
  }
});

afterAll(async () => {
  await su.end();
});

describe("the params' closed shape + the cron floor (D-15)", () => {
  it("a THRESHOLD rule carries threshold + windowHours; a DEVIATION rule carries windowHours + zScore; the cron floor", async () => {
    await expect(
      fraud.createRule(actorId, tenantId, {
        name: "bad threshold",
        nameAr: null,
        kind: "THRESHOLD",
        target: "GL",
        params: { windowHours: 24 },
        scheduleCron: "0 */4 * * *",
        severity: "MEDIUM",
      }),
    ).rejects.toBeInstanceOf(FraudRuleParamsInvalidError);
    await expect(
      fraud.createRule(actorId, tenantId, {
        name: "bad deviation",
        nameAr: null,
        kind: "DEVIATION",
        target: "GL",
        params: { windowHours: 24 },
        scheduleCron: "0 */4 * * *",
        severity: "MEDIUM",
      }),
    ).rejects.toBeInstanceOf(FraudRuleParamsInvalidError);
    await expect(
      fraud.createRule(actorId, tenantId, {
        name: "bad cron",
        nameAr: null,
        kind: "THRESHOLD",
        target: "GL",
        params: { threshold: 50000, windowHours: 24 },
        scheduleCron: "not a cron",
        severity: "MEDIUM",
      }),
    ).rejects.toBeInstanceOf(FraudRuleCronInvalidError);
    // The legal rule (the threshold over the GL — the seeded heuristic).
    const rule = await fraud.createRule(actorId, tenantId, {
      name: "Large GL entry threshold",
      nameAr: "عتبة القيد الكبير",
      kind: "THRESHOLD",
      target: "GL",
      params: { threshold: 50000, windowHours: 24 },
      scheduleCron: "0 */4 * * *",
      severity: "HIGH",
    });
    expect(rule.ruleNo).toMatch(/^FR-\d{4}-\d{6}$/);
    expect(rule.active).toBe(true);
    glRuleId = rule.id;
  });
});

describe("THE GL THRESHOLD EVALUATION (the acceptance #6 law — the engine fires + opens auditable cases)", () => {
  it("the seeded heuristic fires on the large entry; the case opens with the wire-string total + the stamps + the trail", async () => {
    const outcome = await fraud.evaluateRule(actorId, tenantId, glRuleId);
    // The window read: the four fixture entries.
    expect(outcome.counts.evaluated).toBe(4);
    // The hit: the ONE large entry over the threshold.
    expect(outcome.counts.hits).toBe(1);
    expect(outcome.counts.opened).toBe(1);
    // The rule's own stamps.
    expect(outcome.lastEvaluatedAt).not.toBeNull();
    expect(outcome.lastFiredAt).not.toBeNull();
    // The case queue: the OPEN case, subject USER (the poster), the
    // summary + the detail carrying the WIRE-STRING total.
    const cases = await fraud.listCases(tenantId, { ruleId: glRuleId });
    expect(cases.length).toBe(1);
    expect(cases[0]!.status).toBe("OPEN");
    expect(cases[0]!.subjectType).toBe("USER");
    expect(cases[0]!.subjectRef).toBe(actorId);
    expect(cases[0]!.caseNo).toMatch(/^FC-\d{4}-\d{6}$/);
    expect(cases[0]!.detail.total).toBe("90000.0000");
    expect(cases[0]!.summary).toContain("FE-2027-99");
    // The audit trail: the evaluation + the case open.
    const evaluated = await su.query(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'fraud.evaluated' AND entity_id = $2`,
      [tenantId, glRuleId],
    );
    expect(evaluated.rows[0]!.n).toBe(1);
    const opened = await su.query(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'fraud.case.opened'`,
      [tenantId],
    );
    expect(opened.rows[0]!.n).toBe(1);
    // THE OPEN-CASE DEDUPE: the re-evaluation over the same window hits
    // again but SKIPS the ACTIVE-state case (the skipped count recorded,
    // never a silent drop; never a duplicate case).
    const second = await fraud.evaluateRule(actorId, tenantId, glRuleId);
    expect(second.counts.hits).toBe(1);
    expect(second.counts.opened).toBe(0);
    expect(second.counts.skippedOpen).toBe(1);
    const stillOne = await fraud.listCases(tenantId, { ruleId: glRuleId });
    expect(stillOne.length).toBe(1);
  });
});

describe("THE USER-BEHAVIOR THRESHOLD (the deterministic heuristics over the append-only ledger)", () => {
  it("the activity burst opens the case subject USER; the deviation rule over the same ledger stays deterministic", async () => {
    const rule = await fraud.createRule(actorId, tenantId, {
      name: "Activity burst threshold",
      nameAr: null,
      kind: "THRESHOLD",
      target: "USER_BEHAVIOR",
      params: { threshold: 20, windowHours: 24 },
      scheduleCron: "0 */4 * * *",
      severity: "MEDIUM",
    });
    const outcome = await fraud.evaluateRule(actorId, tenantId, rule.id);
    expect(outcome.counts.opened).toBe(1);
    const cases = await fraud.listCases(tenantId, { ruleId: rule.id });
    expect(cases.length).toBe(1);
    expect(cases[0]!.subjectRef).toBe(actorId);
    // The wire-string count includes BOTH the fixture's 30-event burst
    // AND the register's own recorded trail so far (the ledger is the
    // ledger — the append-only surface's own honesty).
    expect(Number(cases[0]!.detail.events)).toBeGreaterThanOrEqual(30);
    // The deviation rule over the user-behavior ledger: ONE actor in
    // the window → no population spread → no hits (the deterministic
    // floor: stddev 0 never fabricates an outlier — never a silent
    // guess; the no-AI fence's own honest reading).
    const deviation = await fraud.createRule(actorId, tenantId, {
      name: "Activity deviation",
      nameAr: null,
      kind: "DEVIATION",
      target: "USER_BEHAVIOR",
      params: { windowHours: 24, zScore: 1 },
      scheduleCron: "0 */4 * * *",
      severity: "LOW",
    });
    const deviationOutcome = await fraud.evaluateRule(actorId, tenantId, deviation.id);
    expect(deviationOutcome.counts.opened).toBe(0);
  });
});

describe("THE CASE LADDER (the investigation states + the disposition — the acceptance #6 law)", () => {
  it("the assignment → INVESTIGATING → ESCALATED → DISPOSED with the disposition floor; the illegal moves refuse typed", async () => {
    const cases = await fraud.listCases(tenantId, { ruleId: glRuleId });
    expect(cases.length).toBeGreaterThan(0);
    const first = cases[0]!;
    // The illegal move: OPEN → ESCALATED skips the investigation.
    await expect(
      fraud.transitionCase(actorId, tenantId, first!.id, "ESCALATED", null),
    ).rejects.toBeInstanceOf(FraudCaseTransitionError);
    // The assignment (the investigation's own act).
    const assigned = await fraud.assignCase(actorId, tenantId, first!.id, actorId);
    expect(assigned.assignedTo).toBe(actorId);
    // The investigation ladder.
    const investigating = await fraud.transitionCase(
      actorId,
      tenantId,
      first!.id,
      "INVESTIGATING",
      null,
    );
    expect(investigating.status).toBe("INVESTIGATING");
    // THE DISPOSITION FLOOR: the DISPOSED terminal without its verdict
    // refuses typed.
    await expect(
      fraud.transitionCase(actorId, tenantId, first!.id, "DISPOSED", null),
    ).rejects.toBeInstanceOf(FraudDispositionRequiredError);
    // The escalation + the honest terminal.
    const escalated = await fraud.transitionCase(
      actorId,
      tenantId,
      first!.id,
      "ESCALATED",
      null,
    );
    expect(escalated.status).toBe("ESCALATED");
    const disposed = await fraud.transitionCase(
      actorId,
      tenantId,
      first!.id,
      "DISPOSED",
      "SUBSTANTIATED",
    );
    expect(disposed.status).toBe("DISPOSED");
    expect(disposed.disposition).toBe("SUBSTANTIATED");
    expect(disposed.closedAt).not.toBeNull();
    // The terminal's own floor: no moves out of DISPOSED.
    await expect(
      fraud.transitionCase(actorId, tenantId, first!.id, "INVESTIGATING", null),
    ).rejects.toBeInstanceOf(FraudCaseTransitionError);
    // The recorded trail.
    const events = await su.query(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'fraud.case.status' AND entity_id = $2`,
      [tenantId, first!.id],
    );
    expect(events.rows[0]!.n).toBe(3);
    // THE HONEST TERMINAL: the case queue carries no delete — the
    // store's structural law (the grants block DELETE; the disposition
    // is the case's own recorded end).
    const grants = await su.query(
      `SELECT privilege_type FROM information_schema.role_table_grants
       WHERE grantee = 'erp_app' AND table_name = 'fraud_cases' AND privilege_type = 'DELETE'`,
    );
    expect(grants.rows.length).toBe(0);
    // THE DISPOSED CASE NEVER BLOCKS A LATER HIT: the re-evaluation
    // over the same window re-opens a fresh case (the dedupe's honest
    // terminal reading).
    const reopened = await fraud.evaluateRule(actorId, tenantId, glRuleId);
    expect(reopened.counts.opened).toBe(1);
    expect(reopened.counts.skippedOpen).toBe(0);
  });
});

describe("THE SWEEP (the automation job — the entitlement + active gates)", () => {
  it("a suspended rule never evaluates; the due evaluation is the rule's own schedule (the cron-parser read)", async () => {
    // The cron-parser due read: a fresh rule with its last evaluation
    // in the past + a frequent schedule is due; a just-evaluated rule
    // with a far schedule is not.
    expect(isRuleDue("0 */4 * * *", new Date(Date.now() - 5 * 3600_000).toISOString())).toBe(true);
    expect(isRuleDue("0 0 1 1 *", new Date().toISOString())).toBe(false);
    expect(isRuleDue("0 */4 * * *", null)).toBe(true);
    // An unparsable stored cron reads as not-due (the degraded boot).
    expect(isRuleDue("garbage", new Date().toISOString())).toBe(false);
    // The active-flag gate: the suspended rule never evaluates.
    const rule = await fraud.createRule(actorId, tenantId, {
      name: "Suspended rule",
      nameAr: null,
      kind: "THRESHOLD",
      target: "GL",
      params: { threshold: 1, windowHours: 24 },
      scheduleCron: "0 */4 * * *",
      severity: "LOW",
    });
    await fraud.updateRule(actorId, tenantId, rule.id, { active: false });
    const activeRules = await fraud.listRules(tenantId, { activeOnly: true });
    expect(activeRules.some((row) => row.id === rule.id)).toBe(false);
    // The sweep's own run: the suspended rule is never in the batch
    // (its last_evaluated_at stays NULL — the flag gate's own evidence).
    const { runFraudEvalSweep } = await import(
      "../../modules/governance/infrastructure/fraud-eval.job"
    );
    await runFraudEvalSweep(fraud);
    const row = await su.query<{ last_evaluated_at: string | null }>(
      `SELECT last_evaluated_at FROM fraud_rules WHERE id = $1`,
      [rule.id],
    );
    expect(row.rows[0]!.last_evaluated_at).toBeNull();
  });
});

describe("the tenant isolation (RLS)", () => {
  it("tenant B never renders the rules or the cases; the foreign detail renders the A7 not-found", async () => {
    const own = await fraud.listRules(tenantId);
    expect(own.length).toBeGreaterThan(0);
    const inB = await fraud.listRules(TENANT_B);
    const ownIds = new Set(own.map((row) => row.id));
    expect(inB.some((row) => ownIds.has(row.id))).toBe(false);
    await expect(fraud.evaluateRule(actorId, TENANT_B, own[0]!.id)).rejects.toBeInstanceOf(
      FraudRuleNotFoundError,
    );
    const ownCases = await fraud.listCases(tenantId);
    const inBCases = await fraud.listCases(TENANT_B);
    const ownCaseIds = new Set(ownCases.map((row) => row.id));
    expect(inBCases.some((row) => ownCaseIds.has(row.id))).toBe(false);
    await expect(fraud.getCase(TENANT_B, ownCases[0]!.id)).rejects.toBeInstanceOf(
      FraudCaseNotFoundError,
    );
  });
});
