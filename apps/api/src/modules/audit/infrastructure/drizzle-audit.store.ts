import { and, asc, desc, eq, gte, isNull, lt, lte, or, sql } from "drizzle-orm";
import { generateUuidV7 } from "@erp/domain-core";

import type { TenantDb } from "../../../infra/db/client";
import type {
  PlatformContext,
  TenantContext,
} from "../../../infra/db/tenant-context";
import { auditEvents } from "../../../db/schema";
import {
  AuditStore,
  type AuditEventInput,
  type AuditEventRow,
  type AuditQuery,
  type PlatformAuditQuery,
} from "../application/audit.service";

/**
 * Drizzle-backed audit store: every statement runs through the ambient
 * transaction (`withTenant` / `withPlatformScope` handle) so the audit row
 * commits with the audited action — transactional auditability — and RLS
 * (`tenant_id = erp.current_tenant_id()` on the tenant path; the platform
 * GUC path for platform rows) is the safety net. The append-only guard
 * trigger + missing UPDATE/DELETE grants make history rewriting impossible
 * (attack tests A1–A5/A10).
 */
export class DrizzleAuditStore extends AuditStore {
  async append(context: TenantContext, event: AuditEventInput): Promise<void> {
    const tx = this.requireTx(context.tx);
    // PHASE-055 (W-92 — migration 0164): THE KEY-ACTOR AUDIT RESOLUTION —
    // the wave's own honest catch (the CRM recipe's tested lead-intake
    // arm, the FIRST public-plane audited write ever exercised): the W-84
    // synthetic key-principal's userId is the KEY's id («the audit
    // trails on the public plane carry the KEY, never a user»), but
    // actor_id FKs users(id) — the pre-fix write 500'd on the FK. The
    // resolution rides the SAME single INSERT (the supplier-returns
    // sql-in-values precedent): a USER uuid rides actor_id (the FK
    // holds); a non-user uuid rides actor_api_key_id (the key's OWN
    // composite FK holds for the ambient tenant's key, and GARBAGE keeps
    // riding it so the FK still refuses — the floor never silently
    // drops an actor).
    // PHASE-058 (W-136 — T-04, migration 0190): THE SCIM-ACTOR AXIS —
    // the same law for the SCIM credential class: the provisioning
    // audit trails carry the TOKEN's identity (D-05), so a SCIM-token
    // uuid rides actor_scim_token_id (its own composite FK); anything
    // else still falls to actor_api_key_id (the garbage floor holds).
    const actor = event.actorId ?? null;
    await tx.insert(auditEvents).values({
      id: generateUuidV7(),
      tenantId: context.tenantId,
      // The uuid casts are LOAD-BEARING (the first run's honest catch):
      // drizzle binds the actor parameter as text — PG's CASE would
      // infer text and refuse the uuid column («column "actor_id" is of
      // type uuid but expression is of type text"); the explicit ::uuid
      // casts both the comparison and the branch result.
      actorId:
        actor === null
          ? null
          : sql`(SELECT CASE WHEN EXISTS (SELECT 1 FROM "users" u WHERE u."id" = ${actor}::uuid) THEN ${actor}::uuid ELSE NULL END)`,
      actorApiKeyId:
        actor === null
          ? null
          : sql`(SELECT CASE WHEN EXISTS (SELECT 1 FROM "users" u WHERE u."id" = ${actor}::uuid) THEN NULL
                             WHEN EXISTS (SELECT 1 FROM "scim_tokens" s WHERE s."id" = ${actor}::uuid) THEN NULL
                             ELSE ${actor}::uuid END)`,
      actorScimTokenId:
        actor === null
          ? null
          : sql`(SELECT CASE WHEN EXISTS (SELECT 1 FROM "scim_tokens" s WHERE s."id" = ${actor}::uuid) THEN ${actor}::uuid ELSE NULL END)`,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId,
      before: event.before ?? null,
      after: event.after ?? null,
      correlationId: context.correlationId ?? null,
      deviceId: event.deviceId ?? null,
      viaPlatformAdmin: event.viaPlatformAdmin === true,
    });
  }

  /**
   * PHASE-004 platform append: tenant_id NULL — admitted ONLY by the
   * platform GUC (the INSERT policy requires tenant_id IS NULL ∧ platform
   * scope), stamped via_platform_admin = true.
   */
  async appendPlatform(context: PlatformContext, event: AuditEventInput): Promise<void> {
    const tx = this.requireTx(context.tx);
    await tx.insert(auditEvents).values({
      id: generateUuidV7(),
      tenantId: null,
      actorId: event.actorId ?? null,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId,
      before: event.before ?? null,
      after: event.after ?? null,
      correlationId: context.correlationId ?? null,
      deviceId: null,
      viaPlatformAdmin: true,
    });
  }

  async list(
    context: TenantContext,
    query: AuditQuery,
  ): Promise<readonly AuditEventRow[]> {
    const tx = this.requireTx(context.tx);
    const filters = [
      query.entityType !== undefined ? eq(auditEvents.entityType, query.entityType) : undefined,
      query.entityId !== undefined ? eq(auditEvents.entityId, query.entityId) : undefined,
      query.actorId !== undefined ? eq(auditEvents.actorId, query.actorId) : undefined,
      query.action !== undefined ? eq(auditEvents.action, query.action) : undefined,
      // PHASE-024 T8: the correlation-id lookup (the tenant-admin review
      // tooling's "follow one request" filter).
      query.correlationId !== undefined
        ? eq(auditEvents.correlationId, query.correlationId)
        : undefined,
      query.fromAt !== undefined ? gte(auditEvents.at, query.fromAt) : undefined,
      query.toAt !== undefined ? lte(auditEvents.at, query.toAt) : undefined,
    ].filter((filter) => filter !== undefined);
    const rows = await tx
      .select()
      .from(auditEvents)
      .where(and(...filters))
      .orderBy(asc(auditEvents.at))
      .limit(query.limit ?? 100);
    return rows.map(toRow);
  }

  /**
   * Cross-tenant platform review (platform GUC path): keyset pagination on
   * (at, id) DESC with optional tenant/action/time/platformOnly filters.
   */
  async listPlatform(
    context: PlatformContext,
    query: PlatformAuditQuery,
  ): Promise<readonly AuditEventRow[]> {
    const tx = this.requireTx(context.tx);
    const limit = query.limit ?? 100;
    const filters = [
      query.tenantId !== undefined ? eq(auditEvents.tenantId, query.tenantId) : undefined,
      query.platformOnly === true ? isNull(auditEvents.tenantId) : undefined,
      query.action !== undefined ? eq(auditEvents.action, query.action) : undefined,
      query.fromAt !== undefined ? gte(auditEvents.at, query.fromAt) : undefined,
      query.toAt !== undefined ? lte(auditEvents.at, query.toAt) : undefined,
      query.cursor !== undefined
        ? or(
            lt(auditEvents.at, query.cursor.at),
            and(
              eq(auditEvents.at, query.cursor.at),
              lt(auditEvents.id, query.cursor.id),
            ),
          )
        : undefined,
    ].filter((filter) => filter !== undefined);
    const rows = await tx
      .select()
      .from(auditEvents)
      .where(and(...filters))
      .orderBy(desc(auditEvents.at), desc(auditEvents.id))
      .limit(limit + 1);
    return rows.slice(0, limit).map(toRow);
  }

  private requireTx(tx: TenantDb | undefined): TenantDb {
    if (tx === undefined) {
      throw new Error(
        "Audit store requires an active transaction: call inside withTenant()/withPlatformScope()",
      );
    }
    return tx;
  }
}

function toRow(row: typeof auditEvents.$inferSelect): AuditEventRow {
  return {
    id: row.id,
    tenantId: row.tenantId,
    actorId: row.actorId,
    // PHASE-055 (W-92 — migration 0164): the key-actor axis rides the
    // row (the console's per-key trail — actor_id NULL + this set is a
    // key-principal write's own shape).
    actorApiKeyId: row.actorApiKeyId,
    // PHASE-058 (W-136 — T-04, migration 0190): the scim-token-actor
    // axis rides the row (the provisioning plane's own credential
    // trail — the token's id, never a fabricated user).
    actorScimTokenId: row.actorScimTokenId,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    before: row.before,
    after: row.after,
    correlationId: row.correlationId,
    deviceId: row.deviceId,
    at: row.at,
    viaPlatformAdmin: row.viaPlatformAdmin,
  };
}
