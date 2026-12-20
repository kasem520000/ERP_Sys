/**
 * PHASE-067 (W-311 — T-10, CR-43, L2-18) — THE XBRL SERVICE: the
 * structured-reporting layer's own application service — **THE TAXONOMY
 * MAPPING REGISTER (D-02 — statement line → taxonomy concept)** + **THE
 * TAGGED-FACT GENERATION over the SHIPPED STATEMENT ENGINE (read-only)**
 * + **THE VALIDATION REPORT (the unmapped/failing facts block the EXPORT
 * with typed errors — the D-09/BR-116 law in code; the BR's ledger row
 * lands at W-314)** + **THE EXPORT ACT through the export wizard's own
 * pipeline (the 054 SAF-T precedent — the files-module storage + the
 * signed URL + the sha256 + the audit, never a second export surface)**
 * (the master plan's W-311 row; the W-309/W-310 register + run
 * precedents verbatim — NO new tables, NO new migrations, NO new
 * permission keys: the wave over the 0264 §1/§2 pair + the shipped
 * statement engine + the standing files module).
 *
 * - `createMapping`/`updateMapping`/`activateMapping`/`retireMapping` —
 *   **THE TAXONOMY MAPPING SURFACE**: the statement line → taxonomy
 *   concept authoring (the statement key + the line key are the SHIPPED
 *   STATEMENT ENGINE's own coordinates; the taxonomy + the concept the
 *   taxonomy-versioned mapping; the bilingual labels the presentation)
 *   with **THE ONE-CONCEPT-PER-STATEMENT-LINE LAW** (0264 §1's own uq
 *   floor — the duplicate authoring act refuses typed, never a silent
 *   second concept on the same line) + the DRAFT-only content
 *   correction (the same row's honest correction path — the one-per-line
 *   law means a line never carries a second row) + the guarded ACTIVE
 *   gate + the RETIRED terminal as an UPDATE (the line's honest permanent
 *   unmapped state).
 * - `runTagging` — **THE TAGGED-FACT GENERATION**: the shipped statement
 *   engine run READ-ONLY over the fiscal period's OWN window (the
 *   contract's own zod seam + its own run function — never a second
 *   statement fold), each presented line tagged through the ACTIVE
 *   mappings of the run's taxonomy, **the unmapped lines RECORDED as
 *   unmapped (the honest state — they do NOT block generation, they
 *   block the EXPORT)**, each tagged fact validated (a non-numeric
 *   amount is a FAILING fact with its typed reason), the whole posture
 *   frozen into the append-only run row: status COMPLETED ⇔ zero
 *   unmapped + zero failing (the 0264 §2 CHECK's own shape — a REFUSED
 *   row carries its failure counts, never a silent partial export).
 * - `exportStatements` — **THE EXPORT ACT (D-09/BR-116)**: the export
 *   refuses with typed errors when ANY unmapped/failing fact sits in its
 *   scope (every in-scope statement must carry a COMPLETED run — the
 *   refusal carries the report's own counts, ZERO residue: no file, no
 *   audit row); the clean scope exports the XML-ish instance document
 *   built from the tagged facts through the wizard's own pipeline
 *   (FilesService.writeObject + issueDownloadUrl + the sha256 + the
 *   audited issuance — the 054 SAF-T export-service pattern verbatim).
 * - `mappingBoard`/`mappingRow`/`runBoard`/`runRow` — the read planes
 *   (A7 parity: unknown and foreign render identically under RLS).
 *
 * THE COMPOSITION LAW (the SAF-T precedent's own): every figure is the
 * STATEMENT ENGINE'S OWN recorded figure — the tagging run reads the
 * shipped statement contracts, never a second fold, never a write; the
 * facts jsonb is the frozen record of what the engine presented at run
 * time (re-runs are NEW rows — the honest append-only history).
 */
import { createHash } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

import { Decimal, generateUuidV7 } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { FilesService } from "../../files/application/files.service";
import type { ReportContract, ReportParams, RunContext } from "../../reporting/application/contract";
import {
  balanceSheetContract,
  cashFlowContract,
  incomeStatementContract,
} from "../../reporting/registry/financial/statements";
import {
  XbrlCodeConflictError,
  XbrlCodeInvalidError,
  XbrlExportBlockedError,
  XbrlMappingInputInvalidError,
  XbrlMappingLineConflictError,
  XbrlMappingNotFoundError,
  XbrlMappingStatusInvalidError,
  XbrlPeriodNotFoundError,
  XbrlRunNotFoundError,
  XbrlRunParamsInvalidError,
} from "../domain/ifrs-errors";
import * as store from "../infrastructure/xbrl.store";

// -- the pure mapping floors (exported for the unit battery) -------------------

/** The register code's house shape (the 0264 varchar(40) columns + the
 * uq_tenant_code guards — the related-party/hyperinflation precedent's
 * own shape). */
export const XBRL_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The taxonomy-version identifier's own shape (e.g. ifrs-full-2024 —
 * the 0264 §1 taxonomy varchar(120)'s service floor). */
export const XBRL_TAXONOMY_SHAPE = /^[a-z0-9][a-z0-9.-]{1,118}$/;

/** The taxonomy concept's own qualified shape (e.g. ifrs-full:Revenue —
 * the element/name convention: the taxonomy prefix + the concept name;
 * the 0264 §1 concept varchar(200)'s service floor). */
export const XBRL_CONCEPT_SHAPE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;

/** The instance document's own schema map version (the SAF-T
 * SCHEMA-version precedent — bumped only with a dated note in the same
 * increment as the validator's assertions). */
export const XBRL_INSTANCE_SCHEMA_VERSION = 1;

/** The closed XBRL statement set — the shipped statement engine's own
 * contracts that the structured-reporting layer tags (the statutory
 * statements: the income statement, the balance sheet, the cash-flow
 * statement): the statement key is the registry contract's own id, the
 * nature the XBRL context convention (an instant balance vs a duration
 * flow), the measure the contract's own money column. */
export interface XbrlStatementDescriptor {
  readonly key: string;
  readonly nature: "DURATION" | "INSTANT";
  readonly measure: "amount" | "delta";
  readonly contract: ReportContract;
}

export const XBRL_STATEMENTS: readonly XbrlStatementDescriptor[] = Object.freeze([
  {
    key: "financial.income-statement",
    nature: "DURATION",
    measure: "amount",
    contract: incomeStatementContract,
  },
  {
    key: "financial.balance-sheet",
    nature: "INSTANT",
    measure: "amount",
    contract: balanceSheetContract,
  },
  {
    key: "financial.cash-flow",
    nature: "DURATION",
    measure: "delta",
    contract: cashFlowContract,
  },
]);

/** The closed set's own lookup (the authoring act's statement-key floor
 * + the tagging run's own contract resolution). */
export function xbrlStatementDescriptor(
  statementKey: string,
): XbrlStatementDescriptor | undefined {
  return XBRL_STATEMENTS.find((descriptor) => descriptor.key === statementKey);
}

export function xbrlCodeFloor(value: string): string {
  const trimmed = value.trim();
  if (!XBRL_CODE_SHAPE.test(trimmed)) {
    throw new XbrlCodeInvalidError(value);
  }
  return trimmed;
}

function xbrlTaxonomyFloor(value: string): string {
  const trimmed = value.trim();
  if (!XBRL_TAXONOMY_SHAPE.test(trimmed)) {
    throw new XbrlMappingInputInvalidError(
      `the taxonomy '${value}' must be a lowercase taxonomy-version identifier (e.g. ifrs-full-2024)`,
    );
  }
  return trimmed;
}

function xbrlConceptFloor(value: string): string {
  const trimmed = value.trim();
  if (!XBRL_CONCEPT_SHAPE.test(trimmed)) {
    throw new XbrlMappingInputInvalidError(
      `the concept '${value}' must be a qualified taxonomy element (the taxonomy prefix + the concept name, e.g. ifrs-full:Revenue)`,
    );
  }
  return trimmed;
}

function xbrlLabelFloor(value: string | null | undefined, field: string): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 300) {
    throw new XbrlMappingInputInvalidError(`the ${field} carries at most 300 characters`);
  }
  return trimmed;
}

function xbrlLineKeyFloor(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 120) {
    throw new XbrlMappingInputInvalidError(
      `the statement line key '${value}' must be 1…120 characters (the shipped statement engine's own row key, e.g. revenue:4001)`,
    );
  }
  return trimmed;
}

// -- the pure tagging fold + the validation report (frozen-fixture tested) ------

/** One tagged fact (the 0264 §2 facts jsonb's own element — the frozen
 * record of what the statement engine presented, tagged through the
 * mapping at run time). */
export interface XbrlTaggedFact {
  readonly lineKey: string;
  readonly accountCode: string | null;
  readonly lineLabel: string | null;
  readonly taxonomy: string;
  readonly concept: string;
  readonly amount: string | null;
  readonly contextRef: string;
  readonly contextNature: "DURATION" | "INSTANT";
}

/** One unmapped statement line (the honest record — the line the engine
 * presented that carries NO ACTIVE mapping under the run's taxonomy; it
 * does NOT block generation, it blocks the EXPORT). */
export interface XbrlUnmappedLine {
  readonly lineKey: string;
  readonly lineLabel: string | null;
  readonly accountCode: string | null;
}

/** One failing fact (a tagged fact that fails its own validation — the
 * typed reason rides the record). */
export interface XbrlFailingFact {
  readonly lineKey: string;
  readonly concept: string;
  readonly reason: "NON_NUMERIC_AMOUNT";
  readonly amount: string | null;
}

/** **THE VALIDATION REPORT** — the 0264 §2 validation_report jsonb's
 * own shape: the fact count (the engine's presented lines), the
 * unmapped list, the failing list — the export gate's own evidence. */
export interface XbrlValidationReport {
  readonly statementKey: string;
  readonly taxonomy: string;
  readonly period: { readonly id: string; readonly startDate: string; readonly endDate: string };
  readonly contextNature: "DURATION" | "INSTANT";
  readonly contextRef: string;
  readonly factCount: number;
  readonly taggedCount: number;
  readonly unmappedCount: number;
  readonly failedCount: number;
  readonly unmapped: readonly XbrlUnmappedLine[];
  readonly failing: readonly XbrlFailingFact[];
}

/** The statement engine's own presented line as the tagging fold
 * consumes it (the contract run's own row shape — the row key + the
 * statement's own money measure). */
export interface XbrlStatementLine {
  readonly lineKey: string;
  readonly lineLabel: string | null;
  readonly accountCode: string | null;
  readonly amount: string | null;
}

/** The XBRL context-ref convention (the 0264 §1 "context conventions":
 * an INSTANT context names the balance date, a DURATION context names
 * the window's own two edges). */
export function xbrlContextRef(
  nature: "DURATION" | "INSTANT",
  period: { startDate: string; endDate: string },
): string {
  return nature === "INSTANT"
    ? `xbrl-ctx-instant-${period.endDate}`
    : `xbrl-ctx-duration-${period.startDate}_${period.endDate}`;
}

/** **THE TAGGING FOLD** (pure — the unit battery's frozen fixtures):
 * each presented statement line tagged through its ACTIVE mapping (the
 * mapping's own taxonomy + concept + bilingual labels), the unmapped
 * lines recorded honestly (never a fabricated concept, never a dropped
 * line). */
export function buildTaggedFacts(
  lines: readonly XbrlStatementLine[],
  mappings: ReadonlyMap<string, { taxonomy: string; concept: string }>,
  input: { statementKey: string; taxonomy: string; nature: "DURATION" | "INSTANT"; period: { startDate: string; endDate: string } },
): { facts: XbrlTaggedFact[]; unmapped: XbrlUnmappedLine[] } {
  const contextRef = xbrlContextRef(input.nature, input.period);
  const facts: XbrlTaggedFact[] = [];
  const unmapped: XbrlUnmappedLine[] = [];
  for (const line of lines) {
    const mapping = mappings.get(line.lineKey);
    if (mapping === undefined) {
      unmapped.push({
        lineKey: line.lineKey,
        lineLabel: line.lineLabel,
        accountCode: line.accountCode,
      });
      continue;
    }
    facts.push({
      lineKey: line.lineKey,
      accountCode: line.accountCode,
      lineLabel: line.lineLabel,
      taxonomy: mapping.taxonomy,
      concept: mapping.concept,
      amount: line.amount,
      contextRef,
      contextNature: input.nature,
    });
  }
  return { facts, unmapped };
}

/** **THE FACT VALIDATION** (pure): a tagged fact FAILS when its amount
 * is not a Decimal-parseable numeric string (the statement engine's own
 * money presentation is canonical — a null/NaN amount is a failing
 * fact with its typed reason, never a guessed zero). */
export function validateTaggedFacts(facts: readonly XbrlTaggedFact[]): XbrlFailingFact[] {
  const failing: XbrlFailingFact[] = [];
  for (const fact of facts) {
    if (fact.amount === null) {
      failing.push({
        lineKey: fact.lineKey,
        concept: fact.concept,
        reason: "NON_NUMERIC_AMOUNT",
        amount: null,
      });
      continue;
    }
    try {
      const parsed = new Decimal(fact.amount);
      if (!parsed.isFinite()) {
        failing.push({ lineKey: fact.lineKey, concept: fact.concept, reason: "NON_NUMERIC_AMOUNT", amount: fact.amount });
      }
    } catch {
      failing.push({ lineKey: fact.lineKey, concept: fact.concept, reason: "NON_NUMERIC_AMOUNT", amount: fact.amount });
    }
  }
  return failing;
}

/** **THE REPORT BUILD** (pure — the validation report's own shape):
 * the fact count + the unmapped list + the failing list; the export
 * gate's own evidence (COMPLETED ⇔ zero unmapped + zero failing). */
export function buildValidationReport(input: {
  statementKey: string;
  taxonomy: string;
  period: { id: string; startDate: string; endDate: string };
  nature: "DURATION" | "INSTANT";
  factCount: number;
  facts: readonly XbrlTaggedFact[];
  unmapped: readonly XbrlUnmappedLine[];
  failing: readonly XbrlFailingFact[];
}): XbrlValidationReport {
  return {
    statementKey: input.statementKey,
    taxonomy: input.taxonomy,
    period: { id: input.period.id, startDate: input.period.startDate, endDate: input.period.endDate },
    contextNature: input.nature,
    contextRef: xbrlContextRef(input.nature, input.period),
    factCount: input.factCount,
    taggedCount: input.facts.length,
    unmappedCount: input.unmapped.length,
    failedCount: input.failing.length,
    unmapped: input.unmapped,
    failing: input.failing,
  };
}

/** **THE EXPORT-GATE STATUS LAW** (pure — the 0264 §2 CHECK's own
 * shape): COMPLETED ⇔ zero unmapped + zero failing; anything else is
 * the REFUSED posture that carries its failure counts (never a silent
 * partial export). */
export function xbrlRunStatus(report: {
  unmappedCount: number;
  failedCount: number;
}): "COMPLETED" | "REFUSED" {
  return report.unmappedCount === 0 && report.failedCount === 0 ? "COMPLETED" : "REFUSED";
}

/** The export act's own statement posture (the latest run per in-scope
 * statement — the refusal's own evidence shape). */
export interface XbrlExportStatementPosture {
  readonly statementKey: string;
  readonly taxonomy: string;
  readonly runCode: string;
  readonly status: string;
  readonly unmappedCount: number;
  readonly failedCount: number;
}

// -- the pure instance-document builder (the 054 SAF-T precedent) ----------------

/** XML-escape the five special characters (the injection-safe law: no
 * raw text ever rides the document). */
export function xbrlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function xel(name: string, value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  return `<${name}>${xbrlEscape(value)}</${name}>`;
}

/** One in-scope statement's export block (the latest COMPLETED run the
 * document renders). */
export interface XbrlExportStatementBlock {
  readonly statementKey: string;
  readonly taxonomy: string;
  readonly runCode: string;
  readonly contextNature: "DURATION" | "INSTANT";
  readonly facts: readonly XbrlTaggedFact[];
}

/** **THE INSTANCE DOCUMENT BUILD** (pure — the frozen-fixture unit
 * battery proves it element-by-element): the XML-ish XBRL instance
 * built from the tagged facts (the house convention per the 0264
 * columns: the header carries the schema version + the period + the
 * statement postures; the contexts are the runs' own XBRL context
 * conventions; each fact names its statement, concept, and context). */
export function buildXbrlInstanceDocument(input: {
  tenantId: string;
  period: { id: string; startDate: string; endDate: string };
  generatedAt: string;
  statements: readonly XbrlExportStatementBlock[];
}): string {
  const factCount = input.statements.reduce((acc, block) => acc + block.facts.length, 0);
  const contexts = new Map<string, { nature: "DURATION" | "INSTANT"; period: { startDate: string; endDate: string } }>();
  for (const block of input.statements) {
    for (const fact of block.facts) {
      contexts.set(fact.contextRef, { nature: fact.contextNature, period: input.period });
    }
  }
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<XbrlInstance>`,
    `  <Header>`,
    `    ${xel("SchemaVersion", String(XBRL_INSTANCE_SCHEMA_VERSION))}`,
    `    ${xel("TenantId", input.tenantId)}`,
    `    <Period>`,
    `      ${xel("Id", input.period.id)}`,
    `      ${xel("Start", input.period.startDate)}`,
    `      ${xel("End", input.period.endDate)}`,
    `    </Period>`,
    `    ${xel("GeneratedAt", input.generatedAt)}`,
    `    ${xel("FactCount", String(factCount))}`,
    `    <Statements>`,
    ...input.statements.map(
      (block) =>
        `      <Statement statementKey="${xbrlEscape(block.statementKey)}" taxonomy="${xbrlEscape(block.taxonomy)}" runCode="${xbrlEscape(block.runCode)}" contextNature="${block.contextNature}"/>`,
    ),
    `    </Statements>`,
    `  </Header>`,
    `  <Contexts>`,
    ...[...contexts.entries()].map(([id, context]) =>
      context.nature === "INSTANT"
        ? `    <Context id="${xbrlEscape(id)}" nature="INSTANT" instant="${xbrlEscape(context.period.endDate)}"/>`
        : `    <Context id="${xbrlEscape(id)}" nature="DURATION" from="${xbrlEscape(context.period.startDate)}" to="${xbrlEscape(context.period.endDate)}"/>`,
    ),
    `  </Contexts>`,
    `  <Facts>`,
    ...input.statements.flatMap((block) =>
      block.facts.map(
        (fact) =>
          `    <Fact statementKey="${xbrlEscape(block.statementKey)}" concept="${xbrlEscape(fact.concept)}" contextRef="${xbrlEscape(fact.contextRef)}">${xbrlEscape(fact.amount ?? "")}</Fact>`,
      ),
    ),
    `  </Facts>`,
    `</XbrlInstance>`,
    ``,
  ].join("\n");
}

// -- the application service ----------------------------------------------------

/** The tagging run act's input. */
export interface RunTaggingInput {
  code: string;
  taxonomy: string;
}

/** The export act's result (the 054 SAF-T export wizard's own shape —
 * the file face: the bytes stored under the tenant prefix, the signed
 * URL, the sha256 + the bytes recorded, the issuance audited). */
export interface XbrlExportResult {
  readonly exportId: string;
  readonly xml: string;
  readonly url: string;
  readonly expiresInSeconds: number;
  readonly sha256: string;
  readonly bytes: number;
  readonly schemaVersion: number;
  readonly statementKeys: readonly string[];
  readonly factCount: number;
}

@Injectable()
export class XbrlService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  // -- §1 the taxonomy mapping register (D-02/D-09) ----------------------------

  /**
   * **THE AUTHORING ACT** — the statement line → taxonomy concept
   * mapping (the 0264 §1 columns): the statement key must name a member
   * of the closed XBRL statement set (the shipped statement engine's
   * own contract), the line key the engine's own row key; **THE
   * ONE-CONCEPT-PER-STATEMENT-LINE LAW** refuses the duplicate typed
   * (the uq floor's own seam); lands DRAFT.
   */
  async createMapping(
    input: {
      code: string;
      statementKey: string;
      lineKey: string;
      taxonomy: string;
      concept: string;
      label?: string | null;
      labelAr?: string | null;
    },
    actorId: string | null,
  ): Promise<store.XbrlMappingRow> {
    const code = xbrlCodeFloor(input.code);
    const statementKey = input.statementKey.trim();
    if (xbrlStatementDescriptor(statementKey) === undefined) {
      throw new XbrlMappingInputInvalidError(
        `the statement key '${input.statementKey}' is not a member of the closed XBRL statement set (${XBRL_STATEMENTS.map((descriptor) => descriptor.key).join(" · ")})`,
      );
    }
    const lineKey = xbrlLineKeyFloor(input.lineKey);
    const taxonomy = xbrlTaxonomyFloor(input.taxonomy);
    const concept = xbrlConceptFloor(input.concept);
    const label = xbrlLabelFloor(input.label, "English label");
    const labelAr = xbrlLabelFloor(input.labelAr, "Arabic label");

    const byCode = await store.findMappingByCode(code);
    if (byCode !== undefined) throw new XbrlCodeConflictError(code);
    // **THE ONE-CONCEPT-PER-STATEMENT-LINE LAW** (0264 §1's own uq
    // floor — the typed refusal at the seam, the constraint the final
    // belt).
    const byLine = await store.findMappingByLine(statementKey, lineKey);
    if (byLine !== undefined) {
      throw new XbrlMappingLineConflictError({ statementKey, lineKey });
    }

    const created = await store.insertMappingDraft({
      code,
      statementKey,
      lineKey,
      taxonomy,
      concept,
      label,
      labelAr,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.xbrl_mapping_created",
      entityType: "xbrl_mapping",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: {
        code: created.code,
        statementKey: created.statementKey,
        lineKey: created.lineKey,
        taxonomy: created.taxonomy,
        concept: created.concept,
        status: created.status,
      },
    });
    return created;
  }

  /** **THE DRAFT-ONLY CONTENT CORRECTION** — the same row's honest
   * correction path (the one-per-line law means a line never carries a
   * second row; the DRAFT-only floor keeps the ACTIVE register
   * immutable while consumed by runs). */
  async updateMapping(
    id: string,
    input: { taxonomy: string; concept: string; label?: string | null; labelAr?: string | null },
    actorId: string | null,
  ): Promise<store.XbrlMappingRow> {
    const taxonomy = xbrlTaxonomyFloor(input.taxonomy);
    const concept = xbrlConceptFloor(input.concept);
    const label = xbrlLabelFloor(input.label, "English label");
    const labelAr = xbrlLabelFloor(input.labelAr, "Arabic label");
    const row = await store.findMappingById(id);
    if (row === undefined) throw new XbrlMappingNotFoundError(id);
    if (row.status !== "DRAFT") {
      throw new XbrlMappingStatusInvalidError({ id, status: row.status });
    }
    const updated = await store.updateMappingContent(id, { taxonomy, concept, label, labelAr });
    if (updated === undefined) {
      const reRead = await store.findMappingById(id);
      if (reRead === undefined) throw new XbrlMappingNotFoundError(id);
      throw new XbrlMappingStatusInvalidError({ id, status: reRead.status });
    }
    await this.audit.record({
      action: "ifrs.xbrl_mapping_updated",
      entityType: "xbrl_mapping",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { taxonomy: row.taxonomy, concept: row.concept },
      after: { taxonomy: updated.taxonomy, concept: updated.concept },
    });
    return updated;
  }

  /** **THE ACTIVE GATE** — the tagging run consumes only ACTIVE
   * mappings (the guarded UPDATE; the DRAFT authoring never leaks into
   * a run). */
  async activateMapping(id: string, actorId: string | null): Promise<store.XbrlMappingRow> {
    const row = await store.findMappingById(id);
    if (row === undefined) throw new XbrlMappingNotFoundError(id);
    if (row.status !== "DRAFT") {
      throw new XbrlMappingStatusInvalidError({ id, status: row.status });
    }
    const updated = await store.activateMapping(id);
    if (updated === undefined) {
      const reRead = await store.findMappingById(id);
      if (reRead === undefined) throw new XbrlMappingNotFoundError(id);
      throw new XbrlMappingStatusInvalidError({ id, status: reRead.status });
    }
    await this.audit.record({
      action: "ifrs.xbrl_mapping_activated",
      entityType: "xbrl_mapping",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { code: updated.code, statementKey: updated.statementKey, lineKey: updated.lineKey },
    });
    return updated;
  }

  /** **THE RETIRED TERMINAL** — an UPDATE, never a delete: the line's
   * honest permanent unmapped state (the one-per-line law means the
   * register never carries a replacement row — the unmapped line is the
   * export's own typed failure from here on). */
  async retireMapping(id: string, actorId: string | null): Promise<store.XbrlMappingRow> {
    const row = await store.findMappingById(id);
    if (row === undefined) throw new XbrlMappingNotFoundError(id);
    if (row.status === "RETIRED") {
      throw new XbrlMappingStatusInvalidError({ id, status: row.status });
    }
    const updated = await store.retireMapping(id);
    if (updated === undefined) {
      const reRead = await store.findMappingById(id);
      if (reRead === undefined) throw new XbrlMappingNotFoundError(id);
      throw new XbrlMappingStatusInvalidError({ id, status: reRead.status });
    }
    await this.audit.record({
      action: "ifrs.xbrl_mapping_retired",
      entityType: "xbrl_mapping",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { code: updated.code, statementKey: updated.statementKey, lineKey: updated.lineKey },
    });
    return updated;
  }

  /** **THE MAPPING BOARD** — the coverage board by statement + status
   * (the unmapped-line watch's own register side; the board NEVER
   * writes). */
  async mappingBoard(statementKey?: string): Promise<store.XbrlMappingRow[]> {
    if (statementKey !== undefined && xbrlStatementDescriptor(statementKey) === undefined) {
      throw new XbrlMappingInputInvalidError(
        `the statement key '${statementKey}' is not a member of the closed XBRL statement set`,
      );
    }
    return store.listMappings(statementKey);
  }

  /** The single register row read (A7 parity). */
  async mappingRow(id: string): Promise<store.XbrlMappingRow> {
    const row = await store.findMappingById(id);
    if (row === undefined) throw new XbrlMappingNotFoundError(id);
    return row;
  }

  // -- §2 the tagged-fact generation over the shipped statement engine ----------

  /**
   * **THE TAGGED-FACT GENERATION RUN** (D-03/D-09): the shipped
   * statement engine run READ-ONLY over the fiscal period's OWN window
   * → each presented line tagged through the run's taxonomy's ACTIVE
   * mappings → the unmapped lines RECORDED as unmapped (the honest
   * state — they do NOT block generation, they block the EXPORT) → the
   * tagged facts validated (a non-numeric amount is a failing fact) →
   * the whole posture frozen into the append-only run row: COMPLETED ⇔
   * zero unmapped + zero failing (the 0264 §2 CHECK's own shape; a
   * REFUSED row carries its failure counts, never a silent partial
   * export).
   */
  async runTagging(
    statementKey: string,
    periodId: string,
    input: RunTaggingInput,
    actorId: string | null,
  ): Promise<store.XbrlRunRow> {
    const code = xbrlCodeFloor(input.code);
    const descriptor = xbrlStatementDescriptor(statementKey);
    if (descriptor === undefined) {
      throw new XbrlMappingInputInvalidError(
        `the statement key '${statementKey}' is not a member of the closed XBRL statement set (${XBRL_STATEMENTS.map((row) => row.key).join(" · ")})`,
      );
    }
    const taxonomy = xbrlTaxonomyFloor(input.taxonomy);

    // The run's own anchor: the fiscal period's OWN dates are the
    // statement engine's window (the 0264 §2 composite FK party).
    const period = await store.findFiscalPeriodById(periodId);
    if (period === undefined) throw new XbrlPeriodNotFoundError(periodId);

    const byCode = await store.findRunByCode(code);
    if (byCode !== undefined) throw new XbrlCodeConflictError(code);

    // **THE STATEMENT ENGINE RUN** (read-only — the contract's own zod
    // seam + its own run function: the shipped engine's presentation,
    // never a second fold, never a write).
    const params: Record<string, string> =
      descriptor.nature === "INSTANT"
        ? { asOfDate: period.endDate, locale: "en" }
        : { dateFrom: period.startDate, dateTo: period.endDate, locale: "en" };
    const parsed = descriptor.contract.parameters.safeParse(params);
    if (!parsed.success) {
      throw new XbrlRunParamsInvalidError({
        statementKey,
        issues: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
      });
    }
    const ctx: RunContext = {
      tenantId: requireTenantContext().tenantId,
      userId: actorId,
      effectiveBranchIds: null,
      baseCurrency: await ownTenantBaseCurrency(),
      permissions: new Set<string>(),
    };
    const content = await descriptor.contract.run(ctx, parsed.data as ReportParams);

    // The engine's own presented lines (the row key + the statement's
    // own money measure — the row coordinates the mapping register
    // addresses).
    const lines: XbrlStatementLine[] = content.rows.map((row) => {
      const values = row.values as Record<string, string | number | null>;
      const rawAmount = values[descriptor.measure];
      return {
        lineKey: row.key,
        lineLabel: typeof values.line === "string" ? values.line : null,
        accountCode: typeof values.accountCode === "string" ? values.accountCode : null,
        amount: rawAmount === null || rawAmount === undefined ? null : String(rawAmount),
      };
    });

    // The run's taxonomy's ACTIVE mappings (a mapping pinned to a
    // different taxonomy version leaves its line honestly unmapped on
    // this run).
    const mappings = await store.listActiveMappings(statementKey, taxonomy);
    const mappingsByLine = new Map(
      mappings.map((mapping) => [mapping.lineKey, { taxonomy: mapping.taxonomy, concept: mapping.concept }]),
    );

    const { facts, unmapped } = buildTaggedFacts(lines, mappingsByLine, {
      statementKey,
      taxonomy,
      nature: descriptor.nature,
      period: { startDate: period.startDate, endDate: period.endDate },
    });
    const failing = validateTaggedFacts(facts);
    const report = buildValidationReport({
      statementKey,
      taxonomy,
      period: { id: period.id, startDate: period.startDate, endDate: period.endDate },
      nature: descriptor.nature,
      factCount: lines.length,
      facts,
      unmapped,
      failing,
    });

    // **THE EXPORT GATE'S OWN SHAPE** (0264 §2's CHECK by construction):
    // COMPLETED ⇔ zero unmapped + zero failing; a REFUSED row carries
    // its failure counts — the generation itself NEVER blocks on the
    // unmapped (the honest record is the whole point of the run).
    const status = xbrlRunStatus({
      unmappedCount: unmapped.length,
      failedCount: failing.length,
    });

    const inserted = await store.insertTaggingRun({
      code,
      periodId: period.id,
      statementKey,
      taxonomy,
      status,
      unmappedCount: unmapped.length,
      failedCount: failing.length,
      facts: facts as unknown as Record<string, unknown>[],
      validationReport: report as unknown as Record<string, unknown>,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.xbrl_tagging_run_recorded",
      entityType: "xbrl_tagged_facts_run",
      entityId: inserted.id,
      actorId: actorId ?? undefined,
      after: {
        code: inserted.code,
        statementKey,
        taxonomy,
        periodId: period.id,
        status,
        unmappedCount: unmapped.length,
        failedCount: failing.length,
      },
    });
    return inserted;
  }

  /** **THE RUN-HISTORY BOARD** — the append-only ledger read
   * chronologically (the validation-report board; this plane NEVER
   * writes). */
  async runBoard(periodId?: string): Promise<store.XbrlRunRow[]> {
    return store.listRuns(periodId);
  }

  /** The single run read + its validation report (A7 parity). */
  async runRow(id: string): Promise<store.XbrlRunRow> {
    const row = await store.findRunById(id);
    if (row === undefined) throw new XbrlRunNotFoundError(id);
    return row;
  }

  // -- §3 the export act (D-09/BR-116 — the wizard's own pipeline) ----------------

  /**
   * **THE EXPORT ACT** — the structured-reporting export through the
   * export wizard's own pipeline (the 054 SAF-T precedent: the
   * files-module storage under the tenant prefix, the short-lived
   * signed URL, the sha256 + the bytes recorded, the issuance audited —
   * never a second export surface). **THE D-09/BR-116 EXPORT LAW**: the
   * act refuses with typed errors when ANY unmapped/failing fact sits
   * in its scope — every in-scope statement must carry a COMPLETED
   * tagged-fact run (the latest run per statement is the tenant's
   * current posture); the refusal carries the report's own counts with
   * ZERO residue (no file, no audit row — never a silent partial
   * export).
   */
  async exportStatements(
    periodId: string,
    statementKeys: readonly string[] | undefined,
    actorId: string | null,
  ): Promise<XbrlExportResult> {
    const period = await store.findFiscalPeriodById(periodId);
    if (period === undefined) throw new XbrlPeriodNotFoundError(periodId);

    for (const key of statementKeys ?? []) {
      if (xbrlStatementDescriptor(key) === undefined) {
        throw new XbrlMappingInputInvalidError(
          `the statement key '${key}' is not a member of the closed XBRL statement set`,
        );
      }
    }

    // **THE EXPORT SCOPE** — the latest run per in-scope statement (the
    // append-only ledger's own supersede-in-time reading: a re-run is a
    // new fact, the latest is the current posture).
    const latest = await store.listLatestRunsForPeriod(periodId);
    const scoped =
      statementKeys === undefined || statementKeys.length === 0
        ? latest
        : latest.filter((run) => statementKeys.includes(run.statementKey));
    const missing =
      statementKeys === undefined || statementKeys.length === 0
        ? []
        : statementKeys.filter((key) => !scoped.some((run) => run.statementKey === key));

    // **THE D-09/BR-116 EXPORT LAW** — refuse when ANY in-scope
    // statement carries no run or a non-COMPLETED (REFUSED) latest run
    // (the unmapped/failing facts block the export with typed errors —
    // the refusal lists every posture + the missing statements; ZERO
    // residue: no file, no audit row).
    const blocked = scoped.filter((run) => run.status !== "COMPLETED");
    if (missing.length > 0 || blocked.length > 0) {
      const postures: XbrlExportStatementPosture[] = [
        ...blocked.map((run) => ({
          statementKey: run.statementKey,
          taxonomy: run.taxonomy,
          runCode: run.code,
          status: run.status,
          unmappedCount: run.unmappedCount,
          failedCount: run.failedCount,
        })),
        ...missing.map((key) => ({
          statementKey: key,
          taxonomy: "",
          runCode: "",
          status: "NO_RUN",
          unmappedCount: 0,
          failedCount: 0,
        })),
      ];
      throw new XbrlExportBlockedError({
        periodId,
        totalUnmapped: postures.reduce((acc, posture) => acc + posture.unmappedCount, 0),
        totalFailed: postures.reduce((acc, posture) => acc + posture.failedCount, 0),
        statements: postures,
      });
    }
    if (scoped.length === 0) {
      // No runs at all in the period — the honest empty-scope refusal
      // (never an empty instance document): the export's own typed law.
      throw new XbrlExportBlockedError({
        periodId,
        totalUnmapped: 0,
        totalFailed: 0,
        statements: [],
      });
    }

    // **THE INSTANCE DOCUMENT** — the XML-ish build from the tagged
    // facts (each block the statement's own COMPLETED run: the frozen
    // facts, never a live re-fold — you export what the run recorded).
    const blocks: XbrlExportStatementBlock[] = scoped.map((run) => {
      const descriptor = xbrlStatementDescriptor(run.statementKey)!;
      return {
        statementKey: run.statementKey,
        taxonomy: run.taxonomy,
        runCode: run.code,
        contextNature: descriptor.nature,
        facts: run.facts as unknown as XbrlTaggedFact[],
      };
    });
    const tenantId = requireTenantContext().tenantId;
    const generatedAt = new Date().toISOString();
    const xml = buildXbrlInstanceDocument({
      tenantId,
      period: { id: period.id, startDate: period.startDate, endDate: period.endDate },
      generatedAt,
      statements: blocks,
    });

    // **THE WIZARD'S OWN PIPELINE** (the 054 SAF-T export-service
    // pattern verbatim): the bytes stored under the tenant prefix, the
    // signed URL issued, the sha256 + the bytes recorded, the issuance
    // audited.
    const buffer = Buffer.from(xml, "utf8");
    const sha256 = createHash("sha256").update(buffer).digest("hex");
    const filename = `xbrl-instance-${period.startDate}-${period.endDate}.xml`;
    const { key } = await this.files.writeObject(tenantId, filename, buffer, "application/xml");
    const url = await this.files.issueDownloadUrl(tenantId, key);
    const factCount = blocks.reduce((acc, block) => acc + block.facts.length, 0);
    const exportId = generateUuidV7();
    await this.audit.record({
      action: "ifrs.xbrl_exported",
      entityType: "xbrl_instance",
      entityId: exportId,
      actorId: actorId ?? undefined,
      after: {
        schemaVersion: XBRL_INSTANCE_SCHEMA_VERSION,
        periodId: period.id,
        periodWindow: { from: period.startDate, to: period.endDate },
        statementKeys: blocks.map((block) => block.statementKey),
        runCodes: blocks.map((block) => block.runCode),
        storageKey: key,
        sha256,
        bytes: buffer.byteLength,
        factCount,
      },
    });
    return {
      exportId,
      xml,
      url,
      expiresInSeconds: 900,
      sha256,
      bytes: buffer.byteLength,
      schemaVersion: XBRL_INSTANCE_SCHEMA_VERSION,
      statementKeys: blocks.map((block) => block.statementKey),
      factCount,
    };
  }
}
