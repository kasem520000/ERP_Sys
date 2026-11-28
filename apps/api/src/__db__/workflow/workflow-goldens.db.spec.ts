import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";

import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { JournalService } from "../../modules/accounting/application/journal-service";
import {
  readDocumentFacts,
  WorkflowEngine,
} from "../../modules/workflow/application/workflow-engine";
import {
  bindWorkflowEngine,
  unbindWorkflowEngine,
} from "../../modules/workflow/infrastructure/workflow-gateway";
import {
  createDelegationWindow,
  endDelegationWindow,
} from "../../modules/workflow/infrastructure/delegation-service";
import * as store from "../../modules/workflow/infrastructure/workflow.store";
import {
  WorkflowInstanceImmutableError,
  WorkflowSelfApprovalBlockedError,
} from "../../modules/workflow/domain/workflow-errors";
import { onWorkflowEvent, type WorkflowEvent } from "../../modules/workflow/application/workflow-events";

/**
 * PHASE-052 (W-50 — T-09, dated 2026-11-28) · `workflow-goldens.db.spec`
 * — THE PROOF PACK'S GOLDEN TRANSCRIPTS (the 048-W14/049-W22/050-W31/
 * 051-W41 pattern: every golden is mirrored by its MANDATORY FAILURE
 * PACK — the failing shape proven WITH THE FULL PAYLOAD and the ZERO
 * RESIDUE, then the flip-and-restore through the runtime surface, and
 * the SAME act GREEN):
 *
 * - G-67 (THE GOLDEN — the reserved wording): an actor cannot approve
 *   their OWN document through a delegation chain — directly or
 *   transitively. THE GOLDEN TRANSCRIPT: the clean two-step chain
 *   (manager → finance) on the CREATOR'S journal completes through the
 *   REAL JournalService (the module's own approve acts — the gateway
 *   hook VERBATIM), the completion law lands the document APPROVED
 *   with approval_step = 2, the bus carries the full lifecycle
 *   sequence, and the terminal history freezes. THE MANDATORY FAILURE
 *   PACK: the DIRECT block (the assignee's window routing the step
 *   straight to the CREATOR — the creator's own act refused, the chain
 *   naming BOTH endpoints) + the TRANSITIVE block (the routed-back
 *   chain manager → delegate → creator — the creator's AND the
 *   manager's acts BOTH refused, the full three-hop chain named) +
 *   ZERO RESIDUE on every refusal (the step still PENDING, the chain
 *   still ACTIVE, no acted stamp) + THE FLIP-AND-RESTORE (the offending
 *   window ENDED through the runtime surface — endDelegationWindow —
 *   and the SAME manager act GREEN through the clean chain, the
 *   assignee's own stamp landing);
 * - INV-037 (THE GOLDEN — the reserved wording): terminal workflow
 *   instances are immutable. THE IMMUTABILITY GOLDEN carries the
 *   service floor (the engine's own actOnCurrentStep on the terminal
 *   instance: the typed WORKFLOW_INSTANCE_IMMUTABLE refusal WITH ITS
 *   FULL PAYLOAD — the instance, its terminal state, its stamp) + the
 *   store guard (the second stampInstanceTerminal is a NO-OP by the
 *   WHERE status = 'ACTIVE' law — the frozen record never rewrites;
 *   stampStepActed on the terminal chain's APPROVED step refuses by
 *   the PENDING/DELEGATED guard) + THE RED/GREEN INVARIANT PAIR (the
 *   RED side: every mutation path on the TERMINAL instance refused;
 *   the GREEN side: the very same paths on the ACTIVE twin land — the
 *   floor blocks ONLY the terminal shape, never the legitimate walk).
 *
 * THE DEDICATED TENANT (the engine/delegation specs' own shape):
 * TENANT_WFG with the workflow.engine entitlement; the user plane is
 * the golden's own (the manager · the finance · the delegate · the
 * creator — the CREATOR IS NEVER AN APPROVER in the clean world: the
 * two-step chain's holders are the manager and the finance roles).
 *
 * THE CLOCK LAW: the delegation windows' bounds are FIXED INPUTS
 * (±1h around the save — the user's own timestamps); the DB's own
 * now() decides which windows are LIVE, never a JS wall clock.
 */

const TENANT_WFG = "a7a7a7a7-a7a7-a7a7-a7a7-a7a7a7a7a701";

const WFG_MANAGER = "a7a7a7a7-0000-4000-8000-00000000a701";
const WFG_FINANCE = "a7a7a7a7-0000-4000-8000-00000000a702";
const WFG_DELEGATE = "a7a7a7a7-0000-4000-8000-00000000a703";
const WFG_CREATOR = "a7a7a7a7-0000-4000-8000-00000000a704";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const journals = new JournalService(audit, posting);
const engine = new WorkflowEngine(audit, new InboxService());

/** The act-time window bounds: ACTIVE NOW (±1h — fixed inputs). */
function activeWindow(): { startsAt: string; endsAt: string } {
  const now = Date.now();
  return {
    startsAt: new Date(now - 3_600_000).toISOString(),
    endsAt: new Date(now + 3_600_000).toISOString(),
  };
}

const busLog: WorkflowEvent[] = [];
function startBusCapture(): () => void {
  const offs = [
    "workflow.instance.started",
    "workflow.step.assigned",
    "workflow.step.approved",
    "workflow.step.rejected",
    "workflow.instance.completed",
    "workflow.instance.cancelled",
  ].map((topic) =>
    onWorkflowEvent(topic as WorkflowEvent["type"], (event) => {
      if ((event as { tenantId: string }).tenantId === TENANT_WFG) {
        busLog.push(event);
      }
    }),
  );
  return () => {
    for (const off of offs) off();
  };
}

let accountSeq = 0;

/** A fresh DRAFT journal world (the bridge spec's own shape): the
 * creator's own draft with a balanced DEBIT/CREDIT pair at `amount`
 * per line — the journal's amount law reads totalBaseAmount as the
 * SUM OF EVERY LINE (the W-44 facts law verbatim: a balanced pair at
 * X per line reads 2X). */
async function seedDraftJournal(
  code: string,
  creatorId: string,
  amount: string,
): Promise<string> {
  const su: Client = await superuserClient();
  accountSeq += 1;
  const journal = await su.query<{ id: string }>(
    `INSERT INTO manual_journals
       (id, tenant_id, created_by, status, entry_date, currency_code, description)
     VALUES (gen_random_uuid(), $1, $2, 'DRAFT', '2026-06-15', 'SAR', $3)
     RETURNING id`,
    [TENANT_WFG, creatorId, `WFG journal ${code}`],
  );
  const debit = await su.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES (gen_random_uuid(), $1, $2, 'WFG cash', 'حساب نقدية', 'ASSET', true) RETURNING id`,
    [TENANT_WFG, String(91000 + accountSeq)],
  );
  const credit = await su.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES (gen_random_uuid(), $1, $2, 'WFG equity', 'حساب رأس المال', 'EQUITY', true) RETURNING id`,
    [TENANT_WFG, String(92000 + accountSeq)],
  );
  await su.query(
    `INSERT INTO manual_journal_lines (id, tenant_id, manual_journal_id, line_no, account_id, direction, amount) VALUES
       (gen_random_uuid(), $1, $2, 1, $3, 'DEBIT', $4),
       (gen_random_uuid(), $1, $2, 2, $5, 'CREDIT', $4)`,
    [TENANT_WFG, journal.rows[0]!.id, debit.rows[0]!.id, amount, credit.rows[0]!.id],
  );
  await su.end();
  return journal.rows[0]!.id;
}

/** The arm's own definition world: the two-step chain (manager →
 * finance), discriminated by the journal's amount window (the per-arm
 * law — a later arm's journal never matches an earlier arm's
 * definition). */
async function seedTwoStepChain(code: string, amountBase: number): Promise<string> {
  const su: Client = await superuserClient();
  const definition = await su.query<{ id: string }>(
    `INSERT INTO workflow_definitions
       (id, tenant_id, name, name_ar, trigger_entity, trigger_event, active, conditions, created_by, created_at)
     VALUES (gen_random_uuid(), $1, $2, $3, 'manual_journal', 'PENDING_APPROVAL', true, $4::jsonb, $5,
             now() - interval '400 seconds')
     RETURNING id`,
    [
      TENANT_WFG,
      `WFG-DEF-${code}`,
      `تعريف ذهبي ${code}`,
      JSON.stringify({
        all: [
          {
            field: "amountBase",
            op: "between",
            value: [`${(amountBase - 0.5).toFixed(4)}`, `${(amountBase + 0.5).toFixed(4)}`],
          },
        ],
      }),
      WFG_MANAGER,
    ],
  );
  await su.query(
    `INSERT INTO workflow_steps
       (id, tenant_id, definition_id, step_order, step_type, assignee_rule, assignee_value,
        conditions, sla_hours, name, name_ar, created_by)
     VALUES
       (gen_random_uuid(), $1, $2, 1, 'APPROVAL', 'ROLE', 'wfg_manager', '{"all":[]}'::jsonb, NULL,
        'Manager approval', 'موافقة المدير', $3),
       (gen_random_uuid(), $1, $2, 2, 'APPROVAL', 'ROLE', 'wfg_finance', '{"all":[]}'::jsonb, NULL,
        'Finance approval', 'موافقة المالية', $3)`,
    [TENANT_WFG, definition.rows[0]!.id, WFG_MANAGER],
  );
  await su.end();
  return definition.rows[0]!.id;
}

/** The journal's chain state (the instance + its step rows, the
 * timeline's own read). */
async function chainState(journalId: string): Promise<{
  instance: { id: string; status: string; completedAt: string | null; currentStepOrder: number | null };
  steps: { stepOrder: number; status: string; assigneeUserId: string; actedBy: string | null; delegatedTo: string | null }[];
}> {
  const su: Client = await superuserClient();
  const instance = await su.query<{
    id: string; status: string; completedAt: string | null; currentStepOrder: number | null;
  }>(
    `SELECT id, status, completed_at AS "completedAt", current_step_order AS "currentStepOrder"
     FROM workflow_instances
     WHERE tenant_id = $1 AND trigger_entity = 'manual_journal' AND trigger_entity_id = $2
     ORDER BY created_at DESC LIMIT 1`,
    [TENANT_WFG, journalId],
  );
  const steps = await su.query<{
    stepOrder: number; status: string; assigneeUserId: string;
    actedBy: string | null; delegatedTo: string | null;
  }>(
    `SELECT step_order AS "stepOrder", status, assignee_user_id AS "assigneeUserId",
            acted_by AS "actedBy", delegated_to AS "delegatedTo"
     FROM workflow_step_instances WHERE tenant_id = $1 AND instance_id = $2
     ORDER BY step_order`,
    [TENANT_WFG, instance.rows[0]!.id],
  );
  await su.end();
  return { instance: instance.rows[0]!, steps: steps.rows };
}

/** The step instance id by order (the store-guard probe's helper). */
async function stepIdOf(instanceId: string, stepOrder: number): Promise<string> {
  const su: Client = await superuserClient();
  const rows = await su.query<{ id: string }>(
    `SELECT id FROM workflow_step_instances
     WHERE tenant_id = $1 AND instance_id = $2 AND step_order = $3`,
    [TENANT_WFG, instanceId, stepOrder],
  );
  await su.end();
  return rows.rows[0]!.id;
}

beforeAll(async () => {
  ensureTestDb();
  const su: Client = await superuserClient();
  await seedTenants(su as never);
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant WFG (workflow goldens)', 'المستأجر ذهبي سير', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_WFG],
  );
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'workflow.engine', 'PLAN')
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    [generateUuidV7(), TENANT_WFG],
  );
  // THE JOURNAL'S OWN GATE POLICY — the module's submit reads the
  // policy plane FIRST (a mode:none tenant AUTO-APPROVES and never
  // reaches the workflow hook): a single-approver row keeps the
  // submit path at PENDING_APPROVAL so the chain opens (the chain's
  // own gating supersedes the legacy ladder — the W-46 completion
  // law; the legacy path never fires while a chain exists).
  await su.query(
    `INSERT INTO approval_policies (id, tenant_id, doc_type, policy, applies_from)
     VALUES (gen_random_uuid(), $1, 'journal_entry', $2::jsonb, '2026-01-01')`,
    [TENANT_WFG, JSON.stringify({ mode: "single-approver", threshold: null, allowSelfApproval: false })],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'wfg-manager@fixture.test', 'WFG Manager', 'x', 'ACTIVE'),
       ($2, 'wfg-finance@fixture.test', 'WFG Finance', 'x', 'ACTIVE'),
       ($3, 'wfg-delegate@fixture.test', 'WFG Delegate', 'x', 'ACTIVE'),
       ($4, 'wfg-creator@fixture.test', 'WFG Creator', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [WFG_MANAGER, WFG_FINANCE, WFG_DELEGATE, WFG_CREATOR],
  );
  const roles = await su.query<{ key: string; id: string }>(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar) VALUES
       (gen_random_uuid(), $1, 'wfg_manager', 'WFG Manager', 'مدير الذهبي'),
       (gen_random_uuid(), $1, 'wfg_finance', 'WFG Finance', 'مالية الذهبي'),
       (gen_random_uuid(), $1, 'wfg_requester', 'WFG Requester', 'طالب الذهبي')
     RETURNING key, id`,
    [TENANT_WFG],
  );
  const roleIds = new Map(roles.rows.map((row) => [row.key, row.id]));
  const memberRows: [string, string][] = [
    [WFG_MANAGER, "wfg_manager"],
    [WFG_FINANCE, "wfg_finance"],
    [WFG_CREATOR, "wfg_requester"],
  ];
  for (const [userId, key] of memberRows) {
    await su.query(
      `INSERT INTO memberships (id, tenant_id, user_id, role_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, tenant_id) DO NOTHING`,
      [generateUuidV7(), TENANT_WFG, userId, roleIds.get(key)!],
    );
  }
  await su.end();
  bindWorkflowEngine(engine);
});

afterAll(() => {
  unbindWorkflowEngine();
});

// ── the goldens ───────────────────────────────────────────────────────

describe("PHASE-052 W-50 — T-09: the golden transcripts (G-67's self-approval block + INV-037's terminal immutability)", () => {
  it("(1) G-67 THE GOLDEN TRANSCRIPT — the clean two-step chain (manager → finance) on the creator's journal: both acts GREEN through the REAL JournalService, the completion law lands the document APPROVED at approval_step 2, the bus carries the full lifecycle, and the terminal history freezes", async () => {
    // The golden's own world: the amount window discriminates this
    // arm's journal (2 lines × 1000.0000 = 2000.0000 total).
    await seedTwoStepChain("GT", 2000);
    const journalId = await seedDraftJournal("GT", WFG_CREATOR, "1000.0000");

    // THE SUBMIT — the module's own act opens the chain (the gateway
    // hook VERBATIM): the instance ACTIVE at step 1, the manager's
    // step PENDING.
    const stopBus = startBusCapture();
    busLog.length = 0;
    await withTenant(TENANT_WFG, () => journals.submit(WFG_CREATOR, journalId));
    let state = await chainState(journalId);
    expect(state.instance.status).toBe("ACTIVE");
    expect(state.instance.currentStepOrder).toBe(1);
    expect(state.steps).toHaveLength(2);
    expect(state.steps[0]).toMatchObject({
      status: "PENDING", assigneeUserId: WFG_MANAGER, actedBy: null,
    });

    // THE MANAGER'S ACT (GREEN — the manager is not the creator, the
    // clean chain's first rung): the mid-chain verdict.
    const step1 = await withTenant(TENANT_WFG, () => journals.approve(WFG_MANAGER, journalId));
    expect(step1.status).toBe("PENDING_APPROVAL");
    // The mid-chain shape: the awaiting document's own counter stays 0
    // (the chain's step stamp is the act's proof; approval_step lands
    // at the completion with the chain's own figure — the parity law).
    expect(step1.approvalStep).toBe(0);
    state = await chainState(journalId);
    expect(state.steps[0]).toMatchObject({ status: "APPROVED", actedBy: WFG_MANAGER });
    expect(state.steps[1]).toMatchObject({ status: "PENDING", assigneeUserId: WFG_FINANCE });

    // THE FINANCE'S ACT (GREEN — the final rung): the completion law —
    // the document lands APPROVED with the chain's own figure.
    const step2 = await withTenant(TENANT_WFG, () => journals.approve(WFG_FINANCE, journalId));
    expect(step2.status).toBe("APPROVED");
    expect(step2.approvalStep).toBe(2);

    // THE TERMINAL HISTORY (INV-037's frozen record — the timeline's
    // own read): the instance COMPLETED with its stamp, both steps
    // APPROVED with their actors.
    state = await chainState(journalId);
    expect(state.instance.status).toBe("COMPLETED");
    expect(state.instance.completedAt).not.toBeNull();
    expect(state.instance.currentStepOrder).toBeNull();
    expect(state.steps[0]).toMatchObject({ status: "APPROVED", actedBy: WFG_MANAGER });
    expect(state.steps[1]).toMatchObject({ status: "APPROVED", actedBy: WFG_FINANCE });

    // THE BUS — the golden's full lifecycle sequence VERBATIM (the
    // 055 handoff surface's own transcript: the open announces the
    // first rung; each act approves then announces the next; the
    // final act completes).
    stopBus();
    expect(busLog.map((event) => event.type)).toEqual([
      "workflow.instance.started",
      "workflow.step.assigned",
      "workflow.step.approved",
      "workflow.step.assigned",
      "workflow.step.approved",
      "workflow.instance.completed",
    ]);

    // THE AUDIT TRAIL — the module's own journal_approved seal after
    // the chain's completion law (the completion law's own evidence).
    const su: Client = await superuserClient();
    const seals = await su.query<{ action: string; n: number }>(
      `SELECT action, count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND entity_type = 'manual_journal' AND entity_id = $2
         AND action IN ('workflow.step_approved', 'workflow.chain_completed', 'accounting.journal_approved')
       GROUP BY action ORDER BY action`,
      [TENANT_WFG, journalId],
    );
    await su.end();
    const sealMap = new Map(seals.rows.map((row) => [row.action, row.n]));
    expect(sealMap.get("workflow.step_approved")).toBe(2);
    expect(sealMap.get("workflow.chain_completed")).toBe(1);
    expect(sealMap.get("accounting.journal_approved")).toBe(1);
  });

  it("(2) G-67's MANDATORY FAILURE PACK — the DIRECT block (the window routing the step straight to the creator) + the TRANSITIVE block (the routed-back chain manager → delegate → creator), both with the FULL PAYLOAD and ZERO RESIDUE, then the flip-and-restore (the offending window ended through the runtime surface) and the SAME manager act GREEN through the clean chain", async () => {
    // The failure pack's own world (the per-arm law: its own journal
    // and its own definition — 2 lines × 1500.0000 = 3000.0000).
    await seedTwoStepChain("FP", 3000);
    const journalId = await seedDraftJournal("FP", WFG_CREATOR, "1500.0000");
    await withTenant(TENANT_WFG, () => journals.submit(WFG_CREATOR, journalId));

    // ── THE DIRECT BLOCK ────────────────────────────────────────────
    // The manager's ACTIVE ALL-scope window naming the CREATOR as the
    // delegate: the step's resolution chain is manager → creator —
    // the effective actor IS the document's creator.
    const window = activeWindow();
    const directWindow = await withTenant(TENANT_WFG, () =>
      createDelegationWindow({
        actorId: WFG_MANAGER, fromUserId: WFG_MANAGER, toUserId: WFG_CREATOR,
        scopeKind: "ALL", scopeValue: null,
        startsAt: window.startsAt, endsAt: window.endsAt,
      }),
    );
    expect(directWindow).toBeDefined();

    // The CREATOR acts on his own document through the chain: BLOCKED
    // — the typed refusal WITH ITS FULL PAYLOAD (the chain naming the
    // walk and BOTH endpoints: the document creator and the actor).
    const directRefused = await withTenant(TENANT_WFG, () =>
      journals.approve(WFG_CREATOR, journalId).catch((error: unknown) => error),
    );
    expect(directRefused).toBeInstanceOf(WorkflowSelfApprovalBlockedError);
    const direct = directRefused as WorkflowSelfApprovalBlockedError;
    expect(direct.code).toBe("WORKFLOW_SELF_APPROVAL_BLOCKED");
    expect(direct.details?.chain).toEqual([WFG_MANAGER, WFG_CREATOR]);
    expect(direct.details?.documentCreatorId).toBe(WFG_CREATOR);
    expect(direct.details?.actorId).toBe(WFG_CREATOR);

    // ZERO RESIDUE: the step still PENDING, the chain still ACTIVE.
    let state = await chainState(journalId);
    expect(state.instance.status).toBe("ACTIVE");
    expect(state.steps[0]).toMatchObject({ status: "PENDING", actedBy: null, delegatedTo: null });

    // ── THE TRANSITIVE BLOCK ────────────────────────────────────────
    // The routed-back chain: manager → delegate AND delegate →
    // creator (the non-cyclic shape the save-time graph legitimately
    // admits — the delegate's own step-away is legal; the BLOCK is
    // the act-time law's own). The manager's direct window is ended
    // first (the runtime surface), then the two-hop chain is built.
    const now = Date.now();
    const ended = await withTenant(TENANT_WFG, () =>
      endDelegationWindow({
        actorId: WFG_MANAGER, windowId: directWindow!.id,
        endsAt: new Date(now - 60_000).toISOString(),
      }),
    );
    expect(ended).toBeDefined();
    await withTenant(TENANT_WFG, () =>
      createDelegationWindow({
        actorId: WFG_MANAGER, fromUserId: WFG_MANAGER, toUserId: WFG_DELEGATE,
        scopeKind: "ALL", scopeValue: null,
        startsAt: window.startsAt, endsAt: window.endsAt,
      }),
    );
    await withTenant(TENANT_WFG, () =>
      createDelegationWindow({
        actorId: WFG_DELEGATE, fromUserId: WFG_DELEGATE, toUserId: WFG_CREATOR,
        scopeKind: "ALL", scopeValue: null,
        startsAt: window.startsAt, endsAt: window.endsAt,
      }),
    );

    // The CREATOR acts (the chain's terminal through both hops):
    // BLOCKED — the full three-hop chain named.
    const transitiveRefused = await withTenant(TENANT_WFG, () =>
      journals.approve(WFG_CREATOR, journalId).catch((error: unknown) => error),
    );
    expect(transitiveRefused).toBeInstanceOf(WorkflowSelfApprovalBlockedError);
    const transitive = transitiveRefused as WorkflowSelfApprovalBlockedError;
    expect(transitive.code).toBe("WORKFLOW_SELF_APPROVAL_BLOCKED");
    expect(transitive.details?.chain).toEqual([WFG_MANAGER, WFG_DELEGATE, WFG_CREATOR]);
    expect(transitive.details?.documentCreatorId).toBe(WFG_CREATOR);
    expect(transitive.details?.actorId).toBe(WFG_CREATOR);

    // The MANAGER's own act is BLOCKED TOO — the chain's terminal (the
    // effective actor) is the creator regardless of who physically
    // acts; the routed-back shape makes the creator the approver the
    // chain would produce.
    const managerRefused = await withTenant(TENANT_WFG, () =>
      journals.approve(WFG_MANAGER, journalId).catch((error: unknown) => error),
    );
    expect(managerRefused).toBeInstanceOf(WorkflowSelfApprovalBlockedError);

    // ZERO RESIDUE: the step still PENDING, the chain still ACTIVE.
    state = await chainState(journalId);
    expect(state.instance.status).toBe("ACTIVE");
    expect(state.steps[0]).toMatchObject({ status: "PENDING", actedBy: null, delegatedTo: null });

    // ── THE FLIP-AND-RESTORE ────────────────────────────────────────
    // The offending window (delegate → creator) is ENDED through the
    // runtime surface; the resolution chain is now manager → delegate
    // (the clean chain — the chain's terminal is the DELEGATE, never
    // the creator), and the VERY manager act that was refused runs
    // GREEN (the assignee's own act lands with his own stamp).
    const su: Client = await superuserClient();
    const delegateToCreator = await su.query<{ id: string }>(
      `SELECT id FROM delegations
       WHERE tenant_id = $1 AND from_user_id = $2 AND to_user_id = $3
       ORDER BY created_at DESC LIMIT 1`,
      [TENANT_WFG, WFG_DELEGATE, WFG_CREATOR],
    );
    await su.end();
    const restored = await withTenant(TENANT_WFG, () =>
      endDelegationWindow({
        actorId: WFG_DELEGATE, windowId: delegateToCreator.rows[0]!.id,
        endsAt: new Date(now - 30_000).toISOString(),
      }),
    );
    expect(restored).toBeDefined();

    // THE SAME ACT GREEN — the manager's approve (the very act the
    // transitive block refused): the step APPROVED through the clean
    // chain, the document still PENDING_APPROVAL at the chain's
    // mid-rung.
    const greenAct = await withTenant(TENANT_WFG, () => journals.approve(WFG_MANAGER, journalId));
    expect(greenAct.status).toBe("PENDING_APPROVAL");
    expect(greenAct.approvalStep).toBe(0);
    state = await chainState(journalId);
    expect(state.steps[0]).toMatchObject({ status: "APPROVED", actedBy: WFG_MANAGER });

    // The clean chain walks home: the finance's rung completes the
    // chain and the document lands APPROVED at the chain's figure —
    // the golden's own ending, the same law as arm (1).
    const final = await withTenant(TENANT_WFG, () => journals.approve(WFG_FINANCE, journalId));
    expect(final.status).toBe("APPROVED");
    expect(final.approvalStep).toBe(2);
  });

  it("(3) INV-037 THE IMMUTABILITY GOLDEN — the RED/GREEN invariant pair: the terminal instance's every mutation path refused (the service floor's typed WORKFLOW_INSTANCE_IMMUTABLE with its FULL PAYLOAD + the store guard's no-op stamps), the very same paths GREEN on the ACTIVE twin, and the frozen history rendered VERBATIM", async () => {
    // THE TERMINAL WORLD (the per-arm law): its own completed chain —
    // 2 lines × 2500.0000 = 5000.0000.
    await seedTwoStepChain("INV", 5000);
    const terminalJournal = await seedDraftJournal("INV", WFG_CREATOR, "2500.0000");
    await withTenant(TENANT_WFG, () => journals.submit(WFG_CREATOR, terminalJournal));
    await withTenant(TENANT_WFG, () => journals.approve(WFG_MANAGER, terminalJournal));
    await withTenant(TENANT_WFG, () => journals.approve(WFG_FINANCE, terminalJournal));
    const terminal = await chainState(terminalJournal);
    expect(terminal.instance.status).toBe("COMPLETED");

    // THE ACTIVE TWIN — the same shape, one rung from home (the
    // GREEN side's own world: the very same mutation paths on an
    // ACTIVE instance must land).
    const activeJournal = await seedDraftJournal("INV2", WFG_CREATOR, "2500.0000");
    await withTenant(TENANT_WFG, () => journals.submit(WFG_CREATOR, activeJournal));
    await withTenant(TENANT_WFG, () => journals.approve(WFG_MANAGER, activeJournal));
    const active = await chainState(activeJournal);
    expect(active.instance.status).toBe("ACTIVE");
    expect(active.steps[1]).toMatchObject({ status: "PENDING", assigneeUserId: WFG_FINANCE });

    // ── THE RED SIDE — the service floor ────────────────────────────
    // The engine's own actOnCurrentStep on the TERMINAL instance: the
    // typed WORKFLOW_INSTANCE_IMMUTABLE refusal WITH ITS FULL PAYLOAD
    // (the instance, its terminal state, its stamp).
    const terminalRow = await withTenant(TENANT_WFG, () =>
      store.findInstanceById(terminal.instance.id),
    );
    expect(terminalRow).toBeDefined();
    const terminalFacts = await withTenant(TENANT_WFG, () =>
      readDocumentFacts("manual_journal", terminalJournal),
    );
    const refused = await withTenant(TENANT_WFG, () =>
      engine
        .actOnCurrentStep({
          instance: terminalRow!,
          actorId: WFG_FINANCE,
          verdict: "APPROVE",
          comment: "the terminal mutation attempt",
          facts: terminalFacts,
        })
        .catch((error: unknown) => error),
    );
    expect(refused).toBeInstanceOf(WorkflowInstanceImmutableError);
    const immutable = refused as WorkflowInstanceImmutableError;
    expect(immutable.code).toBe("WORKFLOW_INSTANCE_IMMUTABLE");
    expect(immutable.details?.instanceId).toBe(terminal.instance.id);
    expect(immutable.details?.status).toBe("COMPLETED");
    // The stamp's own payload law: the refusal carries the terminal
    // stamp VERBATIM (the pg text and the fold's read of the same
    // column — the times equal to the millisecond pg stored).
    expect(
      new Date(immutable.details?.completedAt as unknown as string | Date).getTime(),
    ).toBe(
      new Date(terminal.instance.completedAt as unknown as string | Date).getTime(),
    );

    // ── THE RED SIDE — the store guard ──────────────────────────────
    // The second stampInstanceTerminal is a NO-OP (the WHERE
    // status = 'ACTIVE' law — the frozen record never rewrites;
    // INV-037's own structural face at the store floor).
    const reStamp = await withTenant(TENANT_WFG, () =>
      store.stampInstanceTerminal({
        instanceId: terminal.instance.id, status: "COMPLETED",
        completedAt: new Date().toISOString(),
      }),
    );
    expect(reStamp).toBeUndefined();
    // stampStepActed on the terminal chain's APPROVED step refuses by
    // the PENDING/DELEGATED guard (the CAS single-use law's own face).
    const firstStepId = await stepIdOf(terminal.instance.id, 1);
    const reAct = await withTenant(TENANT_WFG, () =>
      store.stampStepActed({
        stepInstanceId: firstStepId,
        status: "APPROVED",
        actedAt: new Date().toISOString(),
        actedBy: WFG_MANAGER,
        comment: "the replay attempt",
        actedThroughDelegate: null,
      }),
    );
    expect(reAct).toBeUndefined();

    // THE FROZEN RECORD — after every refused mutation path the
    // terminal history renders VERBATIM (the timeline's own read:
    // both rungs APPROVED with their original actors, the stamp
    // untouched — the re-stamp never landed).
    const frozen = await chainState(terminalJournal);
    expect(
      new Date(frozen.instance.completedAt as unknown as string | Date).getTime(),
    ).toBe(
      new Date(terminal.instance.completedAt as unknown as string | Date).getTime(),
    );
    expect(frozen.steps[0]).toMatchObject({ status: "APPROVED", actedBy: WFG_MANAGER });
    expect(frozen.steps[1]).toMatchObject({ status: "APPROVED", actedBy: WFG_FINANCE });

    // ── THE GREEN SIDE — the invariant pair's other member ──────────
    // The VERY SAME mutation paths on the ACTIVE twin land: the act
    // through the engine's own surface walks the pointer and the
    // terminal stamp fires ONCE (the store guard passes the ACTIVE
    // instance by construction — the floor blocks ONLY the terminal
    // shape, never the legitimate walk).
    const activeRow = await withTenant(TENANT_WFG, () =>
      store.findInstanceById(active.instance.id),
    );
    const activeFacts = await withTenant(TENANT_WFG, () =>
      readDocumentFacts("manual_journal", activeJournal),
    );
    const walked = await withTenant(TENANT_WFG, () =>
      engine.actOnCurrentStep({
        instance: activeRow!,
        actorId: WFG_FINANCE,
        verdict: "APPROVE",
        comment: "the green side's own act",
        facts: activeFacts,
      }),
    );
    expect(walked.completed).toBe(true);
    const greenTerminal = await chainState(activeJournal);
    expect(greenTerminal.instance.status).toBe("COMPLETED");
    expect(greenTerminal.steps[1]).toMatchObject({ status: "APPROVED", actedBy: WFG_FINANCE });
  });
});
