import * as guaranteesStore from "../../../treasury/infrastructure/guarantees.store";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04) · the treasury-depth query
 * surface for the four treasury report contracts
 * (registry/treasury-depth/): `treasury.cash-flow-forecast` (through
 * the ForecastService — the locator's own entry, the buckets the
 * service's own fold, zero parallel computation) ·
 * `treasury.cash-position` (through the CashPositionService — the
 * locator's own entry) · `treasury.guarantees-register` (the
 * guarantees register's own rows — the store's own read, verbatim) ·
 * `treasury.netting-statement` (the accounting-depth surface's own
 * netting fold) — the registry query-service convention (the 052
 * workflow pattern verbatim): read-only over the ambient tenant
 * transaction, composing the treasury module's OWN reads VERBATIM.
 */

export const listGuarantees = guaranteesStore.listGuarantees;
