import { DomainError } from "@erp/domain-core";

/**
 * PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10, dated 2026-12-10): THE
 * STATUS OPS CONSOLE'S TYPED ERROR FAMILY (the jobs-console pattern
 * verbatim) — the honest refusals the components/incidents registers'
 * read + act surface returns: the unknown component and the unknown
 * incident are the A7 not-found class (never an existence disclosure
 * beyond the caller's own request), the ladder guard is the 409
 * contract class (the 0193 CHECK floors surfaced as typed errors,
 * never a silent no-op), and the shape guards (the key, the SLA
 * window, the number shape) refuse loudly at the service BEFORE the
 * register's own CHECK constraints ever fire.
 */

/** The console's component not-found (A7 parity — the register's own row). */
export class StatusComponentNotFoundError extends DomainError {
  constructor(componentId: string) {
    super("platform/status-component-not-found", `no status component ${componentId}`);
  }
}

/** The console's incident not-found (A7 parity — the register's own row). */
export class StatusIncidentNotFoundError extends DomainError {
  constructor(incidentId: string) {
    super("platform/status-incident-not-found", `no status incident ${incidentId}`);
  }
}

/**
 * The component key guard: the register's own unique + shape floor
 * (^[a-z0-9_-]{2,40}$, migration 0193's CHECK) — a duplicate or
 * malformed key is a typed 409/400 refusal at the service, never a
 * database error surfaced raw to the operator.
 */
export class StatusComponentKeyInvalidError extends DomainError {
  constructor(key: string) {
    super(
      "platform/status-component-key-invalid",
      `component key "${key}" is malformed or already taken (lowercase letters, digits, - and _ only; 2-40 chars; globally unique)`,
      { key },
    );
  }
}

/**
 * The incident ladder guard: the 0193 status vocabulary
 * (INVESTIGATING → IDENTIFIED → MONITORING → RESOLVED) — an unknown
 * target status or an illegal RESOLVED-without-a-valid-timestamp shape
 * is a typed 409 refusal; the register's own CHECK floor
 * (RESOLVED ⇒ resolved_at ≥ started_at) stays the database's last
 * word, the service's guard is the operator's first.
 */
export class StatusIncidentTransitionInvalidError extends DomainError {
  constructor(incidentId: string, target: string) {
    super(
      "platform/status-incident-transition-invalid",
      `incident ${incidentId} cannot move to status "${target}" (the 0193 ladder: INVESTIGATING | IDENTIFIED | MONITORING | RESOLVED; RESOLVED requires resolved_at ≥ started_at)`,
      { incidentId, target },
    );
  }
}

/**
 * The component status guard: the 0193 vocabulary
 * (OPERATIONAL | DEGRADED | PARTIAL_OUTAGE | OUTAGE | MAINTENANCE) —
 * an unknown status is a typed 400 refusal before the register's own
 * CHECK ever fires.
 */
export class StatusComponentStatusInvalidError extends DomainError {
  constructor(status: string) {
    super(
      "platform/status-component-status-invalid",
      `component status "${status}" is not in the 0193 vocabulary (OPERATIONAL | DEGRADED | PARTIAL_OUTAGE | OUTAGE | MAINTENANCE)`,
      { status },
    );
  }
}
