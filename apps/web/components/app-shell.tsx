/**
 * P5-T12 — Authenticated app shell (server component). Resolves the
 * navigation payload server-side (GET /tenancy/navigation, envelope-
 * unwrapped by fetchApi) and renders the P6-T11a `ShellWithSearch` client
 * bridge — the @erp/ui `AppShell` plus the CommandMenu remote-search wiring
 * (debounced partner/item trigram search). On any navigation failure the
 * shell degrades to "no navigation" — the pages still enforce 401/403
 * themselves.
 *
 * Pages keep the PHASE-003 signature `AppShell({ locale, pagePath, title,
 * children })`: this component derives the sidebar active path, the
 * breadcrumbs (registry labels first, static dictionary fallbacks — plus the
 * P6-T11a dynamic-prefix rules for partners/:id and inventory/items/:id)
 * and the user menu (locale switch + logout).
 */
import type { JSX, ReactNode } from "react";

import { Breadcrumbs, Icon } from "./client-ui";
import type { Crumb } from "@erp/ui";
import type { ResolvedNavigation } from "@erp/contracts";

import { getDictionary, otherLocale, type Dictionary, type Locale } from "../i18n/dictionaries";
import type { DerivedEntitlements } from "../lib/api-types";
import { fetchEffectiveConfig, mergeNavigation } from "../lib/effective-config";
import { ReadOnlyProvider } from "../lib/read-only";
import { fetchApi } from "../lib/server-api";
import { formatMessage } from "../lib/messages";
import { LogoutButton } from "./logout-button";
import { NotificationBell } from "./notification-bell";
import { ThemeToggle } from "./theme-toggle";
import { ShellWithSearch } from "./shell-with-search";
import { RealtimeProvider } from "./realtime-provider";
import { HelpWidget } from "./help-widget";
import { SlowQueryNotice } from "./slow-query-notice";

/** Registry routes are sidebar `route` values; pagePath is the URL segment. */
function activePathFor(pagePath: string): string {
  if (pagePath === "") {
    return "/";
  }
  if (pagePath === "platform/tenants" || pagePath.startsWith("platform/tenants/")) {
    return "/platform";
  }
  return `/${pagePath}`;
}

/** Static breadcrumb fallback for routes not (yet) in the nav registry. */
const FALLBACK_CRUMBS: Record<string, { group?: keyof Dictionary; label: keyof Dictionary }> = {
  users: { group: "navSettings", label: "navUsers" },
  roles: { group: "navSettings", label: "navRoles" },
  branches: { group: "navSettings", label: "navBranches" },
  settings: { group: "navSettings", label: "navSettings" },
  // PHASE-062 (W-222 — T-14): the locales & numerals surface (direct
  // route + the settings hub's door — the W-221 legal-link precedent;
  // NAV_ITEMS gains no row this wave, crumbs only, the sidebar stays
  // registry-driven).
  "settings/locales": { group: "navSettings", label: "localesTitle" },
  "settings/password": { group: "navSettings", label: "navPassword" },
  sessions: { group: "navSettings", label: "navSessions" },
  mfa: { group: "navSettings", label: "navMfa" },
  onboarding: { group: "navSettings", label: "navOnboarding" },
  "support-sessions": { group: "navSettings", label: "navSupport" },
  // -- PHASE-024 T8: the tenant audit review console (registry-driven; this
  // fallback covers nav-fetch failure — the support-sessions rule).
  audit: { group: "navSettings", label: "auditReviewTitle" },
  platform: { group: "navPlatformSection", label: "navPlatformConsole" },
  "platform/audit": { group: "navPlatformSection", label: "navPlatformAudit" },
  // -- PHASE-020 (T14): the sync admin surfaces. The nav registry
  // (packages/contracts NAV_ITEMS) is frozen this phase, so these ride the
  // audit-screen fallback mechanism (crumbs only; the sidebar stays
  // registry-driven).
  "platform/devices": { group: "navPlatformSection", label: "syncDevicesTitle" },
  "platform/sync-health": { group: "navPlatformSection", label: "syncHealthTitle" },
  // PHASE-062 (W-223 — T-15): the sync conflict resolution console
  // (direct route + the sync-health door — NAV_ITEMS gains no row this
  // phase; crumbs only, the sidebar stays registry-driven).
  "platform/sync-conflicts": { group: "navPlatformSection", label: "syncConflictsTitle" },
  "platform/sync-reconciliation": { group: "navPlatformSection", label: "syncReconciliationTitle" },
  // -- PHASE-025 (T9d): the SLO / error-budget dashboard (registry-driven;
  // this fallback covers nav-fetch failure — the support-sessions rule).
  "platform/slo": { group: "navPlatformSection", label: "sloTitle" },
  // -- PHASE-059 (W-159 — T-07): the background-jobs console (registry-driven
  // via NAV_ITEMS; this fallback covers nav-fetch failure — the same rule).
  "platform/jobs": { group: "navPlatformSection", label: "jobsConsoleTitle" },
  // -- PHASE-059 (W-161 — T-09): the sandbox lifecycle console (the same
  // rule — registry-driven via NAV_ITEMS, this fallback covers nav-fetch
  // failure).
  "platform/sandboxes": { group: "navPlatformSection", label: "sandboxesConsoleTitle" },
  // -- PHASE-059 (W-162 — T-10): the status ops console (the same rule —
  // registry-driven via NAV_ITEMS, this fallback covers nav-fetch failure).
  "platform/status": { group: "navPlatformSection", label: "statusConsoleTitle" },
  // -- PHASE-059 (W-163 — T-11): the support + KB consoles (the same rule —
  // registry-driven via NAV_ITEMS, these fallbacks cover nav-fetch failure).
  "platform/support": { group: "navPlatformSection", label: "supportConsoleTitle" },
  "platform/kb": { group: "navPlatformSection", label: "kbConsoleTitle" },
  // -- PHASE-059 (W-167 — T-15): the FinOps + the cold-archival consoles
  // (the same rule — registry-driven via NAV_ITEMS, these fallbacks cover
  // nav-fetch failure).
  "platform/finops": { group: "navPlatformSection", label: "finopsConsoleTitle" },
  "platform/archival": { group: "navPlatformSection", label: "archivalConsoleTitle" },
  // -- PHASE-059 (W-164 — T-12): the tenant plane's system-health panel (the
  // same rule — registry-driven via NAV_ITEMS, this fallback covers
  // nav-fetch failure).
  "system-health": { group: "navHome", label: "systemHealthTitle" },
  // -- P6-T11a master-data routes -------------------------------------------
  partners: { group: "navPartners", label: "navPartnersDirectory" },
  "partners/new": { group: "navPartners", label: "navPartnersNew" },
  "opening-balances": { group: "navPartners", label: "navOpeningBalances" },
  "inventory/items": { group: "navInventory", label: "navItems" },
  "inventory/items/new": { group: "navInventory", label: "navItemsNew" },
  "inventory/price-lists": { group: "navInventory", label: "navPriceLists" },
  "inventory/import": { group: "navInventory", label: "navImport" },
  // -- PHASE-035 (T-02/03/04): the tracking + adjustments surfaces
  // (registry-driven via NAV_ITEMS; these fallbacks cover nav-fetch failure
  // — the support-sessions rule, crumbs only).
  "inventory/batches": { group: "navInventory", label: "navBatches" },
  "inventory/serials": { group: "navInventory", label: "navSerials" },
  "inventory/adjustments": { group: "navInventory", label: "navAdjustments" },
  // -- PHASE-044 (T-16): the WMS surfaces. The registry rows
  // `inventory.locations` / `inventory.pick_waves` /
  // `inventory.cycle_counts` / `inventory.abc` / `inventory.quarantine`
  // (contracts NAV_ITEMS) drive the sidebar; these fallbacks cover
  // nav-fetch failure (crumbs only, the support-sessions rule).
  "inventory/locations": { group: "navInventory", label: "navWmsLocations" },
  "inventory/pick-waves": { group: "navInventory", label: "navPickWaves" },
  "inventory/cycle-counts": { group: "navInventory", label: "navCycleCounts" },
  "inventory/abc": { group: "navInventory", label: "navAbc" },
  "inventory/quarantine": { group: "navInventory", label: "navQuarantine" },
  // -- T14-UI treasury list routes (registry-driven when resolved; the new/
  // detail subroutes resolve via the dynamic-prefix rule below) ------------
  "treasury/accounts": { group: "navTreasury", label: "navTreasuryAccounts" },
  "treasury/receipts": { group: "navTreasury", label: "navTreasuryReceipts" },
  "treasury/receipts/new": { group: "navTreasury", label: "navTreasuryReceipts" },
  "treasury/payments": { group: "navTreasury", label: "navTreasuryPayments" },
  "treasury/payments/new": { group: "navTreasury", label: "navTreasuryPayments" },
  "treasury/expenses": { group: "navTreasury", label: "navTreasuryExpenses" },
  "treasury/transfers": { group: "navTreasury", label: "navTreasuryTransfers" },
  "treasury/shifts": { group: "navTreasury", label: "navTreasuryShifts" },
  "treasury/bank-rec": { group: "navTreasury", label: "navTreasuryBankRec" },
  // -- T-WEB (PHASE-013) report workspace (registry-driven when resolved) ----
  reports: { group: "navReports", label: "reportsNavWorkspace" },
  // -- PHASE-034 (T11): the consolidation surfaces (reports.consolidated …)
  // (registry-driven when the navigation payload grows the reports group's
  // consolidated item; these fallbacks cover nav-fetch failure for the
  // module's sub-surfaces — the support-sessions rule, crumbs only).
  consolidation: { group: "navReports", label: "navConsolidated" },
  "consolidation/groups": { group: "navReports", label: "consolidationGroupsNav" },
  "consolidation/eliminations": { group: "navReports", label: "consolidationEliminationsNav" },
  "consolidation/eliminations/new": { group: "navReports", label: "consolidationEliminationsNav" },
  "consolidation/runs": { group: "navReports", label: "consolidationRunsNav" },
  // -- T19-WEB (PHASE-014): dashboard / billing / notifications (registry-
  // driven when navigation resolves; fallback covers nav-fetch failure). The
  // dashboard entry mirrors home.dashboard's new /dashboard route. The
  // checkout flow page nests under billing (it launches from billing/pricing).
  dashboard: { group: "navHome", label: "navDashboard" },
  billing: { group: "navSettings", label: "billingTitle" },
  checkout: { group: "navSettings", label: "checkoutTitle" },
  notifications: { group: "navHome", label: "notificationsTitle" },
  // -- PHASE-015 T11 (3-a): the Industry & templates admin screen.
  "settings/templates": { group: "navSettings", label: "templatesTitle" },
  // -- WEB-036 (PHASE-036): the custom-fields extensibility manager. The
  // registry row `settings.custom_fields` (contracts NAV_ITEMS) drives the
  // sidebar; this fallback covers nav-fetch failure (crumbs only).
  "settings/custom-fields": { group: "navSettings", label: "customFieldsTitle" },
  // PHASE-040 T-08: the imports hub (crumbs-only fallback — the sidebar is
  // registry-driven; this covers nav-fetch failure, the support-sessions rule).
  "settings/imports": { group: "navSettings", label: "toolkitTitle" },
  // PHASE-041 T-10: the communications hub — the settings back office and
  // the unified inbox (crumbs-only fallbacks; the sidebar is registry-driven
  // via the settings.communication / communication.inbox NAV_ITEMS rows).
  "settings/communication": { group: "navSettings", label: "commTitle" },
  "communication/inbox": { group: "navHome", label: "commInboxTitle" },
  // -- WEB-037 (PHASE-037): the ZATCA Phase-1 device registry. The sidebar
  // stays registry-driven; this fallback covers nav-fetch failure (crumbs
  // only — the support-sessions rule).
  "settings/tax/zatca-devices": { group: "navSettings", label: "zatcaNavLabel" },
  // -- PHASE-016 T10: the POS surfaces (registry-driven when the navigation
  // payload grows the pos group; fallback covers the in-between state).
  pos: { group: "posNavSection", label: "posNavCounter" },
  "pos/floor": { group: "posNavSection", label: "posNavFloor" },
  "pos/reconciliation": { group: "posNavSection", label: "posNavReconciliation" },
  "pos/terminals": { group: "posNavSection", label: "posNavTerminals" },
  // -- PHASE-061 (W-203 — T-13, D-14): the POS & Retail depth consoles.
  // The registry rows pos.loyalty / pos.gift_cards / pos.hardware
  // (contracts NAV_ITEMS, 188 → 191 — the SEVENTEENTH group) drive the
  // sidebar + ⌘K; these fallbacks cover nav-fetch failure only (the
  // support-sessions rule, the W-188 precedent's shape).
  "pos/loyalty": { group: "posNavSection", label: "posLoyaltyTitle" },
  "pos/gift-cards": { group: "posNavSection", label: "posGiftCardsTitle" },
  "pos/hardware": { group: "posNavSection", label: "posHardwareTitle" },
  // -- PHASE-017 (T6/T14): the automotive + distribution surfaces
  // (registry-driven when the sales/partners items resolve; the
  // distribution screens ride the template-derived groups — fallback covers
  // the in-between state).
  "job-cards": { group: "navSales", label: "jobCardsTitle" },
  vehicles: { group: "navPartners", label: "vehiclesTitle" },
  "sales/commissions": { group: "navSales", label: "commissionsTitle" },
  "distribution/routes": { group: "distributionNavSection", label: "distributionRoutesTitle" },
  "distribution/van": { group: "distributionNavSection", label: "distributionVanTitle" },
  "distribution/settlements": { group: "distributionNavSection", label: "distributionSettlementsTitle" },
  "distribution/tiers": { group: "distributionNavSection", label: "distributionTiersTitle" },
  // -- PHASE-018 (T41): the manufacturing screens. The manifest's own L9
  // groups are two (Production/الإنتاج for boms/orders/qc and
  // Traceability/التتبع for genealogy) and render registry-driven when the
  // food_manufacturing template is applied; this fallback collapses them
  // into ONE shared manufacturing section (crumbs only — the sidebar keeps
  // its derived groups).
  "manufacturing/boms": { group: "manufacturingNavSection", label: "mfgBomsTitle" },
  "manufacturing/orders": { group: "manufacturingNavSection", label: "mfgOrdersTitle" },
  "manufacturing/qc": { group: "manufacturingNavSection", label: "mfgQcTitle" },
  "manufacturing/genealogy": { group: "manufacturingNavSection", label: "mfgGenealogyTitle" },
  // PHASE-042 (T-10…T-13): the manufacturing-execution surfaces — the new
  // contracts NAV_ITEMS rows (manufacturing.* group) drive the sidebar;
  // these fallbacks cover nav-fetch failure (crumbs only, the rule above).
  "manufacturing/work-centers": { group: "manufacturingNavSection", label: "mfgWcTitle" },
  "manufacturing/routings": { group: "manufacturingNavSection", label: "mfgRoutingsTitle" },
  "manufacturing/shopfloor": { group: "manufacturingNavSection", label: "mfgShopfloorTitle" },
  "manufacturing/downtime": { group: "manufacturingNavSection", label: "mfgDowntimeTitle" },
  "manufacturing/standard-costs": { group: "manufacturingNavSection", label: "mfgStdCostsTitle" },
  // PHASE-043 (T-15): the planning surfaces — the registry rows
  // manufacturing.mrp / manufacturing.mps (contracts NAV_ITEMS) drive the
  // sidebar; these fallbacks cover nav-fetch failure (the rule above).
  "manufacturing/mrp": { group: "manufacturingNavSection", label: "mfgMrpTitle" },
  "manufacturing/mps": { group: "manufacturingNavSection", label: "mfgMpsTitle" },
  // PHASE-050 (W-29 — T-15): the QMS screens' fallback crumbs (the same
  // rule — the sidebar is registry-driven through the six NAV_ITEMS rows
  // quality.ncr / quality.capa / quality.calibration / quality.spc /
  // quality.complaints / quality.coa).
  "quality/ncr": { group: "manufacturingNavSection", label: "qualityNcrTitle" },
  "quality/capa": { group: "manufacturingNavSection", label: "qualityCapaTitle" },
  "quality/calibration": { group: "manufacturingNavSection", label: "qualityCalibrationTitle" },
  "quality/spc": { group: "manufacturingNavSection", label: "qualitySpcTitle" },
  "quality/complaints": { group: "manufacturingNavSection", label: "qualityComplaintsTitle" },
  "quality/coa": { group: "manufacturingNavSection", label: "qualityCoaTitle" },
  // -- PHASE-051 (W-39 — T-14, D-17): the foreign-trade family rides the
  // purchasing group (the trade module composes on purchasing.landed_costs
  // — D-04's own dependency; the NAV_ITEMS rows carry the flag-gating,
  // these fallbacks cover nav-fetch failure).
  "trade/lc": { group: "navPurchasing", label: "tradeLcTitle" },
  "trade/customs": { group: "navPurchasing", label: "tradeCustomsTitle" },
  "trade/shipments": { group: "navPurchasing", label: "tradeShipmentsTitle" },
  "trade/incoterms": { group: "navPurchasing", label: "tradeIncotermsTitle" },
  "trade/certificates": { group: "navPurchasing", label: "tradeCertificatesTitle" },
  // -- PHASE-052 (W-48 — T-13): the workflow family's surfaces — the
  // approvals inbox + the tasks lane ride the HOME group (the
  // NAVIGATION_MODEL §1's own "approvals queue" member; the registry
  // rows carry the flag/permission gating, these fallbacks cover
  // nav-fetch failure — the support-sessions rule, crumbs only).
  "workflow/approvals": { group: "navHome", label: "workflowTitle" },
  "workflow/tasks": { group: "navHome", label: "workflowTasksTitle" },
  "settings/workflows": { group: "navSettings", label: "workflowSettingsTitle" },
  "trade/drawbacks": { group: "navPurchasing", label: "tradeDrawbackTitle" },
  // -- PHASE-021 (T2-b): the Offline Console entry — always visible
  // (DR-P21-06; browser opens the honest ONLINE-ONLY console).
  offline: { group: "offlineNavSection", label: "offlineConsoleTitle" },
  // -- PHASE-019 (T50): the CRM screens + the projects dimension. The
  // professional_services template's own L9 groups render registry-driven
  // when it is applied; this fallback groups all seven crm routes under ONE
  // shared crm section (crumbs only — the sidebar keeps its derived groups),
  // the manufacturing decision-8 precedent. The projects row carries no
  // group label (the registry has no accounting-section crumb key; the
  // screen title alone is the honest leaf).
  "crm/pipeline": { group: "crmNavSection", label: "crmPipelineTitle" },
  "crm/tasks": { group: "crmNavSection", label: "crmTasksTitle" },
  "crm/contracts": { group: "crmNavSection", label: "crmContractsTitle" },
  "crm/billing": { group: "crmNavSection", label: "crmBillingTitle" },
  "crm/time": { group: "crmNavSection", label: "crmTimeTitle" },
  "crm/service-orders": { group: "crmNavSection", label: "crmServiceOrdersTitle" },
  "accounting/projects": { label: "accountingProjectsTitle" },
  // -- PHASE-048 (W-12 — T-14): the projects WBS board. The registry row
  // `projects.wbs_board` (contracts NAV_ITEMS) drives the sidebar; this
  // fallback covers nav-fetch failure (the support-sessions rule —
  // crumbs only; the sidebar stays registry-driven).
  "projects": { group: "navAccounting", label: "projectsBoardTitle" },
  // -- PHASE-048 (W-13 — T-15): the projects contracting screen. The
  // registry row `projects.contracting` drives the sidebar; this fallback
  // covers nav-fetch failure (the same rule — crumbs only).
  "projects/contracting": { group: "navAccounting", label: "projectsContractingTitle" },
  // -- PHASE-048 (W-13 — T-16): the field-service dispatch board. The
  // registry row `projects.fieldservice` drives the sidebar; this
  // fallback covers nav-fetch failure (the same rule — crumbs only).
  "projects/fieldservice": { group: "navAccounting", label: "projectsFieldserviceTitle" },
  // -- PHASE-026 (T13-UI): fixed assets & depreciation. The registry row
  // `accounting.fixed-assets` (contracts NAV_ITEMS) drives the sidebar; this
  // fallback covers nav-fetch failure for the module's sub-surfaces (the
  // support-sessions rule — crumbs only; the sidebar stays registry-driven).
  "fixed-assets": { group: "navAccounting", label: "navFixedAssets" },
  "fixed-assets/new": { group: "navAccounting", label: "navFixedAssets" },
  "fixed-assets/categories": { group: "navAccounting", label: "faCategoriesTitle" },
  "fixed-assets/depreciation": { group: "navAccounting", label: "faDepTitle" },
  "fixed-assets/disposals": { group: "navAccounting", label: "faDisposalsTitle" },
  "fixed-assets/reports": { group: "navAccounting", label: "faReportsTitle" },
  // PHASE-049 (W-20 — T-13): the maintenance board's fallback crumb (the
  // support-sessions rule — the sidebar itself is registry-driven through
  // the NAV_ITEMS row `assets.maintenance`).
  "assets/maintenance": { group: "navAccounting", label: "assetsMaintenanceTitle" },
  // PHASE-049 (W-21 — T-14): the meters / transfers / scan surfaces'
  // fallback crumbs (the same rule — the sidebar is registry-driven through
  // the NAV_ITEMS rows `assets.meters` / `assets.transfers` / `assets.scan`).
  "assets/meters": { group: "navAccounting", label: "assetsMetersTitle" },
  "assets/transfers": { group: "navAccounting", label: "assetsTransfersTitle" },
  "assets/scan": { group: "navAccounting", label: "assetsScanTitle" },
  // -- PHASE-027 (wave F): cheques & notes + the PDC calendar (treasury)
  // and installment plans (sales). Registry rows (contracts NAV_ITEMS)
  // drive the sidebar; these fallbacks cover nav-fetch failure for the
  // module sub-surfaces (the support-sessions rule — crumbs only).
  "notes": { group: "navTreasury", label: "navChequesNotes" },
  "notes/new": { group: "navTreasury", label: "notesNewTitle" },
  "notes/calendar": { group: "navTreasury", label: "navPdcCalendar" },
  "notes/reports": { group: "navTreasury", label: "notesReportsTitle" },
  "installments": { group: "navSales", label: "navInstallmentPlans" },
  "installments/new": { group: "navSales", label: "instNewTitle" },
  "installments/reports": { group: "navSales", label: "instReportsTitle" },
  // -- PHASE-028 (T9): budgets (the period-column planning grid). The
  // registry row `accounting.budgets` (contracts NAV_ITEMS) drives the
  // sidebar; these fallbacks cover nav-fetch failure for the module's
  // sub-surfaces (the support-sessions rule — crumbs only; the sidebar
  // stays registry-driven).
  "budgeting": { group: "navAccounting", label: "navBudgets" },
  "budgeting/new": { group: "navAccounting", label: "budgetsNewTitle" },
  "budgeting/import": { group: "navAccounting", label: "budgetsImportTitle" },
  "budgeting/reports": { group: "navAccounting", label: "budgetReportsTitle" },
  // -- PHASE-063 (W-236 — T-06, D-15): the season packs board (the
  // seasonal register's own surface — the registry row
  // `localization.seasons` drives the sidebar; this fallback covers
  // nav-fetch failure, the support-sessions rule — crumbs only).
  "accounting/season-packs": { group: "navAccounting", label: "seasonPacksTitle" },
  // -- PHASE-063 (W-239 — T-09, D-15): the islamic finance board (the
  // murabaha/tawarruq family's own surface — the registry row
  // `localization.islamic-finance` drives the sidebar; this fallback
  // covers nav-fetch failure, the support-sessions rule — crumbs
  // only).
  "accounting/islamic-finance": { group: "navAccounting", label: "islamicFinanceTitle" },
  // -- PHASE-029 (T11): the payroll module surfaces (the hr group 10). The
  // registry rows `hr.*` (contracts NAV_ITEMS) drive the sidebar; these
  // fallbacks cover nav-fetch failure for the module's sub-surfaces (the
  // same support-sessions rule — crumbs only).
  "payroll": { group: "navHr", label: "navPayrollEmployees" },
  "payroll/employees/new": { group: "navHr", label: "payEmployeeCreateTitle" },
  "payroll/structures": { group: "navHr", label: "navPayrollStructures" },
  "payroll/runs": { group: "navHr", label: "navPayrollRuns" },
  "payroll/runs/new": { group: "navHr", label: "payRunNew" },
  "payroll/loans": { group: "navHr", label: "navPayrollLoans" },
  "payroll/loans/new": { group: "navHr", label: "payLoanNew" },
  "payroll/reports": { group: "navHr", label: "payReportsTitle" },
  // -- PHASE-046 (W-5, D-16): the payroll compliance surfaces. The registry
  // rows `hr.statutory_profiles` / `hr.eosb` (contracts NAV_ITEMS) drive the
  // sidebar + ⌘K; these fallbacks cover nav-fetch failure (the
  // support-sessions rule — crumbs only; the sidebar stays registry-driven).
  "payroll/statutory-profiles": { group: "navHr", label: "navStatutoryProfiles" },
  "payroll/eosb": { group: "navHr", label: "navEosb" },
  // -- WEB-038 (PHASE-038): the procurement sourcing surfaces (matrix §3.16).
  // The registry rows `purchasing.rfqs` / `purchasing.blanket_orders` /
  // `purchasing.supplier_scorecards` / `purchasing.capex` (contracts
  // NAV_ITEMS) drive the sidebar; these fallbacks cover nav-fetch failure
  // for the module's sub-surfaces (the support-sessions rule — crumbs only;
  // the sidebar stays registry-driven).
  "purchasing/rfq": { group: "navPurchasing", label: "sourcingRfqsNav" },
  "purchasing/blanket-orders": { group: "navPurchasing", label: "sourcingBlanketNav" },
  "purchasing/supplier-scorecards": { group: "navPurchasing", label: "sourcingScorecardsNav" },
  "purchasing/capex-requests": { group: "navPurchasing", label: "sourcingCapexNav" },
  // -- WEB-039 (PHASE-039): the returns & collections surfaces (matrix
  // §3.2/§3.3). The registry rows `sales.returns` / `sales.dunning` /
  // `purchasing.returns` (contracts NAV_ITEMS) drive the sidebar; these
  // fallbacks cover nav-fetch failure for the module's surfaces (the
  // support-sessions rule — crumbs only; the sidebar stays registry-driven).
  "sales/returns": { group: "navSales", label: "returnsNav" },
  "sales/dunning": { group: "navSales", label: "dunningNav" },
  "purchasing/returns": { group: "navPurchasing", label: "supplierReturnsNav" },
  // -- PHASE-045 (T-15): the HR operational core's four screens (the
  // registry rows hr.attendance / hr.leave / hr.shifts / hr.self drive
  // the sidebar + ⌘K; these fallbacks cover nav-fetch failure — the
  // support-sessions rule, crumbs only).
  "hr/attendance": { group: "navHr", label: "hrAttendanceTitle" },
  "hr/attendance/import": { group: "navHr", label: "hrAttendanceImportTitle" },
  "hr/leave": { group: "navHr", label: "hrLeaveTitle" },
  "hr/shifts": { group: "navHr", label: "hrShiftsTitle" },
  "hr/self": { group: "navHr", label: "hrSelfTitle" },
  // PHASE-047 (W-1 — D-10/D-13): the talent layer's four surfaces. The
  // registry rows hr.performance / hr.recruitment / hr.training /
  // hr.org-structure (contracts NAV_ITEMS) drive the sidebar + ⌘K; these
  // fallbacks cover nav-fetch failure (the screens land with W-5 — the
  // crumbs register with the foundation, the plan's wave ordering).
  "hr/performance": { group: "navHr", label: "hrPerformanceTitle" },
  "hr/recruitment": { group: "navHr", label: "hrRecruitmentTitle" },
  "hr/training": { group: "navHr", label: "hrTrainingTitle" },
  "hr/org-structure": { group: "navHr", label: "hrOrgStructureTitle" },
  // -- PHASE-054 (W-79 — T-14/T-15, D-16): the tax & compliance web plane's
  // TEN surfaces. The registry rows tax.provisions / tax.declarations /
  // tax.equity / tax.withholding / tax.excise / tax.stamp / tax.calendar /
  // tax.audit_file / tax.zatca / tax.eta (contracts NAV_ITEMS, the new tax
  // group) drive the sidebar + ⌘K; these fallbacks cover nav-fetch failure
  // (the support-sessions rule — crumbs only).
  "tax/provisions": { group: "navTax", label: "taxProvisionsTitle" },
  "tax/declarations": { group: "navTax", label: "taxDeclarationsTitle" },
  "tax/equity": { group: "navTax", label: "taxEquityTitle" },
  "tax/withholding": { group: "navTax", label: "taxWithholdingTitle" },
  "tax/excise": { group: "navTax", label: "taxExciseTitle" },
  "tax/stamp": { group: "navTax", label: "taxStampTitle" },
  "tax/calendar": { group: "navTax", label: "taxCalendarTitle" },
  "tax/audit-file": { group: "navTax", label: "taxAuditFileTitle" },
  "tax/zatca": { group: "navTax", label: "taxZatcaTitle" },
  "tax/eta": { group: "navTax", label: "taxEtaTitle" },
  // PHASE-063 (W-242 — T-12, D-15): the Jordan e-invoicing gate board.
  // The registry row localization.jofotara (contracts NAV_ITEMS, the
  // tax group) drives the sidebar + ⌘K; this fallback covers
  // nav-fetch failure (the support-sessions rule — crumbs only; the
  // sidebar stays registry-driven).
  "tax/jofotara": { group: "navTax", label: "taxJofotaraTitle" },
  // -- PHASE-055 (W-91 — T-11, D-15): the public API platform's two settings
  // screens. The registry rows settings.api_keys / settings.webhooks
  // (contracts NAV_ITEMS, the settings group) drive the sidebar + ⌘K; these
  // fallbacks cover nav-fetch failure (the support-sessions rule — crumbs
  // only; the sidebar stays registry-driven).
  "settings/api-keys": { group: "navSettings", label: "apiKeysSettingsTitle" },
  "settings/webhooks": { group: "navSettings", label: "webhooksSettingsTitle" },
  // -- PHASE-056 (W-110 — T-15, D-15): the payments & commerce integrations'
  // four surfaces. The registry rows treasury.payment_links /
  // treasury.payment_webhooks / settings.integrations_channels /
  // settings.integrations_carriers (contracts NAV_ITEMS) drive the sidebar +
  // ⌘K; these fallbacks cover nav-fetch failure (the support-sessions rule
  // — crumbs only; the sidebar stays registry-driven).
  "billing/payment-links": { group: "navTreasury", label: "paymentLinksTitle" },
  "billing/payment-webhooks": { group: "navTreasury", label: "paymentEventsTitle" },
  "integrations/channels": { group: "navSettings", label: "channelsTitle" },
  "integrations/carriers": { group: "navSettings", label: "carriersTitle" },
  // -- PHASE-057 (W-127 — T-12, D-19): the analytics NAV group landed —
  // the builder/dashboards/compare/schedules/alerts routes are
  // registry-driven now (NAV_ITEMS 151 → 156; their crumbs resolve through
  // the registry). The shares register stays a CRUMBS-ONLY board (the
  // five-row NAV law — reachable from the builder board's share dialog
  // and the direct URL; the PHASE-020 sync-screens precedent).
  "analytics/shares": { group: "navAnalytics", label: "analyticsSharesTitle" },
  // -- PHASE-058 (W-147 — T-14, D-21): the identity-federation settings
  // trio + the governance suite's FOURTEENTH group. The registry rows
  // settings.federation_sso / settings.federation_scim /
  // settings.federation_ldap / governance.* (contracts NAV_ITEMS,
  // 156 → 170) drive the sidebar + ⌘K; these fallbacks cover nav-fetch
  // failure (the support-sessions rule — crumbs only; the sidebar stays
  // registry-driven).
  "settings/sso": { group: "navSettings", label: "navFederationSso" },
  "settings/scim": { group: "navSettings", label: "navFederationScim" },
  "settings/ldap": { group: "navSettings", label: "navFederationLdap" },
  // -- PHASE-059 (W-168 — T-16, D-19): the tenant session-plane IP
  // allowlist (registry-driven via NAV_ITEMS; this fallback covers
  // nav-fetch failure — the support-sessions rule).
  "settings/ip-allowlist": { group: "navSettings", label: "tenantIpAllowlistTitle" },
  governance: { group: "navGovernanceSection", label: "navGovernanceSection" },
  // PHASE-060 (W-180 — T-07): the pricing group shell's own label
  // fallback (the registry-driven sidebar reads NAV_GROUPS' id pricing).
  pricing: { group: "pricingNavSection", label: "pricingNavSection" },
  "governance/audit": { group: "navGovernanceSection", label: "navGovAudit" },
  "governance/risk": { group: "navGovernanceSection", label: "navGovRisk" },
  "governance/fraud": { group: "navGovernanceSection", label: "navGovFraud" },
  "governance/sod": { group: "navGovernanceSection", label: "navGovSod" },
  "governance/signatures": { group: "navGovernanceSection", label: "navGovSignatures" },
  "governance/authority": { group: "navGovernanceSection", label: "navGovAuthority" },
  "governance/resolutions": { group: "navGovernanceSection", label: "navGovResolutions" },
  "governance/contracts": { group: "navGovernanceSection", label: "navGovContracts" },
  "governance/dsr": { group: "navGovernanceSection", label: "navGovDsr" },
  "governance/consent": { group: "navGovernanceSection", label: "navGovConsent" },
  "governance/retention": { group: "navGovernanceSection", label: "navGovRetention" },
  // -- PHASE-060 (W-176 — T-03, D-01): the opportunity pipeline board.
  // The registry row crm.opportunities (contracts NAV_ITEMS, 179 → 180 —
  // the FIFTEENTH group) drives the sidebar + ⌘K; this fallback covers
  // nav-fetch failure (the support-sessions rule — crumbs only; the
  // sidebar stays registry-driven).
  "crm/opportunities": { group: "crmNavSection", label: "crmOppBoardTitle" },
  // -- PHASE-060 (W-177 — T-04, D-04): the campaigns console. The
  // registry row crm.campaigns (contracts NAV_ITEMS, 180 → 181) drives
  // the sidebar + ⌘K; this fallback covers nav-fetch failure only.
  "crm/campaigns": { group: "crmNavSection", label: "crmCampaignTitle" },
  // -- PHASE-060 (W-178 — T-05, D-05/D-06): the targets + territories
  // consoles. The registry rows sales.territories + sales.targets
  // (contracts NAV_ITEMS, 181 → 183) drive the sidebar + ⌘K; these
  // fallbacks cover nav-fetch failure only.
  "sales/targets": { group: "navSales", label: "salesTargetTitle" },
  "sales/territories": { group: "navSales", label: "salesTerritoryTitle" },
  // -- PHASE-060 (W-185 — T-12, D-13): the sales-forecast console. The
  // registry row sales.forecasts (contracts NAV_ITEMS, 185 → 186) drives
  // the sidebar + ⌘K; this fallback covers nav-fetch failure only.
  "sales/forecasts": { group: "navSales", label: "salesForecastTitle" },
  // -- PHASE-060 (W-180 — T-07, D-01/D-08): the pricing agreements
  // console (the pricing group shell's FIRST item — the registry row
  // pricing.agreements, contracts NAV_ITEMS 183 → 184, drives the
  // sidebar + ⌘K; this fallback covers nav-fetch failure only).
  "pricing/agreements": { group: "pricingNavSection", label: "pricingAgreementTitle" },
  // PHASE-060 (W-182 — T-09, D-01/D-10): the governed sales-channel
  // registry console (the registry row pricing.channels, NAV_ITEMS
  // 184 → 185, drives the sidebar + ⌘K; this fallback covers
  // nav-fetch failure only).
  "pricing/channels": { group: "pricingNavSection", label: "salesChannelTitle" },
  // -- PHASE-060 (W-187 — T-14, D-15): the credit-scoring console. The
  // registry row partners.credit (contracts NAV_ITEMS, 186 → 187) drives
  // the sidebar + ⌘K; this fallback covers nav-fetch failure only (the
  // EXACT entry keeps the partners/:id dynamic rule from swallowing
  // the console's crumb).
  "partners/credit": { group: "navPartners", label: "partnerCreditTitle" },
  // -- PHASE-060 (W-188 — T-15, D-09): the formula-rules console. The
  // registry row pricing.rules (contracts NAV_ITEMS, 187 → 188) drives
  // the sidebar + ⌘K; this fallback covers nav-fetch failure only.
  "pricing/rules": { group: "pricingNavSection", label: "pricingRuleTitle" },
};

/**
 * P6-T11a — detail routes carry dynamic ids (partners/:id, inventory/items/:id);
 * the exact map misses them, so dynamic-prefix rules resolve the GROUP and use
 * the page title (the record's localized name) as the leaf crumb.
 */
function fallbackCrumbsFor(
  pagePath: string,
  title: string,
  d: Dictionary,
): { groupLabel?: string; label: string } | undefined {
  if (pagePath.startsWith("partners/") && pagePath !== "partners/new") {
    return { groupLabel: d.navPartners, label: title };
  }
  if (pagePath.startsWith("inventory/items/") && pagePath !== "inventory/items/new") {
    return { groupLabel: d.navInventory, label: title };
  }
  // T14-UI — treasury detail routes (accounts/:id, receipts/:id, payments/:id).
  if (pagePath.startsWith("treasury/accounts/")) {
    return { groupLabel: d.navTreasury, label: d.navTreasuryAccounts };
  }
  if (pagePath.startsWith("treasury/receipts/")) {
    return { groupLabel: d.navTreasury, label: d.navTreasuryReceipts };
  }
  if (pagePath.startsWith("treasury/payments/")) {
    return { groupLabel: d.navTreasury, label: d.navTreasuryPayments };
  }
  // PHASE-026 (T13-UI) — fixed-asset detail/edit routes (fixed-assets/:id,
  // fixed-assets/:id/edit): the record title is the honest leaf crumb (the
  // inventory/items/:id rule; static module routes resolve via the exact map
  // above).
  if (
    pagePath.startsWith("fixed-assets/") &&
    pagePath !== "fixed-assets/new" &&
    pagePath !== "fixed-assets/categories" &&
    pagePath !== "fixed-assets/depreciation" &&
    pagePath !== "fixed-assets/disposals" &&
    pagePath !== "fixed-assets/reports"
  ) {
    return { groupLabel: d.navAccounting, label: d.navFixedAssets };
  }
  // PHASE-027 (wave F) — note detail routes (notes/:id): the module label is
  // the honest leaf crumb (the inventory/items/:id rule; static module
  // routes resolve via the exact map above).
  if (pagePath.startsWith("notes/") && pagePath !== "notes/new" && pagePath !== "notes/calendar" && pagePath !== "notes/reports") {
    return { groupLabel: d.navTreasury, label: d.navChequesNotes };
  }
  // PHASE-027 (wave F) — installment plan detail routes (installments/:id).
  if (pagePath.startsWith("installments/") && pagePath !== "installments/new" && pagePath !== "installments/reports") {
    return { groupLabel: d.navSales, label: d.navInstallmentPlans };
  }
  // PHASE-028 (T9) — budget detail routes (budgeting/:id): the module label
  // is the honest leaf crumb (the notes/[id] rule; static module routes
  // resolve via the exact map above).
  if (
    pagePath.startsWith("budgeting/") &&
    pagePath !== "budgeting/new" &&
    pagePath !== "budgeting/import" &&
    pagePath !== "budgeting/reports"
  ) {
    return { groupLabel: d.navAccounting, label: d.navBudgets };
  }
  // PHASE-063 (W-236 — T-06, D-15) — season pack detail routes
  // (accounting/season-packs/:id): the module label is the honest leaf
  // crumb (the budgeting/:id rule; the board's own static route resolves
  // via the exact map above).
  if (pagePath.startsWith("accounting/season-packs/")) {
    return { groupLabel: d.navAccounting, label: d.seasonPacksTitle };
  }
  // PHASE-063 (W-239 — T-09, D-15) — islamic finance contract card
  // routes (accounting/islamic-finance/contracts/:id): the module
  // label is the honest leaf crumb (the season-packs/:id rule; the
  // board's own static route resolves via the exact map above).
  if (pagePath.startsWith("accounting/islamic-finance/")) {
    return { groupLabel: d.navAccounting, label: d.islamicFinanceTitle };
  }
  // PHASE-029 (T11) — payroll detail routes (payroll/employees/:id,
  // payroll/structures/:id, payroll/runs/:id, payroll/loans/:id): the
  // module surface label is the honest leaf crumb (the budgeting/:id
  // rule; static module routes resolve via the exact map above).
  if (
    (pagePath.startsWith("payroll/employees/") && pagePath !== "payroll/employees/new") ||
    (pagePath.startsWith("payroll/structures/") && pagePath !== "payroll/structures") ||
    (pagePath.startsWith("payroll/runs/") && pagePath !== "payroll/runs/new") ||
    (pagePath.startsWith("payroll/loans/") && pagePath !== "payroll/loans/new")
  ) {
    return { groupLabel: d.navHr, label: d.navPayrollEmployees };
  }
  // PHASE-034 (T11) — consolidation group detail routes
  // (consolidation/groups/:id): the module label is the honest leaf crumb
  // (the inventory/items/:id rule; static module routes resolve via the exact
  // map above).
  if (
    pagePath.startsWith("consolidation/groups/") &&
    pagePath !== "consolidation/groups" &&
    !pagePath.startsWith("consolidation/groups/new")
  ) {
    return { groupLabel: d.navReports, label: d.consolidationGroupsNav };
  }
  return undefined;
}

/**
 * PHASE-016 T10 — the POS nav group. The registry (`packages/contracts`
 * NAV_ITEMS) was frozen for that task, so the shell appended the POS group
 * AFTER the merged core/template groups — the same documented cast boundary
 * mergeNavigation uses (the sidebar/command menu read id, label, route and
 * icon only). The registry entry replaces this when the contracts package
 * unfreezes; routes and ids match the registry vocabulary ("pos.*").
 *
 * PHASE-061 (W-203 — T-13, D-14): the registry NOW carries the SEVENTEENTH
 * `pos` group — the THREE back-office rows (pos.loyalty · pos.gift_cards ·
 * pos.hardware) gated on pos.retail_suite + their 0215-seeded keys. The
 * CASHIER family (counter/floor/reconciliation/terminals) still rides the
 * retail template's L9 groups — audit §21 untouched — so this fallback now
 * MERGES: when the server payload already resolved a `pos` group (the
 * registry's own), the cashier rows append INTO it (sorted by order — the
 * cashier rows 1–4 render before the back-office rows 10–30); when it did
 * not (STARTER tenants, or nav-fetch failure — the in-between state), the
 * fallback group appends exactly as before. Never a duplicate group id.
 */
function withPosNavigation(
  navigation: ResolvedNavigation | undefined,
  labels: Record<"section" | "counter" | "floor" | "reconciliation" | "terminals", { ar: string; en: string }>,
): ResolvedNavigation | undefined {
  if (navigation === undefined) {
    return undefined; // the core fetch already failed — today's degrade stands.
  }
  const cashierItems = [
    {
      id: "pos.counter",
      parentGroup: "pos",
      label: labels.counter,
      icon: "receipt",
      route: "/pos",
      branchScoped: false,
      archetype: "point-of-sale",
      order: 1,
    },
    {
      id: "pos.floor",
      parentGroup: "pos",
      label: labels.floor,
      icon: "boxes",
      route: "/pos/floor",
      branchScoped: true,
      archetype: "point-of-sale",
      order: 2,
    },
    {
      id: "pos.reconciliation",
      parentGroup: "pos",
      label: labels.reconciliation,
      icon: "bar-chart",
      route: "/pos/reconciliation",
      branchScoped: true,
      archetype: "report",
      order: 3,
    },
    {
      id: "pos.terminals",
      parentGroup: "pos",
      label: labels.terminals,
      icon: "keyboard",
      route: "/pos/terminals",
      branchScoped: false,
      archetype: "settings",
      order: 4,
    },
  ];
  const existing = navigation.groups.find((group) => group.id === "pos");
  if (existing !== undefined) {
    // The registry's own group rendered (the entitled session): the
    // cashier family merges INTO it — sorted by order, never duplicated.
    const merged = {
      ...existing,
      items: [...existing.items, ...cashierItems].sort((a, b) => a.order - b.order),
    };
    const groups = navigation.groups.map((group) => (group.id === "pos" ? merged : group));
    return { ...navigation, groups } as unknown as ResolvedNavigation;
  }
  const posGroup = {
    id: "pos",
    label: labels.section,
    icon: "banknote",
    items: cashierItems,
  };
  return { ...navigation, groups: [...navigation.groups, posGroup] } as unknown as ResolvedNavigation;
}

/**
 * PHASE-021 T2-b — the Offline Console nav group (DR-P21-06: "Entry: nav
 * item + dashboard quick action"). The registry (`packages/contracts`
 * NAV_ITEMS) stays frozen this phase, so the shell appends the group
 * AFTER the POS group — the withPosNavigation precedent. ALWAYS VISIBLE
 * (no permission gate): in a browser the console opens in its honest
 * ONLINE-ONLY mode; in the shell it is the offline surface.
 */
function withOfflineNavigation(
  navigation: ResolvedNavigation | undefined,
  labels: { section: { ar: string; en: string }; console: { ar: string; en: string } },
): ResolvedNavigation | undefined {
  if (navigation === undefined) {
    return undefined; // the core fetch already failed — today's degrade stands.
  }
  const offlineGroup = {
    id: "offline",
    label: labels.section,
    icon: "cloud-off",
    items: [
      {
        id: "offline.console",
        parentGroup: "offline",
        label: labels.console,
        icon: "cloud-off",
        route: "/offline",
        branchScoped: false,
        archetype: "settings",
        order: 1,
      },
    ],
  };
  return { ...navigation, groups: [...navigation.groups, offlineGroup] } as unknown as ResolvedNavigation;
}

export async function AppShell({
  locale,
  pagePath,
  title,
  children,
}: {
  locale: Locale;
  pagePath: string;
  title: string;
  children: ReactNode;
}): Promise<JSX.Element> {
  const d = getDictionary(locale);
  const other = otherLocale(locale);
  const otherHref = `/${other}${pagePath === "" ? "" : `/${pagePath}`}`;
  const activePath = activePathFor(pagePath);

  // PHASE-062 (W-211 — TB-03): the tenant branding read (the chrome
  // accent application) — failure ⇒ the default brand (never a broken
  // shell); the accessible fallback maps the accent onto the primary
  // token slot ONLY when white-on-accent passes AA (the token-contrast
  // gate's own law — never free-form color).
  const brandingPromise = fetchApi<{
    accentPrimary: string | null;
    enabled: boolean;
  }>("ux/branding").catch(() => null);

  // Server-resolved navigation (NAVIGATION_MODEL §2): groups + shortcuts,
  // permission/entitlement-filtered by the API. Failure ⇒ no navigation.
  // T19-WEB (PHASE-014): the derived entitlements payload resolves in
  // parallel — its subscription projection drives the read-only banner +
  // the ReadOnlyProvider context (SUBSCRIPTION §8; failure ⇒ writable, the
  // server re-enforces on every mutating route regardless).
  // PHASE-015 T11 (3-a): the effective config resolves in the same parallel
  // batch — an applied template's derived navigation groups merge AFTER the
  // core groups with the effective terminology applied to every label
  // (BR-039 derived-only payload; fail-open for presentation — a failed
  // fetch renders the identical core shell of today).
  const [navigationResult, entitlementsResult, effectiveResult] = await Promise.all([
    fetchApi<ResolvedNavigation>("tenancy/navigation"),
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
    fetchEffectiveConfig(),
  ]);
  const coreNavigation = navigationResult.ok ? navigationResult.data : undefined;
  // Bilingual suffix labels built from BOTH dictionaries (nav payload labels
  // carry ar + en so a locale switch needs no refetch — the suffixes match).
  const arDictionary = getDictionary("ar");
  const enDictionary = getDictionary("en");
  const navigation = withOfflineNavigation(
    withPosNavigation(
      mergeNavigation(coreNavigation, effectiveResult, {
        comingWithPhase: (phase) => ({
          ar: formatMessage(arDictionary.industryNavComingPhase, { phase: phase.replace(/^PHASE-/, "") }),
          en: formatMessage(enDictionary.industryNavComingPhase, { phase }),
        }),
        notInWebApp: {
          ar: arDictionary.industryNavNotInWebApp,
          en: enDictionary.industryNavNotInWebApp,
        },
      }),
      {
        section: { ar: arDictionary.posNavSection, en: enDictionary.posNavSection },
        counter: { ar: arDictionary.posNavCounter, en: enDictionary.posNavCounter },
        floor: { ar: arDictionary.posNavFloor, en: enDictionary.posNavFloor },
        reconciliation: { ar: arDictionary.posNavReconciliation, en: enDictionary.posNavReconciliation },
        terminals: { ar: arDictionary.posNavTerminals, en: enDictionary.posNavTerminals },
      },
    ),
    {
      section: { ar: arDictionary.offlineNavSection, en: enDictionary.offlineNavSection },
      console: { ar: arDictionary.offlineConsoleTitle, en: enDictionary.offlineConsoleTitle },
    },
  );
  const readOnly =
    entitlementsResult.ok && entitlementsResult.data.subscription !== null
      ? { readOnly: entitlementsResult.data.subscription.readOnly, graceEndsAt: entitlementsResult.data.subscription.graceEndsAt }
      : { readOnly: false, graceEndsAt: null };

  // Breadcrumbs: registry labels when the route is in the resolved payload,
  // static dictionary labels otherwise; tenant detail nests under console.
  const crumbs: Crumb[] = [{ label: d.navHome, href: `/${locale}` }];
  const registryItem = navigation?.groups
    .flatMap((group) => group.items.map((item) => ({ group, item })))
    .find(({ item }) => item.route === activePath);
  if (registryItem !== undefined) {
    const groupLabel = registryItem.group.label[locale];
    if (groupLabel !== registryItem.item.label[locale]) {
      crumbs.push({ label: groupLabel });
    }
    crumbs.push({ label: registryItem.item.label[locale] });
  } else if (pagePath.startsWith("platform/tenants/")) {
    crumbs.push({ label: d.navPlatformConsole, href: `/${locale}/platform` });
    crumbs.push({ label: title });
  } else {
    const exact = FALLBACK_CRUMBS[pagePath];
    if (exact !== undefined) {
      const groupLabel = exact.group !== undefined ? d[exact.group] : undefined;
      if (groupLabel !== undefined && groupLabel !== d[exact.label]) {
        crumbs.push({ label: groupLabel });
      }
      crumbs.push({ label: d[exact.label] });
    } else {
      const dynamic = fallbackCrumbsFor(pagePath, title, d);
      if (dynamic !== undefined) {
        if (dynamic.groupLabel !== undefined && dynamic.groupLabel !== dynamic.label) {
          crumbs.push({ label: dynamic.groupLabel });
        }
        crumbs.push({ label: dynamic.label });
      }
    }
  }

  const userMenu = (
    <div className="flex items-center gap-2">
      <a
        lang={other}
        hrefLang={other}
        href={otherHref}
        className="inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-card px-2 py-1 text-sm text-gray-700 outline-none hover:border-strong"
      >
        <Icon name="languages" size={14} />
        <span>{d.switchLabel}</span>
      </a>
      {/* PHASE-062 (W-210 — TB-01): the dark-mode toggle (the instant
          switch + the localStorage-first / server-second persistence). */}
      <ThemeToggle
        labelLight={d.themeLight}
        labelDark={d.themeDark}
        labelSystem={d.themeSystem}
      />
      <NotificationBell locale={locale} />
      <LogoutButton locale={locale} label={d.signOut} />
    </div>
  );

  // Read-only grace banner (PAGE_ARCHETYPES common rules: global banner slot
  // under the header; role="status" — a product state, never an error page).
  const readOnlyBanner = readOnly.readOnly ? (
    <div
      role="status"
      lang={locale}
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-sm text-warning-text"
    >
      <span>{d.readOnlyBanner}</span>
      <a
        href={`/${locale}/billing`}
        className="inline-flex min-h-11 items-center rounded-md border border-warning-border bg-surface-card px-3 text-sm font-medium text-gray-800 underline-offset-2 hover:underline"
      >
        {d.readOnlyPayNow}
      </a>
    </div>
  ) : null;

  // PHASE-062 (W-211 — TB-03): the chrome accent — the accessible
  // fallback maps the tenant's accent onto the primary token slot ONLY
  // when white-on-accent passes AA (never free-form color; the default
  // stays otherwise — TB-13's own law).
  const brandingResult = await brandingPromise;
  const brandAccent =
    brandingResult !== null &&
    brandingResult.ok &&
    brandingResult.data.enabled &&
    typeof brandingResult.data.accentPrimary === "string" &&
    /^#[0-9A-Fa-f]{6}$/.test(brandingResult.data.accentPrimary)
      ? (() => {
          const hex = brandingResult.data.accentPrimary as string;
          const channel = (raw: string): number => {
            const v = Number.parseInt(raw, 16) / 255;
            return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          };
          const lum =
            0.2126 * channel(hex.slice(1, 3)) +
            0.7152 * channel(hex.slice(3, 5)) +
            0.0722 * channel(hex.slice(5, 7));
          const whiteContrast = 1.05 / (lum + 0.05);
          return whiteContrast >= 4.5 ? hex : null;
        })()
      : null;

  return (
    <div
      style={brandAccent !== null ? { ["--erp-color-primary-600" as string]: brandAccent } : undefined}
      className="contents"
    >
    {/* PHASE-062 (W-220 — T-12, D-11): THE REALTIME PROVIDER — the shell's
        single realtime context (the WS channel when reachable, the honest
        polling fallback otherwise); wraps the WHOLE shell so the bell
        (the user menu) and every page surface read the same client. */}
    <RealtimeProvider>
    <ShellWithSearch
      locale={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      navigation={navigation}
      activePath={activePath}
      brand={{ name: d.appTitle }}
      strings={{
        skipToContent: d.shellSkipToContent,
        commandMenuLabel: d.shellCommandSearch,
        shortcutsTitle: d.shellShortcutsTitle,
        closeLabel: d.shellClose,
        moreLabel: d.shellMore,
      }}
      userMenu={userMenu}
    >
      <ReadOnlyProvider value={readOnly}>
        <div className="flex flex-col gap-6">
          {readOnlyBanner}
          <div className="flex flex-col gap-1">
            <h1 lang={locale} className="text-lg font-semibold text-gray-900">
              {title}
            </h1>
            {crumbs.length > 1 && <Breadcrumbs items={crumbs} />}
          </div>
          {children}
        </div>
        {/* PHASE-062 (W-221 — T-13): the guidance family's app-wide
            mounts — the contextual help widget (TB-17/UX-15 — the
            floating door to the same help-center registry + the
            report-a-problem form FD-34) and the slow-query affordance
            (FD-35 — the bffFetch duration observation's own toast
            listener; inside the shell so the ToastProvider owns the
            stack). Both ride the session plane — every authenticated
            page, never a permission wall. */}
        <HelpWidget locale={locale} />
        <SlowQueryNotice locale={locale} />
      </ReadOnlyProvider>
    </ShellWithSearch>
    </RealtimeProvider>
    </div>
  );
}
