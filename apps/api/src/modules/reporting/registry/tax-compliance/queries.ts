import * as provisionStore from "../../../tax/infrastructure/tax-provision.store";
import * as withholdingStore from "../../../tax/infrastructure/withholding.store";
import * as calendarStore from "../../../tax/infrastructure/tax-calendar.store";

/**
 * PHASE-054 (W-80 — T-16, dated 2026-12-05) · the tax-compliance query
 * surface for the FIVE tax report contracts (registry/tax-compliance/):
 * `tax.provision-summary` (the provision runs register's own read —
 * the store's listRuns, verbatim) · `tax.withholding-statement` (the WHT
 * rules + certificates registers' own reads — the G-72 evidence face) ·
 * `tax.calendar-obligations` (the obligations register's own read — G-08's
 * tracker face) — the registry query-service convention (the 053
 * treasury-depth pattern verbatim): read-only over the ambient tenant
 * transaction, composing the tax module's OWN reads VERBATIM. The
 * statements contracts (`tax.multi-year-statement` +
 * `tax.transfer-pricing-extract`) ride the W-72 taxStatements locator
 * entry — the reads that surface was built for.
 */

export const listProvisionRuns = provisionStore.listRuns;
export const listWhtRules = withholdingStore.listRules;
export const listWhtCertificates = withholdingStore.listCertificates;
export const listObligations = calendarStore.listObligations;
