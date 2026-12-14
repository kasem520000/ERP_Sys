/**
 * PHASE-062 (W-215 — T-07, D-07) THE ENTITY CARD's component tests (the
 * bulk-actions-bar pattern):
 *
 * - THE TABBED ENTITY CARD renders the header (title · subtitle · badges)
 *   + the FD-13 KPI chip row + the tab strip, and routes the data-slot
 *   children per active tab (the P5-T12 bridge law — server children
 *   through the client Tabs seam).
 * - THE KPI CHIPS render the page-computed label/value verbatim with the
 *   tone's token classes (the tone vocabulary is FIXED — no arbitrary
 *   colors), and an empty chip list renders no rail.
 * - THE RELATED-RECORDS GRAPH PANEL (FD-12): every group renders its label
 *   + its honest count; a row navigates ONLY where a detail surface exists
 *   (the href is the row's own route; a surface-less row renders as a
 *   plain row — never a dead link); an empty group renders the honest
 *   empty notice, never a fabricated zero-row.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { KpiChipRow } from "../kpi-chip";
import { RelatedRecordsPanel } from "../related-records-panel";
import { TabbedEntityCard } from "../tabbed-entity-card";

afterEach(cleanup);

describe("PHASE-062 W-215 — the KPI chips (FD-13)", () => {
  it("render the page-computed label/value verbatim with the tone's token classes", () => {
    render(
      <KpiChipRow
        ariaLabel="مؤشرات"
        chips={[
          { id: "balance", label: "الرصيد المفتوح", value: "1,250.00", tone: "danger" },
          { id: "on-hand", label: "المتوفر بالمخازن", value: "42" },
        ]}
      />,
    );
    const group = screen.getByRole("group", { name: "مؤشرات" });
    expect(group.textContent).toContain("الرصيد المفتوح");
    expect(group.textContent).toContain("1,250.00");
    expect(group.textContent).toContain("المتوفر بالمخازن");
    expect(group.textContent).toContain("42");
    // The tone rides the token classes (the FIXED vocabulary — danger here).
    expect(group.querySelector(".text-danger-text")?.textContent).toBe("1,250.00");
    expect(group.querySelector(".text-gray-900")?.textContent).toBe("42");
  });

  it("render no rail when the page contributes no chips (the permission-gated degradation)", () => {
    const { container } = render(<KpiChipRow chips={[]} ariaLabel="مؤشرات" />);
    expect(container.querySelector("[role='group']")).toBeNull();
  });
});

describe("PHASE-062 W-215 — the TabbedEntityCard (FD-11)", () => {
  it("renders the header (title + subtitle + badges + the chip row) and the first tab's slot", () => {
    render(
      <TabbedEntityCard
        title="شركة النور"
        subtitle={<span className="font-mono">P-000001</span>}
        badges={[{ label: "CUSTOMER", mono: true }, { label: "مؤرشف", tone: "primary" }]}
        kpis={[{ id: "k", label: "الرصيد المفتوح", value: "10.00" }]}
        items={[
          { value: "general", label: "البيانات العامة" },
          { value: "related", label: "السجلات المرتبطة" },
        ]}
      >
        <div data-slot="general">GENERAL_CONTENT</div>
        <div data-slot="related">RELATED_CONTENT</div>
      </TabbedEntityCard>,
    );
    expect(screen.getByText("شركة النور")).toBeTruthy();
    expect(screen.getByText("P-000001")).toBeTruthy();
    // The serializable badges render as the barrel's own Badge elements.
    expect(screen.getByText("CUSTOMER")).toBeTruthy();
    expect(screen.getByText("مؤرشف")).toBeTruthy();
    expect(screen.getByText("الرصيد المفتوح")).toBeTruthy();
    // The first tab's slot renders; the second does not (Radix mounts one).
    expect(screen.getByText("GENERAL_CONTENT")).toBeTruthy();
    expect(screen.queryByText("RELATED_CONTENT")).toBeNull();
  });

  it("routes the data-slot children per active tab (the bridge's own seam)", () => {
    render(
      <TabbedEntityCard
        title="INV-001"
        items={[
          { value: "general", label: "البيانات العامة" },
          { value: "related", label: "السجلات المرتبطة" },
        ]}
      >
        <div data-slot="general">GENERAL_CONTENT</div>
        <div data-slot="related">RELATED_CONTENT</div>
      </TabbedEntityCard>,
    );
    fireEvent.mouseDown(screen.getByRole("tab", { name: "السجلات المرتبطة" }));
    expect(screen.getByText("RELATED_CONTENT")).toBeTruthy();
    expect(screen.queryByText("GENERAL_CONTENT")).toBeNull();
  });

  it("renders the tab strip's triggers accessible (the aria-controls law the Tabs seam keeps)", () => {
    render(
      <TabbedEntityCard
        title="INV-001"
        items={[
          { value: "general", label: "البيانات العامة" },
          { value: "related", label: "السجلات المرتبطة" },
        ]}
      >
        <div data-slot="general">GENERAL_CONTENT</div>
        <div data-slot="related">RELATED_CONTENT</div>
      </TabbedEntityCard>,
    );
    expect(screen.getByRole("tab", { name: "البيانات العامة" }).getAttribute("aria-controls")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "السجلات المرتبطة" }).getAttribute("aria-controls")).toBeTruthy();
  });
});

describe("PHASE-062 W-215 — the related-records graph panel (FD-12)", () => {
  it("renders every group's label + its honest count badge", () => {
    render(
      <RelatedRecordsPanel
        ariaLabel="السجلات المرتبطة"
        groups={[
          {
            id: "invoices",
            label: "فواتير البيع",
            emptyLabel: "لا توجد سجلات",
            rows: [
              { id: "i-1", title: "INV-001" },
              { id: "i-2", title: "INV-002" },
            ],
          },
          {
            id: "cheques",
            label: "الشيكات",
            emptyLabel: "لا توجد سجلات",
            rows: [{ id: "c-1", title: "CHK-9" }],
          },
        ]}
      />,
    );
    expect(screen.getByText("فواتير البيع")).toBeTruthy();
    expect(screen.getByText("الشيكات")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
  });

  it("navigates ONLY where a detail surface exists (the href is the row's own route)", () => {
    render(
      <RelatedRecordsPanel
        ariaLabel="السجلات المرتبطة"
        groups={[
          {
            id: "invoices",
            label: "فواتير البيع",
            emptyLabel: "لا توجد سجلات",
            rows: [
              { id: "i-1", title: "INV-001", href: "/ar/sales/invoices/i-1" },
              { id: "r-1", title: "RMA-001" },
            ],
          },
        ]}
      />,
    );
    const link = screen.getByRole("link", { name: /INV-001/ });
    expect(link.getAttribute("href")).toBe("/ar/sales/invoices/i-1");
    // The surface-less row renders as a plain row — never a dead link.
    expect(screen.queryByRole("link", { name: /RMA-001/ })).toBeNull();
    expect(screen.getByText("RMA-001")).toBeTruthy();
  });

  it("renders the honest empty notice for a group with no rows — never a fabricated zero-row", () => {
    render(
      <RelatedRecordsPanel
        ariaLabel="السجلات المرتبطة"
        groups={[
          {
            id: "returns",
            label: "مرتجعات البيع",
            emptyLabel: "لا توجد سجلات",
            rows: [],
          },
        ]}
      />,
    );
    expect(screen.getByText("مرتجعات البيع")).toBeTruthy();
    expect(screen.getByText("لا توجد سجلات")).toBeTruthy();
    expect(screen.getByText("0")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });
});
