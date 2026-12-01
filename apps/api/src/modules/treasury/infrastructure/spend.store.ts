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

// -- the BR-023 bridged policy read (the 052 compatibility law) ------------

export interface ApprovalPolicyProbeRow {
  docType: string;
  mode: string | null;
}

/** The latest active approval policy for a doc type (the L10 read's own
 * DISTINCT ON shape — undefined when NO policy row exists: the bridged
 * path's fail-closed default is the single-approver hop). */
export async function findApprovalPolicy(
  docType: string,
): Promise<ApprovalPolicyProbeRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT DISTINCT ON (doc_type) doc_type AS "docType", (policy->>'mode') AS mode
    FROM approval_policies
    WHERE is_active AND doc_type = ${docType}
    ORDER BY doc_type, applies_from DESC
    LIMIT 1
  `);
  return (rows.rows as unknown as ApprovalPolicyProbeRow[])[0];
}

// -- the per-diem policies (L1-07 — BR-055's own register) ------------------

export interface PerDiemPolicyRow {
  id: string;
  destinationCountry: string;
  grade: string;
  dailyRate: string;
  currencyCode: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  sourceDocument: string;
  note: string | null;
}

const PER_DIEM_COLUMNS = sql`id, destination_country AS "destinationCountry", grade,
  daily_rate::text AS "dailyRate", currency_code AS "currencyCode",
  effective_from AS "effectiveFrom", effective_to AS "effectiveTo",
  source_document AS "sourceDocument", note`;

export async function listPerDiemPolicies(filter: {
  destinationCountry?: string;
  grade?: string;
}): Promise<PerDiemPolicyRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PER_DIEM_COLUMNS} FROM per_diem_policies
    WHERE (${filter.destinationCountry ?? null}::char(2) IS NULL
             OR destination_country = ${filter.destinationCountry ?? null})
      AND (${filter.grade ?? null}::text IS NULL OR grade = ${filter.grade ?? null})
    ORDER BY destination_country, grade, effective_from DESC
    LIMIT 500
  `);
  return rows.rows as unknown as PerDiemPolicyRow[];
}

/** THE EFFECTIVE LOOKUP (the fold's own binary walk): the newest row whose
 * window covers the date — undefined when nothing resolves (BR-055: the
 * typed refusal, never a fabricated rate). */
export async function resolvePerDiemPolicy(input: {
  destinationCountry: string;
  grade: string;
  atDate: string;
}): Promise<PerDiemPolicyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PER_DIEM_COLUMNS} FROM per_diem_policies
    WHERE destination_country = ${input.destinationCountry}
      AND grade = ${input.grade}
      AND effective_from <= ${input.atDate}::date
      AND (effective_to IS NULL OR effective_to >= ${input.atDate}::date)
    ORDER BY effective_from DESC
    LIMIT 1
  `);
  return (rows.rows as unknown as PerDiemPolicyRow[])[0];
}

export async function upsertPerDiemPolicy(input: {
  destinationCountry: string;
  grade: string;
  dailyRate: string;
  currencyCode: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  sourceDocument: string;
  note: string | null;
  actorId: string | null;
}): Promise<PerDiemPolicyRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO per_diem_policies (id, tenant_id, destination_country, grade, daily_rate,
                                   currency_code, effective_from, effective_to,
                                   source_document, note, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.destinationCountry},
            ${input.grade}, ${input.dailyRate}, ${input.currencyCode}, ${input.effectiveFrom},
            ${input.effectiveTo}, ${input.sourceDocument}, ${input.note}, ${input.actorId},
            ${input.actorId})
    ON CONFLICT (tenant_id, destination_country, grade, effective_from) DO UPDATE SET
      daily_rate = EXCLUDED.daily_rate,
      currency_code = EXCLUDED.currency_code,
      effective_to = EXCLUDED.effective_to,
      source_document = EXCLUDED.source_document,
      note = EXCLUDED.note,
      version = per_diem_policies.version + 1,
      updated_at = now(), updated_by = EXCLUDED.updated_by
    RETURNING ${PER_DIEM_COLUMNS}
  `);
  return (rows.rows as unknown as PerDiemPolicyRow[])[0]!;
}

// -- the mileage rates (L1-08 — the effective-dated register) ---------------

export interface MileageRateRow {
  id: string;
  ratePerKm: string;
  currencyCode: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  vehicleKind: string | null;
  sourceDocument: string;
  note: string | null;
}

const MILEAGE_COLUMNS = sql`id, rate_per_km::text AS "ratePerKm", currency_code AS "currencyCode",
  effective_from AS "effectiveFrom", effective_to AS "effectiveTo",
  vehicle_kind AS "vehicleKind", source_document AS "sourceDocument", note`;

export async function listMileageRates(): Promise<MileageRateRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${MILEAGE_COLUMNS} FROM mileage_rates
    ORDER BY effective_from DESC, vehicle_kind NULLS FIRST
    LIMIT 500
  `);
  return rows.rows as unknown as MileageRateRow[];
}

/** THE EFFECTIVE LOOKUP: the default class (vehicle_kind NULL) when no kind
 * asked; the kind row otherwise — undefined when nothing resolves (the
 * typed refusal, never a fabricated rate). */
export async function resolveMileageRate(input: {
  atDate: string;
  vehicleKind?: string | null;
}): Promise<MileageRateRow | undefined> {
  const kind = input.vehicleKind ?? null;
  const rows = await tenantTx().execute(sql`
    SELECT ${MILEAGE_COLUMNS} FROM mileage_rates
    WHERE (${kind}::text IS NULL AND vehicle_kind IS NULL
            OR (${kind}::text IS NOT NULL AND vehicle_kind = ${kind}))
      AND effective_from <= ${input.atDate}::date
      AND (effective_to IS NULL OR effective_to >= ${input.atDate}::date)
    ORDER BY effective_from DESC
    LIMIT 1
  `);
  return (rows.rows as unknown as MileageRateRow[])[0];
}

export async function upsertMileageRate(input: {
  ratePerKm: string;
  currencyCode: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  vehicleKind: string | null;
  sourceDocument: string;
  note: string | null;
  actorId: string | null;
}): Promise<MileageRateRow> {
  // THE AXIS PAIR (the partial uniques): the default class (NULL kind) and
  // the kind rows carry separate conflict targets — the branch by input.
  if (input.vehicleKind === null) {
    const rows = await tenantTx().execute(sql`
      INSERT INTO mileage_rates (id, tenant_id, rate_per_km, currency_code, effective_from,
                                 effective_to, vehicle_kind, source_document, note,
                                 created_by, updated_by)
      VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.ratePerKm},
              ${input.currencyCode}, ${input.effectiveFrom}, ${input.effectiveTo}, NULL,
              ${input.sourceDocument}, ${input.note}, ${input.actorId}, ${input.actorId})
      ON CONFLICT (tenant_id, effective_from) WHERE vehicle_kind IS NULL DO UPDATE SET
        rate_per_km = EXCLUDED.rate_per_km,
        currency_code = EXCLUDED.currency_code,
        effective_to = EXCLUDED.effective_to,
        source_document = EXCLUDED.source_document,
        note = EXCLUDED.note,
        version = mileage_rates.version + 1,
        updated_at = now(), updated_by = EXCLUDED.updated_by
      RETURNING ${MILEAGE_COLUMNS}
    `);
    return (rows.rows as unknown as MileageRateRow[])[0]!;
  }
  const rows = await tenantTx().execute(sql`
    INSERT INTO mileage_rates (id, tenant_id, rate_per_km, currency_code, effective_from,
                               effective_to, vehicle_kind, source_document, note,
                               created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.ratePerKm},
            ${input.currencyCode}, ${input.effectiveFrom}, ${input.effectiveTo},
            ${input.vehicleKind}, ${input.sourceDocument}, ${input.note},
            ${input.actorId}, ${input.actorId})
    ON CONFLICT (tenant_id, effective_from, vehicle_kind) WHERE vehicle_kind IS NOT NULL DO UPDATE SET
      rate_per_km = EXCLUDED.rate_per_km,
      currency_code = EXCLUDED.currency_code,
      effective_to = EXCLUDED.effective_to,
      source_document = EXCLUDED.source_document,
      note = EXCLUDED.note,
      version = mileage_rates.version + 1,
      updated_at = now(), updated_by = EXCLUDED.updated_by
    RETURNING ${MILEAGE_COLUMNS}
  `);
  return (rows.rows as unknown as MileageRateRow[])[0]!;
}

// -- the claims linked to a travel request (the settlement's own join) ------

export interface TravelClaimsTotalRow {
  total: string;
  count: number;
  expenseTotal: string;
  mileageTotal: string;
  currencyCode: string | null;
}

/** Σ the linked claims by status — the POSTED face is the settlement's own
 * figure; the in-flight faces (DRAFT/PENDING_APPROVAL/APPROVED) surface
 * separately (never silently merged). Every figure canonical 4-dp (the
 * ADR-0009 law — the empty sums render 0.0000, never a bare 0). */
export async function travelClaimsTotals(
  travelRequestId: string,
): Promise<{ posted: TravelClaimsTotalRow; inFlight: TravelClaimsTotalRow }> {
  const rows = await tenantTx().execute(sql`
    SELECT
      COALESCE(SUM(CASE WHEN status = 'POSTED' THEN amount ELSE 0 END), 0)::numeric(19,4)::text AS total,
      COUNT(*) FILTER (WHERE status = 'POSTED')::int AS count,
      COALESCE(SUM(CASE WHEN status = 'POSTED' AND claim_kind = 'EXPENSE' THEN amount ELSE 0 END), 0)::numeric(19,4)::text AS "expenseTotal",
      COALESCE(SUM(CASE WHEN status = 'POSTED' AND claim_kind = 'MILEAGE' THEN amount ELSE 0 END), 0)::numeric(19,4)::text AS "mileageTotal",
      (ARRAY_REMOVE(ARRAY_AGG(CASE WHEN status = 'POSTED' THEN currency_code END), NULL))[1] AS "currencyCode"
    FROM expenses
    WHERE travel_request_id = ${travelRequestId}
  `);
  const posted = (rows.rows as unknown as TravelClaimsTotalRow[])[0]!;
  const inflightRows = await tenantTx().execute(sql`
    SELECT
      COALESCE(SUM(amount), 0)::numeric(19,4)::text AS total,
      COUNT(*)::int AS count,
      COALESCE(SUM(CASE WHEN claim_kind = 'EXPENSE' THEN amount ELSE 0 END), 0)::numeric(19,4)::text AS "expenseTotal",
      COALESCE(SUM(CASE WHEN claim_kind = 'MILEAGE' THEN amount ELSE 0 END), 0)::numeric(19,4)::text AS "mileageTotal",
      (ARRAY_REMOVE(ARRAY_AGG(currency_code), NULL))[1] AS "currencyCode"
    FROM expenses
    WHERE travel_request_id = ${travelRequestId}
      AND status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED')
  `);
  const inFlight = (inflightRows.rows as unknown as TravelClaimsTotalRow[])[0]!;
  return { posted, inFlight };
}
