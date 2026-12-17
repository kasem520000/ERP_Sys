/**
 * PHASE-065 (W-273 — T-06, D-13 THE HEALTH LAW, CR-35/DF-39, dated
 * 2026-12-18) — THE CUSTOMER-HEALTH SCORING SERVICE: the advisory
 * register's compute engine. THE THREE AXES (all 0–100, each a disclosed
 * default rubric value in growth-config — the plan's own arithmetic,
 * never a market rate):
 *
 * (a) LOGIN CADENCE — the tenant's DISTINCT active days carrying a
 *     LOGIN-SUCCESS audit row inside the 30-day window ÷ 30 × 100 (a
 *     tenant logging in daily = 100; a never-seen tenant = 0). The read
 *     rides the per-tenant lane — withTenantOnTx on the platform UoW —
 *     because audit_events is RLS tenant-isolated (tenant_id =
 *     erp.current_tenant_id()): the platform job re-establishes the
 *     tenant's own GUC per tenant (D-04: per-tenant acts, never an
 *     aggregate). The login action vocabulary is the identity login
 *     path's own closed set (found + bound at W-273, disclosed at
 *     LOGIN_AUDIT_ACTIONS below): `user.login` — the password-login
 *     success the login service writes inside the target tenant's
 *     withTenant UoW (login-service.ts) — plus the SSO success pair
 *     `sso_login.succeeded` / `sso_login.user_provisioned` the SSO
 *     login service writes at its own login moment (sso-login-service.
 *     ts; the provisioning variant fires on the user's FIRST SSO login
 *     — it is a login). `user.login_failed` / `user.locked` NEVER count
 *     — a failed or throttled attempt is not a login.
 * (b) MODULE BREADTH — the tenant's DISTINCT non-null module dims in
 *     usage_events inside the 30-day window ÷ THE FROZEN MODULE
 *     UNIVERSE's cardinality × 100. The universe is the SAME constant
 *     the W-272 session interceptor derives from its frozen
 *     route-family→module map (TELEMETRY_MODULE_UNIVERSE_SIZE —
 *     imported here, NEVER a copy): the breadth denominator is exactly
 *     the emit surface, so a tenant active in every product module the
 *     interceptor can name scores 100 by construction. The read rides
 *     the same per-tenant lane (usage_events is tenant-isolated).
 * (c) SUPPORT SIGNALS — the tenant's OPEN support_tickets count (the
 *     status ladder's non-terminal members NEW · OPEN · IN_PROGRESS):
 *     support = max(0, 100 − 20 × openCount) — the LINEAR SLIDE (0 open
 *     = 100, each open ticket slides 20 points, 5 open floor at 0; the
 *     plan's own PLACEHOLDER-free arithmetic reading — a scoring
 *     rubric, never a market rate). The read rides the platform lane
 *     (support_tickets is platform-scoped — the 0193 law).
 *
 * THE COMPOSITE (the weights DISCLOSED as the plan's default rubric):
 * score = round(0.4 × login + 0.4 × breadth + 0.2 × support, 2) —
 * engagement cadence and product breadth carry the score together at
 * 0.4 each, the support signal holds the balancing 0.2. The composite
 * derives from the ROUNDED axis values (the stored representation IS
 * the score — numeric(5,2); a reader recomputing from the stored axes
 * gets the stored composite, byte for byte).
 *
 * THE BAND (the thresholds documented): score ≥ 75 HEALTHY · ≥ 50
 * WATCH · else AT_RISK (0237's CHECK floor — the whole ladder is the
 * two constants).
 *
 * THE RISK FLAGS (a CLOSED text[] vocabulary, 0237's default '{}' —
 * every flag DERIVED from the axes, never free text, never an
 * operator's note): 'no_recent_logins' (0 login days inside the 14-day
 * window) · 'narrow_module_use' (breadth axis < 25) ·
 * 'open_support_tickets' (≥ 3 open tickets) — in the vocabulary's
 * fixed order.
 *
 * THE ACTS:
 * - `computeForTenant(tenantId, now?)` — the three axes' reads + the
 *   derivation, ONE platform UoW with the per-tenant lane inside; NO
 *   write (the pure compute — the spec's formula probe).
 * - `recomputeAll(now?)` — THE SWEEP: the platform UoW's bounded
 *   keyset batch read over the ACTIVE tenant fleet (the batch covers
 *   the whole fleet, the bound holds the working set), then per tenant
 *   the compute + the uq-tenant upsert (computed_by 'SWEEP') in ONE
 *   commit per tenant. THE ISOLATION LAW (the standing sweep
 *   discipline): one tenant's failure NEVER kills the batch — each
 *   tenant's act is its own commit, so a failed tenant's error cannot
 *   poison the fleet's transaction (the 25P02 aborted-transaction
 *   class); the failure is counted + logged, the batch continues.
 *   Returns the counts.
 * - `recomputeOne(tenantId, now?)` — THE MANUAL ACT: the same
 *   per-tenant compute + upsert with computed_by 'MANUAL', the honest
 *   typed not-found when the tenant id resolves to no register row
 *   (HealthTenantNotFoundError — the advisory register never
 *   fabricates a score for a tenant that does not exist).
 * - `board(limit?)` — the console board read (the platform-scope read
 *   through the store; newest computed first, the honest LIMIT).
 *
 * ADVISORY ONLY (D-13 + the phase doc §7's telemetry-privacy
 * mitigation, stated here as the service's own law): the health score
 * is NEVER an entitlement input, NEVER a billing input, NEVER a
 * suspension trigger. This service reads audit_events (login actions
 * only), usage_events (the module dim only), support_tickets (the open
 * count only) and writes customer_health_scores — NOTHING else. No
 * subscription, no entitlement, no lifecycle row is ever read for
 * scoring or touched by scoring; the DB spec asserts the watched
 * tenant's subscription row byte-unchanged across the acts.
 */
import { Injectable } from "@nestjs/common";

import { withPlatformScope, withTenantOnTx } from "../../../infra/db/tenant-context";
import { Decimal } from "@erp/domain-core";
import type { TenantDb } from "../../../infra/db/client";
import { childLogger } from "../../../infra/observability/logger";
import * as store from "../infrastructure/growth.store";
import { HealthTenantNotFoundError } from "../domain/growth-errors";
import { TELEMETRY_MODULE_UNIVERSE_SIZE } from "../infrastructure/telemetry-session.interceptor";
import {
  HEALTH_BAND_HEALTHY_FLOOR,
  HEALTH_BAND_WATCH_FLOOR,
  HEALTH_CADENCE_WINDOW_DAYS,
  HEALTH_BOARD_LIMIT,
  HEALTH_NARROW_MODULE_USE_FLOOR,
  HEALTH_NO_RECENT_LOGINS_WINDOW_DAYS,
  HEALTH_OPEN_TICKETS_FLAG_FLOOR,
  HEALTH_SUPPORT_SLIDE_PER_TICKET,
  HEALTH_SWEEP_BATCH_SIZE,
  HEALTH_WEIGHT_BREADTH,
  HEALTH_WEIGHT_LOGIN,
  HEALTH_WEIGHT_SUPPORT,
} from "./growth-config";

const log = childLogger({ module: "growth-health" });

/**
 * THE LOGIN-SUCCESS AUDIT VOCABULARY (the identity login path's own
 * closed set — the actions the login-cadence axis reads; a closed set by
 * construction, the growth of the set is the identity module's own dated
 * edit, disclosed here at the bind):
 * - `user.login` — the password-login success (login-service.ts; the
 *   row lands inside the target tenant's withTenant UoW);
 * - `sso_login.succeeded` / `sso_login.user_provisioned` — the SSO
 *   login success pair (sso-login-service.ts; the provisioned variant
 *   is the user's FIRST SSO login — a login).
 * `user.login_failed` and `user.locked` are DELIBERATELY absent: a
 * failed or throttled attempt is not a login.
 */
export const LOGIN_AUDIT_ACTIONS = [
  "user.login",
  "sso_login.succeeded",
  "sso_login.user_provisioned",
] as const;

/** The band ladder (0237's CHECK — HEALTHY · WATCH · AT_RISK). */
export type HealthBand = "HEALTHY" | "WATCH" | "AT_RISK";

/** The risk-flags CLOSED vocabulary (0237's text[]; derived from the
 * axes, never free text — the fixed order is the register's own). */
export const HEALTH_RISK_FLAGS = [
  "no_recent_logins",
  "narrow_module_use",
  "open_support_tickets",
] as const;
export type HealthRiskFlag = (typeof HEALTH_RISK_FLAGS)[number];

/** The raw per-tenant signals the three axes read (the store's folds —
 * the service's own audit trail of what the score ACTUALLY measured). */
export interface HealthSignals {
  /** Distinct login-success days inside the 30-day cadence window. */
  loginDays30: number;
  /** Distinct login-success days inside the 14-day flag window. */
  loginDays14: number;
  /** Distinct non-null module dims in usage_events (30-day window). */
  distinctModules: number;
  /** The support_tickets open count (NEW · OPEN · IN_PROGRESS). */
  openTickets: number;
}

/** The computed advisory health — the derivation's own shape (NO
 * computedBy member: the lane is the ACT's, never the computation's —
 * the write-bearing acts add SWEEP or MANUAL at the upsert; every
 * numeric member a canonical 2-decimal string — numeric(5,2), never a
 * JS float). */
export interface CustomerHealthComputation {
  readonly tenantId: string;
  readonly score: string;
  readonly band: HealthBand;
  readonly loginCadenceScore: string;
  readonly breadthScore: string;
  readonly supportScore: string;
  readonly riskFlags: readonly HealthRiskFlag[];
  /** The measured signals the axes derived from (the honest provenance
   * — the computation carries what it actually read). */
  readonly signals: HealthSignals;
  /** The breadth axis's denominator (the frozen universe's size — the
   * constant the axis divided by, disclosed per row). */
  readonly moduleUniverseSize: number;
}

/** The sweep's bookkeeping (the isolation law's own counts). */
export interface HealthSweepOutcome {
  readonly computed: number;
  readonly failed: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Rounds a score to the register's own 2-decimal representation —
 * the ADR-0009 half-up law through @erp/domain-core's Decimal (the
 * asset-service toDecimalPlaces precedent; Math.round is the forbidden
 * float path). */
function axisString(value: number): string {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

/** The same half-up 2-dp value as a NUMBER (the composite's own fold
 * input — exact through the string representation, never a float
 * artifact; the axes feed the composite as the DECIMAL-rounded
 * values, the stored row is self-consistent by construction). */
function axisNumber(value: number): number {
  return Number(new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2));
}

/**
 * THE BAND LADDER (pure; exported for the spec's boundary arms): ≥ 75
 * HEALTHY · ≥ 50 WATCH · else AT_RISK.
 */
export function healthBandOf(score: number): HealthBand {
  if (score >= HEALTH_BAND_HEALTHY_FLOOR) return "HEALTHY";
  if (score >= HEALTH_BAND_WATCH_FLOOR) return "WATCH";
  return "AT_RISK";
}

/** THE THREE AXES + THE COMPOSITE + THE BAND + THE FLAGS (pure — the
 * rubric in one place; the reads happen in readSignals). */
function deriveHealth(tenantId: string, signals: HealthSignals): CustomerHealthComputation {
  // (a) LOGIN CADENCE — distinct days / 30 × 100.
  const loginCadence = axisNumber(
    (Math.min(signals.loginDays30, HEALTH_CADENCE_WINDOW_DAYS) / HEALTH_CADENCE_WINDOW_DAYS) * 100,
  );
  // (b) MODULE BREADTH — distinct modules / the frozen universe × 100.
  // The denominator is the IMPORTED constant (never a copy): the axis
  // is bounded by construction (min(distinct, universe) guards a
  // legacy row naming a module outside today's map).
  const breadth = axisNumber(
    (Math.min(signals.distinctModules, TELEMETRY_MODULE_UNIVERSE_SIZE) /
      TELEMETRY_MODULE_UNIVERSE_SIZE) *
      100,
  );
  // (c) SUPPORT SIGNALS — the linear slide, floored at 0.
  const support = axisNumber(
    Math.max(0, 100 - HEALTH_SUPPORT_SLIDE_PER_TICKET * signals.openTickets),
  );

  // THE COMPOSITE (the disclosed default weights, derived from the
  // ROUNDED axes — the stored row is self-consistent).
  const score = axisNumber(
    HEALTH_WEIGHT_LOGIN * loginCadence +
      HEALTH_WEIGHT_BREADTH * breadth +
      HEALTH_WEIGHT_SUPPORT * support,
  );

  // THE RISK FLAGS — the closed vocabulary, derived from the axes, in
  // the vocabulary's fixed order.
  const riskFlags: HealthRiskFlag[] = [];
  if (signals.loginDays14 === 0) riskFlags.push("no_recent_logins");
  if (breadth < HEALTH_NARROW_MODULE_USE_FLOOR) riskFlags.push("narrow_module_use");
  if (signals.openTickets >= HEALTH_OPEN_TICKETS_FLAG_FLOOR) {
    riskFlags.push("open_support_tickets");
  }

  return {
    tenantId,
    score: axisString(score),
    band: healthBandOf(score),
    loginCadenceScore: axisString(loginCadence),
    breadthScore: axisString(breadth),
    supportScore: axisString(support),
    riskFlags,
    signals,
    moduleUniverseSize: TELEMETRY_MODULE_UNIVERSE_SIZE,
  };
}

/** The two window bounds from the act's own clock (the `now` seam —
 * the spec's deterministic lever; one clock per act, both windows bound
 * to it). */
function windowBounds(now: Date): { since30: string; since14: string } {
  return {
    since30: new Date(now.getTime() - HEALTH_CADENCE_WINDOW_DAYS * DAY_MS).toISOString(),
    since14: new Date(now.getTime() - HEALTH_NO_RECENT_LOGINS_WINDOW_DAYS * DAY_MS).toISOString(),
  };
}

@Injectable()
export class HealthScoringService {
  // -------------------------------------------------------------------------
  // THE PURE COMPUTE (the three axes' reads + the derivation; NO write).

  /**
   * THE THREE AXES for ONE tenant: ONE platform UoW — the tenant-plane
   * reads through the per-tenant lane (withTenantOnTx: the platform
   * job's own per-tenant GUC — D-04, per-tenant acts never an
   * aggregate), the platform-plane read on the same transaction.
   */
  async computeForTenant(tenantId: string, now: Date = new Date()): Promise<CustomerHealthComputation> {
    const { since30, since14 } = windowBounds(now);
    return withPlatformScope((tx) => this.readSignals(tenantId, tx, since30, since14));
  }

  /** The signals' reads + the derivation on the caller's platform tx —
   * the lane split the acts share (computeForTenant's own UoW, or the
   * write-bearing acts' UoW below). */
  private async readSignals(
    tenantId: string,
    tx: TenantDb,
    since30: string,
    since14: string,
  ): Promise<CustomerHealthComputation> {
    // THE PER-TENANT LANE — audit_events + usage_events under the
    // tenant's own GUC (RLS: tenant_id = erp.current_tenant_id(); the
    // platform GUC alone sees ZERO tenant rows — the lane is what makes
    // the axes real, structurally).
    const tenantLane = await withTenantOnTx(tenantId, tx, async () => {
      const login = await store.readLoginDayCounts(tx, since30, since14, LOGIN_AUDIT_ACTIONS);
      const distinctModules = await store.readActiveModuleCount(tx, since30);
      return { login, distinctModules };
    });
    // THE PLATFORM LANE — support_tickets under the platform GUC (the
    // 0193 platform_scope_only law).
    const openTickets = await store.readOpenSupportTicketCount(tx, tenantId);
    const signals: HealthSignals = {
      loginDays30: tenantLane.login.days30,
      loginDays14: tenantLane.login.days14,
      distinctModules: tenantLane.distinctModules,
      openTickets,
    };
    return deriveHealth(tenantId, signals);
  }

  // -------------------------------------------------------------------------
  // THE SWEEP (the platform job's lane + the console's manual
  // all-tenants act — the SAME implementation, the F-7 one-path law).

  /**
   * THE SWEEP: the bounded keyset batch read over the ACTIVE tenant
   * fleet (the pages cover the whole fleet — the pages' (created_at,
   * id) cursor advances to the fleet's end), then per tenant ONE
   * commit: the per-tenant compute (the lane inside) + the uq-tenant
   * upsert with computed_by 'SWEEP'. THE ISOLATION LAW: one tenant's
   * failure never kills the batch (each act its own commit; the failure
   * counted + logged). Returns the counts.
   */
  async recomputeAll(now: Date = new Date()): Promise<HealthSweepOutcome> {
    const { since30, since14 } = windowBounds(now);
    let computed = 0;
    let failed = 0;
    let after: { createdAt: string; tenantId: string } | undefined = undefined;
    for (;;) {
      const batch = await withPlatformScope((tx) =>
        store.readHealthSweepTenantBatch(tx, after, HEALTH_SWEEP_BATCH_SIZE),
      );
      if (batch.length === 0) break;
      for (const row of batch) {
        try {
          await withPlatformScope(async (tx) => {
            const health = await this.readSignals(row.tenantId, tx, since30, since14);
            await store.upsertCustomerHealthScore(tx, { ...health, computedBy: "SWEEP" });
          });
          computed += 1;
        } catch (error) {
          // THE ISOLATION LAW: one tenant's failure never kills the
          // batch (the standing sweep discipline verbatim — each act is
          // its own commit, so the fleet's transaction never aborts).
          failed += 1;
          log.warn(
            { err: error, tenant_id: row.tenantId },
            "customer health recompute failed for one tenant — the batch continues",
          );
        }
        after = { createdAt: row.createdAt, tenantId: row.tenantId };
      }
      if (batch.length < HEALTH_SWEEP_BATCH_SIZE) break;
    }
    if (computed + failed > 0) {
      log.info(
        { action: "growth-health-sweep", computed, failed },
        "customer health sweep complete",
      );
    }
    return { computed, failed };
  }

  // -------------------------------------------------------------------------
  // THE MANUAL ACT (one tenant — the console's per-tenant lane; the
  // computed_by 'MANUAL' stamp distinguishes it from the sweep's rows).

  /**
   * THE MANUAL RECOMPUTE: the tenant-existence pre-check (the honest
   * typed not-found — the register never scores a tenant that does not
   * exist), then the same per-tenant compute + upsert with computed_by
   * 'MANUAL', ONE commit.
   */
  async recomputeOne(tenantId: string, now: Date = new Date()): Promise<store.CustomerHealthScoreRow> {
    const { since30, since14 } = windowBounds(now);
    return withPlatformScope(async (tx) => {
      if (!(await store.platformTenantExists(tx, tenantId))) {
        throw new HealthTenantNotFoundError(tenantId);
      }
      const health = await this.readSignals(tenantId, tx, since30, since14);
      return store.upsertCustomerHealthScore(tx, { ...health, computedBy: "MANUAL" });
    });
  }

  // -------------------------------------------------------------------------
  // THE BOARD (the console's read — the platform-scope read through the
  // store; newest computed first, the honest LIMIT).

  /** The per-tenant scores with bands + flags, newest computed first
   * (LIMIT bounded; the caller's cap is clamped to the honest bound —
   * the |0 integer truncation convention, the rate-limiter's own floor,
   * never a float round). */
  async board(limit: number = HEALTH_BOARD_LIMIT): Promise<readonly store.CustomerHealthBoardRow[]> {
    const bound = Math.min(Math.max(1, limit | 0), HEALTH_BOARD_LIMIT);
    return withPlatformScope((tx) => store.listCustomerHealthScores(tx, bound));
  }
}
