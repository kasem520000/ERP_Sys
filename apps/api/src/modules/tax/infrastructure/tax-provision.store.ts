import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-054 (W-68 — T-03, X-01/G-71, D-06): THE TAX PROVISION STORE —
 * the ONLY writer of `tax_provision_runs` + `tax_provision_lines`
 * (0147's own tables). Every statement runs in the caller's ambient
 * tenant UoW (the stores-before pattern) so a failure anywhere rolls
 * the whole business operation back — the G-71 posting lands the run's
 * journal + the POSTED stamp in ONE transaction (the posted-shape floor
 * is the backstop, never the only floor).
 *
 * The rate profile columns (rate + rate_source + the verification
 * family) are TENANT DATA (D-05): the store never fabricates them —
 * `REQUIRES_VERIFICATION` is the shipped default; a profile turns
 * VERIFIED only through the verification-protocol act (recordVerification
 * — the archived official-source evidence), never a seed, never a guess.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("tax provision access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface TaxProvisionRunRow {
  readonly id: string;
  readonly runNo: string;
  readonly fiscalPeriodId: string;
  readonly jurisdiction: string;
  readonly rate: string;
  readonly rateSource: string;
  readonly verificationStatus: "REQUIRES_VERIFICATION" | "VERIFIED";
  readonly verifiedAt: string | null;
  readonly verifiedBy: string | null;
  readonly verificationEvidence: string | null;
  readonly computedBase: string;
  readonly provisionAmount: string;
  readonly status: "DRAFT" | "COMPUTED" | "POSTED";
  readonly journalEntryId: string | null;
  readonly postedAt: string | null;
  readonly postedBy: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

const RUN_COLUMNS = sql`id, run_no AS "runNo", fiscal_period_id AS "fiscalPeriodId",
  jurisdiction, rate::text AS "rate", rate_source AS "rateSource",
  verification_status AS "verificationStatus", verified_at AS "verifiedAt",
  verified_by AS "verifiedBy", verification_evidence AS "verificationEvidence",
  computed_base::text AS "computedBase", provision_amount::text AS "provisionAmount",
  status, journal_entry_id AS "journalEntryId", posted_at AS "postedAt",
  posted_by AS "postedBy", description, description_ar AS "descriptionAr"`;

export async function listRuns(filter?: {
  readonly fiscalPeriodId?: string;
  readonly jurisdiction?: string;
}): Promise<TaxProvisionRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM tax_provision_runs
    WHERE (${filter?.fiscalPeriodId ?? null}::uuid IS NULL OR fiscal_period_id = ${filter?.fiscalPeriodId ?? null})
      AND (${filter?.jurisdiction ?? null}::char(2) IS NULL OR jurisdiction = ${filter?.jurisdiction ?? null})
    ORDER BY created_at, run_no
  `);
  return rows.rows as unknown as TaxProvisionRunRow[];
}

export async function findRunById(id: string): Promise<TaxProvisionRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM tax_provision_runs WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as TaxProvisionRunRow[])[0];
}

export async function insertRun(input: {
  runNo: string;
  fiscalPeriodId: string;
  jurisdiction: string;
  rate: string;
  rateSource: string;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<TaxProvisionRunRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO tax_provision_runs (id, tenant_id, run_no, fiscal_period_id, jurisdiction,
                                    rate, rate_source, verification_status,
                                    status, description, description_ar, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.runNo}, ${input.fiscalPeriodId},
            ${input.jurisdiction}, ${input.rate}::numeric(7,4), ${input.rateSource},
            'REQUIRES_VERIFICATION', 'DRAFT', ${input.description}, ${input.descriptionAr},
            ${input.createdBy}, ${input.createdBy})
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as TaxProvisionRunRow[])[0]!;
}

/** THE WORKSHEET AMEND: the DRAFT profile's own fields (never a POSTED
 * run — the typed service floor precedes; the un-amended WHERE is the
 * backstop). The verification family NEVER moves here — only the
 * verification-protocol act flips it. */
export async function updateRunProfile(input: {
  id: string;
  rate: string;
  rateSource: string;
  description: string | null;
  descriptionAr: string | null;
  updatedBy: string | null;
}): Promise<TaxProvisionRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE tax_provision_runs SET
      rate = ${input.rate}::numeric(7,4),
      rate_source = ${input.rateSource},
      description = ${input.description},
      description_ar = ${input.descriptionAr},
      version = version + 1, updated_at = now(), updated_by = ${input.updatedBy}
    WHERE id = ${input.id} AND status = 'DRAFT'
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as TaxProvisionRunRow[])[0];
}

/** THE COMPUTE STAMP (the worksheet's own terminal): the computed base +
 * the provision + the status hop land TOGETHER. THE ONE-SHOT WORKSHEET
 * LAW (the 0147 evidence discipline's own consequence — no DELETE grant
 * on the lines, the append-only evidence): the compute is a DRAFT-only
 * act; the ordered evidence NEVER gets silently replaced (a wrong
 * worksheet is amended while DRAFT, before the compute — never after). */
export async function stampRunComputed(input: {
  id: string;
  computedBase: string;
  provisionAmount: string;
}): Promise<TaxProvisionRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE tax_provision_runs SET
      computed_base = ${input.computedBase}::numeric(19,4),
      provision_amount = ${input.provisionAmount}::numeric(19,4),
      status = 'COMPUTED',
      version = version + 1, updated_at = now()
    WHERE id = ${input.id} AND status = 'DRAFT'
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as TaxProvisionRunRow[])[0];
}

/** THE VERIFICATION-PROTOCOL ACT's own write: the profile's verification
 * family flips VERIFIED with its archived evidence TOGETHER (the
 * verified-shape floor's writer; never a seed). */
export async function recordRunVerification(input: {
  id: string;
  verifiedBy: string | null;
  evidence: string;
}): Promise<TaxProvisionRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE tax_provision_runs SET
      verification_status = 'VERIFIED',
      verified_at = now(),
      verified_by = ${input.verifiedBy},
      verification_evidence = ${input.evidence},
      version = version + 1, updated_at = now(), updated_by = ${input.verifiedBy}
    WHERE id = ${input.id} AND verification_status = 'REQUIRES_VERIFICATION'
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as TaxProvisionRunRow[])[0];
}

/** THE POSTED STAMP (the G-71 write): the journal link + the posted
 * stamps land TOGETHER (the posted-shape floor's writer; the CAS WHERE
 * clause is the concurrent-post backstop). */
export async function stampRunPosted(input: {
  id: string;
  journalEntryId: string;
  postedBy: string | null;
}): Promise<TaxProvisionRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE tax_provision_runs SET
      status = 'POSTED',
      journal_entry_id = ${input.journalEntryId},
      posted_at = now(),
      posted_by = ${input.postedBy},
      version = version + 1, updated_at = now()
    WHERE id = ${input.id} AND status = 'COMPUTED'
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as TaxProvisionRunRow[])[0];
}

// -- the provision lines (the ordered evidence of the computed base) ---------------

export interface TaxProvisionLineRow {
  readonly id: string;
  readonly runId: string;
  readonly lineNo: number;
  readonly component: "REVENUE" | "EXPENSE" | "DEDUCTION" | "ADJUSTMENT";
  readonly accountId: string;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly amount: string;
}

export async function listRunLines(runId: string): Promise<TaxProvisionLineRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, run_id AS "runId", line_no AS "lineNo", component, account_id AS "accountId",
           description, description_ar AS "descriptionAr", amount::text AS "amount"
    FROM tax_provision_lines
    WHERE run_id = ${runId}
    ORDER BY line_no
  `);
  return rows.rows as unknown as TaxProvisionLineRow[];
}

/** The worksheet's ordered-evidence write (the one-shot compute's own
 * INSERT — the 0147 evidence discipline: NO DELETE grant exists on the
 * lines; the evidence lands exactly once, at the compute). */
export async function insertRunLines(
  runId: string,
  lines: readonly {
    component: "REVENUE" | "EXPENSE" | "DEDUCTION" | "ADJUSTMENT";
    accountId: string;
    amount: string;
    description: string | null;
    descriptionAr: string | null;
  }[],
): Promise<void> {
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    await tenantTx().execute(sql`
      INSERT INTO tax_provision_lines (id, tenant_id, run_id, line_no, component,
                                       account_id, description, description_ar, amount)
      VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${runId}, ${index + 1},
              ${line.component}, ${line.accountId}, ${line.description},
              ${line.descriptionAr}, ${line.amount}::numeric(19,4))
    `);
  }
}
