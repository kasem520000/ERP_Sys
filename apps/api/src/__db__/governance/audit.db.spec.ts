import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { AuditProgramService } from "../../modules/governance/application/audit-program-service";
import {
  AuditFieldsShapeError,
  AuditFindingStatusError,
  AuditParentInvalidError,
  AuditPeriodInvalidError,
  AuditProgramStatusError,
  AuditRecordNotFoundError,
} from "../../modules/governance/domain/audit-errors";

/**
 * PHASE-058 (W-143 — T-11, dated 2026-12-09) · `audit.db.spec` — THE
 * INTERNAL AUDIT REGISTER (D-14 — the programs → engagements → findings
 * depth ladder, the L1-18 home since v3.1/CR-46) over real PG16 (the
 * chain 190 applied from zero by the suite's own boot):
 *
 * - THE DEPTH LADDER: a PROGRAM with its period window; an ENGAGEMENT's
 *   parent must be a PROGRAM; a FINDING's parent must be an ENGAGEMENT —
 *   every misplaced parent refuses typed.
 * - THE KIND ↔ FIELDS SHAPE: the finding fields belong to FINDINGs only;
 *   the period window belongs to PROGRAMs only.
 * - THE PROGRAM LADDER: PLANNED → ACTIVE → COMPLETED (CANCELLED from
 *   PLANNED/ACTIVE); the illegal moves refuse typed.
 * - THE FINDING LADDER: OPEN → IN_PROGRESS → CLOSED (closed_at stamped —
 *   the honest terminal's own evidence); the illegal moves refuse typed.
 * - THE AUDIT TRAIL: every recorded act lands in audit_events
 *   (`governance_audit.*`).
 * - The tenant isolation (RLS + the A7 detail).
 */

const audit = new AuditService(new DrizzleAuditStore());
const auditProgram = new AuditProgramService(audit);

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
     VALUES ($1, 'Internal Audit Tenant', 'مستأجر التدقيق الداخلي', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  const run = Date.now().toString(36);
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Internal Audit Actor', 'x-audit-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId = generateUuidV7(), `audit-actor-${run}@fixture.test`],
  );
});

afterAll(async () => {
  await su.end();
});

describe("THE DEPTH LADDER (D-14 — the kind ↔ parent shape law)", () => {
  it("a PROGRAM with its period window; the misplaced parents refuse typed; the kind↔fields floor", async () => {
    const program = await auditProgram.create(actorId, tenantId, {
      kind: "PROGRAM",
      parentId: null,
      title: "FY2027 internal audit plan",
      titleAr: "خطة التدقيق الداخلي ٢٠٢٧",
      description: "the annual risk-based plan",
      periodStart: "2027-01-01",
      periodEnd: "2027-12-31",
      severity: null,
      capaRef: null,
      targetDate: null,
      ownerId: actorId,
    });
    expect(program.recordNo).toMatch(/^IA-\d{4}-\d{6}$/);
    expect(program.kind).toBe("PROGRAM");
    expect(program.programStatus).toBe("PLANNED");
    expect(program.parentId).toBeNull();
    // THE PERIOD FLOOR: the unordered pair refuses typed.
    await expect(
      auditProgram.create(actorId, tenantId, {
        kind: "PROGRAM",
        parentId: null,
        title: "bad period",
        titleAr: null,
        description: null,
        periodStart: "2027-12-31",
        periodEnd: "2027-01-01",
        severity: null,
        capaRef: null,
        targetDate: null,
        ownerId: null,
      }),
    ).rejects.toBeInstanceOf(AuditPeriodInvalidError);
    // THE KIND ↔ FIELDS FLOOR: the severity does not ride a PROGRAM.
    await expect(
      auditProgram.create(actorId, tenantId, {
        kind: "PROGRAM",
        parentId: null,
        title: "bad fields",
        titleAr: null,
        description: null,
        periodStart: "2027-01-01",
        periodEnd: "2027-12-31",
        severity: "HIGH",
        capaRef: null,
        targetDate: null,
        ownerId: null,
      }),
    ).rejects.toBeInstanceOf(AuditFieldsShapeError);
    // AN ENGAGEMENT'S PARENT IS A PROGRAM: the FINDING-as-parent refuses.
    const engagement = await auditProgram.create(actorId, tenantId, {
      kind: "ENGAGEMENT",
      parentId: program.id,
      title: "Q1 revenue-cycle engagement",
      titleAr: null,
      description: null,
      periodStart: null,
      periodEnd: null,
      severity: null,
      capaRef: null,
      targetDate: null,
      ownerId: null,
    });
    expect(engagement.kind).toBe("ENGAGEMENT");
    expect(engagement.parentId).toBe(program.id);
    await expect(
      auditProgram.create(actorId, tenantId, {
        kind: "ENGAGEMENT",
        parentId: engagement.id,
        title: "bad parent",
        titleAr: null,
        description: null,
        periodStart: null,
        periodEnd: null,
        severity: null,
        capaRef: null,
        targetDate: null,
        ownerId: null,
      }),
    ).rejects.toBeInstanceOf(AuditParentInvalidError);
    // A FINDING'S PARENT IS AN ENGAGEMENT: the PROGRAM-as-parent refuses.
    await expect(
      auditProgram.create(actorId, tenantId, {
        kind: "FINDING",
        parentId: program.id,
        title: "bad parent",
        titleAr: null,
        description: null,
        periodStart: null,
        periodEnd: null,
        severity: "HIGH",
        capaRef: null,
        targetDate: null,
        ownerId: null,
      }),
    ).rejects.toBeInstanceOf(AuditParentInvalidError);
    // THE FINDING (the severity + the CAPA link + the target date).
    const finding = await auditProgram.create(actorId, tenantId, {
      kind: "FINDING",
      parentId: engagement.id,
      title: "Unreconciled cash batch",
      titleAr: null,
      description: "the March batch never reconciled",
      periodStart: null,
      periodEnd: null,
      severity: "HIGH",
      capaRef: "CAPA-2027-000004",
      targetDate: "2027-06-30",
      ownerId: null,
    });
    expect(finding.severity).toBe("HIGH");
    expect(finding.capaRef).toBe("CAPA-2027-000004");
    expect(finding.findingStatus).toBe("OPEN");
    // The finding-fields shape: a period window on a FINDING refuses.
    await expect(
      auditProgram.create(actorId, tenantId, {
        kind: "FINDING",
        parentId: engagement.id,
        title: "bad fields",
        titleAr: null,
        description: null,
        periodStart: "2027-01-01",
        periodEnd: "2027-12-31",
        severity: "LOW",
        capaRef: null,
        targetDate: null,
        ownerId: null,
      }),
    ).rejects.toBeInstanceOf(AuditFieldsShapeError);
  });
});

describe("THE PROGRAM LADDER (PLANNED → ACTIVE → COMPLETED | CANCELLED)", () => {
  it("the legal moves land; the illegal moves refuse typed with the readable ladder", async () => {
    const [program] = (await auditProgram.list(tenantId, { kind: "PROGRAM" })).filter(
      (row) => row.title === "FY2027 internal audit plan",
    );
    expect(program).toBeDefined();
    // The illegal move: PLANNED → COMPLETED skips the ladder.
    await expect(
      auditProgram.transition(actorId, tenantId, program!.id, "COMPLETED"),
    ).rejects.toBeInstanceOf(AuditProgramStatusError);
    // The legal move: PLANNED → ACTIVE.
    const active = await auditProgram.transition(actorId, tenantId, program!.id, "ACTIVE");
    expect(active.programStatus).toBe("ACTIVE");
    // The legal terminal: ACTIVE → COMPLETED.
    const completed = await auditProgram.transition(actorId, tenantId, program!.id, "COMPLETED");
    expect(completed.programStatus).toBe("COMPLETED");
    // The terminal's own floor: no moves out of COMPLETED.
    await expect(
      auditProgram.transition(actorId, tenantId, program!.id, "PLANNED"),
    ).rejects.toBeInstanceOf(AuditProgramStatusError);
    // The recorded trail.
    const events = await su.query(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'governance_audit.program_status' AND entity_id = $2`,
      [tenantId, program!.id],
    );
    expect(events.rows[0]!.n).toBe(2);
  });
});

describe("THE FINDING LADDER (OPEN → IN_PROGRESS → CLOSED — the honest terminal)", () => {
  it("CLOSED stamps closed_at; the illegal moves refuse typed", async () => {
    const [engagement] = (await auditProgram.list(tenantId, { kind: "ENGAGEMENT" })).filter(
      (row) => row.title === "Q1 revenue-cycle engagement",
    );
    const [finding] = (await auditProgram.list(tenantId, { kind: "FINDING" })).filter(
      (row) => row.capaRef === "CAPA-2027-000004",
    );
    expect(engagement).toBeDefined();
    expect(finding).toBeDefined();
    // The illegal move: OPEN → CLOSED skips the investigation.
    await expect(
      auditProgram.transition(actorId, tenantId, finding!.id, "CLOSED"),
    ).rejects.toBeInstanceOf(AuditFindingStatusError);
    // The legal move: OPEN → IN_PROGRESS.
    const inProgress = await auditProgram.transition(actorId, tenantId, finding!.id, "IN_PROGRESS");
    expect(inProgress.findingStatus).toBe("IN_PROGRESS");
    // The legal terminal: IN_PROGRESS → CLOSED (closed_at stamped).
    const closed = await auditProgram.transition(actorId, tenantId, finding!.id, "CLOSED");
    expect(closed.findingStatus).toBe("CLOSED");
    expect(closed.closedAt).not.toBeNull();
    // An ENGAGEMENT carries no ladder of its own — the typed refusal.
    await expect(
      auditProgram.transition(actorId, tenantId, engagement!.id, "ACTIVE"),
    ).rejects.toBeInstanceOf(AuditFieldsShapeError);
    // The recorded trail (created + the two finding moves).
    const events = await su.query(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'governance_audit.finding_status' AND entity_id = $2`,
      [tenantId, finding!.id],
    );
    expect(events.rows[0]!.n).toBe(2);
  });
});

describe("the tenant isolation (RLS)", () => {
  it("tenant B never renders the register's rows; the foreign detail renders the A7 not-found", async () => {
    const own = await auditProgram.list(tenantId);
    expect(own.length).toBeGreaterThan(0);
    const inB = await auditProgram.list(TENANT_B);
    const ownIds = new Set(own.map((row) => row.id));
    expect(inB.some((row) => ownIds.has(row.id))).toBe(false);
    await expect(auditProgram.get(TENANT_B, own[0]!.id)).rejects.toBeInstanceOf(
      AuditRecordNotFoundError,
    );
    // The foreign parent probe: an ENGAGEMENT under tenant B's own
    // program pointing at tenant A's program parent refuses typed (the
    // A7 detail — a foreign parent reads as absent).
    const foreignParent = await auditProgram.create(actorId, TENANT_B, {
      kind: "PROGRAM",
      parentId: null,
      title: "tenant B program",
      titleAr: null,
      description: null,
      periodStart: "2027-01-01",
      periodEnd: "2027-12-31",
      severity: null,
      capaRef: null,
      targetDate: null,
      ownerId: null,
    });
    await expect(
      auditProgram.create(actorId, TENANT_B, {
        kind: "ENGAGEMENT",
        parentId: own[0]!.id,
        title: "cross-tenant probe",
        titleAr: null,
        description: null,
        periodStart: null,
        periodEnd: null,
        severity: null,
        capaRef: null,
        targetDate: null,
        ownerId: null,
      }),
    ).rejects.toBeInstanceOf(AuditParentInvalidError);
    expect(foreignParent.kind).toBe("PROGRAM");
  });
});
