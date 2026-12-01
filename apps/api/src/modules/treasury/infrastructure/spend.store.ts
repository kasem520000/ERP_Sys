import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-61 — T-11 + items 13–15, D-13): the employee-spend
 * family's own store — the 0140 registers (travel requests · per-diem
 * policies · mileage rates · corporate cards) + the 0145 splits, bound
 * to the ambient tenant transaction. The window law (return ≥
 * departure), the estimate pair law, the effective-dated register
 * uniques, the documented-source law, and the PCI masked-shape floor are
 * the migration's own floors — the service layer surfaces them typed
 * BEFORE the SQL.
 *
 * This increment (the wave's step 1): the employee probe + the travel
 * requests' own reads/writes (the custody gate's probes); the registers'
 * full CRUD lands with the wave's step 2.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("spend access requires an ambient tenant scope");
  }
  return context.tx;
}

// -- the employees registry probe (the composite FK's own floor) --------

export interface EmployeeProbeRow {
  id: string;
  code: string;
  name: string;
  status: string;
}

export async function findEmployeeById(id: string): Promise<EmployeeProbeRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code, name, status FROM employees WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as EmployeeProbeRow[])[0];
}

// -- the travel requests (L1-07 — the BR-023 bridged path) ----------------

export interface TravelRequestRow {
  id: string;
  requestNo: string;
  employeeId: string;
  destination: string;
  destinationCountry: string | null;
  purpose: string;
  departureDate: string;
  returnDate: string;
  estimatedAmount: string | null;
  estimatedCurrency: string | null;
  status: string;
  advanceCustodyId: string | null;
  completedAt: string | null;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

const TRAVEL_COLUMNS = sql`id, request_no AS "requestNo", employee_id AS "employeeId",
  destination, destination_country AS "destinationCountry", purpose,
  departure_date AS "departureDate", return_date AS "returnDate",
  estimated_amount::text AS "estimatedAmount", estimated_currency AS "estimatedCurrency",
  status, advance_custody_id AS "advanceCustodyId", completed_at AS "completedAt",
  note, created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function listTravelRequests(filter: {
  employeeId?: string;
  status?: string;
}): Promise<TravelRequestRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TRAVEL_COLUMNS} FROM travel_requests
    WHERE (${filter.employeeId ?? null}::uuid IS NULL OR employee_id = ${filter.employeeId ?? null})
      AND (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
    ORDER BY departure_date DESC, request_no
    LIMIT 500
  `);
  return rows.rows as unknown as TravelRequestRow[];
}

export async function findTravelRequestById(id: string): Promise<TravelRequestRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TRAVEL_COLUMNS} FROM travel_requests WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as TravelRequestRow[])[0];
}

export async function insertTravelRequest(input: {
  requestNo: string;
  employeeId: string;
  destination: string;
  destinationCountry: string | null;
  purpose: string;
  departureDate: string;
  returnDate: string;
  estimatedAmount: string | null;
  estimatedCurrency: string | null;
  note: string | null;
  createdBy: string | null;
}): Promise<TravelRequestRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO travel_requests (id, tenant_id, request_no, employee_id, destination,
                                 destination_country, purpose, departure_date, return_date,
                                 estimated_amount, estimated_currency, status, note, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.requestNo}, ${input.employeeId},
            ${input.destination}, ${input.destinationCountry}, ${input.purpose}, ${input.departureDate},
            ${input.returnDate}, ${input.estimatedAmount}, ${input.estimatedCurrency}, 'DRAFT',
            ${input.note}, ${input.createdBy}, ${input.createdBy})
    RETURNING ${TRAVEL_COLUMNS}
  `);
  return (rows.rows as unknown as TravelRequestRow[])[0]!;
}

export async function updateTravelRequestStatus(
  input: {
    id: string;
    status: string;
    completed?: boolean;
    actorId: string | null;
  },
): Promise<TravelRequestRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE travel_requests SET
      status = ${input.status},
      completed_at = CASE WHEN ${input.completed ?? false} THEN now() ELSE completed_at END,
      version = version + 1, updated_at = now(), updated_by = ${input.actorId}
    WHERE id = ${input.id}
    RETURNING ${TRAVEL_COLUMNS}
  `);
  return (rows.rows as unknown as TravelRequestRow[])[0];
}

/** The one-advance-per-request gate's own record: the custody link. */
export async function linkTravelAdvance(
  requestId: string,
  custodyId: string,
  actorId: string | null,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE travel_requests SET
      advance_custody_id = ${custodyId},
      version = version + 1, updated_at = now(), updated_by = ${actorId}
    WHERE id = ${requestId} AND advance_custody_id IS NULL
  `);
}
