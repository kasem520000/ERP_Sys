import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { RiskService } from "../../modules/governance/application/risk-service";
import {
  RiskAxesInvalidError,
  RiskCategoryInvalidError,
  RiskCycleInvalidError,
  RiskEntryNotFoundError,
  RiskStatusTransitionError,
  RiskTreatmentInvalidError,
} from "../../modules/governance/domain/risk-errors";

/**
 * PHASE-058 (W-143 — T-11, dated 2026-12-09) · `risk.db.spec` — THE
 * CORPORATE-RISK REGISTER (D-14 — L1-18's catalog surface since v3.1/
 * CR-46) over real PG16 (the chain 190 applied from zero by the suite's
 * own boot):
 *
 * - THE AXES FLOOR: likelihood × impact on the 1..5 bound each; the
 *   category shape; the treatment ladder; the review-cycle floor.
 * - THE DUE AXIS: next_review_at computed from the cycle — THE L1-18
 *   BINDING'S OWN SURFACE (the review cycles feeding the audit program:
 *   the due-for-review read is the audit planning surface).
 * - THE REVIEW ACT: the recorded review bumps the due axis by the cycle
 *   + lands in the audit trail (`governance_risk.reviewed`).
 * - THE STATUS LADDER: OPEN → MITIGATED | CLOSED; MITIGATED → CLOSED —
 *   the illegal moves refuse typed.
 * - The tenant isolation (RLS + the A7 detail).
 */

const audit = new AuditService(new DrizzleAuditStore());
const risk = new RiskService(audit);

let su: Client;
let tenantId: string;
let actorId: string;

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  // A DEDICATED tenant (the W-129 shared-tenant lesson).
  tenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Risk Register Tenant', 'مستأجر سجل المخاطر', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  const run = Date.now().toString(36);
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Risk Register Actor', 'x-risk-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId = generateUuidV7(), `risk-actor-${run}@fixture.test`],
  );
});

afterAll(async () => {
  await su.end();
});

function createEntry(overrides: Partial<Parameters<RiskService["create"]>[2]> = {}) {
  return risk.create(actorId, tenantId, {
    category: "financial_reporting",
    title: "Manual journal risk",
    titleAr: "خطر القيود اليدوية",
    description: "unreviewed manual journals at period close",
    likelihood: 3,
    impact: 4,
    mitigation: "the closing checklist review step",
    treatment: "MITIGATE",
    ownerId: actorId,
    reviewCycleDays: 90,
    ...overrides,
  });
}

describe("the axes floor + the shapes (D-14)", () => {
  it("the 1..5 bound each axis; the category shape; the treatment ladder; the cycle floor", async () => {
    await expect(createEntry({ likelihood: 0 })).rejects.toBeInstanceOf(RiskAxesInvalidError);
    await expect(createEntry({ impact: 6 })).rejects.toBeInstanceOf(RiskAxesInvalidError);
    await expect(createEntry({ category: "Financial Reporting" })).rejects.toBeInstanceOf(
      RiskCategoryInvalidError,
    );
    await expect(createEntry({ treatment: "IGNORE" })).rejects.toBeInstanceOf(
      RiskTreatmentInvalidError,
    );
    await expect(createEntry({ reviewCycleDays: 3 })).rejects.toBeInstanceOf(RiskCycleInvalidError);
    // The legal entry: the due axis computed from the cycle.
    const entry = await createEntry();
    expect(entry.riskNo).toMatch(/^RK-\d{4}-\d{6}$/);
    expect(entry.status).toBe("OPEN");
    expect(entry.nextReviewAt).not.toBeNull();
  });
});

describe("THE DUE AXIS + THE L1-18 BINDING (the review cycles feeding the audit program)", () => {
  it("the due-for-review read lists the overdue OPEN risks; the review act bumps the due axis + is audited", async () => {
    const entry = await createEntry({ title: "FX revaluation risk" });
    // Fresh: not due.
    const fresh = await risk.list(tenantId, { dueForReview: true });
    expect(fresh.some((row) => row.id === entry.id)).toBe(false);
    // Backdate the due axis (the overdue review — the audit program's
    // own planning surface).
    await su.query(`UPDATE risk_registers SET next_review_at = CURRENT_DATE - 1 WHERE id = $1`, [
      entry.id,
    ]);
    const due = await risk.list(tenantId, { dueForReview: true });
    expect(due.some((row) => row.id === entry.id)).toBe(true);
    // THE REVIEW ACT: the recorded review bumps the due axis by the
    // cycle (90 days out).
    const reviewed = await risk.review(actorId, tenantId, entry.id, "quarterly review held");
    expect(reviewed.nextReviewAt).not.toBeNull();
    // The bumped due axis is in the future (the cycle's own forward
    // move — the string compare is the ISO-date compare).
    expect(reviewed.nextReviewAt! > new Date().toISOString().slice(0, 10)).toBe(true);
    const after = await risk.list(tenantId, { dueForReview: true });
    expect(after.some((row) => row.id === entry.id)).toBe(false);
    // The recorded trail.
    const events = await su.query(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'governance_risk.reviewed' AND entity_id = $2`,
      [tenantId, entry.id],
    );
    expect(events.rows[0]!.n).toBe(1);
  });
});

describe("THE STATUS LADDER (OPEN → MITIGATED | CLOSED; MITIGATED → CLOSED)", () => {
  it("the legal moves land; the illegal moves refuse typed with the readable ladder", async () => {
    const entry = await createEntry({ title: "Vendor master risk" });
    // The illegal move: MITIGATED → OPEN (a re-open is a new review).
    await expect(risk.transition(actorId, tenantId, entry.id, "OPEN")).rejects.toBeInstanceOf(
      RiskStatusTransitionError,
    );
    // The legal move: OPEN → MITIGATED.
    const mitigated = await risk.transition(actorId, tenantId, entry.id, "MITIGATED");
    expect(mitigated.status).toBe("MITIGATED");
    // The legal terminal: MITIGATED → CLOSED.
    const closed = await risk.transition(actorId, tenantId, entry.id, "CLOSED");
    expect(closed.status).toBe("CLOSED");
    // The terminal's own floor.
    await expect(risk.transition(actorId, tenantId, entry.id, "MITIGATED")).rejects.toBeInstanceOf(
      RiskStatusTransitionError,
    );
    // The direct path: OPEN → CLOSED (an accepted-and-closed risk).
    const direct = await createEntry({ title: "Accepted parking risk" });
    const closedDirect = await risk.transition(actorId, tenantId, direct.id, "CLOSED");
    expect(closedDirect.status).toBe("CLOSED");
    // The recorded trail.
    const events = await su.query(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'governance_risk.status' AND entity_id = $2`,
      [tenantId, entry.id],
    );
    expect(events.rows[0]!.n).toBe(2);
    // The axes PATCH: the merged-pair floor (one axis alone validates
    // against the incumbent partner).
    const patched = await risk.update(actorId, tenantId, closedDirect.id, { likelihood: 1 });
    expect(patched.likelihood).toBe(1);
    expect(patched.impact).toBe(closedDirect.impact);
    await expect(risk.update(actorId, tenantId, closedDirect.id, { impact: 9 })).rejects.toBeInstanceOf(
      RiskAxesInvalidError,
    );
  });
});

describe("the tenant isolation (RLS)", () => {
  it("tenant B never renders the register's rows; the foreign detail renders the A7 not-found", async () => {
    const own = await risk.list(tenantId);
    expect(own.length).toBeGreaterThan(0);
    const inB = await risk.list(TENANT_B);
    const ownIds = new Set(own.map((row) => row.id));
    expect(inB.some((row) => ownIds.has(row.id))).toBe(false);
    await expect(risk.get(TENANT_B, own[0]!.id)).rejects.toBeInstanceOf(RiskEntryNotFoundError);
    await expect(risk.transition(actorId, TENANT_B, own[0]!.id, "MITIGATED")).rejects.toBeInstanceOf(
      RiskEntryNotFoundError,
    );
  });
});
