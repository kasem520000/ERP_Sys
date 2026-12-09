import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-146 — T-13b, CR-46 L1-13/L1-17/L1-19, dated 2026-12-09):
 * THE V3.1 REGISTERS STORE — the ONLY writer of `signing_authority_rules`
 * (the L1-13 consolidated matrix), `board_resolutions` (the L1-17
 * register), and `contract_obligations` (the L1-19 register) — 0186's own
 * tables, the W-133 foundation. Every statement runs in the caller's
 * ambient tenant UoW (the stores-before pattern; the signature store's
 * own class).
 *
 * THE RESOLUTIONS' APPEND-ONLY AMENDMENTS: an amendment ADDS its entry to
 * the jsonb array ({at, by, text}) — the store exposes no rewrite path;
 * the RESIDED terminal is the register's own act.
 *
 * THE OBLIGATIONS' ALERT AXIS: `next_due_at` + `last_alert_at` — the
 * renewal/expiry alert sweep's own read (feeding the notification
 * center through the 041 ports — the 'governance' category the 0191
 * widening added).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("v3.1 register access requires an ambient tenant scope");
  }
  return context.tx;
}

// ---------------------------------------------------------------------------
// 1. The signing-authority rules (L1-13).
// ---------------------------------------------------------------------------

export interface AuthorityRuleRow {
  readonly id: string;
  readonly ruleNo: string;
  readonly roleKey: string;
  readonly documentType: string;
  readonly amountCeiling: string | null;
  readonly currency: string;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly delegation: Record<string, unknown> | null;
  readonly sourcePolicyRef: string | null;
  readonly active: boolean;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const AUTHORITY_COLUMNS = sql`id, rule_no AS "ruleNo", role_key AS "roleKey",
  document_type AS "documentType", amount_ceiling::text AS "amountCeiling", currency,
  effective_from AS "effectiveFrom", effective_to AS "effectiveTo", delegation,
  source_policy_ref AS "sourcePolicyRef", active, notes,
  created_at AS "createdAt", updated_at AS "updatedAt", version`;

export async function nextAuthorityRuleNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "signing_authority_rules"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `SA-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export async function insertAuthorityRule(
  tx: TenantDb,
  input: {
    readonly roleKey: string;
    readonly documentType: string;
    readonly amountCeiling: string | null;
    readonly currency: string;
    readonly effectiveFrom: string;
    readonly effectiveTo: string | null;
    readonly delegation: Record<string, unknown> | null;
    readonly sourcePolicyRef: string | null;
    readonly notes: string | null;
    readonly createdBy: string | null;
  },
): Promise<string> {
  const id = generateUuidV7();
  const ruleNo = await nextAuthorityRuleNo(tx);
  await tx.execute(sql`
    INSERT INTO "signing_authority_rules" ("id", "tenant_id", "created_by", "rule_no",
      "role_key", "document_type", "amount_ceiling", "currency", "effective_from",
      "effective_to", "delegation", "source_policy_ref", "notes")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${ruleNo},
      ${input.roleKey}, ${input.documentType},
      ${input.amountCeiling === null ? null : sql`${input.amountCeiling}::numeric`},
      ${input.currency}, ${input.effectiveFrom}::date,
      ${input.effectiveTo === null ? null : sql`${input.effectiveTo}::date`},
      ${input.delegation === null ? null : sql`${JSON.stringify(input.delegation)}::jsonb`},
      ${input.sourcePolicyRef}, ${input.notes})
  `);
  return id;
}

export async function findAuthorityRuleById(
  id: string,
): Promise<AuthorityRuleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${AUTHORITY_COLUMNS} FROM "signing_authority_rules" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as AuthorityRuleRow[])[0];
}

export async function listAuthorityRules(
  filter?: { readonly activeOnly?: boolean },
): Promise<readonly AuthorityRuleRow[]> {
  const clause = filter?.activeOnly === true ? sql`active` : sql`TRUE`;
  const rows = await tenantTx().execute(sql`
    SELECT ${AUTHORITY_COLUMNS} FROM "signing_authority_rules"
    WHERE ${clause}
    ORDER BY "created_at", "id"
  `);
  return rows.rows as unknown as AuthorityRuleRow[];
}

/**
 * THE EFFECTIVE RESOLUTION READ (the evaluation's own seam): the ACTIVE
 * rules for the (role, document type) pair effective TODAY — the
 * delegation-aware read (an expired delegation never matches: the SQL
 * drops the expired entries at the seam, the auto-expiring law).
 */
export async function findEffectiveRules(
  roleKey: string,
  documentType: string,
): Promise<readonly AuthorityRuleRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${AUTHORITY_COLUMNS} FROM "signing_authority_rules"
    WHERE tenant_id = ${requireTenantContext().tenantId}
      AND active
      AND effective_from <= CURRENT_DATE
      AND (effective_to IS NULL OR effective_to >= CURRENT_DATE)
      AND (
        (role_key = ${roleKey} AND document_type = ${documentType})
        OR (
          delegation IS NOT NULL
          AND delegation->>'delegateeRole' = ${roleKey}
          AND (delegation->>'scope' = '*' OR delegation->>'scope' = ${documentType})
          AND (delegation->>'expiresAt')::timestamptz > now()
        )
      )
    ORDER BY "created_at", "id"
  `);
  return rows.rows as unknown as AuthorityRuleRow[];
}

/** The doc-type coverage probe (the matrix-covered reading: does ANY
 * active rule exist for the document type?). */
export async function documentTypeCovered(documentType: string): Promise<boolean> {
  const rows = await tenantTx().execute(sql`
    SELECT 1 FROM "signing_authority_rules"
    WHERE tenant_id = ${requireTenantContext().tenantId}
      AND active
      AND document_type = ${documentType}
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

export async function updateAuthorityRule(
  id: string,
  input: {
    readonly amountCeiling?: string | null;
    readonly effectiveTo?: string | null;
    readonly delegation?: Record<string, unknown> | null;
    readonly active?: boolean;
    readonly notes?: string | null;
    readonly updatedBy: string | null;
  },
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "signing_authority_rules" SET
      amount_ceiling = COALESCE(${input.amountCeiling === undefined ? null : sql`${input.amountCeiling}::numeric`}, amount_ceiling),
      effective_to = COALESCE(${input.effectiveTo === undefined ? null : sql`${input.effectiveTo}::date`}, effective_to),
      delegation = COALESCE(${input.delegation === undefined ? null : sql`${JSON.stringify(input.delegation)}::jsonb`}, delegation),
      active = COALESCE(${input.active ?? null}, active),
      notes = COALESCE(${input.notes ?? null}, notes),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}

// ---------------------------------------------------------------------------
// 2. The board resolutions (L1-17).
// ---------------------------------------------------------------------------

export type ResolutionStatus = "DRAFT" | "ADOPTED" | "RESIDED";

export interface ResolutionAmendment {
  readonly at: string;
  readonly by: string | null;
  readonly text: string;
}

export interface ResolutionRow {
  readonly id: string;
  readonly resolutionNo: string;
  readonly meetingDate: string;
  readonly title: string;
  readonly titleAr: string | null;
  readonly resolutionText: string;
  readonly resolutionTextAr: string | null;
  readonly effectiveDate: string;
  readonly status: ResolutionStatus;
  readonly attachments: readonly unknown[];
  readonly authorizedTransactions: readonly unknown[];
  readonly amendments: readonly ResolutionAmendment[];
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const RESOLUTION_COLUMNS = sql`id, resolution_no AS "resolutionNo", meeting_date AS "meetingDate",
  title, title_ar AS "titleAr", resolution_text AS "resolutionText",
  resolution_text_ar AS "resolutionTextAr", effective_date AS "effectiveDate", status,
  attachments, authorized_transactions AS "authorizedTransactions", amendments, notes,
  created_at AS "createdAt", updated_at AS "updatedAt", version`;

export async function nextResolutionNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "board_resolutions"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `BRV-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export async function insertResolution(
  tx: TenantDb,
  input: {
    readonly meetingDate: string;
    readonly title: string;
    readonly titleAr: string | null;
    readonly resolutionText: string;
    readonly resolutionTextAr: string | null;
    readonly effectiveDate: string;
    readonly status: ResolutionStatus;
    readonly notes: string | null;
    readonly createdBy: string | null;
  },
): Promise<string> {
  const id = generateUuidV7();
  const resolutionNo = await nextResolutionNo(tx);
  await tx.execute(sql`
    INSERT INTO "board_resolutions" ("id", "tenant_id", "created_by", "resolution_no",
      "meeting_date", "title", "title_ar", "resolution_text", "resolution_text_ar",
      "effective_date", "status", "notes")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${resolutionNo},
      ${input.meetingDate}::date, ${input.title}, ${input.titleAr}, ${input.resolutionText},
      ${input.resolutionTextAr}, ${input.effectiveDate}::date, ${input.status}, ${input.notes})
  `);
  return id;
}

export async function findResolutionById(id: string): Promise<ResolutionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RESOLUTION_COLUMNS} FROM "board_resolutions" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as ResolutionRow[])[0];
}

export async function listResolutions(filter?: {
  readonly status?: ResolutionStatus;
}): Promise<readonly ResolutionRow[]> {
  const clause = filter?.status === undefined ? sql`TRUE` : sql`status = ${filter.status}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${RESOLUTION_COLUMNS} FROM "board_resolutions"
    WHERE ${clause}
    ORDER BY "meeting_date" DESC, "id"
  `);
  return rows.rows as unknown as ResolutionRow[];
}

export async function updateResolution(
  id: string,
  input: {
    readonly status?: ResolutionStatus;
    readonly amendments?: readonly ResolutionAmendment[];
    readonly notes?: string | null;
    readonly updatedBy: string | null;
  },
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "board_resolutions" SET
      status = COALESCE(${input.status ?? null}, status),
      amendments = COALESCE(${input.amendments === undefined ? null : sql`${JSON.stringify(input.amendments)}::jsonb`}, amendments),
      notes = COALESCE(${input.notes ?? null}, notes),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}

// ---------------------------------------------------------------------------
// 3. The contract obligations (L1-19).
// ---------------------------------------------------------------------------

export type ObligationStatus = "ACTIVE" | "FULFILLED" | "BREACHED" | "TERMINATED" | "EXPIRED";

export interface ObligationRow {
  readonly id: string;
  readonly obligationNo: string;
  readonly contractFamily: "SERVICE" | "PURCHASING" | "SUBCONTRACTOR";
  readonly contractRef: string;
  readonly counterpartyRef: string;
  readonly duty: string;
  readonly dutyAr: string | null;
  readonly dueRule: Record<string, unknown>;
  readonly penaltyExposure: string | null;
  readonly penaltyCurrency: string | null;
  readonly evidenceRef: string | null;
  readonly status: ObligationStatus;
  readonly nextDueAt: string | null;
  readonly lastAlertAt: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const OBLIGATION_COLUMNS = sql`id, obligation_no AS "obligationNo",
  contract_family AS "contractFamily", contract_ref AS "contractRef",
  counterparty_ref AS "counterpartyRef", duty, duty_ar AS "dutyAr", due_rule AS "dueRule",
  penalty_exposure::text AS "penaltyExposure", penalty_currency AS "penaltyCurrency",
  evidence_ref AS "evidenceRef", status, next_due_at AS "nextDueAt",
  last_alert_at AS "lastAlertAt", notes, created_at AS "createdAt",
  updated_at AS "updatedAt", version`;

export async function nextObligationNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "contract_obligations"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `CO-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export async function insertObligation(
  tx: TenantDb,
  input: {
    readonly contractFamily: "SERVICE" | "PURCHASING" | "SUBCONTRACTOR";
    readonly contractRef: string;
    readonly counterpartyRef: string;
    readonly duty: string;
    readonly dutyAr: string | null;
    readonly dueRule: Record<string, unknown>;
    readonly penaltyExposure: string | null;
    readonly penaltyCurrency: string | null;
    readonly evidenceRef: string | null;
    readonly nextDueAt: string | null;
    readonly notes: string | null;
    readonly createdBy: string | null;
  },
): Promise<string> {
  const id = generateUuidV7();
  const obligationNo = await nextObligationNo(tx);
  await tx.execute(sql`
    INSERT INTO "contract_obligations" ("id", "tenant_id", "created_by", "obligation_no",
      "contract_family", "contract_ref", "counterparty_ref", "duty", "duty_ar", "due_rule",
      "penalty_exposure", "penalty_currency", "evidence_ref", "next_due_at", "notes")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${obligationNo},
      ${input.contractFamily}, ${input.contractRef}, ${input.counterpartyRef}, ${input.duty},
      ${input.dutyAr}, ${JSON.stringify(input.dueRule)}::jsonb,
      ${input.penaltyExposure === null ? null : sql`${input.penaltyExposure}::numeric`},
      ${input.penaltyCurrency}, ${input.evidenceRef},
      ${input.nextDueAt === null ? null : sql`${input.nextDueAt}::date`}, ${input.notes})
  `);
  return id;
}

export async function findObligationById(id: string): Promise<ObligationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${OBLIGATION_COLUMNS} FROM "contract_obligations" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as ObligationRow[])[0];
}

export async function listObligations(filter?: {
  readonly status?: ObligationStatus;
  readonly dueWithinDays?: number;
}): Promise<readonly ObligationRow[]> {
  const clauses = [sql`TRUE`];
  if (filter?.status !== undefined) {
    clauses.push(sql`status = ${filter.status}`);
  }
  if (filter?.dueWithinDays !== undefined) {
    clauses.push(
      sql`next_due_at IS NOT NULL AND next_due_at <= CURRENT_DATE + ${filter.dueWithinDays}::int`,
    );
  }
  const rows = await tenantTx().execute(sql`
    SELECT ${OBLIGATION_COLUMNS} FROM "contract_obligations"
    WHERE ${sql.join(clauses, sql` AND `)}
    ORDER BY "next_due_at" ASC NULLS LAST, "created_at", "id"
  `);
  return rows.rows as unknown as ObligationRow[];
}

export async function updateObligation(
  id: string,
  input: {
    readonly status?: ObligationStatus;
    readonly nextDueAt?: string | null;
    readonly lastAlertAt?: string;
    readonly notes?: string | null;
    readonly updatedBy: string | null;
  },
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "contract_obligations" SET
      status = COALESCE(${input.status ?? null}, status),
      next_due_at = COALESCE(${input.nextDueAt === undefined ? null : sql`${input.nextDueAt}::date`}, next_due_at),
      last_alert_at = COALESCE(${input.lastAlertAt === undefined ? null : sql`${input.lastAlertAt}::timestamptz`}, last_alert_at),
      notes = COALESCE(${input.notes ?? null}, notes),
      updated_at = now(), version = version + 1,
      updated_by = ${input.updatedBy}
    WHERE "id" = ${id}
  `);
}

/** THE ALERT SWEEP'S OWN READ: the tenant's ACTIVE obligations due
 * within the window (the renewal/expiry alerts' candidates). */
export async function listDueForAlert(
  tx: TenantDb,
  withinDays: number,
): Promise<readonly ObligationRow[]> {
  const rows = await tx.execute(sql`
    SELECT ${OBLIGATION_COLUMNS} FROM "contract_obligations"
    WHERE tenant_id = ${requireTenantContext().tenantId}
      AND status = 'ACTIVE'
      AND next_due_at IS NOT NULL
      AND next_due_at <= CURRENT_DATE + ${withinDays}::int
    ORDER BY next_due_at, "created_at"
  `);
  return rows.rows as unknown as ObligationRow[];
}
