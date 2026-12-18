/**
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW, CR-35/DF-47, dated
 * 2026-12-18) — THE SANDBOX→PAID CONVERSION SERVICE: the platform
 * console's guided migration act over the 0060 SANDBOX plane
 * («the sandbox-to-paid migration wizard is a PLATFORM CONSOLE act:
 * the guided plan selection + the DRY-RUN verification (the pre-cutover
 * checks: no demo data pending, quotas within the target plan, the
 * entitlement diff preview) + the cutover (kind SANDBOX → STANDARD +
 * the plan assignment + the entitlement re-materialization through the
 * EXISTING provisioning seam — the lifecycle precedent, never a second
 * provisioning path)»).
 *
 * THE DRY-RUN (the wizard's verification panel — a PURE READ, one
 * platform-scope UoW): resolves the tenant (kind SANDBOX + status
 * ACTIVE — anything else is an honest blocker code, never a hidden
 * verdict), the target plan (must exist + be active), the THREE QUOTA
 * CHECKS (users/branches/warehouses vs the target plan's limits — the
 * subscription service's own §8 downgradeBlockers shape: the SAME
 * erp.tenant_billing_snapshot definer read + the SAME limitOf
 * resolution, read on the platform scope with the explicit tenant id),
 * the ENTITLEMENT DIFF PREVIEW (the current plan's feature_keys vs the
 * target's — the grants + the drops, the BR-040 closure at apply time is
 * the provisioning seam's own guard), and the DEMO-DATA STATE
 * (demoDataPending: the sandbox board's own demoDataPurged audit fold,
 * read honestly: no purge evidence = the demo-seeded data is still
 * live — the sweep's cleanup path owns the purge, the wizard DISCLOSES
 * the state to the operator; D-20's letter names it a pre-cutover
 * check, this reading reports it as the honest advisory axis of the
 * dry-run panel, and the DB spec's eligible arm pins a live sandbox
 * with no purge evidence as ELIGIBLE — the conversion is the platform
 * operator's own explicit act, never an automated data decision).
 *
 * THE CUTOVER (the act): refuses typed when the dry-run carries
 * blockers, then in ONE platform-scope transaction:
 * 1. THE KIND TRANSITION — the guarded UPDATE tenants SET
 *    kind='STANDARD', sandbox_expires_at=NULL, sandbox_max_users=NULL,
 *    sandbox_owner_email=NULL (the 0060 CHECK constraint demands ALL
 *    THREE columns NULL on a STANDARD row — the owner-email contact
 *    was the sales-demo contact; the guard WHERE kind='SANDBOX' is the
 *    idempotency seal, a re-run refuses typed);
 * 2. THE PLAN ASSIGNMENT through the EXISTING provisioning seam —
 *    withTenantOnTx + EntitlementsService.assignPlan (the
 *    platform-console assignPlan act's own shape verbatim: source
 *    'PLAN', no expiry) — the entitlements re-materialize + the
 *    tenant-visible audit row land in the SAME UoW;
 * 3. THE PLATFORM AUDIT ROW — action "platform.sandbox.converted",
 *    entityType "tenant", before {kind: 'SANDBOX'}, after
 *    {kind: 'STANDARD', planKey} — the 0060 plane's own evidence
 *    family (platform.sandbox.expired · platform.sandbox.
 *    demo_data_purged · this act's own row).
 */
import { Inject, Injectable } from "@nestjs/common";

import { childLogger } from "../../../infra/observability/logger";
import { withPlatformScope, withTenantOnTx } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { EntitlementsService } from "../../tenancy/application/entitlements-service";
import { limitOf } from "../../tenancy/application/billing/billing-config";
import {
  billingSnapshot,
  findBillingPlanByKey,
} from "../../tenancy/infrastructure/billing.store";
import { SandboxConversionBlockedError } from "../domain/sandbox-conversion-errors";
import {
  convertSandboxTenant,
  readSandboxCurrentPlan,
  readSandboxTenantState,
} from "../infrastructure/sandbox.store";

const log = childLogger({ module: "platform-sandbox-conversion" });

/** The dry-run's blocker codes (the wizard's own honest vocabulary —
 * the structural pre-cutover checks; a blocked dry-run refuses the
 * cutover typed). */
export type SandboxConversionBlockerCode =
  | "tenant_unknown"
  | "not_sandbox"
  | "not_active"
  | "plan_unknown"
  | "quota_users"
  | "quota_branches"
  | "quota_warehouses";

/** One structural blocker (the quota members carry the exact numbers). */
export interface SandboxConversionBlocker {
  readonly code: SandboxConversionBlockerCode;
  readonly usage?: number;
  readonly limitValue?: number;
}

/** One quota check's honest verdict (the panel renders every check,
 * passed or failed — never only the failures). */
export interface SandboxQuotaCheck {
  readonly limit: "users" | "branches" | "warehouses";
  readonly usage: number;
  readonly limitValue: number | "unlimited";
  readonly ok: boolean;
}

/** The dry-run's full shape (the wizard's verification panel). */
export interface SandboxConversionDryRun {
  readonly tenantId: string;
  /** The tenant's own name (the panel's own header). */
  readonly name: string | null;
  readonly eligible: boolean;
  readonly blockers: readonly SandboxConversionBlocker[];
  readonly quotaChecks: readonly SandboxQuotaCheck[];
  /** The entitlement diff preview (the grants + the drops). */
  readonly entitlementDiff: { granted: string[]; dropped: string[] };
  readonly currentPlanKey: string | null;
  readonly planKey: string;
  /** True when the sandbox still carries demo-seeded data (no purge
   * evidence on the platform audit ledger — the honest advisory axis,
   * disclosed at the service head). */
  readonly demoDataPending: boolean;
  /** The target plan's price ⚠ PLACEHOLDER (OQ-002 — the plans seed's
   * own value, never a fabricated market rate). */
  readonly pricePreview: { amount: string; currencyCode: string; placeholder: true };
}

/** The cutover act's outcome (the console's evidence). */
export interface SandboxConversionOutcome {
  readonly tenantId: string;
  readonly planKey: string;
  readonly kind: "STANDARD";
  readonly grantedKeys: number;
}

@Injectable()
export class SandboxConversionService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(EntitlementsService) private readonly entitlements: EntitlementsService,
  ) {}

  /**
   * THE DRY-RUN (the wizard's verification panel): ONE platform-scope
   * read UoW — the tenant + the target plan + the current plan (the
   * entitlement diff's BEFORE side, read on the tenant lane: the
   * subscriptions table carries the strict tenant_isolation policy) +
   * the quota usage (the §8 gate's own definer snapshot read) + the
   * demo-data fold. A PURE READ: nothing is written, the cutover below
   * owns every write.
   */
  async dryRun(tenantId: string, planKey: string): Promise<SandboxConversionDryRun> {
    return withPlatformScope(async (tx) => {
      const blockers: SandboxConversionBlocker[] = [];
      const tenant = await readSandboxTenantState(tx, tenantId);
      if (tenant === undefined) {
        blockers.push({ code: "tenant_unknown" });
        // The honest empty panel (the wizard renders the blockers, the
        // diff + the checks stay empty — never fabricated).
        return {
          tenantId,
          name: null,
          eligible: false,
          blockers,
          quotaChecks: [],
          entitlementDiff: { granted: [], dropped: [] },
          currentPlanKey: null,
          planKey,
          demoDataPending: false,
          pricePreview: { amount: "0.0000", currencyCode: "SAR", placeholder: true },
        };
      }
      if (tenant.kind !== "SANDBOX") {
        blockers.push({ code: "not_sandbox" });
      }
      if (tenant.status !== "ACTIVE") {
        blockers.push({ code: "not_active" });
      }
      // THE TARGET PLAN (the plans table's own platform read).
      const target = await findBillingPlanByKey(planKey);
      if (target === undefined || !target.isActive) {
        blockers.push({ code: "plan_unknown" });
      }
      // THE CURRENT PLAN (the tenant lane — the entitlement diff's
      // BEFORE side; a sandbox with no subscription carries the honest
      // empty diff).
      const current = await withTenantOnTx(tenantId, tx, async () =>
        readSandboxCurrentPlan(tx),
      );
      // THE THREE QUOTA CHECKS (the §8 gate's own read: the definer
      // snapshot with the EXPLICIT tenant id + the same limitOf shape).
      const snapshot = await billingSnapshot(tenantId);
      const checks: SandboxQuotaCheck[] = (
        [
          { key: "users", usage: snapshot.usage.users },
          { key: "branches", usage: snapshot.usage.branches },
          { key: "warehouses", usage: snapshot.usage.warehouses },
        ] as const
      ).map((check) => {
        const limitValue = target === undefined ? "unlimited" : limitOf(target.limits, check.key);
        const ok = limitValue === "unlimited" || check.usage <= limitValue;
        if (!ok) {
          blockers.push({ code: `quota_${check.key}`, usage: check.usage, limitValue });
        }
        return { limit: check.key, usage: check.usage, limitValue, ok };
      });
      // THE ENTITLEMENT DIFF PREVIEW (the grants + the drops).
      const currentKeys = new Set(current?.featureKeys ?? []);
      const targetKeys = target?.featureKeys ?? [];
      const entitlementDiff = {
        granted: targetKeys.filter((key) => !currentKeys.has(key)),
        dropped: [...currentKeys].filter((key) => !targetKeys.includes(key)),
      };
      return {
        tenantId,
        name: tenant.name,
        eligible: blockers.length === 0,
        blockers,
        quotaChecks: checks,
        entitlementDiff,
        currentPlanKey: current?.key ?? null,
        planKey,
        demoDataPending: !tenant.demoDataPurged,
        pricePreview:
          target === undefined
            ? { amount: "0.0000", currencyCode: "SAR", placeholder: true }
            : { amount: target.priceAmount, currencyCode: target.currencyCode, placeholder: true },
      };
    });
  }

  /**
   * THE CUTOVER (the act): refuses typed when the dry-run carries
   * blockers, then ONE platform-scope transaction — the guarded kind
   * transition + the plan assignment through the EXISTING provisioning
   * seam (the platform-console assignPlan act's own withTenantOnTx
   * shape) + the platform audit row. The guarded UPDATE's own WHERE
   * kind='SANDBOX' is the idempotency seal: a converted tenant leaves
   * the SANDBOX shape, a re-run's dry-run refuses (not_sandbox), and a
   * mid-act race refuses typed (the guard returned no row).
   */
  async cutover(
    actorId: string,
    tenantId: string,
    planKey: string,
  ): Promise<SandboxConversionOutcome> {
    const verdict = await this.dryRun(tenantId, planKey);
    if (!verdict.eligible) {
      throw new SandboxConversionBlockedError(verdict.blockers);
    }
    const outcome = await withPlatformScope(async (tx) => {
      // 1. THE KIND TRANSITION (the guarded cutover — the 0060 CHECK
      //    demands all three sandbox columns NULL on a STANDARD row).
      const converted = await convertSandboxTenant(tx, tenantId);
      if (!converted) {
        // The tenant left the SANDBOX plane between the dry-run and the
        // act (a concurrent conversion) — the honest typed refusal.
        throw new SandboxConversionBlockedError([{ code: "not_sandbox" }]);
      }
      // 2. THE PLAN ASSIGNMENT — the EXISTING provisioning seam, the
      //    platform-console assignPlan act's own shape (source 'PLAN',
      //    no expiry: a paid assignment never auto-expires).
      const assigned = await withTenantOnTx(tenantId, tx, async () =>
        this.entitlements.assignPlan(actorId, {
          planKey,
          source: "PLAN",
          expiresAt: null,
        }),
      );
      // 3. THE PLATFORM AUDIT ROW (the 0060 plane's evidence family).
      await this.audit.recordPlatform({
        action: "platform.sandbox.converted",
        entityType: "tenant",
        entityId: tenantId,
        actorId,
        before: { kind: "SANDBOX" },
        after: { kind: "STANDARD", planKey },
      });
      return {
        tenantId,
        planKey: assigned.planKey,
        kind: "STANDARD" as const,
        grantedKeys: assigned.grantedKeys,
      };
    });
    log.info(
      { tenant_id: tenantId, plan: planKey, granted: outcome.grantedKeys },
      "sandbox converted to a paid plan",
    );
    return outcome;
  }
}
