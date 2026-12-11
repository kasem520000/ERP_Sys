import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import * as store from "../infrastructure/tenant-ip.store";

/**
 * PHASE-059 (W-168 — T-16, D-19, dated 2026-12-11): THE TENANT
 * SESSION-PLANE IP ALLOWLIST SERVICE — the management plane's own acts
 * (the 055 api-key allowlist precedent carried to the tenant plane):
 *
 * - THE READ — the tenant's own entries verbatim, in the register's own
 *   deterministic order (created_at, then the IP); the empty list =
 *   allow-all — the exact-match law's own shape, never a null-vs-empty
 *   distinction at the surface.
 * - THE PUT REPLACEMENT — the whole list in ONE tenant UoW
 *   (delete-then-insert, the 0200 §1 grants discipline), the before/after
 *   pair audited on the tenant ledger (the 055 replaceAllowlist
 *   precedent verbatim). The input floors (the exact IPv4/IPv6 literal
 *   law — CIDR refuses at the controller's zod schema, never a silent
 *   parse — + the 100-entry editor cap) live at the controller; the
 *   0200 CHECK is the direct-DB-tamper floor.
 * - THE MIDDLEWARE READ (`readTenantAllowlistIps`) — the enforcement
 *   plane's ONE indexed lookup per session-authenticated request: the
 *   SAME withTenant-scoped read under the tenant GUC (RLS honored,
 *   never bypassed), opened in its OWN short UoW exactly as the 055
 *   public guard's own enforcement step does — the accepted per-request
 *   cost of keying the decision server-side (the R-06 spirit carried).
 */

@Injectable()
export class TenantIpService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The read (the console's board + the API's GET face). */
  async getAllowlist(tenantId: string): Promise<readonly string[]> {
    return withTenant(tenantId, (tx) => store.listIps(tx));
  }

  /**
   * THE PUT REPLACEMENT — the whole list in ONE tenant UoW, the
   * before/after pair audited (the 055 precedent verbatim: the audit
   * rides the SAME transaction — a refused replacement never leaves a
   * half-replaced list; the empty list is the honest allow-all reset).
   */
  async replaceAllowlist(
    actorId: string | null,
    tenantId: string,
    ips: readonly string[],
  ): Promise<readonly string[]> {
    return withTenant(tenantId, async (tx) => {
      const before = await store.listIps(tx);
      await store.replaceAllowlist(tx, ips, actorId);
      await this.audit.record({
        action: "tenancy.ip_allowlist_replaced",
        entityType: "tenant_ip_allowlist",
        entityId: tenantId,
        actorId: actorId ?? undefined,
        before: { ips: before },
        after: { ips },
      });
      return store.listIps(tx);
    });
  }
}

/**
 * THE MIDDLEWARE READ — the enforcement plane's own short UoW (the 055
 * public guard's enforceKeyFloors precedent: the per-operation
 * withTenant scoping, RLS honored — the tenant GUC reads exactly the
 * tenant's own rows, never a bypass). One indexed lookup per
 * session-authenticated request; the empty verdict = allow-all.
 */
export async function readTenantAllowlistIps(tenantId: string): Promise<readonly string[]> {
  return withTenant(tenantId, (tx) => store.listIps(tx));
}
