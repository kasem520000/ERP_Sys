/**
 * PHASE-065 (W-276 — T-09, D-16, CR-35/DF-39, dated 2026-12-18) — THE
 * TIPS ENGINE: the tenant's own contextual one-liner surface — the
 * FROZEN TIPS REGISTRY (TEN members, bilingual, CLOSED trigger
 * conditions over the tenant's own usage signals), evaluated at
 * `GET /api/v1/growth/tips` (the SESSION surface, the growth.tips
 * feature flag — no permission key).
 *
 * THE FROZEN REGISTRY LAW (the phase doc §2 item 5 + D-16's own
 * letter): the registry is CLOSED — every member is declared HERE,
 * each with its pure predicate over the closed signal set and its
 * bilingual one-liner. A new tip is a DATED EDIT at this file (never a
 * configuration flip, never a free-text row); a changed trigger is a
 * dated edit too. The registry NEVER overlaps the 062 help center:
 * the onboarding checklist (ITEM_CREATED · INVOICE_POSTED · REPORT_RUN
 * — the first-10-minutes wizard's own static acts), the changelog
 * feed, and the problem-report surface are NOT tips — the tips derive
 * one-liners from the tenant's OWN telemetry signals at read time,
 * never the help center's static content, never a 062 checklist act,
 * never a 062 article's text.
 *
 * THE CLOSED SIGNAL SET (every predicate reads ONLY these — the W-272
 * telemetry register's own dims over the 30-day window + three
 * owned-data probes the tips' gaps are ABOUT):
 * - distinctModules + the module SET (the inventory tip's own arm) —
 *   the distinct non-null usage_events module dims (the W-273 breadth
 *   read's own vocabulary);
 * - reportRuns / entityCreated / featureAdopted — the closed event-key
 *   counts (report.run · entity.created · feature.adopted);
 * - firstInvoicePosted — the tenant has at least one POSTED sales
 *   invoice (the posting engine's own truth);
 * - stockCountsEver — the stock_counts register's row count;
 * - activeUsers — the ACTIVE memberships count.
 *
 * THE HONEST EMISSION DISCLOSURE (the W-272 deferral, carried): the
 * entity.created emit arm is STILL DEFERRED (no single honest choke
 * point exists for core-entity creates), so entityCreated reads 0 in
 * production until its consumer binds an emit point — the predicate is
 * correct over the signal either way (a zero never fires the floor);
 * the same holds for feature.adopted until a feature-adopted arm binds.
 *
 * THE ACT: `tipsForTenant(tenantId)` — resolves the signals (ONE
 * withTenant read — the dashboard's session route's own tenant scope),
 * evaluates EVERY member's predicate in the registry's fixed order,
 * and returns the triggered one-liners (the surface renders at most
 * TIPS_RENDER_LIMIT — the registry's own cardinality).
 *
 * ADVISORY ONLY: a tip is guidance, never a gate — never an
 * entitlement input, never a billing input, never a workflow trigger
 * (the D-13 telemetry-privacy mitigation's own reading, extended to
 * the tips family).
 */
import { Injectable } from "@nestjs/common";

import { withTenant, type TenantDb } from "../../../infra/db/tenant-context";
import * as store from "../infrastructure/growth.store";
import {
  TIPS_ENTITY_BULK_FLOOR,
  TIPS_FEATURE_BREADTH_FLOOR,
  TIPS_MODULE_BREADTH_LOW,
  TIPS_RENDER_LIMIT,
  TIPS_REPORTS_POWER_FLOOR,
  TIPS_WINDOW_DAYS,
} from "./growth-config";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The closed signal set the predicates read (resolved per tenant —
 * the registry's own audit trail of what a tip ACTUALLY measured). */
export interface TipSignals {
  distinctModules: number;
  /** The distinct module SET (the inventory tip's own arm — the
   * 'inventory' member's presence, not just the count). */
  inventoryUsed: boolean;
  reportRuns: number;
  entityCreated: number;
  featureAdopted: number;
  firstInvoicePosted: boolean;
  stockCountsEver: number;
  activeUsers: number;
}

/** One registry member's evaluated verdict (the surface's own shape). */
export interface TriggeredTip {
  /** The registry member's stable id (the closed vocabulary). */
  readonly id: string;
  /** The bilingual one-liner (the surface renders the caller's
   * locale side). */
  readonly text: { readonly ar: string; readonly en: string };
}

/** One frozen registry member (a pure predicate + its bilingual text —
 * never a mutable row, never an operator's free text). */
export interface TipDefinition {
  readonly id: string;
  /** The pure trigger predicate over the closed signal set. */
  readonly triggers: (signals: TipSignals) => boolean;
  readonly text: { readonly ar: string; readonly en: string };
}

/**
 * THE FROZEN TIPS REGISTRY (TEN members, the fixed evaluation order —
 * the discovery ladder first, the operational one-liners after; every
 * trigger bound disclosed at its member):
 */
export const TIPS_REGISTRY: readonly TipDefinition[] = [
  {
    id: "module_discovery",
    // The breadth gap: at most TIPS_MODULE_BREADTH_LOW distinct
    // modules over the window (the W-273 narrow_module_use
    // threshold's own reading — a single-module tenant by
    // breadth-equivalent score), but SOME activity.
    triggers: (s) =>
      s.distinctModules >= 1 && s.distinctModules <= TIPS_MODULE_BREADTH_LOW,
    text: {
      ar: "أنت تستخدم وحدات قليلة — افتح لوحة الوحدات واكتشف ما لم تجرّبه بعد.",
      en: "You're using only a couple of modules — open the modules board and discover what you haven't tried yet.",
    },
  },
  {
    id: "reports_first",
    // The reports gap before the first invoice: no report runs over
    // the window AND no posted invoice yet.
    triggers: (s) => s.reportRuns === 0 && !s.firstInvoicePosted && (s.entityCreated > 0 || s.distinctModules > 0),
    text: {
      ar: "شغِّل تقريرك الأول من مساحة التقارير لتشاهد أرقامك في لوحة واحدة.",
      en: "Run your first report from the reports workspace to see your numbers on one board.",
    },
  },
  {
    id: "reports_after_invoice",
    // The first-invoice arm (the work order's own example): the tenant
    // posted their first invoice but never ran a report.
    triggers: (s) => s.firstInvoicePosted && s.reportRuns === 0,
    text: {
      ar: "أصدرت فاتورتك الأولى — شغِّل تقرير المبيعات اليومي وشاهد حركتك.",
      en: "You posted your first invoice — run the daily sales report and watch it move.",
    },
  },
  {
    id: "inventory_first_count",
    // The inventory gap (the work order's own example): the inventory
    // module is in use but the stock-count register is empty.
    triggers: (s) => s.inventoryUsed && s.stockCountsEver === 0,
    text: {
      ar: "تستخدم المخزون دون أي جرد — نفِّذ أول جرد لمستودعك لتثبيت الأرصدة الافتتاحية.",
      en: "You use inventory without a single count — run your warehouse's first stock count to pin the opening balances.",
    },
  },
  {
    id: "feature_discovery",
    // The feature-adoption gap: broad activity (at least
    // TIPS_FEATURE_BREADTH_FLOOR modules) but no adopted cataloged
    // feature over the window.
    triggers: (s) =>
      s.featureAdopted === 0 && s.distinctModules >= TIPS_FEATURE_BREADTH_FLOOR,
    text: {
      ar: "أنت نشط في عدة وحدات — جرّب الميزات المتقدمة في خطتك من كتالوج الميزات.",
      en: "You're active across several modules — try the advanced features your plan carries from the feature catalog.",
    },
  },
  {
    id: "bulk_import",
    // The record-volume arm: at least TIPS_ENTITY_BULK_FLOOR
    // entity.created events over the window.
    triggers: (s) => s.entityCreated >= TIPS_ENTITY_BULK_FLOOR,
    text: {
      ar: "تُنشئ سجلات كثيرة يدويًا — استخدم الاستيراد الجماعي لإدخالها دفعة واحدة.",
      en: "You create many records by hand — use the bulk import to enter them in one batch.",
    },
  },
  {
    id: "invite_team",
    // The one-user gap: a single ACTIVE membership.
    triggers: (s) => s.activeUsers === 1,
    text: {
      ar: "لا يزال فريقك أنت وحدك — ادعُ زملاءك ووزّع الأدوار من إدارة المستخدمين.",
      en: "Your team is still just you — invite your colleagues and assign roles from user management.",
    },
  },
  {
    id: "saved_views",
    // The reports-power arm: at least TIPS_REPORTS_POWER_FLOOR report
    // runs over the window.
    triggers: (s) => s.reportRuns >= TIPS_REPORTS_POWER_FLOOR,
    text: {
      ar: "تشغّل التقارير كثيرًا — احفظ طرق العرض المفضلة للوصول بضغطة واحدة.",
      en: "You run reports often — save your favorite views for one-click access.",
    },
  },
  {
    id: "inventory_cycle_counts",
    // The counting-cadence gap: inventory in use, exactly one count
    // ever — the cycle-count tip (the first-count tip above owns the
    // zero-count arm).
    triggers: (s) => s.inventoryUsed && s.stockCountsEver === 1,
    text: {
      ar: "جرّدت مرة واحدة ولم تعد — جدوِل جردًا دوريًا شهريًا لتحافظ على دقة الأرصدة.",
      en: "You counted once and never again — schedule a monthly cycle count to keep the balances honest.",
    },
  },
  {
    id: "first_steps",
    // The zero-signal arm: no usage at all over the window — the
    // newest tenant's own welcome one-liner.
    triggers: (s) => s.distinctModules === 0,
    text: {
      ar: "لم نرَ أي نشاط بعد — ابدأ بجولة الاستخدام الأولى من مركز المساعدة ثم أنشئ أول مستند.",
      en: "We haven't seen any activity yet — start with the first-use tour from the help center, then create your first document.",
    },
  },
];

/** The registry's frozen cardinality (the surface's render bound —
 * TIPS_RENDER_LIMIT mirrors this; a new member moves BOTH, the dated
 * edit's own re-anchor). */
export const TIPS_REGISTRY_SIZE = TIPS_REGISTRY.length;

/**
 * THE PURE EVALUATION (exported for the unit spec's boundary arms):
 * every member's predicate over the resolved signals, in the
 * registry's fixed order.
 */
export function evaluateTips(signals: TipSignals): readonly TriggeredTip[] {
  const triggered: TriggeredTip[] = [];
  for (const tip of TIPS_REGISTRY) {
    if (tip.triggers(signals)) {
      triggered.push({ id: tip.id, text: tip.text });
    }
  }
  return triggered;
}

@Injectable()
export class TipsService {
  /**
   * THE ACT: resolve the tenant's signals (the closed set, one read
   * per source) + evaluate the registry — the triggered one-liners
   * only, the registry's fixed order, the render bound honored.
   */
  async tipsForTenant(
    tenantId: string,
    now: Date = new Date(),
  ): Promise<readonly TriggeredTip[]> {
    const since30 = new Date(now.getTime() - TIPS_WINDOW_DAYS * DAY_MS).toISOString();
    return withTenant(tenantId, async (tx) => {
      const signals = await this.readSignals(tx, since30);
      return evaluateTips(signals).slice(0, TIPS_RENDER_LIMIT);
    });
  }

  /** The signals' reads on the caller's tenant tx (the dashboard's
   * session route enters withTenant; the DB spec enters the same
   * lane — ONE query per source, the closed set resolved whole). */
  private async readSignals(tx: TenantDb, since30: string): Promise<TipSignals> {
    const usage = await store.readTipUsageSignals(tx, since30);
    const firstInvoicePosted = await store.readTenantHasPostedInvoice(tx);
    const stockCountsEver = await store.readTenantStockCountCount(tx);
    const activeUsers = await store.readTenantActiveUserCount(tx);
    const modules = usage.modules ?? [];
    return {
      distinctModules: modules.length,
      inventoryUsed: modules.includes("inventory"),
      reportRuns: usage.reportRuns,
      entityCreated: usage.entityCreated,
      featureAdopted: usage.featureAdopted,
      firstInvoicePosted,
      stockCountsEver,
      activeUsers,
    };
  }
}
