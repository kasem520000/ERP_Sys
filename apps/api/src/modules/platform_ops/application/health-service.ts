import { Inject, Injectable } from "@nestjs/common";

import { childLogger } from "../../../infra/observability/logger";
import * as healthStore from "../infrastructure/health.store";
import { publicIncidents, type PublicStatusIncidentRow } from "../infrastructure/status.store";
import { QuotaRowNotFoundError } from "../domain/quota-errors";
import { QuotaService } from "./quota-service";

/**
 * PHASE-059 (W-164 — T-12, D-13, dated 2026-12-10): THE SYSTEM-HEALTH
 * PANEL — the tenant-admin's self-scoped read (the phase doc §4/T-12:
 * «System health panel for tenant admins (job lag, queue depth,
 * incident notices) — no cross-tenant internals»; the acceptance #6's
 * own arm). THE BR-039 DERIVED-ONLY LAW (the matrix §3.35's own letter:
 * «the tenant-facing health panel + the own-quota reads ride
 * SESSION_ROUTES — every tenant member reads their own aggregate; NO
 * permission key, NO platform leak»): the ONE derived payload carries
 * three arms, each scoped to what the CALLER may honestly see:
 *
 *   1. THE QUEUES' HONEST AGGREGATE (the job lag + the queue depth) —
 *      the platform's own queue vitals (pending depth, active count,
 *      failed count, the oldest-pending age): NO payload body, NO
 *      tenant axes, NO per-tenant breakdowns — never another tenant's
 *      evidence (D-13's own fence).
 *   2. THE TENANT-RELEVANT INCIDENT NOTICES — the ACTIVE published
 *      incidents (the unresolved ladder on the published components).
 *      There is NO per-tenant component-dependency register in the
 *      product — the honest reading (disclosed here): every PUBLISHED
 *      component IS the dependency surface (a dark component's incident
 *      NEVER renders — the 0198 floor re-proven at this read; the
 *      resolved incidents drop from the notices — history lives on the
 *      public /status page).
 *   3. THE OWN-QUOTA USAGE READ — the CALLING tenant's quota row +
 *      utilization bands (the four axes + the warning threshold + the
 *      overage policy), derived from the session's own active tenant —
 *      never another tenant's row; a tenant with no provisioned row
 *      renders the honest null (never a fabricated zero-bands shape).
 *
 * THE READ LAW: every arm is a SELECT; the panel carries NO write path
 * anywhere; reads carry no audit row (the SLO precedent — the derived
 * plane's own law).
 */

const log = childLogger({ module: "platform-health" });

/** One incident notice (the tenant-relevant subset — the public feed's
 * own row narrowed to the axes a notice renders). */
export interface HealthIncidentNoticeRow {
  readonly id: string;
  readonly incidentNo: string;
  readonly componentKey: string;
  readonly componentName: string;
  readonly componentNameAr: string;
  readonly severity: string;
  readonly status: string;
  readonly title: string;
  readonly titleAr: string | null;
  readonly startedAt: string;
}

/** One utilization band (the caller's own axis — used/limit/pct). */
export interface HealthQuotaBandRow {
  readonly axis: string;
  readonly used: number;
  readonly limit: number;
  readonly pct: number;
}

/** The own-quota arm — null when the caller's tenant carries no
 * provisioned row (the honest absent shape). */
export interface HealthQuotaArm {
  readonly bands: readonly HealthQuotaBandRow[];
  readonly warningThresholdPct: number;
  readonly overagePolicy: "BLOCK" | "WARN";
  readonly lastSweepAt: string | null;
}

/** The panel's ONE derived payload (SESSION_ROUTES — the BR-039 law). */
export interface SystemHealthPayload {
  readonly queues: readonly healthStore.HealthQueueRow[];
  readonly incidents: readonly HealthIncidentNoticeRow[];
  readonly quotas: HealthQuotaArm | null;
}

@Injectable()
export class SystemHealthService {
  constructor(@Inject(QuotaService) private readonly quotas: QuotaService) {}

  /** The derived panel: the queues' honest aggregate + the active
   * published notices + the caller's own quota usage. */
  async systemHealth(tenantId: string): Promise<SystemHealthPayload> {
    const queues = await healthStore.queueHealth();
    const incidents = this.activeNotices(await publicIncidents(30));
    let quotas: HealthQuotaArm | null = null;
    try {
      const detail = await this.quotas.detail(tenantId);
      quotas = {
        bands: Object.entries(detail.bands).map(([axis, band]) => ({
          axis,
          used: band.used,
          limit: band.limit,
          pct: band.pct,
        })),
        warningThresholdPct: detail.row.warningThresholdPct,
        overagePolicy: detail.row.overagePolicy,
        lastSweepAt: detail.row.lastSweepAt,
      };
    } catch (error) {
      // The honest absent shape: a tenant with no provisioned quota row
      // renders null — never a fabricated zero-bands shape.
      if (!(error instanceof QuotaRowNotFoundError)) {
        throw error;
      }
    }
    log.debug({ tenant_id: tenantId }, "system health panel read (derived-only)");
    return { queues, incidents, quotas };
  }

  /** The active published incidents only (the unresolved ladder — the
   * resolved history lives on the public /status page). */
  private activeNotices(
    rows: readonly PublicStatusIncidentRow[],
  ): readonly HealthIncidentNoticeRow[] {
    return rows
      .filter((row) => row.resolved_at === null)
      .map((row) => ({
        id: row.id,
        incidentNo: row.incident_no,
        componentKey: row.component_key,
        componentName: row.component_name,
        componentNameAr: row.component_name_ar,
        severity: row.severity,
        status: row.status,
        title: row.title,
        titleAr: row.title_ar,
        startedAt: row.started_at,
      }));
  }
}
