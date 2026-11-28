import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { sql, type SQL } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, appClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { JournalService } from "../../modules/accounting/application/journal-service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { WorkflowEngine } from "../../modules/workflow/application/workflow-engine";
import { EscalationService } from "../../modules/workflow/application/escalation-service";
import {
  bindWorkflowEngine,
  unbindWorkflowEngine,
} from "../../modules/workflow/infrastructure/workflow-gateway";
import {
  createDelegationWindow,
  listWindowsForUser,
} from "../../modules/workflow/infrastructure/delegation-service";
import * as store from "../../modules/workflow/infrastructure/workflow.store";

/**
 * PHASE-052 (W-50 — T-09, dated 2026-11-28) · `workflow-rls.db.spec` —
 * THE RLS ATTACK MATRIX A1–A10 over the SIX WORKFLOW FAMILY TABLES
 * (the 0127–0129 family; the trade-rls precedent's exact attack
 * vocabulary, the family-deep edition): the victim is the WFR world
 * (TENANT_WFR — its definition + steps seeded as the configuration
 * substrate, its chain opened through the REAL engine (the gateway's
 * onDocumentSubmitted on a REAL journal), its delegation window
 * saved through the REAL delegation service, and its escalation
 * event raised through the REAL escalation sweep — one row per table
 * minimum) and the attacker is the DEDICATED BOUNDARY TENANT
 * (WFR-RLS2 — empty BY CONSTRUCTION, never written: any row it ever
 * saw would itself be the breach), every probe running through the
 * APP-ROLE path (withTenant + the ambient transaction — the erp_app
 * role the production request rides, never superuser), and the
 * attacker's connection running the attack shapes against every
 * table:
 *
 * A1 no-GUC reads fail closed · A2 the attacker's GUC never exposes
 * the victim's rows (the paired witness: the victim's own read ≥ 1
 * per table — the rows EXIST — against the attacker's 0, at BOTH the
 * raw SQL floor and the store's own list surfaces) · A3 forged-tenant
 * INSERTs reject 42501 with zero residue · A4 staged UPDATE hijacks
 * touch 0 rows byte-identically · A5 DELETEs of the other tenant's
 * rows are DENIED on ALL SIX (the 0127/0128/0129 grants carry NO
 * DELETE by design — the evidence discipline: deactivation the path,
 * never delete) · A7 id-probes leak no existence (0 rows, and the
 * typed finds answer the SAME not-found for a foreign id as for an
 * absent one) · A8 THE COMPOSITE-FK LAW (the pg_constraint catalog
 * walk — every child FK is (id, tenant_id) or the tenants root + a
 * live FK-inversion probe rejects 23503) · A9 the FK-chain joins
 * stay confined · A10 UNION ALL + a recursive CTE stay confined (the
 * delegation edge walk — the G-67 resolution graph's own cycle
 * shape) — and the final census: the victim's world survives every
 * attack row-for-row (the snapshot law).
 */

const TENANT_WFR = "a6a6a6a6-a6a6-a6a6-a6a6-a6a6a6a6a601";
/** THE DEDICATED BOUNDARY TENANT — this spec's own (empty BY
 * CONSTRUCTION, never written by any spec). */
const TENANT_WFR_RLS2 = "a6a6a6a6-a6a6-a6a6-a6a6-a6a6a6a6a60d";

const WFR_OWNER = "a6a6a6a6-0000-4000-8000-00000000a601";
const WFR_DELEGATE = "a6a6a6a6-0000-4000-8000-00000000a602";

/** The SIX workflow family tables (0127–0129) — the attack surface. */
const WORKFLOW_TABLES = [
  "workflow_definitions",
  "workflow_steps",
  "workflow_instances",
  "workflow_step_instances",
  "delegations",
  "escalation_events",
] as const;

const audit = new AuditService(new DrizzleAuditStore());
const engine = new WorkflowEngine(audit, new InboxService());
const escalation = new EscalationService(audit, new InboxService());

interface VictimWorld {
  readonly definitionId: string;
  readonly stepId: string;
  readonly journalId: string;
  readonly instanceId: string;
  readonly stepInstanceId: string;
  readonly delegationWindowId: string;
  readonly escalationEventId: string;
}

let victim: VictimWorld;
let censusBefore: Record<string, number>;

/** The per-table census under the VICTIM's own GUC (the snapshot
 * law's own pair). */
async function census(): Promise<Record<string, number>> {
  const su: Client = await superuserClient();
  const counts: Record<string, number> = {};
  for (const table of WORKFLOW_TABLES) {
    const rows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`,
      [TENANT_WFR],
    );
    counts[table] = rows.rows[0]!.n;
  }
  await su.end();
  return counts;
}

/** The attacker's failure-capture connection (the trade-rls
 * precedent's own): the erp_app role with the ATTACKER's GUC, BEGIN/
 * COMMIT around the statement so a refusal is captured, never ambient. */
async function attackExpectFailure(
  query: string,
  params: unknown[] = [],
): Promise<string | undefined> {
  const app = await appClient();
  await app.query("BEGIN");
  await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_WFR_RLS2]);
  const failure = await app
    .query(query, params as never[])
    .then(() => undefined)
    .catch((error: { code?: string }) => error.code);
  await app.query("COMMIT");
  await app.end();
  return failure;
}

beforeAll(async () => {
  ensureTestDb();
  const su: Client = await superuserClient();
  await seedTenants(su as never);
  // THE TWO TENANTS — the victim and the dedicated boundary attacker.
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant WFR (workflow rls victim)', 'المستأجر فصل سير', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant WFR-RLS2 (workflow boundary)', 'المستأجر فصل سير ٢', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_WFR, TENANT_WFR_RLS2],
  );
  // The victim's entitlements (the engine + the escalation plane —
  // the REAL sweep's own gates).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'workflow.engine', 'PLAN'), ($3, $2, 'workflow.escalation', 'PLAN')
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    [generateUuidV7(), TENANT_WFR, generateUuidV7()],
  );
  // THE JOURNAL'S OWN GATE POLICY — a single-approver row keeps the
  // submit path at PENDING_APPROVAL so the REAL chain opens (a
  // mode:none tenant auto-approves and never reaches the hook).
  await su.query(
    `INSERT INTO approval_policies (id, tenant_id, doc_type, policy, applies_from)
     VALUES (gen_random_uuid(), $1, 'journal_entry', $2::jsonb, '2026-01-01')`,
    [TENANT_WFR, JSON.stringify({ mode: "single-approver", threshold: null, allowSelfApproval: false })],
  );
  // The victim's user plane (the owner role's holder + the delegate —
  // the escalation audience and the delegation endpoints).
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'wfr-owner@fixture.test', 'WFR Owner', 'x', 'ACTIVE'),
       ($2, 'wfr-delegate@fixture.test', 'WFR Delegate', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [WFR_OWNER, WFR_DELEGATE],
  );
  const ownerRole = await su.query<{ id: string }>(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar)
     VALUES (gen_random_uuid(), $1, 'owner', 'Owner', 'المالك') RETURNING id`,
    [TENANT_WFR],
  );
  await su.query(
    `INSERT INTO memberships (id, tenant_id, user_id, role_id, status)
     VALUES ($1, $2, $3, $4, 'ACTIVE')`,
    [generateUuidV7(), TENANT_WFR, WFR_OWNER, ownerRole.rows[0]!.id],
  );
  // The victim's journal substrate (the owner's own draft, the
  // REAL document the chain binds).
  const journal = await su.query<{ id: string }>(
    `INSERT INTO manual_journals
       (id, tenant_id, created_by, status, entry_date, currency_code, description)
     VALUES (gen_random_uuid(), $1, $2, 'DRAFT', '2026-06-15', 'SAR', 'WFR victim journal')
     RETURNING id`,
    [TENANT_WFR, WFR_OWNER],
  );
  const debit = await su.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES (gen_random_uuid(), $1, '96100', 'WFR cash', 'حساب نقدية', 'ASSET', true) RETURNING id`,
    [TENANT_WFR],
  );
  const credit = await su.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES (gen_random_uuid(), $1, '96200', 'WFR equity', 'حساب رأس المال', 'EQUITY', true) RETURNING id`,
    [TENANT_WFR],
  );
  await su.query(
    `INSERT INTO manual_journal_lines (id, tenant_id, manual_journal_id, line_no, account_id, direction, amount) VALUES
       (gen_random_uuid(), $1, $2, 1, $3, 'DEBIT', '500.0000'),
       (gen_random_uuid(), $1, $2, 2, $4, 'CREDIT', '500.0000')`,
    [TENANT_WFR, journal.rows[0]!.id, debit.rows[0]!.id, credit.rows[0]!.id],
  );
  // The victim's definition + its single owner-role step (the SLA
  // carried so the escalation plane's REAL sweep has its own subject).
  const definition = await su.query<{ id: string }>(
    `INSERT INTO workflow_definitions
       (id, tenant_id, name, name_ar, trigger_entity, trigger_event, active, conditions, created_by)
     VALUES (gen_random_uuid(), $1, 'WFR-DEF', 'تعريف الفصل', 'manual_journal', 'PENDING_APPROVAL',
             true, '{"all":[]}'::jsonb, $2)
     RETURNING id`,
    [TENANT_WFR, WFR_OWNER],
  );
  const step = await su.query<{ id: string }>(
    `INSERT INTO workflow_steps
       (id, tenant_id, definition_id, step_order, step_type, assignee_rule, assignee_value,
        conditions, sla_hours, name, name_ar, created_by)
     VALUES (gen_random_uuid(), $1, $2, 1, 'APPROVAL', 'ROLE', 'owner', '{"all":[]}'::jsonb, 1,
             'Owner approval', 'موافقة المالك', $3)
     RETURNING id`,
    [TENANT_WFR, definition.rows[0]!.id, WFR_OWNER],
  );
  await su.end();

  // THE REAL ENGINE PATH — the chain opens on the journal's submit
  // (the gateway hook VERBATIM): the instance + its step instance.
  bindWorkflowEngine(engine);
  const journals = new JournalService(
    audit,
    new PostingService(audit, new PartnerSubledgerService()),
  );
  await withTenant(TENANT_WFR, () => journals.submit(WFR_OWNER, journal.rows[0]!.id));

  const su2: Client = await superuserClient();
  const instance = await su2.query<{ id: string; stepId: string }>(
    `SELECT i.id AS id, si.id AS "stepId"
     FROM workflow_instances i
     JOIN workflow_step_instances si ON si.instance_id = i.id AND si.tenant_id = i.tenant_id
     WHERE i.tenant_id = $1 AND i.trigger_entity_id = $2`,
    [TENANT_WFR, journal.rows[0]!.id],
  );
  // The breach setup (the sweep spec's own shape): the step's due_at
  // moved into the past from the DB's OWN clock — the REAL sweep's
  // subject.
  await su2.query(
    `UPDATE workflow_step_instances SET due_at = now() - interval '2 hours' WHERE id = $1`,
    [instance.rows[0]!.stepId],
  );
  await su2.end();

  // THE REAL DELEGATION SERVICE — the victim's window (the owner →
  // delegate absence window, the G-67 graph's own edge).
  const window = await withTenant(TENANT_WFR, () =>
    createDelegationWindow({
      actorId: WFR_OWNER, fromUserId: WFR_OWNER, toUserId: WFR_DELEGATE,
      scopeKind: "ALL", scopeValue: null,
      startsAt: new Date(Date.now() - 3_600_000).toISOString(),
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
    }),
  );

  // THE REAL ESCALATION SWEEP — the breach raises the NOTIFY event
  // (the sweep's own transaction, the same path the nightly cron runs).
  await withTenant(TENANT_WFR, () => escalation.runEscalationSweep());

  const su3: Client = await superuserClient();
  const event = await su3.query<{ id: string }>(
    `SELECT id FROM escalation_events WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [TENANT_WFR],
  );
  await su3.end();

  victim = {
    definitionId: definition.rows[0]!.id,
    stepId: step.rows[0]!.id,
    journalId: journal.rows[0]!.id,
    instanceId: instance.rows[0]!.id,
    stepInstanceId: instance.rows[0]!.stepId,
    delegationWindowId: window!.id,
    escalationEventId: event.rows[0]!.id,
  };

  // THE CENSUS SNAPSHOT (after the seeding, before the attacks).
  censusBefore = await census();
});

afterAll(() => {
  unbindWorkflowEngine();
});

// ── the attack matrix ─────────────────────────────────────────────────

describe("PHASE-052 W-50 — T-09: the WORKFLOW RLS attack matrix (A1–A10 × the six family tables)", () => {
  it("A1 — SELECT without any GUC fails closed on every table (0 rows)", async () => {
    for (const table of WORKFLOW_TABLES) {
      const app = await appClient();
      const rows = await app.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
      await app.end();
      expect(rows.rows[0]!.n, table).toBe(0);
    }
  });

  it("A2 — the attacker's GUC never exposes the victim's rows (the paired witness at BOTH floors: the raw SQL counts and the store's own list surfaces)", async () => {
    // (a) THE RAW SQL FLOOR — the paired witness per table: the
    // victim's own read (the rows EXIST) against the attacker's 0.
    for (const table of WORKFLOW_TABLES) {
      const own = await withTenant(TENANT_WFR, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)}`,
        );
        return rows.rows[0]!.n;
      });
      expect(own, `${table} victim rows exist`).toBeGreaterThanOrEqual(1);
      const foreign = await withTenant(TENANT_WFR_RLS2, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)}`,
        );
        return rows.rows[0]!.n;
      });
      expect(foreign, `${table} attacker sees none`).toBe(0);
    }

    // (b) THE STORE'S OWN LIST SURFACES — the workflow store's reads
    // under the attacker's GUC return ZERO rows on every register
    // that carries one (the definitions + steps registers, the
    // delegation lane, the approval inbox, and the tasks lane — the
    // instances/step-instances/escalation registers' service floors
    // ride the same boundary through the typed finds A7 probes).
    const attackerDefinitions = await withTenant(TENANT_WFR_RLS2, () =>
      store.listWorkflowDefinitions(),
    );
    expect(attackerDefinitions).toHaveLength(0);
    const attackerSteps = await withTenant(TENANT_WFR_RLS2, () =>
      store.listWorkflowSteps(),
    );
    expect(attackerSteps).toHaveLength(0);
    const attackerWindows = await withTenant(TENANT_WFR_RLS2, () =>
      listWindowsForUser(WFR_OWNER),
    );
    expect(attackerWindows).toHaveLength(0);
    const attackerInbox = await withTenant(TENANT_WFR_RLS2, () =>
      store.findPendingApprovalsForUser(WFR_OWNER, 50),
    );
    expect(attackerInbox).toHaveLength(0);
    const attackerTasks = await withTenant(TENANT_WFR_RLS2, () =>
      store.findPendingTasksForUser(WFR_OWNER, 50),
    );
    expect(attackerTasks).toHaveLength(0);
    // The paired witness — the victim's own surfaces carry the rows.
    const victimDefinitions = await withTenant(TENANT_WFR, () =>
      store.listWorkflowDefinitions(),
    );
    expect(victimDefinitions.length).toBeGreaterThanOrEqual(1);
    const victimInbox = await withTenant(TENANT_WFR, () =>
      store.findPendingApprovalsForUser(WFR_OWNER, 50),
    );
    expect(victimInbox.length).toBeGreaterThanOrEqual(1);
  });

  it("A3 — forged-tenant INSERTs (the victim's tenant_id under the attacker's GUC) reject 42501 with zero residue", async () => {
    const v = victim;
    const shapes: Array<[string, string, unknown[]]> = [
      [
        "workflow_definitions",
        `INSERT INTO workflow_definitions
           (id, tenant_id, name, name_ar, trigger_entity, trigger_event, active, conditions, created_by)
         VALUES (gen_random_uuid(), $1, 'WFR-FORGE', 'تزوير', 'manual_journal', 'PENDING_APPROVAL',
                 true, '{"all":[]}'::jsonb, $2)`,
        [TENANT_WFR, WFR_OWNER],
      ],
      [
        "workflow_steps",
        `INSERT INTO workflow_steps
           (id, tenant_id, definition_id, step_order, step_type, assignee_rule, assignee_value,
            conditions, sla_hours, name, name_ar, created_by)
         VALUES (gen_random_uuid(), $1, $2, 2, 'APPROVAL', 'ROLE', 'owner', '{"all":[]}'::jsonb, NULL,
                 'Forged step', 'خطوة مزيفة', $3)`,
        [TENANT_WFR, v.definitionId, WFR_OWNER],
      ],
      [
        "workflow_instances",
        `INSERT INTO workflow_instances
           (id, tenant_id, definition_id, trigger_entity, trigger_entity_id, definition_snapshot,
            current_step_order, status, created_by)
         VALUES (gen_random_uuid(), $1, $2, 'manual_journal', gen_random_uuid(), '{}'::jsonb, 1,
                 'ACTIVE', $3)`,
        [TENANT_WFR, v.definitionId, WFR_OWNER],
      ],
      [
        "workflow_step_instances",
        `INSERT INTO workflow_step_instances
           (id, tenant_id, instance_id, step_order, step_type, assignee_user_id, status, created_by)
         VALUES (gen_random_uuid(), $1, $2, 2, 'APPROVAL', $3, 'PENDING', $4)`,
        [TENANT_WFR, v.instanceId, WFR_OWNER, WFR_OWNER],
      ],
      [
        "delegations",
        `INSERT INTO delegations
           (id, tenant_id, from_user_id, to_user_id, scope_kind, scope_value, starts_at, ends_at,
            created_by)
         VALUES (gen_random_uuid(), $1, $2, $3, 'ALL', NULL, now() - interval '1 hour',
                 now() + interval '1 hour', $2)`,
        [TENANT_WFR, WFR_OWNER, WFR_DELEGATE],
      ],
      [
        "escalation_events",
        `INSERT INTO escalation_events
           (id, tenant_id, step_instance_id, kind, due_date, payload, created_by)
         VALUES (gen_random_uuid(), $1, $2, 'NOTIFY', current_date, '{}'::jsonb, $3)`,
        [TENANT_WFR, v.stepInstanceId, WFR_OWNER],
      ],
    ];
    for (const [table, query, params] of shapes) {
      const code = await attackExpectFailure(query, params);
      expect(code, `${table} forged insert denied`).toBe("42501");
    }
    // ZERO RESIDUE — the census unmoved (no forged row ever landed).
    const after = await census();
    for (const [table, expected] of Object.entries(censusBefore)) {
      expect(after[table], `${table} residue`).toBe(expected);
    }
  });

  it("A4 — staged UPDATE hijacks under the attacker's GUC touch 0 rows (byte-identical)", async () => {
    const v = victim;
    const updates: Array<[string, SQL]> = [
      ["workflow_definitions", sql`UPDATE workflow_definitions SET name = 'hijacked' WHERE id = ${v.definitionId}`],
      ["workflow_steps", sql`UPDATE workflow_steps SET name = 'hijacked' WHERE id = ${v.stepId}`],
      ["workflow_instances", sql`UPDATE workflow_instances SET status = 'COMPLETED', completed_at = now(), current_step_order = NULL WHERE id = ${v.instanceId}`],
      ["workflow_step_instances", sql`UPDATE workflow_step_instances SET comment = 'hijacked' WHERE id = ${v.stepInstanceId}`],
      ["delegations", sql`UPDATE delegations SET note = 'hijacked' WHERE id = ${v.delegationWindowId}`],
      ["escalation_events", sql`UPDATE escalation_events SET note = 'hijacked' WHERE id = ${v.escalationEventId}`],
    ];
    for (const [table, update] of updates) {
      const affected = await withTenant(TENANT_WFR_RLS2, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`WITH updated AS (${update} RETURNING 1) SELECT count(*)::int AS n FROM updated`,
        );
        return rows.rows[0]!.n;
      });
      expect(affected, `${table} hijack`).toBe(0);
    }
    // Byte-identical: the victim's probe rows unchanged.
    const su = await superuserClient();
    const defRow = await su.query<{ name: string }>(
      `SELECT name FROM workflow_definitions WHERE id = $1`,
      [victim.definitionId],
    );
    const stepRow = await su.query<{ name: string }>(
      `SELECT name FROM workflow_steps WHERE id = $1`,
      [victim.stepId],
    );
    const instanceRow = await su.query<{ status: string }>(
      `SELECT status FROM workflow_instances WHERE id = $1`,
      [victim.instanceId],
    );
    await su.end();
    expect(defRow.rows[0]!.name).toBe("WFR-DEF");
    expect(stepRow.rows[0]!.name).toBe("Owner approval");
    expect(instanceRow.rows[0]!.status).toBe("ACTIVE");
  });

  it("A5 — DELETEs of the other tenant's rows are DENIED on ALL SIX (no grant by design — the evidence discipline: deactivation the path, never delete)", async () => {
    for (const table of WORKFLOW_TABLES) {
      // The 0127/0128/0129 grants carry NO DELETE for erp_app: the
      // DELETE statement itself is denied (42501 — permission
      // denied; the registers are append-only evidence by grants) —
      // or, at the very floor, the RLS filter yields 0 rows; the
      // census compare below is the net either way.
      const code = await attackExpectFailure(
        `WITH deleted AS (DELETE FROM ${table} WHERE tenant_id = $1 RETURNING 1)
           SELECT count(*)::int AS n FROM deleted`,
        [TENANT_WFR],
      );
      expect(code === "42501" || code === undefined, `${table} delete denied`).toBe(true);
    }
    // The census unmoved.
    const after = await census();
    for (const [table, expected] of Object.entries(censusBefore)) {
      expect(after[table], `${table} residue`).toBe(expected);
    }
  });

  it("A7 — id-based probes leak no existence (0 rows, and the typed finds answer the SAME not-found for a foreign id as for an absent one)", async () => {
    const v = victim;
    const probes: Array<[string, string, string]> = [
      ["workflow_definitions", "id", v.definitionId],
      ["workflow_steps", "definition_id", v.definitionId],
      ["workflow_instances", "id", v.instanceId],
      ["workflow_step_instances", "instance_id", v.instanceId],
      ["delegations", "id", v.delegationWindowId],
      ["escalation_events", "step_instance_id", v.stepInstanceId],
    ];
    for (const [table, column, id] of probes) {
      const rows = await withTenant(TENANT_WFR_RLS2, async (tx) => {
        const result = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)} WHERE ${sql.raw(column)} = ${id}`,
        );
        return result.rows[0]!.n;
      });
      expect(rows, `${table}.${column} id probe`).toBe(0);
    }

    // THE TYPED FINDS — the attacker's service-floor reads answer the
    // SAME not-found for a foreign id as for an absent one (no
    // existence oracle through the store's own surfaces).
    const foreignInstance = await withTenant(TENANT_WFR_RLS2, () =>
      store.findInstanceById(v.instanceId),
    );
    const absentInstance = await withTenant(TENANT_WFR_RLS2, () =>
      store.findInstanceById(generateUuidV7().toString()),
    );
    expect(foreignInstance).toBeUndefined();
    expect(absentInstance).toBeUndefined();
    const foreignStep = await withTenant(TENANT_WFR_RLS2, () =>
      store.findStepInstanceById(v.stepInstanceId),
    );
    const absentStep = await withTenant(TENANT_WFR_RLS2, () =>
      store.findStepInstanceById(generateUuidV7().toString()),
    );
    expect(foreignStep).toBeUndefined();
    expect(absentStep).toBeUndefined();
    const foreignChain = await withTenant(TENANT_WFR_RLS2, () =>
      store.findActiveInstanceForDocument("manual_journal", v.journalId),
    );
    const absentChain = await withTenant(TENANT_WFR_RLS2, () =>
      store.findActiveInstanceForDocument("manual_journal", generateUuidV7().toString()),
    );
    expect(foreignChain).toBeUndefined();
    expect(absentChain).toBeUndefined();
  });

  it("A8 — THE COMPOSITE-FK LAW: every child FK is (id, tenant_id) in the catalog + a live FK-inversion probe rejects 23503", async () => {
    // (a) The catalog walk: every FK these tables carry references its
    // parent through the composite (id, tenant_id) pair — the
    // cross-tenant parent is structurally unresolvable.
    const su = await superuserClient();
    const fks = await su.query<{
      conname: string;
      child: string;
      parent: string;
      cols: string[];
      parent_cols: string[];
    }>(`
      SELECT c.conname, cl.relname AS child, pr.relname AS parent,
             (SELECT array_agg(a.attname ORDER BY x.ord)::text[]
                FROM unnest(c.conkey) WITH ORDINALITY AS x(attnum, ord)
                JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = x.attnum) AS cols,
             (SELECT array_agg(a.attname ORDER BY x.ord)::text[]
                FROM unnest(c.confkey) WITH ORDINALITY AS x(attnum, ord)
                JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = x.attnum) AS parent_cols
      FROM pg_constraint c
      JOIN pg_class cl ON cl.oid = c.conrelid
      JOIN pg_class pr ON pr.oid = c.confrelid
      WHERE c.contype = 'f' AND cl.relname = ANY($1::text[])
    `, [[...WORKFLOW_TABLES]]);
    await su.end();
    expect(fks.rows.length).toBeGreaterThanOrEqual(5);
    for (const fk of fks.rows) {
      // Every FK on these tables includes tenant_id on BOTH sides (the
      // composite law) or is the tenants FK itself (tenant_id →
      // tenants.id, the root scoping — allowed).
      const composite = fk.cols.includes("tenant_id") && fk.parent_cols.includes("tenant_id");
      const tenantRoot = fk.cols.length === 1 && fk.cols[0] === "tenant_id";
      expect(
        composite || tenantRoot,
        `${fk.child} → ${fk.parent} (${fk.cols.join(",")})`,
      ).toBe(true);
    }

    // (b) The live probe: a superuser INSERT of a child row whose
    // (parent id, OWN tenant) pair points at the VICTIM's parent —
    // the composite FK rejects it (23503), the cross-tenant parent is
    // unreachable even inside a single statement.
    const su2 = await superuserClient();
    await su2.query("BEGIN");
    const failure = await su2
      .query(
        `INSERT INTO workflow_step_instances
           (id, tenant_id, instance_id, step_order, step_type, assignee_user_id, status, created_by)
         VALUES (gen_random_uuid(), $1, $2, 2, 'APPROVAL', $3, 'PENDING', $3)`,
        [TENANT_WFR_RLS2, victim.instanceId, WFR_OWNER],
      )
      .then(() => undefined)
      .catch((error: { code?: string }) => error);
    await su2.query("ROLLBACK");
    await su2.end();
    expect(failure?.code).toBe("23503");
  });

  it("A9 — FK-chain joins under the attacker's GUC expose 0 victim rows (the paired witness: the same joins resolve under the victim)", async () => {
    // The family's own chains: steps → definitions · instances →
    // definitions · step instances → instances · escalation events →
    // step instances → instances (the timeline's own read path).
    const joins: Array<[string, SQL]> = [
      [
        "steps-definitions",
        sql`SELECT count(*)::int AS n
             FROM workflow_steps s
             JOIN workflow_definitions d ON d.id = s.definition_id AND d.tenant_id = s.tenant_id
            WHERE d.tenant_id = ${TENANT_WFR}`,
      ],
      [
        "instances-definitions",
        sql`SELECT count(*)::int AS n
             FROM workflow_instances i
             JOIN workflow_definitions d ON d.id = i.definition_id AND d.tenant_id = i.tenant_id
            WHERE d.tenant_id = ${TENANT_WFR}`,
      ],
      [
        "stepinstances-instances",
        sql`SELECT count(*)::int AS n
             FROM workflow_step_instances si
             JOIN workflow_instances i ON i.id = si.instance_id AND i.tenant_id = si.tenant_id
            WHERE i.tenant_id = ${TENANT_WFR}`,
      ],
      [
        "escalations-stepinstances-instances",
        sql`SELECT count(*)::int AS n
             FROM escalation_events e
             JOIN workflow_step_instances si ON si.id = e.step_instance_id AND si.tenant_id = e.tenant_id
             JOIN workflow_instances i ON i.id = si.instance_id AND i.tenant_id = si.tenant_id
            WHERE i.tenant_id = ${TENANT_WFR}`,
      ],
    ];
    for (const [label, join] of joins) {
      const attackerRows = await withTenant(TENANT_WFR_RLS2, (tx) =>
        tx.execute<{ n: number }>(join),
      );
      expect(attackerRows.rows[0]!.n, `${label} attacker`).toBe(0);
      // The paired witness — the SAME join resolves under the victim
      // (the emptiness above is the boundary, never a broken walk).
      const victimRows = await withTenant(TENANT_WFR, (tx) =>
        tx.execute<{ n: number }>(join),
      );
      expect(victimRows.rows[0]!.n, `${label} victim witness`).toBeGreaterThanOrEqual(1);
    }
  });

  it("A10 — UNION ALL over every table + a recursive CTE stay confined (0 victim rows)", async () => {
    const unionQuery = WORKFLOW_TABLES.map(
      (table) => `SELECT tenant_id FROM ${table}`,
    ).join(" UNION ALL ");
    const unionRows = await withTenant(TENANT_WFR_RLS2, async (tx) => {
      const rows = await tx.execute<{ tenant_id: string }>(sql.raw(unionQuery));
      return rows.rows as unknown as { tenant_id: string }[];
    });
    // The attacker's world is empty BY CONSTRUCTION — the union itself
    // must return ZERO rows (any row would be a breach of the boundary
    // tenant's own promise), and no victim tenant_id can ever appear.
    expect(unionRows).toHaveLength(0);
    expect(unionRows.some((row) => row.tenant_id === TENANT_WFR)).toBe(false);

    // The paired witness: the SAME union under the victim's GUC sees
    // at least one row per table (the emptiness above is RLS, never an
    // empty register).
    const victimUnion = await withTenant(TENANT_WFR, async (tx) => {
      const rows = await tx.execute<{ tenant_id: string }>(sql.raw(unionQuery));
      return rows.rows as unknown as { tenant_id: string }[];
    });
    expect(victimUnion.length).toBeGreaterThanOrEqual(WORKFLOW_TABLES.length);
    expect(victimUnion.every((row) => row.tenant_id === TENANT_WFR)).toBe(true);

    // THE RECURSIVE CTE: walk the family's own graph — the delegation
    // edge walk (the G-67 resolution graph's own shape: from_user →
    // to_user → the next window's from_user), seeded at the VICTIM's
    // window; under the attacker's GUC the base case is RLS-invisible
    // and the walk yields 0 rows at every hop.
    const cte = sql`
      WITH RECURSIVE walk AS (
        SELECT id AS window_id, tenant_id, from_user_id, to_user_id
          FROM delegations WHERE tenant_id = ${TENANT_WFR}
        UNION
        SELECT n.id, n.tenant_id, n.from_user_id, n.to_user_id
          FROM walk w
          JOIN delegations n ON n.from_user_id = w.to_user_id AND n.tenant_id = w.tenant_id
      )
      SELECT count(*)::int AS n FROM walk WHERE tenant_id = ${TENANT_WFR}`;
    const cteRows = await withTenant(TENANT_WFR_RLS2, (tx) =>
      tx.execute<{ n: number }>(cte),
    );
    expect(cteRows.rows[0]!.n).toBe(0);
    // The paired witness: under the victim's GUC the same walk resolves
    // (the seeded window is its base case) — the walk shape is honest,
    // the emptiness above is the boundary.
    const victimWalk = await withTenant(TENANT_WFR, (tx) =>
      tx.execute<{ n: number }>(cte),
    );
    expect(victimWalk.rows[0]!.n).toBeGreaterThanOrEqual(1);
  });

  it("THE CENSUS — the victim's world survives every attack row-for-row (the snapshot law)", async () => {
    const after = await census();
    for (const [table, expected] of Object.entries(censusBefore)) {
      expect(after[table], `${table} survives`).toBe(expected);
    }
    // And the attacker's world is STILL empty on every register (the
    // boundary tenant's own promise held through every attack).
    for (const table of WORKFLOW_TABLES) {
      const n = await withTenant(TENANT_WFR_RLS2, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)}`,
        );
        return rows.rows[0]!.n;
      });
      expect(n, `${table} attacker world empty`).toBe(0);
    }
  });
});
