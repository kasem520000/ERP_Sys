import { Inject, Injectable } from "@nestjs/common";

import { childLogger } from "../../../infra/observability/logger";
import { withPlatformScope } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import {
  StatusComponentKeyInvalidError,
  StatusComponentNotFoundError,
  StatusComponentStatusInvalidError,
  StatusIncidentNotFoundError,
  StatusIncidentTransitionInvalidError,
} from "../domain/status-errors";
import {
  appendIncidentUpdate,
  COMPONENT_CREATED_AUDIT_ACTION,
  COMPONENT_UPDATED_AUDIT_ACTION,
  componentKeyTaken,
  findComponent,
  findIncident,
  INCIDENT_CREATED_AUDIT_ACTION,
  INCIDENT_TRANSITIONED_AUDIT_ACTION,
  INCIDENT_UPDATE_APPENDED_AUDIT_ACTION,
  insertComponent,
  insertIncident,
  listComponentsBoard,
  listIncidentsBoard,
  nextIncidentNo,
  publicComponents,
  publicIncidents,
  transitionIncident,
  updateComponent,
  type IncidentUpdateEntry,
  type StatusComponentBoardRow,
  type StatusIncidentBoardRow,
} from "../infrastructure/status.store";

/**
 * PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10, dated 2026-12-10): THE
 * STATUS/SLA SERVICE — the public status page's read + the incident
 * ops console's acts, over the 0193 trust registers (D-10's letter:
 * «`status_components` (the uptime components + the SLA publication
 * rows) + `status_incidents` (the feed with the lifecycle ladder + the
 * per-incident component links + updates timeline); the public page
 * renders uptime + incidents + the published SLA table; the incident
 * feed accepts manual entry now and the 055 event/webhook feed when
 * present — the soft-edge degradation recorded per §3»).
 *
 * THE PUBLIC READ (the pre-session class): the 0198 SECURITY DEFINER
 * projections ONLY — the base connection, NO GUC, the show_publicly
 * floor AT the function (a dark component or an internal incident
 * NEVER renders). Read-only by construction: the public lane has NO
 * write path anywhere in this service.
 *
 * THE OPS CONSOLE (the operator's acts, D-10's «manual entry»):
 * every state change rides the PLATFORM scope and lands its evidence
 * row on the platform audit ledger (`platform.status.*` — the
 * jobs-console law verbatim: reads carry no audit row, every act
 * does). THE LADDER: INVESTIGATING → IDENTIFIED → MONITORING →
 * RESOLVED, forward-only, RESOLVED terminal (a resolved incident
 * re-opens as a NEW incident — the feed never rewrites history; the
 * 0193 shape floor RESOLVED ⇒ resolved_at ≥ started_at is the DB's
 * last word, the service's stamped now is its first). THE TIMELINE:
 * append-with-stamp only (every entry carries its own at/by stamps —
 * a past entry is never edited, the ledger's own law).
 */

/** The 0193 component status vocabulary (the register's own CHECK floor). */
const COMPONENT_STATUSES = new Set([
  "OPERATIONAL",
  "DEGRADED",
  "PARTIAL_OUTAGE",
  "OUTAGE",
  "MAINTENANCE",
]);

/** The 0193 incident ladder (the register's own CHECK floor). */
const INCIDENT_STATUSES = new Set(["INVESTIGATING", "IDENTIFIED", "MONITORING", "RESOLVED"]);

/** The 0193 incident severity vocabulary. */
const INCIDENT_SEVERITIES = new Set(["MINOR", "MAJOR", "CRITICAL"]);

/** The 0193 component key shape (the register's own CHECK floor). */
const COMPONENT_KEY_PATTERN = /^[a-z0-9_-]{2,40}$/;

const log = childLogger({ module: "platform-status" });

/** The SLA window shape (the register's own CHECK floor: 0 < pct ≤ 100). */
function assertSlaWindow(pct: string): string {
  const value = Number(pct);
  if (!Number.isFinite(value) || value <= 0 || value > 100) {
    throw new StatusComponentKeyInvalidError(`sla:${pct}`);
  }
  return pct;
}

export interface StatusPublicPage {
  readonly components: Awaited<ReturnType<typeof publicComponents>>;
  readonly incidents: Awaited<ReturnType<typeof publicIncidents>>;
}

@Injectable()
export class StatusService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -------------------------------------------------------------------------
  // The public lane (the 0198 projections — read-only, no GUC).
  // -------------------------------------------------------------------------

  /** The public page: the published components + the incidents feed. */
  async publicPage(): Promise<StatusPublicPage> {
    const [components, incidents] = await Promise.all([publicComponents(), publicIncidents(30)]);
    return { components, incidents };
  }

  // -------------------------------------------------------------------------
  // The operator lane — the console's reads (no audit row, the SLO precedent).
  // -------------------------------------------------------------------------

  /** The components board (the full axis set + the active-incident count). */
  async listComponents(): Promise<readonly StatusComponentBoardRow[]> {
    return listComponentsBoard();
  }

  /** The incidents board (every incident — the dark ones too). */
  async listIncidents(): Promise<readonly StatusIncidentBoardRow[]> {
    return listIncidentsBoard();
  }

  // -------------------------------------------------------------------------
  // The operator lane — the console's acts (every act audited).
  // -------------------------------------------------------------------------

  /** THE COMPONENT CREATE ACT: the register's own shape, the typed refusals first. */
  async createComponent(
    actorId: string,
    input: {
      key: string;
      name: string;
      nameAr: string;
      description?: string | null;
      descriptionAr?: string | null;
      status: string;
      slaTargetPct?: string | null;
      showPublicly: boolean;
      sortOrder: number;
    },
  ): Promise<StatusComponentBoardRow> {
    if (!COMPONENT_KEY_PATTERN.test(input.key) || (await componentKeyTaken(input.key))) {
      throw new StatusComponentKeyInvalidError(input.key);
    }
    if (!COMPONENT_STATUSES.has(input.status)) {
      throw new StatusComponentStatusInvalidError(input.status);
    }
    const sla =
      input.slaTargetPct === null || input.slaTargetPct === undefined || input.slaTargetPct === ""
        ? null
        : assertSlaWindow(input.slaTargetPct);
    const row = await insertComponent({
      key: input.key,
      name: input.name,
      nameAr: input.nameAr,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      status: input.status,
      slaTargetPct: sla,
      showPublicly: input.showPublicly,
      sortOrder: input.sortOrder,
    });
    if (row === undefined) {
      throw new StatusComponentKeyInvalidError(input.key);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: COMPONENT_CREATED_AUDIT_ACTION,
        entityType: "status_component",
        entityId: row.id,
        actorId,
        after: { key: row.key, name: row.name, status: row.status, slaTargetPct: row.slaTargetPct, showPublicly: row.showPublicly },
      }),
    );
    log.info({ component_key: row.key }, "status component created");
    return row;
  }

  /** THE COMPONENT UPDATE ACT: the patch's own axes, the before evidence captured first. */
  async updateComponent(
    actorId: string,
    componentId: string,
    patch: {
      name?: string;
      nameAr?: string;
      description?: string | null;
      descriptionAr?: string | null;
      status?: string;
      slaTargetPct?: string | null;
      uptime90d?: string | null;
      showPublicly?: boolean;
      sortOrder?: number;
    },
  ): Promise<StatusComponentBoardRow> {
    if (patch.status !== undefined && !COMPONENT_STATUSES.has(patch.status)) {
      throw new StatusComponentStatusInvalidError(patch.status);
    }
    if (patch.slaTargetPct !== undefined && patch.slaTargetPct !== null && patch.slaTargetPct !== "") {
      assertSlaWindow(patch.slaTargetPct);
    }
    const before = await findComponent(componentId);
    if (before === undefined) {
      throw new StatusComponentNotFoundError(componentId);
    }
    await updateComponent(componentId, patch);
    const after = await findComponent(componentId);
    if (after === undefined) {
      throw new StatusComponentNotFoundError(componentId);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: COMPONENT_UPDATED_AUDIT_ACTION,
        entityType: "status_component",
        entityId: componentId,
        actorId,
        before: { status: before.status, showPublicly: before.showPublicly, slaTargetPct: before.slaTargetPct },
        after: { status: after.status, showPublicly: after.showPublicly, slaTargetPct: after.slaTargetPct },
      }),
    );
    log.info({ component_id: componentId, status: after.status }, "status component updated");
    return after;
  }

  /** THE INCIDENT CREATE ACT (D-10's «manual entry»): the ladder's first rung + the opening stamp. */
  async createIncident(
    actorId: string,
    input: {
      componentId: string;
      severity: string;
      title: string;
      titleAr?: string | null;
      impact?: string | null;
      impactAr?: string | null;
      showPublicly: boolean;
      startedAt?: string;
    },
  ): Promise<StatusIncidentBoardRow> {
    const component = await findComponent(input.componentId);
    if (component === undefined) {
      throw new StatusComponentNotFoundError(input.componentId);
    }
    if (!INCIDENT_SEVERITIES.has(input.severity)) {
      throw new StatusIncidentTransitionInvalidError(`component:${component.key}`, input.severity);
    }
    const now = new Date();
    const startedAt = input.startedAt ?? now.toISOString();
    const incidentNo = await nextIncidentNo(now);
    const openingEntry: IncidentUpdateEntry = {
      at: now.toISOString(),
      by: actorId,
      status: "INVESTIGATING",
      body: "Incident opened.",
    };
    const row = await insertIncident({
      incidentNo,
      componentId: input.componentId,
      severity: input.severity,
      title: input.title,
      titleAr: input.titleAr ?? null,
      impact: input.impact ?? null,
      impactAr: input.impactAr ?? null,
      showPublicly: input.showPublicly,
      startedAt,
      updates: [openingEntry],
    });
    if (row === undefined) {
      throw new StatusIncidentNotFoundError(incidentNo);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: INCIDENT_CREATED_AUDIT_ACTION,
        entityType: "status_incident",
        entityId: row.id,
        actorId,
        after: {
          incidentNo,
          componentKey: component.key,
          severity: row.severity,
          showPublicly: row.showPublicly,
          startedAt,
        },
      }),
    );
    log.warn({ incident_no: incidentNo, component_key: component.key }, "status incident opened");
    return row;
  }

  /** THE TRANSITION ACT: the forward-only ladder, RESOLVED terminal, the stamped timeline entry. */
  async transitionIncident(
    actorId: string,
    incidentId: string,
    target: string,
    note?: string,
  ): Promise<StatusIncidentBoardRow> {
    if (!INCIDENT_STATUSES.has(target)) {
      throw new StatusIncidentTransitionInvalidError(incidentId, target);
    }
    const before = await findIncident(incidentId);
    if (before === undefined) {
      throw new StatusIncidentNotFoundError(incidentId);
    }
    if (before.status === "RESOLVED") {
      // The terminal rung: a resolved incident re-opens as a NEW
      // incident — the feed never rewrites history.
      throw new StatusIncidentTransitionInvalidError(incidentId, target);
    }
    if (target === before.status) {
      throw new StatusIncidentTransitionInvalidError(incidentId, target);
    }
    const now = new Date();
    const resolvedAt = target === "RESOLVED" ? now.toISOString() : null;
    const entry: IncidentUpdateEntry = {
      at: now.toISOString(),
      by: actorId,
      status: target,
      body: note ?? `Status moved to ${target}.`,
    };
    await transitionIncident(incidentId, target, resolvedAt, entry);
    const after = await findIncident(incidentId);
    if (after === undefined) {
      throw new StatusIncidentNotFoundError(incidentId);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: INCIDENT_TRANSITIONED_AUDIT_ACTION,
        entityType: "status_incident",
        entityId: incidentId,
        actorId,
        before: { status: before.status, resolvedAt: before.resolvedAt },
        after: { status: after.status, resolvedAt: after.resolvedAt },
      }),
    );
    log.warn(
      { incident_no: before.incidentNo, from: before.status, to: after.status },
      "status incident transitioned",
    );
    return after;
  }

  /** THE APPEND ACT: one more timeline entry (append-with-stamp — a past entry is never edited). */
  async appendIncidentUpdate(
    actorId: string,
    incidentId: string,
    body: string,
  ): Promise<StatusIncidentBoardRow> {
    const incident = await findIncident(incidentId);
    if (incident === undefined) {
      throw new StatusIncidentNotFoundError(incidentId);
    }
    const now = new Date();
    const entry: IncidentUpdateEntry = {
      at: now.toISOString(),
      by: actorId,
      status: null,
      body,
    };
    await appendIncidentUpdate(incidentId, entry);
    const after = await findIncident(incidentId);
    if (after === undefined) {
      throw new StatusIncidentNotFoundError(incidentId);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: INCIDENT_UPDATE_APPENDED_AUDIT_ACTION,
        entityType: "status_incident",
        entityId: incidentId,
        actorId,
        after: { incidentNo: incident.incidentNo, entryAt: entry.at },
      }),
    );
    log.info({ incident_no: incident.incidentNo }, "status incident update appended");
    return after;
  }
}
