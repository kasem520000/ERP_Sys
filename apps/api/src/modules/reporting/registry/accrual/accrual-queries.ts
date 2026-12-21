import { AuditService } from "../../../audit/api/audit";
import { ContractBalancesService } from "../../../crm/application/contract-balances-service";
import { DeferredBalancesService } from "../../../accounting/application/deferred-balances-service";
import { PrepaidBalancesService } from "../../../accounting/application/prepaid-balances-service";
import { DrizzleAuditStore } from "../../../audit/infrastructure/drizzle-audit.store";
import * as recurringStore from "../../../sales/infrastructure/recurring-invoice.store";

/**
 * PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the accrual &
 * recurring-commerce family's query surface — the THREE 068 report
 * contracts' own reads (the registry query-service convention, the
 * 053 depth-queries + 067 ownership-disclosure-queries precedent):
 * every figure the W-320…W-328 engines' own services and stores
 * (the DATA-SLOT law, zero parallel computation):
 *
 * - the deferred/prepaid balance folds — the stateless W-321/W-323
 *   balance services' own `balances()` reads (pure folds over the
 *   posted registers; never a mutated column, never a second fold);
 * - the recurring-billing register — the W-325 store's own
 *   `listTemplates` + `listRuns` reads (the register + the append-only
 *   runs ledger, exactly what the console boards read);
 * - the RPO disclosure — the W-328 service's own `rpo()` fold (the
 *   pending obligation grids' own remaining ladders with the expected
 *   timing; the derivation engine's own disclosure read).
 *
 * The services are constructed exactly as the module wires them (the
 * stateless balance services with zero deps; the contract-balances
 * service carrying its standing audit dependency, the rpo read itself
 * never writing).
 */

/** The W-321 liability balance fold (the deferred-revenue register). */
export async function deferredBalances(): Promise<ReturnType<DeferredBalancesService["balances"]>> {
  return new DeferredBalancesService().balances({});
}

/** The W-323 coverage balance fold (the prepaid-expense register). */
export async function prepaidBalances(): Promise<ReturnType<PrepaidBalancesService["balances"]>> {
  return new PrepaidBalancesService().balances({});
}

/** The W-325 recurring-billing register: the templates + the runs
 * ledger, the store's own reads (bounded at the disclosed 500-row cap —
 * the bounded register law; the FULL ledger shape rendered, never a
 * silent truncation). */
export async function recurringBillingRegister(): Promise<{
  templates: readonly recurringStore.RecurringTemplateRow[];
  runs: readonly recurringStore.RecurringRunRow[];
}> {
  const [templates, runs] = await Promise.all([
    recurringStore.listTemplates({}),
    recurringStore.listRuns({ limit: 500 }),
  ]);
  return { templates, runs };
}

/** The W-328 RPO disclosure fold (the unsatisfied obligations' own
 * remaining ladders with the expected timing). */
export async function rpoDisclosure(): Promise<ReturnType<ContractBalancesService["rpo"]>> {
  return new ContractBalancesService(new AuditService(new DrizzleAuditStore())).rpo({});
}
