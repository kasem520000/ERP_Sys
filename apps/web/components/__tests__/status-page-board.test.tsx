/**
 * PHASE-059 (W-162 — T-10) THE PUBLIC STATUS PAGE BOARD's component
 * specs (the sandboxes-console-board pattern): the anonymous trust
 * surface renders VERBATIM — the honest banner rollup (all operational
 * / degraded / outage — derived from the components' own statuses,
 * never a hand-set string), the uptime + SLA publication axes (the
 * target is the commitment, the measured is the record), the incidents
 * feed (the active ladder with the severity + timeline; the resolved
 * history), and the AR parity renders Arabic-first. Every row fed to
 * this board is already visibility-floored at the 0198 definer
 * function — the board's own contract (a dark row never reaches it).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { StatusPageBoard } from "../status-page-board";
import type { PublicStatusComponentRow, PublicStatusIncidentRow } from "../../lib/api-types";

afterEach(() => {
  cleanup();
});

const API: PublicStatusComponentRow = {
  id: "cccccccc-0000-4000-8000-000000000001",
  key: "api",
  name: "REST API",
  name_ar: "واجهة REST",
  description: "The public API plane",
  description_ar: "مستوى الواجهة العامة",
  status: "OPERATIONAL",
  sla_target_pct: "99.90",
  uptime_90d: "99.95",
  sort_order: 0,
};

const SYNC: PublicStatusComponentRow = {
  ...API,
  id: "cccccccc-0000-4000-8000-000000000002",
  key: "sync",
  name: "Offline sync",
  name_ar: "المزامنة دون اتصال",
  status: "DEGRADED",
  sla_target_pct: null,
  uptime_90d: null,
};

const WEB: PublicStatusComponentRow = {
  ...API,
  id: "cccccccc-0000-4000-8000-000000000003",
  key: "web",
  name: "Web app",
  name_ar: "تطبيق الويب",
  status: "PARTIAL_OUTAGE",
};

const ACTIVE_INCIDENT: PublicStatusIncidentRow = {
  id: "iiiiiiii-0000-4000-8000-000000000001",
  incident_no: "INC-2026-000101",
  component_key: "sync",
  component_name: "Offline sync",
  component_name_ar: "المزامنة دون اتصال",
  severity: "MAJOR",
  status: "INVESTIGATING",
  title: "Sync queue backlog",
  title_ar: "تراكم في طابور المزامنة",
  impact: "Offline devices queue longer",
  impact_ar: null,
  resolution_note: null,
  resolution_note_ar: null,
  updates: [
    { at: "2026-12-10T10:00:00.000Z", by: null, status: "INVESTIGATING", body: "Investigating the backlog." },
  ],
  started_at: "2026-12-10T10:00:00.000Z",
  resolved_at: null,
};

const RESOLVED_INCIDENT: PublicStatusIncidentRow = {
  ...ACTIVE_INCIDENT,
  id: "iiiiiiii-0000-4000-8000-000000000002",
  incident_no: "INC-2026-000100",
  severity: "MINOR",
  status: "RESOLVED",
  title: "Report latency blip",
  title_ar: null,
  resolution_note: "Query plan fixed",
  updates: ACTIVE_INCIDENT.updates,
  started_at: "2026-12-09T08:00:00.000Z",
  resolved_at: "2026-12-09T11:00:00.000Z",
};

describe("PHASE-059 W-162 — the public status page board", () => {
  it("renders the operational banner + the SLA publication verbatim (the target is the commitment, the measured is the record)", () => {
    render(<StatusPageBoard locale="en" components={[API]} incidents={[]} />);

    expect(screen.getByText("All systems operational")).toBeTruthy();
    expect(screen.getByText("REST API")).toBeTruthy();
    expect(screen.getByText("The public API plane")).toBeTruthy();
    expect(screen.getByText("99.90%")).toBeTruthy();
    expect(screen.getByText("99.95%")).toBeTruthy();
    // The honest SLA note renders under the table.
    expect(
      screen.getByText(/the measured value is a record, never a promise/i),
    ).toBeTruthy();
    // The manual-entry disclosure renders at the feed's head.
    expect(screen.getByText(/entered manually by the platform operators/i)).toBeTruthy();
    expect(screen.getByText(/^No active incidents/)).toBeTruthy();
    expect(
      screen.getByText(/^No published resolved incidents/),
    ).toBeTruthy();
  });

  it("the banner's honest rollup: DEGRADED outranks operational, OUTAGE outranks both", () => {
    render(<StatusPageBoard locale="en" components={[API, SYNC]} incidents={[]} />);
    expect(screen.getByText("Some components are degraded")).toBeTruthy();

    cleanup();
    render(<StatusPageBoard locale="en" components={[API, WEB]} incidents={[]} />);
    expect(screen.getByText("An active outage is in progress")).toBeTruthy();
  });

  it("the incidents feed: the active ladder + the updates timeline + the resolved history", () => {
    render(
      <StatusPageBoard
        locale="en"
        components={[SYNC]}
        incidents={[ACTIVE_INCIDENT, RESOLVED_INCIDENT]}
      />,
    );

    // The active incident: severity + ladder + the component + the impact.
    expect(screen.getByText("Sync queue backlog")).toBeTruthy();
    expect(screen.getByText("Major")).toBeTruthy();
    expect(screen.getByText("Investigating")).toBeTruthy();
    expect(screen.getByText("Offline devices queue longer")).toBeTruthy();

    // The timeline renders inside the details disclosure.
    expect(screen.getByText("Investigating the backlog.")).toBeTruthy();

    // The resolved history: the second section's rows.
    expect(screen.getByText("Report latency blip")).toBeTruthy();
  });

  it("AR parity: the Arabic dictionary drives the board Arabic-first", () => {
    render(
      <StatusPageBoard
        locale="ar"
        components={[SYNC]}
        incidents={[ACTIVE_INCIDENT, RESOLVED_INCIDENT]}
      />,
    );
    expect(screen.getAllByText("المزامنة دون اتصال").length).toBeGreaterThan(0);
    expect(screen.getAllByText("متدهور").length).toBeGreaterThan(0);
    expect(screen.getAllByText("تراكم في طابور المزامنة")).toHaveLength(1);
    expect(screen.getAllByText("كبير").length).toBeGreaterThan(0);
  });
});
