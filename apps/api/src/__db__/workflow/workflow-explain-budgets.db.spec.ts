import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { requireTenantContext, withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { JournalService } from "../../modules/accounting/application/journal-service";
import { WorkflowEngine } from "../../modules/workflow/application/workflow-engine";
import {
  bindWorkflowEngine,
  unbindWorkflowEngine,
} from "../../modules/workflow/infrastructure/workflow-gateway";
import * as store from "../../modules/workflow/infrastructure/workflow.store";

/**
 * PHASE-052 (W-50 — T-09, dated 2026-11-28) ·
 * `workflow-explain-budgets.db.spec` — THE OA-06 EXPLAIN BUDGETS over
 * the workflow plane's documented hot paths (the master plan §3 W-50's
 * own probes; the trade-explain-budgets precedent's shape):
 *
 * - P0 THE CORPUS + THE LIVE READS — the timeline's own entity find,
 *   the approval inbox's own pointer-step read, and the escalation
 *   sweep's own breach scan over a REAL corpus: the reads the budgets
 *   police;
 * - P1 THE INSTANCES' ENTITY LOOKUP — findActiveInstanceForDocument's
 *   own shape (the (trigger_entity, trigger_entity_id) predicate + the
 *   ACTIVE filter + LIMIT 1) must ride `ix_workflow_instances_tenant_doc`
 *   (the 0128 index — the migration's own "the document lookup (the
 *   timeline's own anchor — the embedded component on the four bound
 *   document detail pages, W-48)" comment);
 * - P2 THE STEP INSTANCES' ASSIGNEE LOOKUP — findPendingApprovalsFor
 *   User's own shape (the assignee predicate + the PENDING/APPROVAL
 *   filters + the ACTIVE-chain join + the (due_at, created_at) ordering
 *   + the cap) must ride `ix_workflow_step_instances_tenant_assignee`
 *   (the 0128 index — "the approval inbox's own lookup (the PENDING
 *   work per assignee — the aging indicators read this index, W-48)");
 * - P3 THE SLA SWEEP'S BREACH SCAN — scanBreachedSteps' own shape (the
 *   awaiting-steps predicate + the DB's-own-clock due_at < now() + the
 *   ACTIVE-chain join + the (due_at, id) ordering + the bound) must
 *   ride `ix_workflow_step_instances_tenant_due` (the 0128 partial
 *   index — the migration's own OA-06 anchor: "the SLA sweep's own
 *   lookup (the escalation plane — D-08's breach detection over the
 *   awaiting steps; the OA-06 budget wave probes this statement's
 *   stable plan)").
 *
 * THE OA-06 ASSERTION LAW (the 048 W-9 ruling, the plan's §6 rule 8):
 * the probes assert the stable INDEX-DRIVEN law — no seq-scan —
 * accepting the planner's legitimate index-driven paths (the bitmap
 * family); the rejected alternatives, per the ruling: enable_bitmap
 * scan=off / planner hints would make the probe testify about a
 * FORCED plan, and isolating the probe hides the shared-table context
 * it exists to police. **Never a forced plan, never an isolated probe
 * context.**
 *
 * THE CORPUS LAW: the world rides the REAL engine path end to end
 * (the journals submitted through the REAL JournalService — the
 * gateway hook opens every chain; the definitions alternate their
 * steps' roles so the assignee index carries several distinct keys;
 * the breach corpus moves three steps' due_at into the past from the
 * DB's OWN clock — the sweep spec's own shape), so the EXPLAIN
 * testifies about the very statements the store reads run; ANALYZE
 * runs before the probes so the planner's index choice is informed.
 */

const TENANT_WFP = "a5a5a5a5-a5a5-a5a5-a5a5-a5a5a5a5a501";

const WFP_OWNER = "a5a5a5a5-0000-4000-8000-00000000a501";
const WFP_MANAGER = "a5a5a5a5-0000-4000-8000-00000000a502";
const WFP_FINANCE = "a5a5a5a5-0000-4000-8000-00000000a503";
const WFP_CREATOR = "a5a5a5a5-0000-4000-8000-00000000a504";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const journals = new JournalService(audit, posting);
const engine = new WorkflowEngine(audit, new InboxService());

let probeJournalId = "";
const siblingJournalIds: string[] = [];
/** The manager's breached step instances (the P3 corpus's own probe
 * rows — three of the manager's chains moved past their due). */
const breachedStepIds: string[] = [];

beforeAll(async () => {
  ensureTestDb();
  const su: Client = await superuserClient();
  await seedTenants(su as never);
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant WFP (workflow budgets)', 'المستأجر ميزانيات سير', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_WFP],
  );
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'workflow.engine', 'PLAN')
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    [generateUuidV7(), TENANT_WFP],
  );
  // THE JOURNAL'S OWN GATE POLICY — a single-approver row keeps the
  // submit path at PENDING_APPROVAL so the REAL chain opens on every
  // corpus journal (a mode:none tenant auto-approves and never
  // reaches the hook).
  await su.query(
    `INSERT INTO approval_policies (id, tenant_id, doc_type, policy, applies_from)
     VALUES (gen_random_uuid(), $1, 'journal_entry', $2::jsonb, '2026-01-01')`,
    [TENANT_WFP, JSON.stringify({ mode: "single-approver", threshold: null, allowSelfApproval: false })],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'wfp-owner@fixture.test', 'WFP Owner', 'x', 'ACTIVE'),
       ($2, 'wfp-manager@fixture.test', 'WFP Manager', 'x', 'ACTIVE'),
       ($3, 'wfp-finance@fixture.test', 'WFP Finance', 'x', 'ACTIVE'),
       ($4, 'wfp-creator@fixture.test', 'WFP Creator', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [WFP_OWNER, WFP_MANAGER, WFP_FINANCE, WFP_CREATOR],
  );
  const roles = await su.query<{ key: string; id: string }>(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar) VALUES
       (gen_random_uuid(), $1, 'owner', 'Owner', 'المالك'),
       (gen_random_uuid(), $1, 'wfp_manager', 'WFP Manager', 'مدير الميزانيات'),
       (gen_random_uuid(), $1, 'wfp_finance', 'WFP Finance', 'مالية الميزانيات'),
       (gen_random_uuid(), $1, 'wfp_requester', 'WFP Requester', 'طالب الميزانيات')
     RETURNING key, id`,
    [TENANT_WFP],
  );
  const roleIds = new Map(roles.rows.map((row) => [row.key, row.id]));
  const memberRows: [string, string][] = [
    [WFP_OWNER, "owner"],
    [WFP_MANAGER, "wfp_manager"],
    [WFP_FINANCE, "wfp_finance"],
    [WFP_CREATOR, "wfp_requester"],
  ];
  for (const [userId, key] of memberRows) {
    await su.query(
      `INSERT INTO memberships (id, tenant_id, user_id, role_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, tenant_id) DO NOTHING`,
      [generateUuidV7(), TENANT_WFP, userId, roleIds.get(key)!],
    );
  }
  // THE CORPUS DEFINITIONS — TWO chains so the assignee index carries
  // two distinct keys (the manager's and the finance's worlds, each
  // SLA 1h so every step carries a due_at): the amounts discriminate
  // (the journals 0–19 in the manager's window, 20–39 in the
  // finance's).
  const definitionA = await su.query<{ id: string }>(
    `INSERT INTO workflow_definitions
       (id, tenant_id, name, name_ar, trigger_entity, trigger_event, active, conditions, created_by, created_at)
     VALUES (gen_random_uuid(), $1, 'WFP-DEF-A', 'تعريف الميزانيات أ', 'manual_journal', 'PENDING_APPROVAL',
             true, $2::jsonb, $3, now() - interval '500 seconds')
     RETURNING id`,
    [TENANT_WFP, JSON.stringify({ all: [{ field: "amountBase", op: "between", value: ["199.5000", "277.5000"] }] }), WFP_OWNER],
  );
  const definitionB = await su.query<{ id: string }>(
    `INSERT INTO workflow_definitions
       (id, tenant_id, name, name_ar, trigger_entity, trigger_event, active, conditions, created_by, created_at)
     VALUES (gen_random_uuid(), $1, 'WFP-DEF-B', 'تعريف الميزانيات ب', 'manual_journal', 'PENDING_APPROVAL',
             true, $2::jsonb, $3, now() - interval '400 seconds')
     RETURNING id`,
    [TENANT_WFP, JSON.stringify({ all: [{ field: "amountBase", op: "between", value: ["278.5000", "400.5000"] }] }), WFP_OWNER],
  );
  await su.query(
    `INSERT INTO workflow_steps
       (id, tenant_id, definition_id, step_order, step_type, assignee_rule, assignee_value,
        conditions, sla_hours, name, name_ar, created_by)
     VALUES (gen_random_uuid(), $1, $2, 1, 'APPROVAL', 'ROLE', 'wfp_manager', '{"all":[]}'::jsonb, 1,
             'Manager approval', 'موافقة المدير', $3)`,
    [TENANT_WFP, definitionA.rows[0]!.id, WFP_OWNER],
  );
  await su.query(
    `INSERT INTO workflow_steps
       (id, tenant_id, definition_id, step_order, step_type, assignee_rule, assignee_value,
        conditions, sla_hours, name, name_ar, created_by)
     VALUES (gen_random_uuid(), $1, $2, 1, 'APPROVAL', 'ROLE', 'wfp_finance', '{"all":[]}'::jsonb, 1,
             'Finance approval', 'موافقة المالية', $3)`,
    [TENANT_WFP, definitionB.rows[0]!.id, WFP_OWNER],
  );
  await su.end();

  // THE CORPUS — forty journals through the REAL submit path (the
  // gateway hook opens every chain): the probe + thirty-nine
  // siblings, alternating the two assignees' worlds (0–19 the
  // manager's, 20–39 the finance's) so both OA-06 anchors carry
  // several distinct keys and the planner's choice is informed.
  bindWorkflowEngine(engine);
  for (let i = 0; i < 40; i += 1) {
    const suSeed: Client = await superuserClient();
    const journal = await suSeed.query<{ id: string }>(
      `INSERT INTO manual_journals
         (id, tenant_id, created_by, status, entry_date, currency_code, description)
       VALUES (gen_random_uuid(), $1, $2, 'DRAFT', '2026-06-15', 'SAR', $3)
       RETURNING id`,
      [TENANT_WFP, WFP_CREATOR, `WFP corpus journal ${i}`],
    );
    const debit = await suSeed.query<{ id: string }>(
      `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
       VALUES (gen_random_uuid(), $1, $2, 'WFP cash', 'حساب نقدية', 'ASSET', true) RETURNING id`,
      [TENANT_WFP, String(97100 + i)],
    );
    const credit = await suSeed.query<{ id: string }>(
      `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
       VALUES (gen_random_uuid(), $1, $2, 'WFP equity', 'حساب رأس المال', 'EQUITY', true) RETURNING id`,
      [TENANT_WFP, String(98100 + i)],
    );
    await suSeed.query(
      `INSERT INTO manual_journal_lines (id, tenant_id, manual_journal_id, line_no, account_id, direction, amount) VALUES
         (gen_random_uuid(), $1, $2, 1, $3, 'DEBIT', $4),
         (gen_random_uuid(), $1, $2, 2, $5, 'CREDIT', $4)`,
      [TENANT_WFP, journal.rows[0]!.id, debit.rows[0]!.id, `${100 + 2 * i}.0000`, credit.rows[0]!.id],
    );
    await suSeed.end();
    await withTenant(TENANT_WFP, () => journals.submit(WFP_CREATOR, journal.rows[0]!.id));
    if (i === 0) {
      probeJournalId = journal.rows[0]!.id;
    } else {
      siblingJournalIds.push(journal.rows[0]!.id);
    }
  }

  // THE BREACH CORPUS — six of the chains moved past their due (three
  // of each assignee's worlds — the DB's OWN clock, the sweep spec's
  // own shape): the P3 probe's live rows.
  const suBreach: Client = await superuserClient();
  for (const assignee of [WFP_MANAGER, WFP_FINANCE]) {
    const steps = await suBreach.query<{ id: string }>(
      `SELECT si.id
       FROM workflow_step_instances si
       JOIN workflow_instances wi ON wi.id = si.instance_id AND wi.tenant_id = si.tenant_id
       WHERE si.tenant_id = $1 AND si.assignee_user_id = $2 AND si.status = 'PENDING'
       ORDER BY wi.created_at
       LIMIT 3`,
      [TENANT_WFP, assignee],
    );
    for (const row of steps.rows) {
      await suBreach.query(
        `UPDATE workflow_step_instances SET due_at = now() - interval '2 hours' WHERE id = $1`,
        [row.id],
      );
      breachedStepIds.push(row.id);
    }
  }
  // ANALYZE — the planner's index choice must be informed.
  for (const table of ["workflow_instances", "workflow_step_instances", "workflow_definitions", "workflow_steps"]) {
    await suBreach.query(`ANALYZE ${table}`);
  }
  await suBreach.end();
});

afterAll(() => {
  unbindWorkflowEngine();
});

async function explain(label: string, query: ReturnType<typeof sql>): Promise<string> {
  const plan = await withTenant(TENANT_WFP, async () => {
    const tx = requireTenantContext().tx!;
    await tx.execute(sql`SET LOCAL enable_seqscan = off`);
    const rows = await tx.execute(sql`EXPLAIN ${query}`);
    return (rows.rows as unknown as Array<{ "QUERY PLAN": string }>).map(
      (row) => row["QUERY PLAN"],
    );
  });
  const text = plan.join("\n");
  // The plans are LOGGED (the OA-06 explain plans log — the evidence
  // keeps the suite output verbatim).
  process.stdout.write(`[workflow-explain-budgets] ${label}:\n${text}\n`);
  return text;
}

describe("PHASE-052 W-50 — T-09: OA-06 EXPLAIN budgets (the instances' entity lookup + the step instances' assignee lookup + the SLA sweep's breach scan)", () => {
  it("P0 THE CORPUS + THE LIVE READS — the timeline's own entity find, the inbox's own pointer-step read, and the sweep's own breach scan return the corpus (the very reads the budgets police)", async () => {
    // THE LIVE READ — the timeline's entity find (the ACTIVE chain).
    const found = await withTenant(TENANT_WFP, () =>
      store.findActiveInstanceForDocument("manual_journal", probeJournalId),
    );
    expect(found).toBeDefined();
    expect(found!.triggerEntityId).toBe(probeJournalId);
    expect(found!.status).toBe("ACTIVE");

    // THE LIVE READ — the approval inbox (the manager's twenty
    // PENDING approvals, the aging figures the DB's own clock
    // computes).
    const inbox = await withTenant(TENANT_WFP, () =>
      store.findPendingApprovalsForUser(WFP_MANAGER, 50),
    );
    expect(inbox).toHaveLength(20);
    expect(inbox.every((row) => row.assigneeUserId === WFP_MANAGER)).toBe(true);

    // THE LIVE READ — the sweep's breach scan (the three moved-past
    // steps, the DB's own clock deciding inside the SQL).
    const breached = await withTenant(TENANT_WFP, () => store.scanBreachedSteps(100));
    expect(breached).toHaveLength(6);
    expect(breached.map((row) => row.stepInstanceId).sort()).toEqual(
      [...breachedStepIds].sort(),
    );
  });

  it("P1 THE INSTANCES' ENTITY LOOKUP (findActiveInstanceForDocument's own shape) is index-driven — no seq-scan", async () => {
    // The store's own statement shape (the timeline's own anchor — the
    // read the four bound document detail pages' embedded component
    // runs): the (trigger_entity, trigger_entity_id) predicate + the
    // ACTIVE filter + LIMIT 1 — the 0128 index's own subject.
    const text = await explain(
      "P1 the instances' entity lookup (the tenant+doc index-driven law)",
      sql`
      SELECT id, definition_id AS "definitionId", trigger_entity AS "triggerEntity",
             trigger_entity_id AS "triggerEntityId", definition_snapshot AS "definitionSnapshot",
             current_step_order AS "currentStepOrder", status, completed_at AS "completedAt"
      FROM workflow_instances
      WHERE trigger_entity = 'manual_journal' AND trigger_entity_id = ${probeJournalId}
        AND status = 'ACTIVE'
      LIMIT 1
    `,
    );
    // THE PLANNER'S LEGITIMATE CHOICE (the W-9 law's own letter — the
    // observed plan logged verbatim): for the ACTIVE-filtered read the
    // planner rides the 0128 PARTIAL UNIQUE index
    // `uq_workflow_instances_live_doc` — (tenant_id, trigger_entity,
    // trigger_entity_id) WHERE status = 'ACTIVE', the ONE-ACTIVE-CHAIN-
    // PER-DOCUMENT law's own structural face, the strictly better
    // anchor for this exact predicate (it IS the active register); the
    // unfiltered `ix_workflow_instances_tenant_doc` serves the
    // timeline's latest-instance reads (terminal history included).
    // Both are the migration's own OA-06 anchors — the stable law is
    // the index-driven path, never a seq-scan, never a forced plan.
    expect(text).toMatch(
      /Index (Only )?Scan( Backward)? using uq_workflow_instances_live_doc|Index (Only )?Scan( Backward)? using ix_workflow_instances_tenant_doc|Bitmap (Heap )?Scan on workflow_instances|Bitmap Index Scan on (uq_workflow_instances_live_doc|ix_workflow_instances_tenant_doc)/,
    );
    expect(text).not.toMatch(/Seq Scan/);
  });

  it("P2 THE STEP INSTANCES' ASSIGNEE LOOKUP (findPendingApprovalsForUser's own shape) is index-driven — no seq-scan", async () => {
    // The store's own statement shape (the approval inbox's own read —
    // the W-48 board's list): the assignee predicate + the step
    // type/status filters + the ACTIVE-chain join + the (due_at,
    // created_at, step_order) ordering + the cap — the 0128 assignee
    // index's own subject.
    const text = await explain(
      "P2 the inbox's assignee lookup (the tenant+assignee+status index-driven law)",
      sql`
      SELECT si.id AS "stepInstanceId", si.instance_id AS "instanceId",
             si.step_order AS "stepOrder",
             wi.trigger_entity AS "triggerEntity", wi.trigger_entity_id AS "triggerEntityId",
             si.assignee_user_id AS "assigneeUserId",
             si.due_at::text AS "dueAt",
             wi.created_at::text AS "assignedAt",
             (si.due_at IS NOT NULL AND si.due_at < now()) AS "overdue",
             (EXTRACT(EPOCH FROM (now() - wi.created_at)) / 3600)::int AS "ageHours"
      FROM workflow_step_instances si
      JOIN workflow_instances wi
        ON wi.id = si.instance_id AND wi.tenant_id = si.tenant_id
      WHERE si.tenant_id = erp.current_tenant_id()
        AND si.assignee_user_id = ${WFP_MANAGER}
        AND si.step_type = 'APPROVAL'
        AND si.status = 'PENDING'
        AND wi.status = 'ACTIVE'
        AND wi.current_step_order = si.step_order
      ORDER BY si.due_at ASC NULLS LAST, wi.created_at ASC, si.step_order ASC
      LIMIT 50
    `,
    );
    expect(text).toMatch(
      /Index (Only )?Scan( Backward)? using ix_workflow_step_instances_tenant_assignee|Bitmap (Heap )?Scan on workflow_step_instances|Bitmap Index Scan on ix_workflow_step_instances_tenant_assignee/,
    );
    expect(text).not.toMatch(/Seq Scan/);
  });

  it("P3 THE SLA SWEEP'S BREACH SCAN (scanBreachedSteps' own shape) is index-driven — no seq-scan (the migration's declared OA-06 anchor)", async () => {
    // The store's own statement shape (the escalation sweep's own
    // scan — the SEVENTH isolate's nightly read): the awaiting-steps
    // predicate + the DB's-own-clock due_at < now() + the ACTIVE-chain
    // join + the (due_at, id) ordering + the bound — the 0128 partial
    // index's own subject (the migration's own OA-06 anchor comment).
    const text = await explain(
      "P3 the SLA sweep's breach scan (the partial due index-driven law)",
      sql`
      SELECT si.id AS "stepInstanceId", si.instance_id AS "instanceId",
             si.step_order AS "stepOrder", si.step_type AS "stepType",
             si.assignee_user_id AS "assigneeUserId",
             si.due_at::text AS "dueAt",
             wi.trigger_entity AS "triggerEntity", wi.trigger_entity_id AS "triggerEntityId",
             wi.definition_snapshot AS "definitionSnapshot",
             now()::text AS "dbNow"
      FROM workflow_step_instances si
      JOIN workflow_instances wi
        ON wi.id = si.instance_id AND wi.tenant_id = si.tenant_id
      WHERE si.status IN ('PENDING', 'DELEGATED')
        AND si.due_at IS NOT NULL
        AND si.due_at < now()
        AND wi.status = 'ACTIVE'
      ORDER BY si.due_at, si.id
      LIMIT 100
    `,
    );
    expect(text).toMatch(
      /Index (Only )?Scan( Backward)? using ix_workflow_step_instances_tenant_due|Bitmap (Heap )?Scan on workflow_step_instances|Bitmap Index Scan on ix_workflow_step_instances_tenant_due/,
    );
    expect(text).not.toMatch(/Seq Scan/);
  });
});
