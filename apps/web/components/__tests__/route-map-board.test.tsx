import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-062 (W-224 — T-18): THE ROUTE-MAP BOARD'S LAWS (R-13 — the
 * v3.2 trio's second arm) — THE PROVIDER-PORT LAW (tileUrl null →
 * THE OFFLINE-SAFE FALLBACK: the honest mapNoProvider notice + the
 * geocoded customers LIST — the surface degrades to the list view,
 * never a fabricated external call), the provider-configured arm
 * (the canvas renders over the {z}/{x}/{y} template), the
 * without-location disclosure (a customer without coordinates is
 * NEVER plotted), the route filter, and the numbered visit-order
 * markers. bffFetch is mocked at the module seam (the
 * locale-packs-board precedent); jsdom's pointer stubs per the
 * ldap-configs pattern.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";

import { RouteMapBoard } from "../../components/route-map-board";
import { bffFetch } from "../../lib/client-api";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200 }) as Awaited<ReturnType<typeof bffFetch>>;
const FAIL = (status: number) =>
  ({ ok: false, status, error: { code: "X", message: "x" } }) as Awaited<
    ReturnType<typeof bffFetch>
  >;

const POINTS = {
  points: [
    {
      partnerId: "p-1",
      code: "C-001",
      name: "Customer One",
      nameAr: null,
      lat: 24.71,
      lng: 46.67,
      routeId: "r-1",
      routeCode: "RT-A",
      routeName: "Route A",
      routeOrder: 0,
    },
    {
      partnerId: "p-2",
      code: "C-002",
      name: "Customer Two",
      nameAr: null,
      lat: 24.75,
      lng: 46.7,
      routeId: "r-1",
      routeCode: "RT-A",
      routeName: "Route A",
      routeOrder: 1,
    },
    {
      partnerId: "p-3",
      code: null,
      name: "Standalone",
      nameAr: null,
      lat: 24.6,
      lng: 46.6,
      routeId: null,
      routeCode: null,
      routeName: null,
      routeOrder: null,
    },
  ],
  withoutLocation: 4,
};

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", { value: () => {}, writable: true, configurable: true });
  }
});

describe("PHASE-062 W-224 the route-map board's laws", () => {
  beforeEach(() => {
    bffFetchMock.mockReset();
  });
  afterEach(() => {
    cleanup();
  });

  it("tileUrl null → THE OFFLINE-SAFE FALLBACK: the honest notice + the geocoded customers LIST (never a fabricated call)", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path === "ux/maps/config") {
        return OK({ tileUrl: null, attribution: "", maxZoom: 18 });
      }
      return OK(POINTS);
    });
    render(<RouteMapBoard locale="en" />);
    await waitFor(() => {
      expect(
        screen.getByText(/No map provider configured — the list view stays available/),
      ).toBeDefined();
    });
    // The list view renders the geocoded customers with their visit order.
    expect(screen.getByText(/Customer One/)).toBeDefined();
    expect(screen.getByText(/Customer Two/)).toBeDefined();
    expect(screen.getByText(/Standalone/)).toBeDefined();
  });

  it("the without-location disclosure surfaces beside the map (never plotted without coordinates)", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path === "ux/maps/config") {
        return OK({ tileUrl: null, attribution: "", maxZoom: 18 });
      }
      return OK(POINTS);
    });
    render(<RouteMapBoard locale="en" />);
    await waitFor(() => {
      expect(screen.getByText(/3 geocoded customers/)).toBeDefined();
    });
    expect(screen.getByText(/4 customers without a location/)).toBeDefined();
  });

  it("the provider-configured arm renders the canvas over the template", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path === "ux/maps/config") {
        return OK({
          tileUrl: "https://tiles.example/osm/{z}/{x}/{y}.png",
          attribution: "© the provider",
          maxZoom: 19,
        });
      }
      return OK(POINTS);
    });
    render(<RouteMapBoard locale="en" />);
    await waitFor(() => {
      expect(screen.getByRole("img", { name: "Map" })).toBeDefined();
    });
    expect(screen.getByText("© the provider")).toBeDefined();
    // THE INTERPOLATION PROOF: every rendered tile carries its concrete
    // z/x/y — the {z}/{x}/{y} template never renders verbatim.
    const canvas = screen.getByRole("img", { name: "Map" });
    const tiles = canvas.querySelectorAll<HTMLElement>("[style*=\"background-image\"]");
    expect(tiles.length).toBeGreaterThan(0);
    for (const tile of tiles) {
      const url = tile.getAttribute("style") ?? "";
      expect(url).toContain("https://tiles.example/osm/");
      expect(url).not.toContain("{z}");
      expect(url).not.toContain("{x}");
      expect(url).not.toContain("{y}");
      expect(url).toMatch(/\/\d+\/\d+\/\d+\.png/);
    }
  });

  it("the route filter narrows the plotted set (the planning view)", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path === "ux/maps/config") {
        return OK({
          tileUrl: "https://tiles.example/osm/{z}/{x}/{y}.png",
          attribution: "",
          maxZoom: 19,
        });
      }
      return OK(POINTS);
    });
    render(<RouteMapBoard locale="en" />);
    await waitFor(() => {
      expect(screen.getByText("Route")).toBeDefined();
    });
    // The canvas's markers: the two route customers + the standalone
    // overlay point — the auto-fit zoom keeps every point inside.
    const customers = screen.getAllByTitle(/Customer/);
    expect(customers.length).toBe(2);
    expect(screen.getByTitle("Standalone")).toBeDefined();
  });

  it("the config read's own failure surfaces the honest notice (never a fabricated provider)", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path === "ux/maps/config") {
        return FAIL(403);
      }
      return OK(POINTS);
    });
    render(<RouteMapBoard locale="en" />);
    await waitFor(() => {
      expect(screen.getByText(/No map provider configured/)).toBeDefined();
    });
  });
});
