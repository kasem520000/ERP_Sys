import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { withPlatformScope } from "../../../../infra/db/tenant-context";
import { HealthScoringService } from "../../../growth/application/health-service";
import type { CustomerHealthBoardRow } from "../../../growth/infrastructure/growth.store";

/**
 * PHASE-065 (W-275 — T-08, dated 2026-12-18) · the growth adoption query
 * surface for the TWO 065 adoption report contracts (registry/growth/):
 * `growth.feature-adoption` · `growth.customer-health` — the registry
 * query-service convention (the W-274 growth-revenue-queries pattern
 * verbatim) with the SAME disclosed plane difference: the adoption
 * read is a PLATFORM-SCOPE aggregate (D-04 — the 0244 definer fold
 * over the WHOLE fleet's usage_events telemetry register), so it opens
 * its OWN withPlatformScope UoW — NEVER the ambient tenant transaction
 * (which cannot carry the platform GUC: the fold's in-body
 * erp.platform_scope_active() guard would refuse it; the reporting
 * engine's outer tenant UoW — the run row's own register — stays
 * untouched, the W-273 health service's platform-lane precedent).
 * Every figure is the definer SQL's own (the DATA-SLOT law — zero
 * parallel computation; the run path executes in the operator's
 * session: the @PlatformScope console route drives the engine with the
 * operator's permission set + the platformDriven exemption — the
 * platform.quota-usage precedent's class, D-14).
 *
 * THE COUNT LAW: the events/active-tenants figures render from the
 * fold's own counts (the DB's own int at the wire — the ai
 * activity-queries' `count(*)::int` class; never a JavaScript float
 * on any axis).
 *
 * THE WINDOW LAW (the 0244 fold's own disclosed reading): the fold
 * reads the HALF-OPEN window [p_from, p_to) over occurred_at — this
 * service binds the from-date's UTC start-of-day and the to-date's
 * NEXT-day UTC start-of-day, so the to-day is covered in full (the ai
 * activity-queries' own `(dateTo + 1)` inclusive-window class). The
 * next-day bound derives from integer-millisecond date arithmetic on
 * UTC midnights (Date.parse + a whole day in ms — exact integers,
 * never a float); an event at exactly the bound is excluded (the
 * strict edge).
 *
 * THE HEALTH READ (the work order's own law): there is NO new health
 * query here — the customer-health contract rides the W-273 board's
 * OWN read verbatim (HealthScoringService.board — the platform-scope
 * read through the growth store's listCustomerHealthScores, newest
 * computed first, the honest LIMIT clamp at the service; ONE path,
 * zero parallel computation — the register's own rows are the
 * contract's rows, byte for byte).
 */

/** The 0244 adoption fold's own row (the wire type — every figure the
 * definer SQL's own: the group's event count + distinct active tenants
 * (the fold's own bigints, cast to the DB's int at the wire — the ai
 * activity-queries' own `count(*)::int` class) + the dominant plan dim
 * (NULL = the honest absent: the live emit arms omit planKey — the
 * W-272 disclosure) + the module dim (NULL renders as its own group —
 * the honest absent, never a dropped row). */
export interface GrowthAdoptionRow {
  readonly module: string | null;
  readonly eventKey: string;
  readonly events: number;
  readonly activeTenants: number;
  readonly planKey: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The ISO date's UTC start-of-day as an ISO timestamp (the fold's
 * inclusive lower bound). */
function utcDayStart(isoDate: string): string {
  return `${isoDate}T00:00:00.000Z`;
}

/** The ISO date's NEXT-day UTC start-of-day as an ISO timestamp (the
 * fold's EXCLUSIVE upper bound — the to-day covered in full; the
 * integer-millisecond date arithmetic on UTC midnights, never a
 * float). */
function nextUtcDayStart(isoDate: string): string {
  return new Date(Date.parse(`${isoDate}T00:00:00.000Z`) + DAY_MS).toISOString();
}

@Injectable()
export class GrowthAdoptionQueriesService {
  /** The W-273 board engine (the advisory register's own read +
   * recompute acts — the contract's health read rides its board act;
   * stateless, zero injected dependencies). */
  private readonly health = new HealthScoringService();

  /**
   * `growth.feature-adoption` — the per-(module, event_key) fold over
   * the whole fleet's usage_events inside the window (the 0244
   * platform-guarded definer fold, read through the platform-scope
   * UoW; the rows ordered by the fold's own contract — module asc
   * NULLS LAST, then event_key).
   */
  async featureAdoptionRead(from: string, to: string): Promise<readonly GrowthAdoptionRow[]> {
    return withPlatformScope(async (tx) => {
      const foldRows = await tx.execute<Record<string, unknown>>(sql`
        SELECT f.module::text AS "module",
               f.event_key::text AS "eventKey",
               f.events::int AS "events",
               f.active_tenants::int AS "activeTenants",
               f.plan_key::text AS "planKey"
          FROM erp.growth_feature_adoption_fold(${utcDayStart(from)}, ${nextUtcDayStart(to)}) f
      `);
      return foldRows.rows as unknown as GrowthAdoptionRow[];
    });
  }

  /**
   * `growth.customer-health` — the W-273 health board's OWN read,
   * verbatim (HealthScoringService.board: the platform-scope read
   * over customer_health_scores through the growth store, newest
   * computed first, the caller's cap clamped to the register's own
   * honest LIMIT — ONE path; this surface adds NO second query, the
   * register's own rows are the contract's rows).
   */
  async customerHealthBoardRead(limit: number): Promise<readonly CustomerHealthBoardRow[]> {
    return this.health.board(limit);
  }
}
