/**
 * PHASE-056 (W-110 — T-15, D-15) THE PAYMENTS & COMMERCE INTEGRATIONS'
 * NAVIGATION ROWS' registry tests (the api-platform-nav-rows pattern: the
 * NAV_ITEMS contract is BINDING data — the sidebar, the command menu (⌘K)
 * and the mobile tabs all consume it; these pins keep the four surfaces'
 * rows exactly as the wave declared them, D-15's own letter):
 *
 * - THE DECLARED +4: treasury.payment_links · treasury.payment_webhooks
 *   (the money-in pair — the 0169-seeded flag billing.payment_links and
 *   the matrix row billing.payment_links.manage, the 0142 finance-plane
 *   class) · settings.integrations_channels · settings.integrations_carriers
 *   (the integration-admin pair — the 0169-seeded flags integrations.commerce
 *   / integrations.carriers and the matrix rows integrations.channels.manage
 *   / integrations.carriers.manage, owner-only per the 0158 class).
 * - THE ORDER SLOTS: the treasury pair after treasury.vaults (115/116 —
 *   the group's money-in tail); the settings pair after billing.home
 *   (131/132 — the 055 api-platform succession).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 * - NAV_ITEMS 147 → 151 exactly.
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-056 W-110 — the payments & commerce integrations' navigation rows (NAV_ITEMS)", () => {
  it("(a) the declared +4 carry the exact ids, routes, feature keys and permissions", () => {
    expect(rowByRoute("/billing/payment-links")).toMatchObject({
      id: "treasury.payment_links",
      parentGroup: "treasury",
      featureKey: "billing.payment_links",
      permission: "billing.payment_links.manage",
      route: "/billing/payment-links",
      archetype: "list-search",
      icon: "link",
    });
    expect(rowByRoute("/billing/payment-webhooks")).toMatchObject({
      id: "treasury.payment_webhooks",
      parentGroup: "treasury",
      featureKey: "billing.payment_links",
      permission: "billing.payment_links.manage",
      route: "/billing/payment-webhooks",
      archetype: "list-search",
      icon: "inbox",
    });
    expect(rowByRoute("/integrations/channels")).toMatchObject({
      id: "settings.integrations_channels",
      parentGroup: "settings",
      featureKey: "integrations.commerce",
      permission: "integrations.channels.manage",
      route: "/integrations/channels",
      archetype: "settings",
      icon: "share",
    });
    expect(rowByRoute("/integrations/carriers")).toMatchObject({
      id: "settings.integrations_carriers",
      parentGroup: "settings",
      featureKey: "integrations.carriers",
      permission: "integrations.carriers.manage",
      route: "/integrations/carriers",
      archetype: "settings",
      icon: "truck",
    });
  });

  it("(b) the order slots: the treasury pair after vaults (115/116), the settings pair after billing.home (131/132)", () => {
    const vaults = NAV_ITEMS.find((item) => item.id === "treasury.vaults");
    const paymentLinks = rowByRoute("/billing/payment-links");
    const paymentWebhooks = rowByRoute("/billing/payment-webhooks");
    expect(vaults?.order).toBe(110);
    expect(paymentLinks?.order).toBe(115);
    expect(paymentWebhooks?.order).toBe(116);
    const billingHome = NAV_ITEMS.find((item) => item.id === "billing.home");
    const channels = rowByRoute("/integrations/channels");
    const carriers = rowByRoute("/integrations/carriers");
    expect(billingHome?.order).toBe(130);
    expect(channels?.order).toBe(131);
    expect(carriers?.order).toBe(132);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    expect(rowByRoute("/billing/payment-links")?.label.ar).toBe("روابط الدفع");
    expect(rowByRoute("/billing/payment-links")?.label.en).toBe("Payment links");
    expect(rowByRoute("/billing/payment-webhooks")?.label.ar).toBe("سجل أحداث الدفع");
    expect(rowByRoute("/billing/payment-webhooks")?.label.en).toBe("Payment events");
    expect(rowByRoute("/integrations/channels")?.label.ar).toBe("قنوات المتاجر");
    expect(rowByRoute("/integrations/channels")?.label.en).toBe("Store channels");
    expect(rowByRoute("/integrations/carriers")?.label.ar).toBe("شركات الشحن");
    expect(rowByRoute("/integrations/carriers")?.label.en).toBe("Carriers");
  });

  it("(d) the branchScoped floor holds (the integrations' admin planes are never branch-scoped)", () => {
    expect(rowByRoute("/billing/payment-links")?.branchScoped).toBe(false);
    expect(rowByRoute("/billing/payment-webhooks")?.branchScoped).toBe(false);
    expect(rowByRoute("/integrations/channels")?.branchScoped).toBe(false);
    expect(rowByRoute("/integrations/carriers")?.branchScoped).toBe(false);
  });

  it("(e) the registry count: NAV_ITEMS 147 → 151 exactly (D-15's own letter; PHASE-057 W-127 extends the standing count 151 → 156 — the analytics group's five rows; PHASE-058 W-147 extends the standing count 156 → 170 — the governance group's eleven rows + the federation settings' three, the same pin-site law; PHASE-059 W-159 extends the standing count 170 → 171 — the platform jobs-console row; PHASE-059 W-161 extends the standing count 171 → 172 — the platform sandboxes-console row; PHASE-059 W-162 extends the standing count 172 → 173 — the platform status-ops console row; PHASE-059 W-163 extends the standing count 173 → 175 — the support workspace + KB authoring rows; PHASE-059 W-164 extends the standing count 175 → 176 — the tenant plane's system-health row; PHASE-059 W-167 extends the standing count 176 → 178 — the platform finops-console + cold-archival rows; PHASE-059 W-168 extends the standing count 178 → 179 — the tenant session-plane IP-allowlist settings row; PHASE-060 W-176 extends the standing count 179 → 180 — the CRM group's opportunity-pipeline row (the FIFTEENTH group, inserted after sales — the crm.depth flag + the 0206-seeded crm.opportunities key; the LEAD board untouched); PHASE-060 W-177 extends the standing count 180 → 181 — the CRM group's campaigns-console row (the crm.depth flag + the 0206-seeded crm.campaigns key); PHASE-060 W-178 extends the standing count 181 → 183 — the sales group's territories-console + targets-console rows (the crm.depth flag + the 0206-seeded sales.territories + sales.targets keys); PHASE-062 W-211 extends the standing count 191 → 192 — the settings group's branding-studio row (the platform.theming.branding flag + the 0228-seeded platform.branding.manage key); PHASE-062 W-218 extends the standing count 192 → 193 — the settings group's print-studio row (the ux.print_studio flag + the 0228-seeded ux.print-templates.manage key — the document-design consoles); PHASE-062 W-221 extends the standing count 193 → 195 — the home group's whats-new + help rows (the guidance family's session-plane reads)))", () => {
    // PHASE-060 W-176: +crm.opportunities (180); W-177: +crm.campaigns (181); W-178: +sales.territories +sales.targets (183)
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST group `accrual` (the accrual & recurring-commerce family, inserted after ownership) joins the registry — the count pin re-anchored in the SAME increment // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group `ownership` (the ownership & structured-reporting family, inserted after ifrs) joins the registry — the count pin re-anchored in the SAME increment // PHASE-065 (W-277 — T-10, dated 2026-12-18): re-anchored 203 → 206 (+2 — the W-274/W-276 growth console rows whose pin-site sweep was missed [the W-189 lag class] + this wave's platform.trust row); // PHASE-064 (W-263 — T-15, dated 2026-12-18): 200 → 203 (+3 ai — ai.suggestions + ai.settings + ai.audit, the AI family's remaining three rows: the shared suggestions review board + the owner's settings control plane + the audit trio — the pin-site sweep law honored in the SAME increment); // PHASE-064 (W-254 — T-07, dated 2026-12-16): 199 → 200 (+1 ai — ai.ocr, the OCR review board, the AI group's second item: the W-248-registered ai.ocr flag + the 0234-seeded ai.ocr.use key — the re-anchor missed at W-254's ocr-only window, caught at the W-257 full battery, the pin-site law honored in this increment); // PHASE-064 (W-252 — T-04, dated 2026-12-16): 198 → 199 (+1 ai — ai.copilot, the AI copilot board, the EIGHTEENTH group's first item: the W-248-registered ai.copilot flag + the 0234-seeded ai.copilot.use key); // PHASE-063 (W-242 — T-12, dated 2026-12-15): 197 → 198 (+1 tax — localization.jofotara, the Jordan e-invoicing gate board, the W-230 family flag + the 0231-seeded country-pack family key localization.country-packs.manage); // PHASE-063 (W-239 — T-09, dated 2026-12-15): 196 → 197 (+1 accounting — localization.islamic-finance, the islamic finance board, the W-230 family flag with the 0231 underscore spelling + the authoring key localization.islamic-finance.manage); // PHASE-063 (W-236 — T-06, dated 2026-12-15): 195 → 196 (+1 accounting — localization.seasons, the season packs board, the localization family flag + the 0231-seeded localization.seasons.manage key); // PHASE-062 (W-221 — T-13, dated 2026-12-14): 193 → 195 (+2 home — home.whats-new + home.help, the guidance family's session-plane rows); PHASE-062 (W-218 — T-10, dated 2026-12-15): 192 → 193 (+1 settings.printing — the print-studio console, the document-design family's home); // PHASE-061 (W-203 — T-13, dated 2026-12-13): 188 → 191 (+3 pos — the SEVENTEENTH group pos.loyalty/gift_cards/hardware, the POS & Retail depth consoles); PHASE-060 (W-188 — T-15, dated 2026-12-12): 187 → 188 (+1 pricing.rules — the formula-rules console, the pricing shell's third row; the W-181 API's own web plane); PHASE-060 (W-187 — T-14, dated 2026-12-12): 186 → 187 (+1 partners.credit — the credit-scoring console, the partners group's fourth row); PHASE-060 (W-182 — T-09, dated 2026-12-12): 184 → 185 (+1 pricing.channels — the pricing shell's third row); // PHASE-060 (W-180 — T-07, dated 2026-12-12): 183 → 184 (+1 pricing.agreements — the pricing shell's first row; the group #16);    // PHASE-065 (W-279 — T-12, dated 2026-12-18): re-anchored 206 → 207 (this wave's platform.feedback row — the D-12 budget's fifth landing); // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): re-anchored 207 → 209 (+2 — the growth family's closing pair platform.partners + platform.referrals, the settings group — THE D-12 BUDGET'S CLOSURE); // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): re-anchored 209 → 219 (+10 ifrs — the NINETEENTH group's TEN rows: the IFRS compliance console family [the registers + the tests + the disclosure pack + the ECL board], the D-12 count bound at T-11's own authoring);

  });
});
