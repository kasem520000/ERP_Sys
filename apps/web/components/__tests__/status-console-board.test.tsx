/**
 * PHASE-059 (W-162 — T-10) THE STATUS OPS CONSOLE board's component
 * specs (the sandboxes-console-board pattern): the boards render
 * VERBATIM (the components' uptime + SLA axes + the published badges +
 * the active counts; the incidents' ladder + severity + published
 * axes), the LADDER ACT moves the incident to its next rung through
 * the PATCH route and re-folds the row (the server's row is the
 * truth), the APPEND ACT expands the timeline and appends one stamped
 * entry through the updates route, the typed refusal renders the
 * localized error, and the AR parity renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { bffFetch } from "../../lib/client-api";
import { StatusConsoleBoard } from "../status-console-board";
import type {
  StatusComponentConsoleRow,
  StatusIncidentConsoleRow,
} from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function ok<T>(data: T): { ok: true; data: T; status: number } {
  return { ok: true, data, status: 200 };
}

function refused(status: number): {
  ok: false;
  status: number;
  error: { code: string; message: string };
} {
  return { ok: false, status, error: { code: "FORBIDDEN", message: "no key" } };
}

const API_COMPONENT: StatusComponentConsoleRow = {
  id: "cccccccc-0000-4000-8000-000000000001",
  key: "api",
  name: "REST API",
  nameAr: "واجهة REST",
  description: "The public API plane",
  descriptionAr: "مستوى الواجهة العامة",
  status: "OPERATIONAL",
  slaTargetPct: "99.90",
  uptime90d: "99.95",
  showPublicly: true,
  sortOrder: 0,
  activeIncidents: 1,
};

const DARK_COMPONENT: StatusComponentConsoleRow = {
  ...API_COMPONENT,
  id: "cccccccc-0000-4000-8000-000000000002",
  key: "internal-batch",
  name: "Internal batch",
  nameAr: "الدفعات الداخلية",
  status: "DEGRADED",
  slaTargetPct: null,
  uptime90d: null,
  showPublicly: false,
  activeIncidents: 0,
};

const ACTIVE_INCIDENT: StatusIncidentConsoleRow = {
  id: "iiiiiiii-0000-4000-8000-000000000001",
  incidentNo: "INC-2026-000101",
  componentId: API_COMPONENT.id,
  componentKey: "api",
  componentName: "REST API",
  severity: "MAJOR",
  status: "INVESTIGATING",
  title: "Elevated 5xx on the REST plane",
  titleAr: "ارتفاع أخطاء 5xx",
  impact: "Some tenants see delayed responses",
  impactAr: null,
  resolutionNote: null,
  resolutionNoteAr: null,
  updates: [
    {
      at: "2026-12-10T10:00:00.000Z",
      by: "cccccccc-0000-4000-8000-000000000009",
      status: "INVESTIGATING",
      body: "Incident opened.",
    },
  ],
  startedAt: "2026-12-10T10:00:00.000Z",
  resolvedAt: null,
  showPublicly: true,
};

const RESOLVED_INCIDENT: StatusIncidentConsoleRow = {
  ...ACTIVE_INCIDENT,
  id: "iiiiiiii-0000-4000-8000-000000000002",
  incidentNo: "INC-2026-000100",
  status: "RESOLVED",
  resolutionNote: "Root cause fixed",
  updates: ACTIVE_INCIDENT.updates,
  resolvedAt: "2026-12-10T12:00:00.000Z",
};

describe("PHASE-059 W-162 — the status ops console board", () => {
  it("renders the boards verbatim: the uptime/SLA axes, the published flags, the ladder", () => {
    render(
      <StatusConsoleBoard
        locale="en"
        components={[API_COMPONENT, DARK_COMPONENT]}
        incidents={[ACTIVE_INCIDENT, RESOLVED_INCIDENT]}
      />,
    );

    // The components board: the key + the localized name + the SLA axes
    // + the published split + the active counts.
    expect(screen.getAllByText("api").length).toBeGreaterThan(0);
    expect(screen.getByText("REST API")).toBeTruthy();
    expect(screen.getByText("99.90%")).toBeTruthy();
    expect(screen.getByText("99.95%")).toBeTruthy();
    // The published split: the components board's header + the API row
    // badge + the incidents board's header + the two incident badges.
    expect(screen.getAllByText("Published")).toHaveLength(5);
    expect(screen.getByText("internal-batch")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();

    // The incidents board: the ladder badges + the next-rung act on
    // the ACTIVE row only (RESOLVED is terminal — no move button).
    expect(screen.getAllByText("Investigating").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Major").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Move to Identified" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Move to Resolved" })).toBeNull();
  });

  it("the ladder act: the next-rung button PATCHes and re-folds the row (the server's row is the truth)", async () => {
    const moved: StatusIncidentConsoleRow = { ...ACTIVE_INCIDENT, status: "IDENTIFIED" };
    bffFetchMock.mockResolvedValue(
      ok(moved) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    render(
      <StatusConsoleBoard
        locale="en"
        components={[API_COMPONENT]}
        incidents={[ACTIVE_INCIDENT, RESOLVED_INCIDENT]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Move to Identified" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `platform/status/incidents/${encodeURIComponent(ACTIVE_INCIDENT.id)}`,
        { method: "PATCH", body: { status: "IDENTIFIED" } },
      );
    });
    await waitFor(() => {
      expect(screen.getAllByText("Identified").length).toBeGreaterThan(0);
    });
    // The act's notice: the transition toast names the incident + rung.
    expect(screen.getByText("Incident INC-2026-000101 moved to Identified")).toBeTruthy();
  });

  it("the append act: the expanded timeline appends one stamped entry through the updates route", async () => {
    const appended: StatusIncidentConsoleRow = {
      ...ACTIVE_INCIDENT,
      updates: [
        ...ACTIVE_INCIDENT.updates,
        { at: "2026-12-10T10:30:00.000Z", by: null, status: null, body: "Mitigation in progress" },
      ],
    };
    bffFetchMock.mockResolvedValue(
      ok(appended) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    render(
      <StatusConsoleBoard
        locale="en"
        components={[API_COMPONENT]}
        incidents={[ACTIVE_INCIDENT]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Updates (1)" }));
    const note = screen.getByLabelText("Update note");
    fireEvent.change(note, { target: { value: "Mitigation in progress" } });
    fireEvent.click(screen.getByRole("button", { name: "Append update" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `platform/status/incidents/${encodeURIComponent(ACTIVE_INCIDENT.id)}/updates`,
        { method: "POST", body: { body: "Mitigation in progress" } },
      );
    });
    await waitFor(() => {
      expect(screen.getByText("Mitigation in progress")).toBeTruthy();
    });
    expect(screen.getByText("Update appended to incident INC-2026-000101")).toBeTruthy();
  });

  it("the typed refusal renders the localized error (the FORBIDDEN shape)", async () => {
    render(
      <StatusConsoleBoard
        locale="en"
        components={[API_COMPONENT]}
        incidents={[ACTIVE_INCIDENT]}
      />,
    );
    bffFetchMock.mockResolvedValue(
      refused(403) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(screen.getByText("You do not have permission to do that.")).toBeTruthy();
    });
  });

  it("AR parity: the Arabic dictionary drives the board Arabic-first", () => {
    render(
      <StatusConsoleBoard
        locale="ar"
        components={[API_COMPONENT]}
        incidents={[ACTIVE_INCIDENT]}
      />,
    );
    expect(screen.getByText("واجهة REST")).toBeTruthy();
    expect(screen.getAllByText("تحت التحقق").length).toBeGreaterThan(0);
    expect(screen.getAllByText("كبير").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "انقل إلى حُدد السبب" })).toBeTruthy();
  });
});
