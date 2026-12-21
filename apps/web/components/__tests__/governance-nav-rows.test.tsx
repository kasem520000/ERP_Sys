/**
 * PHASE-058 (W-147 — T-14, D-21) THE GOVERNANCE BOARDS' navigation row
 * pins (the tax-nav-rows pattern: the NAV_ITEMS contract is BINDING data —
 * the sidebar, the command menu (⌘K — OA-04) and the mobile tabs all
 * consume it): every declared row carries the exact id, route, the
 * 0187-seeded feature flag (governance.suite / identity.enterprise_sso)
 * and the 0187-seeded permission key, and BOTH label sides present (real
 * Arabic on the ar side — Arabic-first). The governance group rides
 * NAV_GROUPS as the FOURTEENTH group (after analytics — the oversight
 * adjacency).
 */
import { describe, expect, it } from "vitest";

import { NAV_GROUPS, NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

const GOV_ROWS: ReadonlyArray<{
  route: string;
  id: string;
  permission: string;
}> = [
  { route: "/governance/audit", id: "governance.audit", permission: "governance.audit" },
  { route: "/governance/risk", id: "governance.risk", permission: "governance.risk" },
  { route: "/governance/fraud", id: "governance.fraud", permission: "governance.fraud" },
  { route: "/governance/sod", id: "governance.sod", permission: "governance.sod" },
  {
    route: "/governance/signatures",
    id: "governance.signatures",
    permission: "governance.signatures",
  },
  {
    route: "/governance/authority",
    id: "governance.authority",
    permission: "governance.authority",
  },
  {
    route: "/governance/resolutions",
    id: "governance.resolutions",
    permission: "governance.resolutions",
  },
  {
    route: "/governance/contracts",
    id: "governance.contracts",
    permission: "governance.contracts",
  },
  { route: "/governance/dsr", id: "governance.dsr", permission: "governance.dsr" },
  { route: "/governance/consent", id: "governance.consent", permission: "governance.consent" },
  {
    route: "/governance/retention",
    id: "governance.retention",
    permission: "governance.retention",
  },
];

const FEDERATION_ROWS: ReadonlyArray<{
  route: string;
  id: string;
  permission: string;
}> = [
  { route: "/settings/sso", id: "settings.federation_sso", permission: "identity.sso" },
  { route: "/settings/scim", id: "settings.federation_scim", permission: "identity.scim" },
  { route: "/settings/ldap", id: "settings.federation_ldap", permission: "identity.ldap" },
];

describe("PHASE-058 W-147 — the governance boards' navigation rows (NAV_ITEMS 156 → 170)", () => {
  it("the governance group ships as the FOURTEENTH group (after analytics, before partners)", () => {
    const order = NAV_GROUPS.map((group) => group.id);
    expect(order.indexOf("governance")).toBe(order.indexOf("analytics") + 1);
    expect(order.indexOf("governance")).toBe(order.indexOf("partners") - 1);
    // PHASE-060 W-176: +crm (15 groups — the FIFTEENTH, inserted after sales; governance keeps its after-analytics/before-partners adjacency)
    expect(NAV_GROUPS.length).toBe(21); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): +accrual (21 groups — the TWENTY-FIRST, the accrual & recurring-commerce family, inserted after ownership; this test’s own adjacency unchanged) // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): +ownership (20 groups — the TWENTIETH, the ownership & structured-reporting family, inserted after ifrs; this test's own adjacency unchanged) // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): +ifrs (19 groups — the NINETEENTH, the IFRS compliance family, inserted after tax; this test's own after-analytics/before-partners adjacency unchanged); // PHASE-064 (W-252 — T-04, dated 2026-12-16): +ai (18 groups — the EIGHTEENTH, the AI family, inserted after pricing; this test's own adjacency unchanged); // the GROUP count unchanged; PHASE-061 (W-203 — T-13, dated 2026-12-13): +pos (17 groups — the SEVENTEENTH, inserted after crm; the governance adjacency unchanged) // PHASE-060 (W-180 — T-07, dated 2026-12-12): +pricing (16 groups — the pricing shell, D-01's own letter); PHASE-060 (W-182 — T-09): +pricing.channels (NAV_ITEMS 184 → 185) — the GROUP count unchanged
  });

  it("NAV_ITEMS 156 → 170 — the governance eleven + the federation settings' three are the wave's exact count (PHASE-059 W-159 extends the standing count 170 → 171 — the platform jobs-console row; PHASE-059 W-161 extends the standing count 171 → 172 — the platform sandboxes-console row; PHASE-059 W-162 extends the standing count 172 → 173 — the platform status-ops console row; PHASE-059 W-163 extends the standing count 173 → 175 — the support workspace + KB authoring rows; PHASE-059 W-164 extends the standing count 175 → 176 — the tenant plane's system-health row; PHASE-059 W-167 extends the standing count 176 → 178 — the platform finops-console + cold-archival rows; PHASE-059 W-168 extends the standing count 178 → 179 — the tenant session-plane IP-allowlist settings row; PHASE-060 W-176 extends the standing count 179 → 180 — the CRM group's opportunity-pipeline row (the FIFTEENTH group, inserted after sales — the crm.depth flag + the 0206-seeded crm.opportunities key; the LEAD board untouched); PHASE-060 W-177 extends the standing count 180 → 181 — the CRM group's campaigns-console row (the crm.depth flag + the 0206-seeded crm.campaigns key); PHASE-060 W-178 extends the standing count 181 → 183 — the sales group's territories-console + targets-console rows (the crm.depth flag + the 0206-seeded sales.territories + sales.targets keys); PHASE-062 W-211 extends the standing count 191 → 192 — the settings group's branding-studio row (the platform.theming.branding flag + the 0228-seeded platform.branding.manage key); PHASE-062 W-218 extends the standing count 192 → 193 — the settings group's print-studio row (the ux.print_studio flag + the 0228-seeded ux.print-templates.manage key — the document-design consoles); PHASE-062 W-221 extends the standing count 193 → 195 — the home group's whats-new + help rows (the guidance family's session-plane reads)))", () => {
    expect(NAV_ITEMS.filter((item) => item.parentGroup === "governance")).toHaveLength(11);
    expect(NAV_ITEMS.filter((item) => item.id.startsWith("settings.federation_"))).toHaveLength(3);
    // PHASE-060 W-176: +crm.opportunities (180); W-177: +crm.campaigns (181); W-178: +sales.territories +sales.targets (183)
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST group `accrual` (the accrual & recurring-commerce family, inserted after ownership) joins the registry — the count pin re-anchored in the SAME increment // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group `ownership` (the ownership & structured-reporting family, inserted after ifrs) joins the registry — the count pin re-anchored in the SAME increment // PHASE-065 (W-277 — T-10, dated 2026-12-18): re-anchored 203 → 206 (+2 — the W-274/W-276 growth console rows whose pin-site sweep was missed [the W-189 lag class] + this wave's platform.trust row); // PHASE-064 (W-263 — T-15, dated 2026-12-18): 200 → 203 (+3 ai — ai.suggestions + ai.settings + ai.audit, the AI family's remaining three rows: the shared suggestions review board + the owner's settings control plane + the audit trio — the pin-site sweep law honored in the SAME increment); // PHASE-064 (W-254 — T-07, dated 2026-12-16): 199 → 200 (+1 ai — ai.ocr, the OCR review board, the AI group's second item: the W-248-registered ai.ocr flag + the 0234-seeded ai.ocr.use key — the re-anchor missed at W-254's ocr-only window, caught at the W-257 full battery, the pin-site law honored in this increment); // PHASE-064 (W-252 — T-04, dated 2026-12-16): 198 → 199 (+1 ai — ai.copilot, the AI copilot board, the EIGHTEENTH group's first item: the W-248-registered ai.copilot flag + the 0234-seeded ai.copilot.use key); // PHASE-063 (W-242 — T-12, dated 2026-12-15): 197 → 198 (+1 tax — localization.jofotara, the Jordan e-invoicing gate board, the W-230 family flag + the 0231-seeded country-pack family key localization.country-packs.manage); // PHASE-063 (W-239 — T-09, dated 2026-12-15): 196 → 197 (+1 accounting — localization.islamic-finance, the islamic finance board, the W-230 family flag with the 0231 underscore spelling + the authoring key localization.islamic-finance.manage); // PHASE-063 (W-236 — T-06, dated 2026-12-15): 195 → 196 (+1 accounting — localization.seasons, the season packs board, the localization family flag + the 0231-seeded localization.seasons.manage key); // PHASE-062 (W-221 — T-13, dated 2026-12-14): 193 → 195 (+2 home — home.whats-new + home.help, the guidance family's session-plane rows); PHASE-062 (W-218 — T-10, dated 2026-12-15): 192 → 193 (+1 settings.printing — the print-studio console, the document-design family's home); // PHASE-061 (W-203 — T-13, dated 2026-12-13): 188 → 191 (+3 pos — the SEVENTEENTH group pos.loyalty/gift_cards/hardware, the POS & Retail depth consoles); PHASE-060 (W-188 — T-15, dated 2026-12-12): 187 → 188 (+1 pricing.rules — the formula-rules console, the pricing shell's third row; the W-181 API's own web plane); PHASE-060 (W-187 — T-14, dated 2026-12-12): 186 → 187 (+1 partners.credit — the credit-scoring console, the partners group's fourth row); PHASE-060 (W-182 — T-09, dated 2026-12-12): 184 → 185 (+1 pricing.channels — the pricing shell's third row); // PHASE-060 (W-180 — T-07, dated 2026-12-12): 183 → 184 (+1 pricing.agreements — the pricing shell's first row; the group #16);    // PHASE-065 (W-279 — T-12, dated 2026-12-18): re-anchored 206 → 207 (this wave's platform.feedback row — the D-12 budget's fifth landing); // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): re-anchored 207 → 209 (+2 — the growth family's closing pair platform.partners + platform.referrals, the settings group — THE D-12 BUDGET'S CLOSURE); // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): re-anchored 209 → 219 (+10 ifrs — the NINETEENTH group's TEN rows: the IFRS compliance console family [the registers + the tests + the disclosure pack + the ECL board], the D-12 count bound at T-11's own authoring);

  });

  it("every governance row carries the 0187-seeded flag + permission; the federation rows the SSO flag", () => {
    for (const row of GOV_ROWS) {
      expect(rowByRoute(row.route)).toMatchObject({
        id: row.id,
        featureKey: "governance.suite",
        permission: row.permission,
        route: row.route,
        parentGroup: "governance",
        branchScoped: false,
      });
    }
    for (const row of FEDERATION_ROWS) {
      expect(rowByRoute(row.route)).toMatchObject({
        id: row.id,
        featureKey: "identity.enterprise_sso",
        permission: row.permission,
        route: row.route,
        parentGroup: "settings",
        branchScoped: false,
      });
    }
  });

  it("BOTH label sides present on every new row (real Arabic on the ar side — Arabic-first)", () => {
    for (const row of [...GOV_ROWS, ...FEDERATION_ROWS]) {
      const navRow = rowByRoute(row.route);
      expect(navRow?.label.ar.length).toBeGreaterThan(3);
      expect(navRow?.label.en.length).toBeGreaterThan(3);
      expect(navRow?.label.ar).not.toBe(navRow?.label.en);
    }
  });
});
